import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { tint, spring } from './Fun'
import { sfx, buzz } from '../lib/sfx'

// مواقع اللاعبين حول الطاولة (دائرة/بيضاوي)
function seat(i, n, meIndex) {
  // نخلي «أنت» دائماً تحت في المنتصف
  const k = (i - meIndex + n) % n
  const a = Math.PI / 2 + (2 * Math.PI * k) / n
  return { x: 50 + 37 * Math.cos(a), y: 50 + 37 * Math.sin(a) }
}

// طاولة اللعب: اللاعبين جالسين حولها، وسهم متحرك بين السائل والمسؤول
export function GameTable({ players, me, asker, target, selectable, selected, onSelect, marks = {}, center, dimIds = [], selTag = '🎯', fly = null, arrows = [] }) {
  const n = players.length
  const meIndex = Math.max(0, players.findIndex((p) => p.id === me.id))
  const size = n <= 4 ? 74 : n <= 6 ? 64 : n <= 10 ? 54 : n <= 16 ? 44 : 36
  const pos = Object.fromEntries(players.map((p, i) => [p.id, seat(i, n, meIndex)]))
  const a = asker && pos[asker]
  const t = target && pos[target]

  // منحنى السهم
  const curve = (a, t, bend = 0.75) => {
    const mx = (a.x + t.x) / 2, my = (a.y + t.y) / 2
    const cx = mx + (50 - mx) * bend, cy = my + (50 - my) * bend
    const shrink = (p, q, d) => { const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / L) * d, y: p.y + (dy / L) * d } }
    const s = shrink(a, { x: cx, y: cy }, 12), e = shrink(t, { x: cx, y: cy }, 15)
    return `M ${s.x} ${s.y} Q ${cx} ${cy} ${e.x} ${e.y}`
  }
  const path = a && t ? curve(a, t) : null
  const multi = arrows.filter((x) => pos[x.from] && pos[x.to]).map((x, i) => ({ ...x, d: curve(pos[x.from], pos[x.to], 0.55 + (i % 3) * 0.12) }))

  return (
    <div className="table-wrap">
      <div className="table-felt" />
      <svg className="table-svg" viewBox="0 0 100 100">
        <defs>
          <marker id="arrowhead" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="#7C5CFF" stroke="#2B2540" strokeWidth="1.2" />
          </marker>
          <marker id="arrowpink" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="#FF7AA8" stroke="#2B2540" strokeWidth="1.2" />
          </marker>
          <marker id="arrowgreen" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="#3CC48C" stroke="#2B2540" strokeWidth="1.2" />
          </marker>
        </defs>
        {multi.map((x, i) => (
          <motion.path
            key={x.from + x.to}
            d={x.d}
            fill="none"
            stroke={x.good ? '#2FA673' : '#FF7AA8'}
            strokeWidth="1.1"
            strokeLinecap="round"
            markerEnd={x.good ? 'url(#arrowgreen)' : 'url(#arrowpink)'}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 + i * 0.28, ease: 'easeOut' }}
          />
        ))}
        <defs>
        </defs>
        <AnimatePresence>
          {path && (
            <motion.path
              key={path}
              d={path}
              className="flow"
              fill="none"
              stroke="#7C5CFF"
              strokeWidth="1.3"
              strokeLinecap="round"
              markerEnd="url(#arrowhead)"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: '50% 50%' }}
            />
          )}
        </AnimatePresence>
      </svg>

      <div className="table-center">{center}</div>

      {/* ورقة التصويت تطير من مقعدك للصندوق */}
      <AnimatePresence>
        {fly && pos[me.id] && (
          <motion.div
            key={fly}
            className="fly"
            initial={{ left: pos[me.id].x + '%', top: pos[me.id].y + '%', scale: 0.6, rotate: -20, opacity: 0 }}
            animate={{ left: ['' + pos[me.id].x + '%', '50%'], top: ['' + pos[me.id].y + '%', '44%'], scale: [0.6, 1.4, 0.4], rotate: [-20, 15, 0], opacity: [0, 1, 0] }}
            transition={{ duration: 0.85, ease: 'easeInOut' }}
          >📩</motion.div>
        )}
      </AnimatePresence>

      {players.map((p) => {
        const s = pos[p.id]
        const isA = p.id === asker, isT = p.id === target, isMe = p.id === me.id
        const sel = selected === p.id
        const can = selectable && selectable(p)
        return (
          <div key={p.id} className="seat-pos" style={{ left: s.x + '%', top: s.y + '%', '--sz': size + 'px', zIndex: isA || isT || sel ? 6 : 4 }}>
            <motion.button
              type="button"
              layout
              className={'seat' + (isA ? ' asker' : '') + (isT ? ' target' : '') + (sel ? ' sel' : '') + (can ? ' can' : '') + (dimIds.includes(p.id) ? ' dim' : '') + (isMe ? ' me' : '')}
              initial={{ scale: 0, opacity: 0, y: 20 }}
              animate={{ scale: isA || isT ? 1.12 : sel ? 1.12 : 1, opacity: 1, y: 0 }}
              transition={spring}
              whileHover={can ? { y: -4 } : undefined}
              whileTap={can ? { scale: 0.9 } : undefined}
              onClick={() => { if (can) { onSelect?.(p.id); sfx.tap(); buzz(12) } }}
              disabled={!can}
            >
              <span className="seat-av" style={{ background: tint(p.avatar) }}>
                <motion.span animate={isA || isT ? { rotate: [0, -8, 8, 0] } : { rotate: 0 }} transition={{ duration: 1.2, repeat: isA || isT ? Infinity : 0, repeatDelay: 0.6 }} style={{ display: 'inline-block' }}>{p.avatar}</motion.span>
                {(isA || isT || sel) && <motion.span className="seat-pulse" animate={{ scale: [1, 1.3], opacity: [0.7, 0] }} transition={{ duration: 1.3, repeat: Infinity }} />}
              </span>
              <span className="seat-name">{isMe ? 'أنت' : p.name}</span>
              <AnimatePresence>
                {isA && <motion.span key="a" className="seat-tag a" initial={{ scale: 0, y: 6 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} transition={spring}>🎤 يسأل</motion.span>}
                {isT && <motion.span key="t" className="seat-tag t" initial={{ scale: 0, y: 6 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} transition={spring}>💬 يجاوب</motion.span>}
                {sel && <motion.span key="s" className="seat-tag s" initial={{ scale: 0, y: 6 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} transition={spring}>{selTag}</motion.span>}
              </AnimatePresence>
              {marks[p.id] && <motion.span className="seat-mark" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}>{marks[p.id]}</motion.span>}
            </motion.button>
          </div>
        )
      })}
    </div>
  )
}

