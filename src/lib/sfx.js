// مؤثرات صوتية خفيفة ولطيفة عبر WebAudio (بدون ملفات)
let ctx = null
let enabled = (() => { try { return localStorage.getItem('bra.sfx') !== '0' } catch { return true } })()

export const sfxEnabled = () => enabled
export function setSfx(on) {
  enabled = on
  try { localStorage.setItem('bra.sfx', on ? '1' : '0') } catch { /* ignore */ }
}

function tone(freq, dur = 0.12, type = 'sine', vol = 0.07, delay = 0) {
  if (!enabled) return
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + dur + 0.02)
  } catch { /* ignore */ }
}

export const sfx = {
  tap: () => tone(620, 0.07, 'triangle', 0.05),
  pop: () => { tone(520, 0.08, 'sine', 0.06); tone(780, 0.1, 'sine', 0.05, 0.06) },
  join: () => { tone(660, 0.1); tone(880, 0.14, 'sine', 0.06, 0.08) },
  flip: () => { tone(300, 0.08, 'triangle'); tone(450, 0.1, 'triangle', 0.06, 0.07) },
  turn: () => { tone(740, 0.09); tone(988, 0.12, 'sine', 0.06, 0.09) },
  vote: () => tone(440, 0.1, 'triangle', 0.06),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, i * 0.1)),
  lose: () => [440, 392, 330].forEach((f, i) => tone(f, 0.22, 'sine', 0.06, i * 0.13)),
  drum: () => { for (let i = 0; i < 8; i++) tone(120 + i * 8, 0.06, 'square', 0.025, i * 0.09) },
}

export function buzz(ms = 18) {
  try { navigator.vibrate?.(ms) } catch { /* ignore */ }
}
