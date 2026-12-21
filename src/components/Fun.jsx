import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'

export const spring = { type: 'spring', stiffness: 320, damping: 26 }
export const softSpring = { type: 'spring', stiffness: 180, damping: 22 }

// تمرير ناعم بين الشاشات
export function Page({ children, k }) {
  return (
    <motion.div
      key={k}
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.985, transition: { duration: 0.18 } }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="stack"
    >
      {children}
    </motion.div>
  )
}

// ظهور متتابع للعناصر
export const listV = { show: { transition: { staggerChildren: 0.05 } } }
export const itemV = {
  hidden: { opacity: 0, y: 10, scale: 0.92 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 24 } },
}

// خلفية بفقاعات تتحرك ببطء شديد (مريحة للعين)
export function Background() {
  const reduce = useReducedMotion()
  const blobs = [
    { c: '#FFD9A0', s: 340, x: '-12%', y: '-8%' },
    { c: '#E3DAFF', s: 300, x: '62%', y: '8%' },
    { c: '#FFD3E2', s: 260, x: '70%', y: '70%' },
    { c: '#CFF0E0', s: 280, x: '-10%', y: '62%' },
  ]
  return (
    <div className="bg-scene" aria-hidden>
      {!reduce && ['❓', '🕵️', '🃏', '💬', '🎯', '🤫', '❔', '👀'].map((g, i) => (
        <motion.span
          key={'g' + i}
          className="glyph"
          style={{ left: (8 + i * 11.5) + '%', fontSize: 22 + (i % 3) * 8 }}
          initial={{ y: '110vh', rotate: 0 }}
          animate={{ y: '-15vh', rotate: i % 2 ? 40 : -40 }}
          transition={{ duration: 28 + i * 4, repeat: Infinity, delay: i * 3.2, ease: 'linear' }}
        >{g}</motion.span>
      ))}
      {blobs.map((b, i) => (
        <motion.div
          key={i}
          className="blob"
          style={{ background: b.c, width: b.s, height: b.s, left: b.x, top: b.y }}
          animate={reduce ? {} : { x: [0, 30, -20, 0], y: [0, -25, 20, 0], scale: [1, 1.06, 0.97, 1] }}
          transition={{ duration: 26 + i * 5, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}
    </div>
  )
}

// «برّاوي» — الشخصية الكرتونية للموقع: ترمش وعيونها تلاحق الإصبع
export function Mascot({ size = 150, mood = 'happy', color = '#7C5CFF' }) {
  const ref = useRef(null)
  const [eye, setEye] = useState({ x: 0, y: 0 })
  const [blink, setBlink] = useState(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    const move = (e) => {
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const p = e.touches ? e.touches[0] : e
      const dx = p.clientX - (r.left + r.width / 2)
      const dy = p.clientY - (r.top + r.height / 2)
      const d = Math.hypot(dx, dy) || 1
      const k = Math.min(1, d / 260)
      setEye({ x: (dx / d) * 4.2 * k, y: (dy / d) * 3.6 * k })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('touchstart', move, { passive: true })
    let t
    const loop = () => {
      t = setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 150); loop() }, 2600 + Math.random() * 2600)
    }
    loop()
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('touchstart', move); clearTimeout(t) }
  }, [])

  const mouth = {
    happy: 'M44 74 Q60 88 76 74',
    shock: 'M54 78 Q60 70 66 78 Q60 86 54 78',
    sly: 'M46 78 Q62 84 76 72',
    sad: 'M46 82 Q60 72 74 82',
  }[mood]

  return (
    <motion.svg
      ref={ref}
      viewBox="0 0 120 120"
      width={size}
      height={size}
      animate={reduce ? {} : { y: [0, -6, 0], rotate: [0, -1.5, 0, 1.5, 0] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      style={{ overflow: 'visible', display: 'block', margin: '0 auto' }}
      aria-hidden
    >
      <ellipse cx="60" cy="112" rx="30" ry="5" fill="rgba(43,37,64,.12)" />
      {/* الجسم */}
      <path d="M18 76 C18 42 36 16 60 16 C84 16 102 42 102 76 C102 98 84 106 60 106 C36 106 18 98 18 76 Z" fill={color} stroke="#2B2540" strokeWidth="4" />
      <path d="M30 50 C34 36 44 28 54 26" stroke="rgba(255,255,255,.45)" strokeWidth="5" strokeLinecap="round" fill="none" />
      {/* الخدود */}
      <ellipse cx="34" cy="74" rx="7" ry="4.5" fill="#FF9BBE" opacity=".75" />
      <ellipse cx="86" cy="74" rx="7" ry="4.5" fill="#FF9BBE" opacity=".75" />
      {/* العيون */}
      {[44, 76].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="56" rx="11" ry={blink ? 1.5 : 13} fill="#fff" stroke="#2B2540" strokeWidth="3.2" style={{ transition: 'ry .08s' }} />
          {!blink && (
            <>
              <circle cx={cx + eye.x} cy={58 + eye.y} r="5.6" fill="#2B2540" style={{ transition: 'cx .18s ease-out, cy .18s ease-out' }} />
              <circle cx={cx + eye.x + 2} cy={55 + eye.y} r="1.8" fill="#fff" style={{ transition: 'cx .18s ease-out, cy .18s ease-out' }} />
            </>
          )}
        </g>
      ))}
      {/* الفم */}
      <path d={mouth} stroke="#2B2540" strokeWidth="3.6" fill={mood === 'shock' ? '#2B2540' : 'none'} strokeLinecap="round" strokeLinejoin="round" />
      {/* علامة استفهام */}
      <motion.text
        x="94" y="22" fontSize="26" fontWeight="900" fill="#FFB547" stroke="#2B2540" strokeWidth="1.6"
        animate={reduce ? {} : { rotate: [0, 12, 0], y: [22, 18, 22] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ fontFamily: 'sans-serif', transformOrigin: '100px 14px' }}
      >?</motion.text>
    </motion.svg>
  )
}

