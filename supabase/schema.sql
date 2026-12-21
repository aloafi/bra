-- «مين برا السالفة» — المخطط والدوال
-- كل التعديلات تمر عبر دوال security definer؛ الأسرار (الكلمة، البرا، المفاتيح، الأصوات) غير مقروءة للعامة.

create extension if not exists pgcrypto;

create table if not exists bra_categories (
  id text primary key,
  name text not null,
  emoji text not null,
  color text not null,
  sort int not null default 0,
  word_count int not null default 0
);

create table if not exists bra_words (
  id bigserial primary key,
  category_id text not null references bra_categories(id) on delete cascade,
  word text not null,
  unique (category_id, word)
);

create table if not exists bra_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status text not null default 'lobby', -- lobby | reveal | questions | voting | tie | guess | results
  settings jsonb not null default '{}'::jsonb,
  round int not null default 0,
  category_id text,
  category_name text,
  category_emoji text,
  order_ids uuid[] not null default '{}',
  turn jsonb not null default '{}'::jsonb,
  results jsonb,
  host_id uuid,
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bra_room_secrets (
  room_id uuid primary key references bra_rooms(id) on delete cascade,
  word text,
  imposter_ids uuid[] not null default '{}',
  used_words text[] not null default '{}',
  guess_options text[]
);

create table if not exists bra_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references bra_rooms(id) on delete cascade,
  name text not null,
  avatar text not null default '🦊',
  score int not null default 0,
  is_host boolean not null default false,
  plays boolean not null default true,
  in_round boolean not null default false,
  ready boolean not null default false,
  has_voted boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists bra_players_room_idx on bra_players(room_id);

create table if not exists bra_player_keys (
  player_id uuid primary key references bra_players(id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);

create table if not exists bra_votes (
  room_id uuid not null references bra_rooms(id) on delete cascade,
  round int not null,
  voter_id uuid not null references bra_players(id) on delete cascade,
  target_id uuid not null references bra_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, round, voter_id)
);

alter table bra_categories enable row level security;
alter table bra_words enable row level security;
alter table bra_rooms enable row level security;
alter table bra_room_secrets enable row level security;
alter table bra_players enable row level security;
alter table bra_player_keys enable row level security;
alter table bra_votes enable row level security;

drop policy if exists bra_categories_read on bra_categories;
create policy bra_categories_read on bra_categories for select to anon, authenticated using (true);
drop policy if exists bra_rooms_read on bra_rooms;
create policy bra_rooms_read on bra_rooms for select to anon, authenticated using (true);
drop policy if exists bra_players_read on bra_players;
create policy bra_players_read on bra_players for select to anon, authenticated using (true);

revoke all on bra_words, bra_room_secrets, bra_player_keys, bra_votes from anon, authenticated;
revoke insert, update, delete on bra_categories, bra_rooms, bra_players from anon, authenticated;
grant select on bra_categories, bra_rooms, bra_players to anon, authenticated;

do $$ begin
  begin alter publication supabase_realtime add table bra_rooms; exception when others then null; end;
  begin alter publication supabase_realtime add table bra_players; exception when others then null; end;
end $$;

-- ===================== أدوات داخلية =====================

create or replace function _bra_bump(p_room uuid) returns void
language sql security definer set search_path = public as $$
  update bra_rooms set version = version + 1, updated_at = now() where id = p_room;
$$;

create or replace function _bra_me(p_token uuid) returns bra_players
language plpgsql security definer set search_path = public as $$
declare v bra_players;
begin
  select p.* into v from bra_players p join bra_player_keys k on k.player_id = p.id where k.token = p_token;
  if v.id is null then raise exception 'NOT_IN_ROOM'; end if;
  update bra_players set last_seen = now() where id = v.id;
  return v;
end $$;

create or replace function _bra_host(p_token uuid) returns bra_players
language plpgsql security definer set search_path = public as $$
declare v bra_players;
begin
  v := _bra_me(p_token);
  if not v.is_host then raise exception 'NOT_HOST'; end if;
  return v;
