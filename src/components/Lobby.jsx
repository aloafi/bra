import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import QRCode from 'qrcode'
import confetti from 'canvas-confetti'
import { api, errText } from '../lib/api'
import { sfx } from '../lib/sfx'
import { Avatar, Stepper, Toggle, itemV, listV, spring, Mascot, Sheet } from './Fun'
import { GameTable } from './Table'
import { MODES } from './Rules'
import cats from '../categories.json'

export function joinUrl(code) {
  return `${location.origin}/?code=${code}`
}

export function ShareBox({ code, toast }) {
  const [qr, setQr] = useState('')
  useEffect(() => {
    QRCode.toDataURL(joinUrl(code), { margin: 1, width: 360, color: { dark: '#2B2540', light: '#FFFFFF' }, errorCorrectionLevel: 'M' }).then(setQr)
  }, [code])
  const share = async () => {
    const url = joinUrl(code)
    try {
      if (navigator.share) await navigator.share({ title: 'مين برا السالفة؟', text: `تعال العب معنا! كود الجلسة: ${code}`, url })
      else { await navigator.clipboard.writeText(url); toast('تم نسخ الرابط 📋') }
    } catch { /* أُلغي */ }
  }
  return (
    <div className="card center">
      <p className="soft-text" style={{ fontWeight: 700 }}>كود الجلسة</p>
      <motion.div className="big-code mt8" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}>{code}</motion.div>
      <motion.div className="qr-box mt16" initial={{ rotate: -6, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ ...spring, delay: 0.1 }}>
        {qr ? <img src={qr} alt={'باركود الجلسة ' + code} /> : <div style={{ aspectRatio: 1 }} />}
      </motion.div>
      <p className="hint mt12">امسحوا الباركود بكاميرا الجوال أو اكتبوا الكود في الموقع</p>
      <button className="btn sm soft mt12" onClick={share}>🔗 شارك رابط الدخول</button>
    </div>
  )
}

