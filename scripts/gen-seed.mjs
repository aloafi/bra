import { categories } from '../data/words.mjs'
import { writeFileSync } from 'node:fs'
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'"
let sql = 'insert into bra_categories (id, name, emoji, color, sort, word_count) values\n'
sql += categories.map((c, i) => `(${q(c.id)},${q(c.name)},${q(c.emoji)},${q(c.color)},${i},${new Set(c.words).size})`).join(',\n')
sql += '\non conflict (id) do update set name=excluded.name, emoji=excluded.emoji, color=excluded.color, sort=excluded.sort, word_count=excluded.word_count;\n'
sql += 'insert into bra_words (category_id, word) select c, unnest(string_to_array(w, \'|\')) from (values\n'
sql += categories.map((c) => `(${q(c.id)},${q([...new Set(c.words)].join('|'))})`).join(',\n')
sql += '\n) v(c, w) on conflict (category_id, word) do nothing;\n'
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), sql)
writeFileSync(new URL('../src/categories.json', import.meta.url), JSON.stringify(categories.map(c => ({ id: c.id, name: c.name, emoji: c.emoji, color: c.color, count: new Set(c.words).size }))))
console.log('ok', sql.length)