// تنبيه كبير لما يجي دورك
export function TurnAlert({ show, title, sub, emoji = '🎤', color = '#7C5CFF', onDone }) {
  useEffect(() => {
    if (!show) return
    sfx.turn(); buzz([60, 40, 60])
    const t = setTimeout(() => onDone?.(), 2000)
    return () => clearTimeout(t)
  }, [show]) // eslint-disable-line
  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div className="turn-alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onDone}>
          <motion.div
            className="turn-card"
            style={{ background: color }}
            initial={{ scale: 0.4, rotate: -8, y: 40 }}
            animate={{ scale: 1, rotate: 0, y: 0 }}
            exit={{ scale: 0.8, opacity: 0, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          >
            <motion.div animate={{ rotate: [0, -12, 12, -6, 0], scale: [1, 1.15, 1] }} transition={{ duration: 0.8, delay: 0.2 }} style={{ fontSize: 64 }}>{emoji}</motion.div>
            <b>{title}</b>
            {sub && <span>{sub}</span>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

// الشريط السفلي للاعب: كلمتي (اضغط مطوّلاً) + تفاعلات
const EMOJIS = ['😂', '🤔', '😱', '👀', '🔥', '👏', '🤫', '😈']
export function PlayerDock({ card, me, onReact, showWord = true, top = null }) {
  const [peek, setPeek] = useState(false)
  const [open, setOpen] = useState(false)
  const last = useRef(0)
  const imp = card?.role === 'imposter'
  const send = (e) => {
    const now = Date.now()
    if (now - last.current < 600) return
    last.current = now
    onReact(e); sfx.pop(); buzz(10)
  }
  const start = (e) => { e.preventDefault(); setPeek(true); sfx.flip(); buzz(15) }
  const end = () => setPeek(false)
  return (
    <div className="dock-wrap">
      <AnimatePresence>
        {open && (
          <motion.div className="emoji-bar" initial={{ y: 20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 14, opacity: 0 }} transition={spring}>
            {EMOJIS.map((e) => <motion.button whileTap={{ scale: 1.4 }} key={e} onClick={() => send(e)}>{e}</motion.button>)}
          </motion.div>
        )}
      </AnimatePresence>
      {top}
      <div className="dock">
        {showWord && card && card.role !== 'spectator' && (
          <button
            className={'peek' + (peek ? ' on' : '') + (imp && peek ? ' imp' : '')}
            onPointerDown={start} onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
            onContextMenu={(e) => e.preventDefault()}
          >
            <AnimatePresence mode="wait" initial={false}>
              {peek ? (
                <motion.span key="w" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.12 }}>
                  {imp ? '🕵️ أنت برا السالفة' : card.role === 'moderator' ? `🎙️ ${card.word}` : `🃏 ${card.word}`}
                </motion.span>
              ) : (
                <motion.span key="h" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.12 }}>
                  👆 اضغط مطوّلاً لكلمتك
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        )}
        <motion.button whileTap={{ scale: 0.9 }} className={'react-btn' + (open ? ' on' : '')} onClick={() => setOpen((o) => !o)} aria-label="تفاعلات">😄</motion.button>
      </div>
    </div>
  )
}

// التفاعلات الطايرة فوق الشاشة
export function ReactionsLayer({ items }) {
  return (
    <div className="reactions" aria-hidden>
      <AnimatePresence>
        {items.map((r) => (
          <motion.div
            key={r.key}
            className="reaction"
            style={{ left: r.x + '%' }}
            initial={{ y: 0, opacity: 0, scale: 0.4 }}
            animate={{ y: -320, opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 0.9], x: [0, 12, -10, 6] }}
            transition={{ duration: 2.4, ease: 'easeOut' }}
          >
            <span className="re">{r.emoji}</span>
            {r.name && <span className="rn">{r.name}</span>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
