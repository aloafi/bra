import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { sfx, buzz } from '../lib/sfx'

export const PHASES = {
  reveal: { e: '🃏', t: 'وزّعنا البطاقات!', s: 'شوف كلمتك بسرّية 🙈', c: '#7C5CFF' },
  questions: { e: '🎤', t: 'جولة الأسئلة', s: 'اسألوا بذكاء… لا تفضحون الكلمة', c: '#3CC48C' },
  voting: { e: '🗳️', t: 'وقت التصويت!', s: 'مين برا السالفة؟', c: '#FF7AA8' },
  tie: { e: '⚖️', t: 'تعادل!', s: 'الأصوات تساوت', c: '#FFB547' },
  guess: { e: '🫣', t: 'انكشف!', s: 'فرصة أخيرة يخمّن الكلمة', c: '#4CA8FF' },
}

// شاشة انتقال كبيرة بين مراحل اللعب
export default function PhaseSplash({ phase, onDone }) {
  const cfg = phase && PHASES[phase]
  useEffect(() => {
    if (!cfg) return
    sfx.win(); buzz(35)
    const t = setTimeout(onDone, 1500)
    return () => clearTimeout(t)
  }, [phase]) // eslint-disable-line

  return (
    <AnimatePresence>
      {cfg && (
        <motion.div key={phase} className="splash" onClick={onDone} initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
          <motion.div
            className="splash-bg"
            style={{ background: cfg.c }}
            initial={{ clipPath: 'circle(0% at 50% 50%)' }}
            animate={{ clipPath: 'circle(150% at 50% 50%)' }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div className="splash-ring" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1.4, opacity: [0, 1, 0] }} transition={{ duration: 1.2, delay: 0.15 }} />
          <div className="splash-inner">
            <motion.div
              className="splash-emoji"
              initial={{ scale: 0, rotate: -40, y: 40 }}
              animate={{ scale: [0, 1.3, 1], rotate: [-40, 12, 0], y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: 'easeOut' }}
            >{cfg.e}</motion.div>
            <div className="splash-title">
              {cfg.t.split(' ').map((w, i) => (
                <motion.span key={i} initial={{ y: 50, opacity: 0, rotate: 6 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.32 + i * 0.09 }}>{w}</motion.span>
              ))}
            </div>
            <motion.div className="splash-sub" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>{cfg.s}</motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