end $$;

create or replace function _bra_active(p_room uuid) returns uuid[]
language sql security definer set search_path = public as $$
  select coalesce(array_agg(id order by joined_at), '{}') from bra_players where room_id = p_room and in_round;
$$;

create or replace function _bra_default_settings() returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'mode', 'order',          -- order | random | host | chain
    'categories', '[]'::jsonb, -- فارغة = كل الفئات
    'imposters', 1,
    'host_plays', true,
    'show_category', true,
    'guess_enabled', true,
    'turn_seconds', 0,
    'rounds_per_player', 1,
    'custom_words', '[]'::jsonb,
    'custom_name', 'فئة خاصة'
  );
$$;

-- ===================== الدخول =====================

create or replace function bra_create_room(p_name text, p_avatar text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; v_room uuid; v_pid uuid; v_tok uuid; tries int := 0;
begin
  p_name := btrim(coalesce(p_name, ''));
  if length(p_name) < 1 or length(p_name) > 20 then raise exception 'BAD_NAME'; end if;
  delete from bra_rooms where updated_at < now() - interval '24 hours';
  loop
    v_code := lpad((floor(random() * 90000) + 10000)::int::text, 5, '0');
    exit when not exists (select 1 from bra_rooms where code = v_code);
    tries := tries + 1;
    if tries > 30 then raise exception 'NO_CODE'; end if;
  end loop;
  insert into bra_rooms (code, settings) values (v_code, _bra_default_settings()) returning id into v_room;
  insert into bra_room_secrets (room_id) values (v_room);
  insert into bra_players (room_id, name, avatar, is_host) values (v_room, p_name, coalesce(nullif(p_avatar, ''), '🦊'), true) returning id into v_pid;
  insert into bra_player_keys (player_id) values (v_pid) returning token into v_tok;
  update bra_rooms set host_id = v_pid where id = v_room;
  return jsonb_build_object('room_id', v_room, 'code', v_code, 'player_id', v_pid, 'token', v_tok);
end $$;

create or replace function bra_join_room(p_code text, p_name text, p_avatar text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r bra_rooms; v_pid uuid; v_tok uuid;
begin
  p_name := btrim(coalesce(p_name, ''));
  if length(p_name) < 1 or length(p_name) > 20 then raise exception 'BAD_NAME'; end if;
  select * into r from bra_rooms where code = btrim(p_code);
  if r.id is null then raise exception 'ROOM_NOT_FOUND'; end if;
  if (select count(*) from bra_players where room_id = r.id) >= 30 then raise exception 'ROOM_FULL'; end if;
  if exists (select 1 from bra_players where room_id = r.id and lower(name) = lower(p_name)) then raise exception 'NAME_TAKEN'; end if;
  insert into bra_players (room_id, name, avatar) values (r.id, p_name, coalesce(nullif(p_avatar, ''), '🐼')) returning id into v_pid;
  insert into bra_player_keys (player_id) values (v_pid) returning token into v_tok;
  perform _bra_bump(r.id);
  return jsonb_build_object('room_id', r.id, 'code', r.code, 'player_id', v_pid, 'token', v_tok);
end $$;

create or replace function bra_resume(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  return jsonb_build_object('room_id', r.id, 'code', r.code, 'player_id', me.id);
end $$;

create or replace function bra_leave(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players; v_next uuid;
begin
  me := _bra_me(p_token);
  delete from bra_players where id = me.id;
  if me.is_host then
    select id into v_next from bra_players where room_id = me.room_id order by joined_at limit 1;
    if v_next is null then
      delete from bra_rooms where id = me.room_id; return;
    end if;
    update bra_players set is_host = true, plays = true where id = v_next;
    update bra_rooms set host_id = v_next where id = me.room_id;
  end if;
  perform _bra_bump(me.room_id);
end $$;

create or replace function bra_kick(p_token uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  if p_player = h.id then raise exception 'CANT_KICK_SELF'; end if;
  delete from bra_players where id = p_player and room_id = h.room_id;
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_make_host(p_token uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  if not exists (select 1 from bra_players where id = p_player and room_id = h.room_id) then raise exception 'NO_PLAYER'; end if;
  update bra_players set is_host = false, plays = true where id = h.id;
  update bra_players set is_host = true where id = p_player;
  update bra_rooms set host_id = p_player where id = h.room_id;
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_update_settings(p_token uuid, p_settings jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players; s jsonb;
begin
  h := _bra_host(p_token);
  select settings || coalesce(p_settings, '{}'::jsonb) into s from bra_rooms where id = h.room_id;
  if not (s->>'mode') = any (array['order','random','host','chain']) then raise exception 'BAD_MODE'; end if;
  s := jsonb_set(s, '{imposters}', to_jsonb(greatest(1, least(3, coalesce((s->>'imposters')::int, 1)))));
  s := jsonb_set(s, '{turn_seconds}', to_jsonb(greatest(0, least(300, coalesce((s->>'turn_seconds')::int, 0)))));
  s := jsonb_set(s, '{rounds_per_player}', to_jsonb(greatest(1, least(5, coalesce((s->>'rounds_per_player')::int, 1)))));
  if jsonb_array_length(coalesce(s->'custom_words', '[]')) > 300 then raise exception 'TOO_MANY_WORDS'; end if;
  update bra_rooms set settings = s where id = h.room_id;
  update bra_players set plays = coalesce((s->>'host_plays')::boolean, true) where id = h.id;
  perform _bra_bump(h.room_id);
end $$;

-- ===================== الجولة =====================

create or replace function bra_start_round(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  h bra_players; r bra_rooms; sec bra_room_secrets; s jsonb;
  v_active uuid[]; v_n int; v_k int; v_cat bra_categories; v_word text; v_cats text[];
  v_custom text[]; v_imps uuid[]; v_pick text;
begin
  h := _bra_host(p_token);
  select * into r from bra_rooms where id = h.room_id for update;
  select * into sec from bra_room_secrets where room_id = r.id;
  s := r.settings;

  update bra_players set plays = coalesce((s->>'host_plays')::boolean, true) where id = h.id;
  update bra_players set in_round = plays, ready = false, has_voted = false where room_id = r.id;
  v_active := _bra_active(r.id);
  v_n := coalesce(array_length(v_active, 1), 0);
  if v_n < 3 then raise exception 'NEED_3'; end if;

  v_k := greatest(1, least(coalesce((s->>'imposters')::int, 1), v_n - 2));

  select coalesce(array_agg(value), '{}') into v_custom
    from (select btrim(value) as value from jsonb_array_elements_text(coalesce(s->'custom_words', '[]'))) t where value <> '';

  select coalesce(array_agg(value), '{}') into v_cats from jsonb_array_elements_text(coalesce(s->'categories', '[]'));

  -- اختيار الفئة: الفئات المختارة (أو كلها إن لم يُختر شيء)، و«custom» تعني الفئة الخاصة
  select id into v_pick from (
    select id from bra_categories
      where (coalesce(array_length(array_remove(v_cats, 'custom'), 1), 0) = 0 and not ('custom' = any(v_cats) and coalesce(array_length(v_custom,1),0) >= 2))
         or id = any(v_cats)
    union all
    select 'custom' where 'custom' = any(v_cats) and coalesce(array_length(v_custom, 1), 0) >= 2
  ) c order by random() limit 1;
  if v_pick is null then raise exception 'NO_CATEGORY'; end if;

  if v_pick = 'custom' then
    select w into v_word from unnest(v_custom) w where not (w = any(sec.used_words)) order by random() limit 1;
    if v_word is null then
      update bra_room_secrets set used_words = array(select u from unnest(used_words) u where not (u = any(v_custom))) where room_id = r.id;
      select w into v_word from unnest(v_custom) w order by random() limit 1;
    end if;
    update bra_rooms set category_id = 'custom', category_name = coalesce(nullif(s->>'custom_name', ''), 'فئة خاصة'), category_emoji = '✍️' where id = r.id;
  else
    select * into v_cat from bra_categories where id = v_pick;
    select word into v_word from bra_words where category_id = v_cat.id and not (word = any(sec.used_words)) order by random() limit 1;
    if v_word is null then
      update bra_room_secrets set used_words = array(select u from unnest(used_words) u where u not in (select word from bra_words where category_id = v_cat.id)) where room_id = r.id;
      select word into v_word from bra_words where category_id = v_cat.id order by random() limit 1;
    end if;
    update bra_rooms set category_id = v_cat.id, category_name = v_cat.name, category_emoji = v_cat.emoji where id = r.id;
  end if;

  select array_agg(x) into v_imps from (select x from unnest(v_active) x order by random() limit v_k) t;

  update bra_room_secrets set word = v_word, imposter_ids = v_imps, guess_options = null,
    used_words = array_append(used_words, v_word) where room_id = r.id;

  update bra_rooms set status = 'reveal', round = round + 1, results = null, turn = '{}'::jsonb,
    order_ids = array(select x from unnest(v_active) x order by random()) where id = r.id;
  perform _bra_bump(r.id);
end $$;

create or replace function bra_get_card(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms; sec bra_room_secrets; v_imp boolean; v_names jsonb;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  select * into sec from bra_room_secrets where room_id = r.id;
  if r.round = 0 or sec.word is null then return jsonb_build_object('round', 0); end if;
  if not me.in_round then
    if me.is_host then
      select coalesce(jsonb_agg(name), '[]') into v_names from bra_players where id = any(sec.imposter_ids);
      return jsonb_build_object('round', r.round, 'role', 'moderator', 'word', sec.word,
        'category', r.category_name, 'emoji', r.category_emoji, 'imposters', v_names);
    end if;
    return jsonb_build_object('round', r.round, 'role', 'spectator');
  end if;
  v_imp := me.id = any(sec.imposter_ids);
  return jsonb_build_object(
    'round', r.round,
    'role', case when v_imp then 'imposter' else 'crew' end,
    'word', case when v_imp then null else sec.word end,
    'category', case when v_imp and not coalesce((r.settings->>'show_category')::boolean, true) then null else r.category_name end,
    'emoji', r.category_emoji,
    'imposter_count', coalesce(array_length(sec.imposter_ids, 1), 1)
  );
end $$;

create or replace function bra_set_ready(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players;
begin
  me := _bra_me(p_token);
  update bra_players set ready = true where id = me.id;
  perform _bra_bump(me.room_id);
end $$;

-- حساب الدور التالي حسب نظام الأسئلة
create or replace function _bra_advance(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r bra_rooms; v_active uuid[]; v_order uuid[]; v_n int; v_q int; v_max int; v_asker uuid; v_target uuid; v_prev jsonb; m text;
begin
  select * into r from bra_rooms where id = p_room for update;
  v_active := _bra_active(p_room);
  v_order := array(select x from unnest(r.order_ids) x where x = any(v_active));
  v_n := coalesce(array_length(v_order, 1), 0);
  if v_n < 2 then return; end if;
  v_prev := r.turn;
  v_q := coalesce((v_prev->>'n')::int, 0);
  v_max := v_n * coalesce((r.settings->>'rounds_per_player')::int, 1);
  m := r.settings->>'mode';

  if m = 'order' then
    v_asker := v_order[(v_q % v_n) + 1];
    v_target := v_order[((v_q + 1) % v_n) + 1];
  elsif m = 'random' then
    select x into v_asker from unnest(v_order) x
      where x::text is distinct from (v_prev->>'asker') or v_n < 3 order by random() limit 1;
    select x into v_target from unnest(v_order) x
      where x <> v_asker and (x::text is distinct from (v_prev->>'asker') or v_n < 3) order by random() limit 1;
  elsif m = 'chain' then
    if v_prev->>'target' is not null and (v_prev->>'target')::uuid = any(v_order) then
      v_asker := (v_prev->>'target')::uuid;
    else
      select x into v_asker from unnest(v_order) x order by random() limit 1;
    end if;
    v_target := null;
  else -- host
    v_asker := null; v_target := null;
  end if;

  update bra_rooms set turn = jsonb_build_object(
    'n', case when m = 'host' then v_q else v_q + 1 end, 'max', v_max, 'asker', v_asker, 'target', v_target,
    'started_at', extract(epoch from now()) * 1000,
    'history', coalesce(v_prev->'history', '[]'::jsonb) ||
      case when v_prev->>'asker' is not null and v_prev->>'target' is not null
        then jsonb_build_array(jsonb_build_object('a', v_prev->>'asker', 't', v_prev->>'target')) else '[]'::jsonb end
  ) where id = p_room;
end $$;

create or replace function bra_start_questions(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  update bra_rooms set status = 'questions', turn = '{}'::jsonb where id = h.room_id and status in ('reveal', 'questions');
  perform _bra_advance(h.room_id);
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_next_turn(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  if r.status <> 'questions' then raise exception 'BAD_STATE'; end if;
  if not me.is_host and me.id::text is distinct from (r.turn->>'asker')
     and me.id::text is distinct from (r.turn->>'target') then raise exception 'NOT_YOUR_TURN'; end if;
  perform _bra_advance(r.id);
  perform _bra_bump(r.id);
end $$;

-- السائل يختار من يسأل (نظام «اللي ينسأل يسأل»)
create or replace function bra_pick_target(p_token uuid, p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id for update;
  if r.status <> 'questions' then raise exception 'BAD_STATE'; end if;
  if not (me.is_host or me.id::text = (r.turn->>'asker')) then raise exception 'NOT_YOUR_TURN'; end if;
  if p_target::text = (r.turn->>'asker') or not (p_target = any(_bra_active(r.id))) then raise exception 'BAD_TARGET'; end if;
  update bra_rooms set turn = turn || jsonb_build_object('target', p_target, 'started_at', extract(epoch from now()) * 1000) where id = r.id;
  perform _bra_bump(r.id);
end $$;

-- المقدم يحدد السائل والمسؤول
create or replace function bra_set_turn(p_token uuid, p_asker uuid, p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players; r bra_rooms; v_active uuid[];
begin
  h := _bra_host(p_token);
  select * into r from bra_rooms where id = h.room_id for update;
  if r.status <> 'questions' then raise exception 'BAD_STATE'; end if;
  v_active := _bra_active(r.id);
  if not (p_asker = any(v_active)) or not (p_target = any(v_active)) or p_asker = p_target then raise exception 'BAD_TARGET'; end if;
  update bra_rooms set turn = jsonb_build_object(
    'n', coalesce((turn->>'n')::int, 0) + 1, 'max', turn->'max', 'asker', p_asker, 'target', p_target,
    'started_at', extract(epoch from now()) * 1000,
    'history', coalesce(turn->'history', '[]'::jsonb) ||
      case when turn->>'asker' is not null and turn->>'target' is not null
        then jsonb_build_array(jsonb_build_object('a', turn->>'asker', 't', turn->>'target')) else '[]'::jsonb end
  ) where id = r.id;
  perform _bra_bump(r.id);
end $$;

-- ===================== التصويت والنتيجة =====================

create or replace function bra_start_voting(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  delete from bra_votes v using bra_rooms r where r.id = h.room_id and v.room_id = r.id and v.round = r.round;
  update bra_players set has_voted = false where room_id = h.room_id;
  update bra_rooms set status = 'voting', results = null where id = h.room_id and status in ('reveal', 'questions', 'tie', 'voting');
  perform _bra_bump(h.room_id);
end $$;

create or replace function _bra_finalize(p_room uuid, p_outcome text, p_guess text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r bra_rooms; sec bra_room_secrets; v_points jsonb := '{}'::jsonb; rec record; v_imp uuid;
begin
  select * into r from bra_rooms where id = p_room for update;
  select * into sec from bra_room_secrets where room_id = p_room;

  if p_outcome = 'imposter_wins' then
    foreach v_imp in array sec.imposter_ids loop
      v_points := v_points || jsonb_build_object(v_imp::text, 2);
    end loop;
  elsif p_outcome = 'imposter_guessed' then
    v_points := jsonb_build_object(r.results->>'accused', 1);
  else -- crew_wins
    for rec in select voter_id from bra_votes where room_id = p_room and round = r.round and target_id = any(sec.imposter_ids) loop
      v_points := v_points || jsonb_build_object(rec.voter_id::text, 1);
    end loop;
  end if;

  update bra_players p set score = score + (v_points->>(p.id::text))::int
    where p.room_id = p_room and v_points ? p.id::text;

  update bra_rooms set status = 'results', results = coalesce(results, '{}'::jsonb) || jsonb_build_object(
    'outcome', p_outcome, 'word', sec.word, 'imposters', to_jsonb(sec.imposter_ids),
    'guess', p_guess, 'points', v_points, 'category', r.category_name, 'emoji', r.category_emoji
  ) where id = p_room;
end $$;

create or replace function _bra_reveal(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r bra_rooms; sec bra_room_secrets; v_tally jsonb; v_votes jsonb; v_max int; v_top uuid[];
begin
  select * into r from bra_rooms where id = p_room for update;
  if r.status <> 'voting' then return; end if;
  select * into sec from bra_room_secrets where room_id = p_room;

  select coalesce(jsonb_object_agg(target_id, c), '{}'::jsonb), coalesce(max(c), 0) into v_tally, v_max
    from (select target_id, count(*)::int c from bra_votes where room_id = p_room and round = r.round group by target_id) t;
  select coalesce(jsonb_agg(jsonb_build_object('v', voter_id, 't', target_id)), '[]') into v_votes
    from bra_votes where room_id = p_room and round = r.round;
  select coalesce(array_agg(target_id), '{}') into v_top from
    (select target_id, count(*) c from bra_votes where room_id = p_room and round = r.round group by target_id) t where c = v_max;

  if v_max = 0 or array_length(v_top, 1) > 1 then
    update bra_rooms set status = 'tie', results = jsonb_build_object('tally', v_tally, 'votes', v_votes, 'tied', to_jsonb(v_top)) where id = p_room;
    return;
  end if;

  update bra_rooms set results = jsonb_build_object('tally', v_tally, 'votes', v_votes, 'accused', v_top[1],
    'caught', v_top[1] = any(sec.imposter_ids)) where id = p_room;

  if v_top[1] = any(sec.imposter_ids) then
    if coalesce((r.settings->>'guess_enabled')::boolean, true) then
      update bra_rooms set status = 'guess' where id = p_room;
    else
      perform _bra_finalize(p_room, 'crew_wins');
    end if;
  else
    perform _bra_finalize(p_room, 'imposter_wins');
  end if;
end $$;

create or replace function bra_vote(p_token uuid, p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms; v_active uuid[]; v_left int;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  if r.status <> 'voting' then raise exception 'BAD_STATE'; end if;
  v_active := _bra_active(r.id);
  if not (me.id = any(v_active)) then raise exception 'NOT_PLAYING'; end if;
  if p_target = me.id or not (p_target = any(v_active)) then raise exception 'BAD_TARGET'; end if;
  insert into bra_votes (room_id, round, voter_id, target_id) values (r.id, r.round, me.id, p_target)
    on conflict (room_id, round, voter_id) do update set target_id = excluded.target_id, created_at = now();
  update bra_players set has_voted = true where id = me.id;
  select count(*) into v_left from bra_players where room_id = r.id and in_round and not has_voted;
  if v_left = 0 then perform _bra_reveal(r.id); end if;
  perform _bra_bump(r.id);
end $$;

create or replace function bra_reveal(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  perform _bra_reveal(h.room_id);
  perform _bra_bump(h.room_id);
end $$;

-- عند التعادل: المقدم يختار إعادة التصويت أو إعلان فوز البرا
create or replace function bra_tie_imposter_wins(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  if (select status from bra_rooms where id = h.room_id) <> 'tie' then raise exception 'BAD_STATE'; end if;
  perform _bra_finalize(h.room_id, 'imposter_wins');
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_guess_options(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms; sec bra_room_secrets; v_opts text[]; v_custom text[];
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  if r.status <> 'guess' then raise exception 'BAD_STATE'; end if;
  select * into sec from bra_room_secrets where room_id = r.id for update;
  if sec.guess_options is not null then return to_jsonb(sec.guess_options); end if;
  if r.category_id = 'custom' then
    select coalesce(array_agg(btrim(value)), '{}') into v_custom from jsonb_array_elements_text(coalesce(r.settings->'custom_words', '[]')) where btrim(value) <> '';
    select array_agg(w) into v_opts from (select w from unnest(v_custom) w where w <> sec.word order by random() limit 7) t;
  else
    select array_agg(word) into v_opts from (select word from bra_words where category_id = r.category_id and word <> sec.word order by random() limit 7) t;
  end if;
  v_opts := array(select x from unnest(coalesce(v_opts, '{}') || sec.word) x order by random());
  update bra_room_secrets set guess_options = v_opts where room_id = r.id;
  return to_jsonb(v_opts);
end $$;

create or replace function bra_guess(p_token uuid, p_guess text)
returns void language plpgsql security definer set search_path = public as $$
declare me bra_players; r bra_rooms; sec bra_room_secrets;
begin
  me := _bra_me(p_token);
  select * into r from bra_rooms where id = me.room_id;
  if r.status <> 'guess' then raise exception 'BAD_STATE'; end if;
  if not (me.is_host or me.id::text = (r.results->>'accused')) then raise exception 'NOT_ACCUSED'; end if;
  select * into sec from bra_room_secrets where room_id = r.id;
  if btrim(p_guess) = sec.word then
    perform _bra_finalize(r.id, 'imposter_guessed', p_guess);
  else
    perform _bra_finalize(r.id, 'crew_wins', p_guess);
  end if;
  perform _bra_bump(r.id);
end $$;

create or replace function bra_back_to_lobby(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  update bra_rooms set status = 'lobby', turn = '{}'::jsonb where id = h.room_id;
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_reset_scores(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h bra_players;
begin
  h := _bra_host(p_token);
  update bra_players set score = 0 where room_id = h.room_id;
  perform _bra_bump(h.room_id);
end $$;

create or replace function bra_ping(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
begin perform _bra_me(p_token); end $$;

-- الصلاحيات: الدوال الداخلية مغلقة، والعامة متاحة
revoke execute on function _bra_bump(uuid), _bra_me(uuid), _bra_host(uuid), _bra_active(uuid),
  _bra_advance(uuid), _bra_finalize(uuid, text, text), _bra_reveal(uuid) from public, anon, authenticated;

grant execute on function bra_create_room(text, text), bra_join_room(text, text, text), bra_resume(uuid), bra_leave(uuid),
  bra_kick(uuid, uuid), bra_make_host(uuid, uuid), bra_update_settings(uuid, jsonb), bra_start_round(uuid),
  bra_get_card(uuid), bra_set_ready(uuid), bra_start_questions(uuid), bra_next_turn(uuid), bra_pick_target(uuid, uuid),
  bra_set_turn(uuid, uuid, uuid), bra_start_voting(uuid), bra_vote(uuid, uuid), bra_reveal(uuid),
  bra_tie_imposter_wins(uuid), bra_guess_options(uuid), bra_guess(uuid, text), bra_back_to_lobby(uuid),
  bra_reset_scores(uuid), bra_ping(uuid) to anon, authenticated;
