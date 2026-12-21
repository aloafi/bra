import { useCallback, useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { api, loadSession, saveSession } from './lib/api'
import { Background, Toast, Mascot, Waiting } from './components/Fun'
import Home from './components/Home'
import Game from './components/Game'

export default function App() {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [msg, setMsg] = useState(null)
  const tm = useRef(null)
  const initialCode = new URLSearchParams(location.search).get('code')?.replace(/\D/g, '').slice(0, 5) || ''

  const toast = useCallback((text) => {
    clearTimeout(tm.current)
    setMsg({ text, id: Date.now() })
    tm.current = setTimeout(() => setMsg(null), 2600)
  }, [])

  useEffect(() => {
    const s = loadSession()
    if (!s?.token) { setChecking(false); return }
    api.resume(s.token)
      .then((r) => {
        // رابط لجلسة ثانية؟ نطلع من القديمة محلياً
        if (initialCode && r.code !== initialCode) { saveSession(null); return }
        setSession({ ...s, ...r })
      })
      .catch(() => saveSession(null))
      .finally(() => setChecking(false))
  }, []) // eslint-disable-line

  const enter = (r) => {
    saveSession(r); setSession(r)
    if (location.search) history.replaceState(null, '', '/')
  }
  const exit = () => { saveSession(null); setSession(null); history.replaceState(null, '', '/') }

  return (
    <MotionConfig reducedMotion="user">
      <Background />
      <Toast msg={msg} />
      <div className="app">
        {checking ? (
          <div className="stack" style={{ marginTop: '22vh' }}><Mascot size={110} /><Waiting /></div>
        ) : session ? (
          <Game session={session} onExit={exit} toast={toast} />
        ) : (
          <Home onEnter={enter} initialCode={initialCode} toast={toast} />
        )}
        <div className="spacer" />
        <p className="footer">مين برا السالفة؟ • العبوها مع الأهل والربع 💜</p>
      </div>
    </MotionConfig>
  )
}
