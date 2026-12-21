import { lazy, Suspense, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { api, errText, loadProfile, saveProfile } from '../lib/api'
import { sfx, buzz } from '../lib/sfx'
import { Mascot, Page, Sheet, spring } from './Fun'
const Scanner = lazy(() => import('./Scanner'))
import Rules from './Rules'
import cats from '../categories.json'

export const AVATARS = ['🦊', '🐼', '🐸', '🐯', '🐵', '🐨', '🦁', '🐰', '🐻', '🐷', '🐙', '🦄', '🐧', '🐢', '🦉', '🐳', '🐞', '🦖', '👻', '🤖', '👽', '🐱', '🐶', '🦩']

export default function Home({ onEnter, initialCode, toast }) {
  const prof = loadProfile()
  const [step, setStep] = useState(initialCode ? 'join' : 'start')
  const [name, setName] = useState(prof.name || '')
  const [avatar, setAvatar] = useState(prof.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)])
  const [code, setCode] = useState(initialCode || '')
  const [busy, setBusy] = useState(false)
  const [scan, setScan] = useState(false)
  const [rules, setRules] = useState(false)
  const words = cats.reduce((a, c) => a + c.count, 0)

  const go = async (kind) => {
    if (!name.trim()) return toast('اكتب اسمك أول ✍️')
    if (kind === 'join' && !/^\d{5}$/.test(code)) return toast('الكود ٥ أرقام')
    setBusy(true)
    saveProfile({ name: name.trim(), avatar })
    try {
      const res = kind === 'create' ? await api.create(name.trim(), avatar) : await api.join(code, name.trim(), avatar)
      sfx.join(); buzz(30)
      onEnter(res)
    } catch (e) {
      toast(errText(e))
    } finally { setBusy(false) }
  }

  const nameBox = (
    <div className="card stack">
      <div>
        <label className="label">اسمك</label>
        <input className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="اكتب اسمك هنا" autoComplete="nickname" />
      </div>
      <div>
        <label className="label">اختر شخصيتك</label>
        <div className="avatar-pick">
          {AVATARS.map((a) => (
            <motion.button whileTap={{ scale: 0.88 }} key={a} type="button" className={a === avatar ? 'on' : ''} onClick={() => { setAvatar(a); sfx.tap() }}>{a}</motion.button>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <>
      <AnimatePresence mode="wait">
        {step === 'start' && (
          <Page k="start">
            <div style={{ height: 8 }} />
            <Mascot size={170} />
            <div className="logo">
              <h1>مين <span>برا</span> السالفة؟</h1>
              <p>كلكم تعرفون الكلمة… إلا واحد! اكشفوه قبل يكشفكم 🕵️</p>
            </div>
            <div className="btn-row mt8" style={{ justifyContent: 'center' }}>
              <span className="pill white" style={{ flex: 'none' }}>🗂️ {cats.length} فئة</span>
              <span className="pill white" style={{ flex: 'none' }}>💬 +{Math.floor(words / 100) * 100} كلمة</span>
            </div>
            <motion.button whileHover={{ y: -2 }} className="btn primary block mt12" onClick={() => { sfx.pop(); setStep('create') }}>✨ سوّ جلسة جديدة</motion.button>
            <motion.button whileHover={{ y: -2 }} className="btn orange block" onClick={() => { sfx.pop(); setStep('join') }}>🚪 ادخل جلسة</motion.button>
            <button className="btn soft block" onClick={() => setRules(true)}>📖 طريقة اللعب</button>
          </Page>
        )}

        {step === 'create' && (
          <Page k="create">
            <Header title="جلسة جديدة" onBack={() => setStep('start')} />
            <Mascot size={96} mood="sly" color="#FFB547" />
            {nameBox}
            <button className="btn primary block" disabled={busy} onClick={() => go('create')}>{busy ? '…' : 'يلا نبدأ 🚀'}</button>
            <p className="hint center">بتكون أنت المقدّم: تختار الفئات ونظام الأسئلة وتتحكم بالجولة</p>
          </Page>
        )}

        {step === 'join' && (
          <Page k="join">
            <Header title="ادخل جلسة" onBack={() => setStep('start')} />
            <div className="card stack">
              <label className="label" style={{ marginBottom: 0 }}>كود الجلسة</label>
              <input className="input code" inputMode="numeric" maxLength={5} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="•••••" />
              <button className="btn blue block" onClick={() => setScan(true)}>📷 امسح الباركود بالكاميرا</button>
            </div>
            {nameBox}
            <button className="btn orange block" disabled={busy} onClick={() => go('join')}>{busy ? '…' : 'دخول 🎉'}</button>
          </Page>
        )}
      </AnimatePresence>

      <Sheet open={scan} onClose={() => setScan(false)}>
        {scan && <Suspense fallback={<p className="center">…</p>}><Scanner onClose={() => setScan(false)} onCode={(c) => { setCode(c); setScan(false); sfx.pop(); toast('تم مسح الكود ✅ ' + c) }} /></Suspense>}
      </Sheet>
      <Sheet open={rules} onClose={() => setRules(false)}>
        <Rules onClose={() => setRules(false)} />
      </Sheet>
    </>
  )
}

export function Header({ title, onBack }) {
  return (
    <div className="topbar">
      <motion.button whileTap={{ scale: 0.9 }} className="btn icon" onClick={onBack} aria-label="رجوع">→</motion.button>
      <motion.h2 initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={spring} style={{ fontSize: 22, fontWeight: 900 }}>{title}</motion.h2>
    </div>
  )
}
