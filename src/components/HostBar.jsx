import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { api, errText } from '../lib/api'
import { sfx, buzz } from '../lib/sfx'

// شريط تحكم المقدّم — ثابت تحت الشاشة وفي متناول الإبهام
export default function HostBar({ room, players, token, toast }) {
  const [busy, setBusy] = useState(false)
  const active = players.filter((p) => p.in_round)
  const playing = players.filter((p) => p.plays).length
  const t = room.turn || {}
  const mode = room.settings?.mode
  const map = Object.fromEntries(players.map((p) => [p.id, p]))

  const run = (fn, s = sfx.pop) => async () => {
    if (busy) return
    setBusy(true); s(); buzz(20)
    try { await fn() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  let main = null, side = null
  switch (room.status) {
    case 'lobby':
      main = { label: playing < 3 ? `🎬 تحتاج ${3 - playing} لاعب كمان` : '🎬 ابدأ الجولة', cls: 'green', on: run(() => api.startRound(token), sfx.flip), dis: playing < 3 }
      break
    case 'reveal': {
      const ready = active.filter((p) => p.ready).length
      main = { label: ready >= active.length ? '🎤 الكل جاهز — ابدأ الأسئلة' : `🎤 ابدأ الأسئلة (${ready} من ${active.length} جاهزين)`, cls: 'green', on: run(() => api.startQuestions(token), sfx.turn) }
      break
    }
    case 'questions': {
      const n = t.n || 0, max = t.max || active.length
      const lapDone = n > max
      if (mode !== 'host') {
        const waitingPick = mode === 'chain' && !t.target
        main = {
          label: waitingPick ? `⏳ ${map[t.asker]?.name || ''} يختار مين يسأل…` : mode === 'chain' ? `⏭️ يلا، ${map[t.target]?.name || ''} يسأل الحين` : '⏭️ يلا السؤال اللي بعده',
          cls: lapDone ? 'soft' : 'orange', on: run(() => api.nextTurn(token), sfx.turn), dis: waitingPick,
        }
      }
      side = { label: '🗳️ التصويت', cls: lapDone ? 'pink' : 'soft', on: run(() => api.startVoting(token)), pulse: lapDone }
      if (mode === 'host') { main = side; side = null }
      break
    }
    case 'voting': {
      const voted = active.filter((p) => p.has_voted).length
      main = { label: `🔓 اكشف النتيجة (${voted} من ${active.length})`, cls: voted >= active.length ? 'pink' : 'soft', on: run(() => api.reveal(token), sfx.drum) }
      break
    }
    case 'tie':
      main = { label: '🔁 إعادة التصويت', cls: 'primary', on: run(() => api.startVoting(token)) }
      side = { label: '🕵️ البرا يفوز', cls: 'soft', on: run(() => api.tieImposterWins(token)) }
      break
    case 'results':
      main = { label: '🔄 جولة جديدة', cls: 'green', on: run(() => api.startRound(token), sfx.flip) }
      side = { label: '⚙️', cls: 'soft', on: run(() => api.lobby(token)) }
      break
    default:
      break
  }
  if (!main) return null

  return (
    <motion.div className="host-bar" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}>
      <span className="host-chip">👑 المقدّم</span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.button
          key={room.status + main.label}
          className={'btn ' + main.cls + (main.dis ? '' : ' glow')}
          style={{ flex: 1 }}
          disabled={busy || main.dis}
          onClick={main.on}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0, transition: { duration: 0.12 } }}
          whileTap={{ scale: 0.95 }}
        >{busy ? '…' : main.label}</motion.button>
      </AnimatePresence>
      {side && (
        <motion.button
          className={'btn ' + side.cls + (side.pulse ? ' glow' : '')}
          disabled={busy}
          onClick={side.on}
          whileTap={{ scale: 0.95 }}
          style={{ flex: side.label.length < 3 ? 'none' : '0 0 auto', paddingInline: 14 }}
        >{side.label}</motion.button>
      )}
    </motion.div>
  )
}
