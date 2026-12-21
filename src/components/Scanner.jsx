import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import jsQR from 'jsqr'

export function extractCode(text = '') {
  try {
    const u = new URL(text)
    const c = u.searchParams.get('code') || u.pathname.match(/(\d{5})/)?.[1]
    if (c && /^\d{5}$/.test(c)) return c
  } catch { /* not a url */ }
  const m = String(text).match(/\b(\d{5})\b/)
  return m ? m[1] : null
}

// ماسح الباركود بكاميرا الجوال
export default function Scanner({ onCode, onClose }) {
  const video = useRef(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let stream, raf, stopped = false
    const canvas = document.createElement('canvas')
    const c2d = canvas.getContext('2d', { willReadFrequently: true })
    const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null

    const found = (txt) => {
      const code = extractCode(txt)
      if (code && !stopped) { stopped = true; try { navigator.vibrate?.(40) } catch { /* */ } onCode(code) }
    }

    const tick = async () => {
      if (stopped) return
      const v = video.current
      if (v && v.readyState >= 2) {
        try {
          if (detector) {
            const res = await detector.detect(v)
            if (res[0]) found(res[0].rawValue)
          } else {
            const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * 480) || 480
            canvas.width = w; canvas.height = h
            c2d.drawImage(v, 0, 0, w, h)
            const img = c2d.getImageData(0, 0, w, h)
            const q = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' })
            if (q) found(q.data)
          }
        } catch { /* keep trying */ }
      }
      raf = setTimeout(tick, 180)
    }

    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (video.current) {
          video.current.srcObject = stream
          await video.current.play().catch(() => {})
        }
        tick()
      } catch {
        setErr('ما قدرنا نفتح الكاميرا. اسمح للموقع باستخدام الكاميرا من إعدادات المتصفح، أو اكتب الكود يدوياً.')
      }
    })()

    return () => { stopped = true; clearTimeout(raf); stream?.getTracks().forEach((t) => t.stop()) }
  }, [onCode])

  return (
    <div className="stack">
      <h3>📷 امسح باركود الجلسة</h3>
      {err ? (
        <p className="hint">{err}</p>
      ) : (
        <div className="scanner">
          <video ref={video} playsInline muted />
          <div className="frame" />
          <motion.div className="laser" initial={{ top: '20%' }} animate={{ top: ['20%', '78%', '20%'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
      )}
      <p className="hint center">وجّه الكاميرا على الباركود اللي عند المقدّم</p>
      <button className="btn soft block" onClick={onClose}>إلغاء</button>
    </div>
  )
}
