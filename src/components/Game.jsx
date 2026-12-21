import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '../lib/api'
import { useRoom } from '../lib/useRoom'
import { sfx, sfxEnabled, setSfx } from '../lib/sfx'
import { Page, Sheet, Waiting, Mascot } from './Fun'
import Lobby, { ShareBox } from './Lobby'
import Rules from './Rules'
import { Reveal, Questions, Voting, Tie, Guess, Results, WordCard, Scoreboard } from './Stages'
import { PlayerDock, ReactionsLayer } from './Table'
import PhaseSplash from './Splash'
import HostBar from './HostBar'

const STAGE_LABEL = {
  lobby: 'اللوبي', reveal: 'البطاقات', questions: 'الأسئلة', voting: 'التصويت', tie: 'تعادل', guess: 'التخمين', results: 'النتيجة',
}

export default function Game({ session, onExit, toast }) {
  const { room, players, card: rawCard, online, reactions, react, patchMe } = useRoom(session, (msg) => { toast(msg); onExit() })
  const [sheet, setSheet] = useState(null)
  const [sound, setSound] = useState(sfxEnabled())
  const me = players.find((p) => p.id === session.player_id)
  // لا نعرض بطاقة جولة قديمة أبداً
  const card = rawCard && room && rawCard.round === room.round ? rawCard : null
  const [splash, setSplash] = useState(null)
  const prevStatus = useRef(null)
  const status = room?.status
  useEffect(() => {
    if (!status) return
    if (prevStatus.current && prevStatus.current !== status) { setSplash(status); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    prevStatus.current = status
  }, [status])

  if (!room || !me) {
    return (
      <div className="stack" style={{ marginTop: '22vh' }}>
        <Mascot size={110} />
        <Waiting text="ندخلك الجلسة…" />
      </div>
    )
  }

  const props = { room, players, me, card, token: session.token, toast, patchMe }
  const inPlay = ['questions', 'voting', 'tie', 'guess'].includes(room.status)
  const showWord = inPlay && (me.in_round || card?.role === 'moderator')
  const leave = async () => {
    if (!confirm('متأكد تبي تطلع من الجلسة؟')) return
    try { await api.leave(session.token) } catch { /* ignore */ }
    onExit()
  }

  return (
    <>
      <div className="topbar">
        <motion.button whileTap={{ scale: 0.95 }} className="code-chip" onClick={() => { setSheet('share'); sfx.tap() }}>
          <span className={'dot' + (online ? '' : ' off')} /> <b>{room.code}</b> <span style={{ fontSize: 15 }}>📲</span>
        </motion.button>
        <span className="pill white" style={{ fontSize: 13 }}>{STAGE_LABEL[room.status]}</span>
        <div className="grow" />
        <button className="btn icon" onClick={() => setSheet('scores')} aria-label="النقاط">🏆</button>
        <button className="btn icon" onClick={() => setSheet('menu')} aria-label="القائمة">☰</button>
      </div>

      <AnimatePresence mode="wait">
        <Page k={room.status + '-' + room.round}>
          {room.status === 'lobby' && <Lobby {...props} />}
          {room.status === 'reveal' && <Reveal {...props} />}
          {room.status === 'questions' && <Questions {...props} />}
          {room.status === 'voting' && <Voting {...props} />}
          {room.status === 'tie' && <Tie {...props} />}
          {room.status === 'guess' && <Guess {...props} />}
          {room.status === 'results' && <Results {...props} />}
        </Page>
      </AnimatePresence>

      <div className={me.is_host ? 'has-dock host' : 'has-dock'} />
      <ReactionsLayer items={reactions} />
      <PhaseSplash phase={splash} onDone={() => setSplash(null)} />
      <PlayerDock card={card} me={me} showWord={showWord} onReact={(e) => react(e, me)}
        top={me.is_host ? <HostBar room={room} players={players} token={session.token} toast={toast} /> : null} />

      <Sheet open={sheet === 'share'} onClose={() => setSheet(null)}>
        <h3>📲 دعوة لاعبين</h3>
        <ShareBox code={room.code} toast={toast} />
        <button className="btn soft block mt12" onClick={() => setSheet(null)}>إغلاق</button>
      </Sheet>

      <Sheet open={sheet === 'card'} onClose={() => setSheet(null)}>
        {card && <WordCard card={card} />}
        <button className="btn soft block mt16" onClick={() => setSheet(null)}>إغلاق</button>
      </Sheet>

      <Sheet open={sheet === 'scores'} onClose={() => setSheet(null)}>
        <h3>🏆 النقاط</h3>
        <Scoreboard players={players} />
        <button className="btn soft block mt12" onClick={() => setSheet(null)}>إغلاق</button>
      </Sheet>

      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)}>
        <Rules onClose={() => setSheet(null)} />
      </Sheet>

      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)}>
        <h3>☰ القائمة</h3>
        <div className="stack">
          <div className="card tight" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="avatar">{me.avatar}</div>
            <div style={{ flex: 1 }}><b style={{ fontSize: 17 }}>{me.name}</b><p className="hint">{me.is_host ? 'المقدّم 👑' : 'لاعب'} • {me.score} نقطة</p></div>
          </div>
          <button className="btn soft block" onClick={() => { setSfx(!sound); setSound(!sound) }}>{sound ? '🔊 الأصوات شغّالة' : '🔇 الأصوات مطفية'}</button>
          <button className="btn soft block" onClick={() => setSheet('rules')}>📖 طريقة اللعب</button>
          {me.is_host && room.status !== 'lobby' && (
            <button className="btn soft block" onClick={async () => { await api.lobby(session.token).catch(() => {}); setSheet(null) }}>⚙️ رجوع للوبي والإعدادات</button>
          )}
          <button className="btn red block" onClick={leave}>🚪 اطلع من الجلسة</button>
        </div>
      </Sheet>
    </>
  )
}