export function PlayerGrid({ players, me, isHost, onKick, onMakeHost, showReady }) {
  const [menu, setMenu] = useState(null)
  return (
    <motion.div className="players" variants={listV} initial="hidden" animate="show">
      <AnimatePresence>
        {players.map((p) => (
          <motion.div
            layout key={p.id} variants={itemV} initial="hidden" animate="show" exit={{ opacity: 0, scale: 0.7 }}
            className={'player' + (p.id === me.id ? ' me' : '') + (!p.plays ? ' dim' : '')}
            onClick={() => isHost && p.id !== me.id && setMenu(menu === p.id ? null : p.id)}
            style={{ cursor: isHost && p.id !== me.id ? 'pointer' : 'default' }}
          >
            <Avatar p={p} />
            <div className="name">{p.name}</div>
            {p.is_host && <span className={'tag' + (!p.plays ? ' mod' : '')}>{p.plays ? '👑 المقدّم' : '🎙️ يدير فقط'}</span>}
            {showReady && p.ready && <span className="check">✓</span>}
            <AnimatePresence>
              {menu === p.id && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="stack" style={{ gap: 6, width: '100%', padding: '0 6px' }}>
                  <button className="btn sm red" onClick={(e) => { e.stopPropagation(); onKick(p); setMenu(null) }}>إخراج</button>
                  <button className="btn sm soft" onClick={(e) => { e.stopPropagation(); onMakeHost(p); setMenu(null) }}>اجعله المقدّم</button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

export default function Lobby({ room, players, me, token, toast }) {
  const isHost = me.is_host
  const s = room.settings || {}
  const [local, setLocal] = useState(s)
  const [words, setWords] = useState((s.custom_words || []).join('، '))
  const [busy, setBusy] = useState(false)
  const [showCats, setShowCats] = useState(false)
  const [manage, setManage] = useState(null)
  const debounce = useRef(null)
  const prevCount = useRef(players.length)
  useEffect(() => {
    if (players.length > prevCount.current) {
      sfx.join()
      confetti({ particleCount: 40, spread: 70, startVelocity: 28, origin: { y: 0.55 }, scalar: 0.8, ticks: 110, colors: ['#7C5CFF', '#FFB547', '#FF7AA8', '#3CC48C'], disableForReducedMotion: true })
    }
    prevCount.current = players.length
  }, [players.length])

  useEffect(() => { setLocal(room.settings || {}) }, [room.settings])

  const update = async (patch) => {
    setLocal((l) => ({ ...l, ...patch }))
    sfx.tap()
    try { await api.settings(token, patch) } catch (e) { toast(errText(e)) }
  }
  const onWords = (v) => {
    setWords(v)
    clearTimeout(debounce.current)
    debounce.current = setTimeout(() => {
      const list = [...new Set(v.split(/[,،\n]+/).map((w) => w.trim()).filter(Boolean))]
      api.settings(token, { custom_words: list }).catch((e) => toast(errText(e)))
    }, 600)
  }

  const selected = local.categories || []
  const toggleCat = (id) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    update({ categories: next })
  }
  const kick = (p) => api.kick(token, p.id).then(() => toast(`تم إخراج ${p.name}`)).catch((e) => toast(errText(e)))
  const makeHost = (p) => api.makeHost(token, p.id).then(() => toast(`${p.name} صار المقدّم`)).catch((e) => toast(errText(e)))

  const playing = players.filter((p) => p.plays).length
  const customCount = words.split(/[,،\n]+/).map((w) => w.trim()).filter(Boolean).length

  const start = async () => {
    setBusy(true)
    try { await api.startRound(token); sfx.flip() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  const modeObj = MODES.find((m) => m.id === local.mode) || MODES[0]
  const catLabel = selected.length === 0 ? 'كل الفئات 🌈' : `${selected.length} فئة مختارة`

  const tableCenter = (
    <>
      <motion.b key={playing} initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }} style={{ fontSize: 40, lineHeight: 1 }}>{playing}</motion.b>
      <small>{playing < 3 ? `بانتظار ${3 - playing} على الأقل 👀` : 'لاعبين جاهزين 🎉'}</small>
    </>
  )

  return (
    <>
      {isHost ? <ShareBox code={room.code} toast={toast} /> : (
        <motion.div className="status-hero mine" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Avatar p={me} />
          <div style={{ flex: 1 }}><b>أهلاً {me.name}! 👋</b><span>أنت داخل الجلسة — انتظر المقدّم يبدأ</span></div>
        </motion.div>
      )}

      <div className="card" style={{ paddingBottom: 8 }}>
        <div className="card-title">🪑 الطاولة <small>{isHost ? 'اضغط على لاعب لإدارته' : `${players.length} في الجلسة`}</small></div>
        <GameTable
          players={players}
          me={me}
          center={tableCenter}
          dimIds={players.filter((p) => !p.plays).map((p) => p.id)}
          selectable={isHost ? (p) => p.id !== me.id : null}
          onSelect={(id) => setManage(players.find((p) => p.id === id))}
          marks={Object.fromEntries(players.filter((p) => p.is_host).map((p) => [p.id, '👑']))}
        />
      </div>

      <Sheet open={!!manage} onClose={() => setManage(null)}>
        {manage && (
          <div className="stack center">
            <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar p={manage} size="lg" /></div>
            <h3 style={{ margin: 0 }}>{manage.name}</h3>
            <button className="btn soft block" onClick={() => { makeHost(manage); setManage(null) }}>👑 اجعله المقدّم</button>
            <button className="btn red block" onClick={() => { kick(manage); setManage(null) }}>🚪 إخراج من الجلسة</button>
            <button className="btn soft block" onClick={() => setManage(null)}>إلغاء</button>
          </div>
        )}
      </Sheet>

      {isHost ? (
        <>
          <div className="card">
            <div className="card-title">🎙️ نظام الأسئلة</div>
            <div className="modes">
              {MODES.map((m) => (
                <motion.button whileTap={{ scale: 0.96 }} key={m.id} className={'mode' + (local.mode === m.id ? ' on' : '')} onClick={() => update({ mode: m.id })}>
                  <div className="e">{m.e}</div><b>{m.name}</b><span>{m.desc}</span>
                </motion.button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title">🗂️ الفئات <small>{catLabel}</small></div>
            <div className="btn-row">
              <button className={'btn sm ' + (selected.length === 0 ? 'primary' : 'soft')} onClick={() => update({ categories: [] })}>🌈 كل الفئات</button>
              <button className="btn sm soft" onClick={() => setShowCats((v) => !v)}>{showCats ? 'إخفاء' : 'اختيار فئات'} ✏️</button>
            </div>
            <AnimatePresence initial={false}>
              {showCats && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} style={{ overflow: 'hidden' }}>
                  <div className="cats mt12">
                    {cats.map((c) => (
                      <button key={c.id} className={'cat' + (selected.includes(c.id) ? ' on' : '')} style={{ '--c': c.color }} onClick={() => toggleCat(c.id)}>
                        <span className="e">{c.emoji}</span><span>{c.name}</span>
                      </button>
                    ))}
                    <button className={'cat' + (selected.includes('custom') ? ' on' : '')} style={{ '--c': '#2B2540' }} onClick={() => toggleCat('custom')}>
                      <span className="e">✍️</span><span>فئة خاصة بكم</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {selected.includes('custom') && (
              <div className="mt12 stack">
                <input className="input" value={local.custom_name || ''} maxLength={30} onChange={(e) => setLocal((l) => ({ ...l, custom_name: e.target.value }))} onBlur={(e) => update({ custom_name: e.target.value })} placeholder="اسم الفئة (مثلاً: أسماء العائلة)" />
                <textarea className="input" value={words} onChange={(e) => onWords(e.target.value)} placeholder="اكتب الكلمات وافصل بينها بفاصلة أو سطر جديد…" />
                <p className="hint">{customCount} كلمة {customCount < 2 && '— تحتاج كلمتين على الأقل'}</p>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">⚙️ الإعدادات</div>
            <div className="row">
              <div className="t"><b>عدد اللي برا السالفة</b><span>يتعدّل تلقائياً حسب عدد اللاعبين</span></div>
              <Stepper value={local.imposters || 1} min={1} max={3} onChange={(v) => update({ imposters: v })} />
            </div>
            <div className="row">
              <div className="t"><b>المقدّم يلعب معهم</b><span>إذا طفيته: تدير الجلسة وتشوف الكلمة واللي برا</span></div>
              <Toggle on={local.host_plays !== false} onChange={(v) => update({ host_plays: v })} />
            </div>
            <div className="row">
              <div className="t"><b>اللي برا يعرف الفئة</b><span>يسهّل عليه يجاري</span></div>
              <Toggle on={local.show_category !== false} onChange={(v) => update({ show_category: v })} />
            </div>
            <div className="row">
              <div className="t"><b>فرصة التخمين الأخيرة</b><span>إذا انكشف يخمّن الكلمة من ٨ خيارات</span></div>
              <Toggle on={local.guess_enabled !== false} onChange={(v) => update({ guess_enabled: v })} />
            </div>
            <div className="row">
              <div className="t"><b>لفّات الأسئلة</b><span>كم مرة يجي الدور على كل لاعب</span></div>
              <Stepper value={local.rounds_per_player || 1} min={1} max={5} onChange={(v) => update({ rounds_per_player: v })} />
            </div>
            <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="t"><b>⏱️ مؤقت لكل سؤال</b></div>
              <div className="seg">
                {[0, 20, 30, 45, 60].map((t) => (
                  <button key={t} className={(local.turn_seconds || 0) === t ? 'on' : ''} onClick={() => update({ turn_seconds: t })}>{t ? `${t} ث` : 'بدون'}</button>
                ))}
              </div>
            </div>
          </div>

        </>
      ) : (
        <div className="card center stack">
          <Mascot size={90} mood="sly" color="#3CC48C" />
          <p style={{ fontWeight: 800, fontSize: 18 }}>بانتظار المقدّم يبدأ الجولة…</p>
          <div className="waiting"><i /><i /><i /></div>
          <div className="btn-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="pill soft" style={{ flex: 'none' }}>{modeObj.e} {modeObj.name}</span>
            <span className="pill soft" style={{ flex: 'none' }}>🗂️ {catLabel}</span>
            <span className="pill soft" style={{ flex: 'none' }}>🕵️ {local.imposters || 1} برا</span>
          </div>
        </div>
      )}
    </>
  )
}
