import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://lsvzudrcmjxeerarfevw.supabase.co'
// مفتاح عام (anon) — الصلاحيات كلها محكومة بدوال قاعدة البيانات
const SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxzdnp1ZHJjbWp4ZWVyYXJmZXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyNjAxMjgsImV4cCI6MjEwMzgzNjEyOH0.7DO2jXleTwIfMf6ZEy-SZg4pOVGIuEalTPzIzKL6XZo'

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 20 } },
})

const ERRORS = {
  ROOM_NOT_FOUND: 'ما لقينا جلسة بهذا الكود 🤔',
  NAME_TAKEN: 'الاسم مأخوذ في الجلسة، جرّب اسم ثاني',
  BAD_NAME: 'اكتب اسم (من حرف إلى ٢٠ حرف)',
  ROOM_FULL: 'الجلسة ممتلئة (٣٠ لاعب)',
  NEED_3: 'تحتاجون ٣ لاعبين على الأقل 👥',
  NOT_HOST: 'هذا الخيار للمقدّم فقط',
  NOT_IN_ROOM: 'انتهت مشاركتك في الجلسة',
  NOT_YOUR_TURN: 'مو دورك الحين 😅',
  BAD_TARGET: 'اختيار غير صحيح',
  BAD_STATE: 'المرحلة تغيّرت، لحظة…',
  NO_CATEGORY: 'اختر فئة واحدة على الأقل',
  TOO_MANY_WORDS: 'الكلمات الخاصة كثيرة (الحد ٣٠٠)',
}

export function errText(e) {
  const m = String(e?.message || e || '')
  for (const k of Object.keys(ERRORS)) if (m.includes(k)) return ERRORS[k]
  if (m.includes('Failed to fetch') || m.includes('NetworkError')) return 'تأكد من اتصال الإنترنت 📶'
  return 'صار خطأ، جرّب مرة ثانية'
}

const listeners = new Set()
export function onMutation(fn) { listeners.add(fn); return () => listeners.delete(fn) }
const READS = new Set(['bra_get_card', 'bra_resume', 'bra_guess_options', 'bra_ping', 'bra_create_room', 'bra_join_room'])

export async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw error
  if (!READS.has(fn)) listeners.forEach((l) => { try { l(fn) } catch { /* ignore */ } })
  return data
}

export const api = {
  create: (name, avatar) => rpc('bra_create_room', { p_name: name, p_avatar: avatar }),
  join: (code, name, avatar) => rpc('bra_join_room', { p_code: code, p_name: name, p_avatar: avatar }),
  resume: (t) => rpc('bra_resume', { p_token: t }),
  leave: (t) => rpc('bra_leave', { p_token: t }),
  kick: (t, p) => rpc('bra_kick', { p_token: t, p_player: p }),
  makeHost: (t, p) => rpc('bra_make_host', { p_token: t, p_player: p }),
  settings: (t, s) => rpc('bra_update_settings', { p_token: t, p_settings: s }),
  startRound: (t) => rpc('bra_start_round', { p_token: t }),
  card: (t) => rpc('bra_get_card', { p_token: t }),
  ready: (t) => rpc('bra_set_ready', { p_token: t }),
  startQuestions: (t) => rpc('bra_start_questions', { p_token: t }),
  nextTurn: (t) => rpc('bra_next_turn', { p_token: t }),
  pickTarget: (t, p) => rpc('bra_pick_target', { p_token: t, p_target: p }),
  setTurn: (t, a, b) => rpc('bra_set_turn', { p_token: t, p_asker: a, p_target: b }),
  startVoting: (t) => rpc('bra_start_voting', { p_token: t }),
  vote: (t, p) => rpc('bra_vote', { p_token: t, p_target: p }),
  reveal: (t) => rpc('bra_reveal', { p_token: t }),
  tieImposterWins: (t) => rpc('bra_tie_imposter_wins', { p_token: t }),
  guessOptions: (t) => rpc('bra_guess_options', { p_token: t }),
  guess: (t, g) => rpc('bra_guess', { p_token: t, p_guess: g }),
  lobby: (t) => rpc('bra_back_to_lobby', { p_token: t }),
  resetScores: (t) => rpc('bra_reset_scores', { p_token: t }),
  ping: (t) => rpc('bra_ping', { p_token: t }),
}

// ===== الجلسة المحفوظة على الجهاز =====
const KEY = 'bra.session.v1'
export function loadSession() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}
export function saveSession(s) {
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY) } catch { /* تخزين غير متاح */ }
}
const PKEY = 'bra.profile.v1'
export function loadProfile() {
  try { return JSON.parse(localStorage.getItem(PKEY) || 'null') || {} } catch { return {} }
}
export function saveProfile(p) {
  try { localStorage.setItem(PKEY, JSON.stringify(p)) } catch { /* ignore */ }
}