export function Toggle({ on, onChange, disabled }) {
  return (
    <button type="button" className={'toggle' + (on ? ' on' : '')} onClick={() => !disabled && onChange(!on)} disabled={disabled} aria-pressed={on}>
      <i />
    </button>
  )
}

export function Stepper({ value, min, max, onChange, disabled }) {
  return (
    <div className="stepper">
      <button type="button" disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>−</button>
      <motion.b key={value} initial={{ scale: 1.4 }} animate={{ scale: 1 }} transition={spring}>{value}</motion.b>
      <button type="button" disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}

export function Sheet({ open, onClose, children }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="sheet"
            initial={{ y: 60, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={softSpring}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export function Toast({ msg }) {
  return (
    <div className="toast-wrap">
      <AnimatePresence>
        {msg && (
          <motion.div key={msg.id} className="toast" initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={spring}>
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Waiting({ text }) {
  return (
    <div className="center soft-text" style={{ fontWeight: 700 }}>
      <div className="waiting"><i /><i /><i /></div>
      {text && <p className="mt8">{text}</p>}
    </div>
  )
}

export function Avatar({ p, size = '', children }) {
  return (
    <div className={'avatar ' + size} style={{ background: tint(p?.avatar) }}>
      {p?.avatar || '🙂'}
      {children}
    </div>
  )
}

const TINTS = ['#FFEACB', '#E9E3FF', '#FFE1EC', '#DDF6EA', '#DDEEFF', '#FFF3C6']
export function tint(s = '') {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}

// عدّاد يتحرك من رقم لرقم
export function CountUp({ to, from = 0, delay = 0.4, duration = 0.9 }) {
  const [v, setV] = useState(from)
  useEffect(() => {
    let raf, start
    const t0 = setTimeout(() => {
      const step = (ts) => {
        start = start || ts
        const k = Math.min(1, (ts - start) / (duration * 1000))
        const e = 1 - Math.pow(1 - k, 3)
        setV(Math.round(from + (to - from) * e))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }, delay * 1000)
    return () => { clearTimeout(t0); cancelAnimationFrame(raf) }
  }, [to, from]) // eslint-disable-line
  return <>{v}</>
}
