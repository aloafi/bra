import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import confetti from 'canvas-confetti'
import { api, errText } from '../lib/api'
import { sfx, buzz } from '../lib/sfx'
import { Avatar, Mascot, Waiting, spring, softSpring, listV, itemV, CountUp } from './Fun'
import { useMotionValue, useSpring, useTransform } from 'framer-motion'
import { MODES } from './Rules'
import { GameTable, TurnAlert } from './Table'

const byId = (players) => Object.fromEntries(players.map((p) => [p.id, p]))

// ===================== بطاقة الكلمة =====================
export function WordCard({ card, startFlipped = false, onFlip }) {
  const [flipped, setFlipped] = useState(startFlipped)
  const [shake, setShake] = useState(0)
  const ref = useRef(null)
  const imp = card?.role === 'imposter'
  const mod = card?.role === 'moderator'
  // ميلان ثلاثي الأبعاد يلحق الإصبع
  const mx = useMotionValue(0), my = useMotionValue(0)
  const rx = useSpring(useTransform(my, [-1, 1], [10, -10]), { stiffness: 150, damping: 15 })
  const ry = useSpring(useTransform(mx, [-1, 1], [-12, 12]), { stiffness: 150, damping: 15 })
  const move = (e) => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return
    mx.set(((e.clientX - r.left) / r.width) * 2 - 1); my.set(((e.clientY - r.top) / r.height) * 2 - 1)
  }
  const leave = () => { mx.set(0); my.set(0) }
  const flip = () => {
    const next = !flipped
    setFlipped(next); sfx.flip(); buzz(next && imp ? [60, 40, 90] : 20); onFlip?.()
    if (next) {
      setTimeout(() => {
        const r = ref.current?.getBoundingClientRect()
        const origin = r ? { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight } : { y: 0.4 }
        if (imp) { setShake((k) => k + 1); sfx.lose() } else sfx.win()
        confetti({ particleCount: imp ? 30 : 60, spread: imp ? 50 : 90, startVelocity: 32, origin, scalar: 0.9, ticks: 120,
          colors: imp ? ['#FF7AA8', '#E0457B', '#2B2540'] : ['#7C5CFF', '#FFB547', '#3CC48C', '#4CA8FF'], disableForReducedMotion: true })
      }, 280)
    }
  }
  return (
    <div className="flip-wrap" ref={ref} onPointerMove={move} onPointerLeave={leave}>
      <motion.div style={{ rotateX: rx, rotateY: ry, width: '100%', height: '100%', transformStyle: 'preserve-3d' }}
        animate={shake ? { x: [0, -14, 14, -10, 10, -5, 0] } : {}} key={shake} transition={{ duration: 0.5 }}>
      <motion.div className="flip" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: 'spring', stiffness: 140, damping: 18 }} onClick={flip}>
        <div className="face front">
          <Mascot size={120} color="#FFB547" mood="sly" />
          <b style={{ fontSize: 24, fontWeight: 900 }}>اضغط عشان تشوف كلمتك</b>
          <span style={{ opacity: 0.85, fontWeight: 600 }}>غطّ الشاشة عن اللي جنبك 🙈</span>
        </div>
        <div className={'face back' + (imp ? ' imposter' : '')}>
          {card?.category && <span className="pill">{card.emoji} {card.category}</span>}
          {imp ? (
            <>
              <motion.div animate={flipped ? { rotate: [0, -8, 8, -4, 0], scale: [0.6, 1.25, 1] } : {}} transition={{ delay: 0.35, duration: 0.6 }} style={{ fontSize: 76 }}>🕵️</motion.div>
              <div className="word" style={{ color: '#E0457B' }}>أنت برا السالفة!</div>
              <p className="hint">ما تعرف الكلمة… اسمع الأسئلة زين وجاريهم بدون ما تنكشف 😏{card.imposter_count > 1 ? ` (معك ${card.imposter_count - 1} برا ثاني)` : ''}</p>
            </>
          ) : mod ? (
            <>
              <div style={{ fontSize: 48 }}>🎙️</div>
              <div className="word">{card.word}</div>
              <p className="hint">أنت تدير الجولة. اللي برا السالفة:<br /><b style={{ color: '#E0457B', fontSize: 18 }}>{(card.imposters || []).join(' و ')}</b></p>
            </>
          ) : (
            <>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink-soft)' }}>كلمتك هي</div>
              <motion.div className="word" initial={false} animate={flipped ? { scale: [0.7, 1.08, 1] } : {}} transition={{ delay: 0.3, duration: 0.5 }}>{card?.word}</motion.div>
              <p className="hint">لا تقولها! اسأل وجاوب بذكاء عشان تكشف اللي برا 🔍</p>
            </>
          )}
          <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>اضغط مرة ثانية لإخفائها</span>
        </div>
      </motion.div>
      </motion.div>
    </div>
  )
}

export function Reveal({ room, players, me, card, token, toast, patchMe }) {
  const [seen, setSeen] = useState(false)
  const active = players.filter((p) => p.in_round)
  const readyN = active.filter((p) => p.ready).length
  const spectator = !me.in_round && !me.is_host

  const ready = async () => { patchMe?.({ ready: true }); sfx.pop(); buzz(20); try { await api.ready(token) } catch (e) { toast(errText(e)) } }
  const go = async () => { try { await api.startQuestions(token); sfx.turn() } catch (e) { toast(errText(e)) } }

  if (spectator) return <SpectatorNote />
  return (
    <>
      <div className="center">
        <span className="pill soft">الجولة {room.round}</span>
      </div>
      {card ? (
        <motion.div initial={{ y: -260, rotate: -25, scale: 0.5, opacity: 0 }} animate={{ y: 0, rotate: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 14, delay: 1.1 }}>
          <WordCard card={card} onFlip={() => setSeen(true)} />
        </motion.div>
      ) : <Waiting text="نجهّز بطاقتك…" />}
      {me.in_round && (
        me.ready
          ? <p className="center soft-text" style={{ fontWeight: 700 }}>{readyN >= active.length ? '✅ الكل جاهز! ' + (me.is_host ? 'ابدأ الأسئلة 🎤' : 'بانتظار المقدّم…') : `✅ جاهز — بانتظار الباقين (${readyN}/${active.length})`}</p>
          : <button className="btn primary block" disabled={!seen} onClick={ready}>{seen ? 'شفت كلمتي 👍' : 'اقلب البطاقة أول'}</button>
      )}
      {!me.is_host && <div className="card tight">
        <div className="progress"><i style={{ width: `${(readyN / Math.max(1, active.length)) * 100}%` }} /></div>
        <p className="hint center mt8">{readyN} من {active.length} شافوا كلماتهم</p>
      </div>}
    </>
  )
}

function SpectatorNote() {
  return (
    <div className="card center stack">
      <Mascot size={100} mood="happy" color="#4CA8FF" />
      <b style={{ fontSize: 19 }}>دخلت والجولة شغّالة 🎬</b>
      <p className="hint">تقدر تتفرّج الحين، وبتدخل اللعب من الجولة الجاية تلقائياً</p>
    </div>
  )
}

// ===================== المؤقت =====================
function TurnTimer({ seconds, startedAt }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const left = Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))
  const pct = left / seconds
  const R = 32, C = 2 * Math.PI * R
  useEffect(() => { if (left === 0) { sfx.lose(); buzz(80) } else if (left <= 3) sfx.tap() }, [left])
  return (
    <div className="ring">
      <svg width="74" height="74">
        <circle cx="37" cy="37" r={R} stroke="#EDE3D2" strokeWidth="7" fill="#fff" />
        <circle cx="37" cy="37" r={R} stroke={left <= 5 ? 'var(--red)' : 'var(--green)'} strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: 'stroke-dashoffset .25s linear, stroke .3s' }} />
      </svg>
      <motion.b key={left} initial={{ scale: 1.25 }} animate={{ scale: 1 }}>{left}</motion.b>
    </div>
  )
}

// ===================== الأسئلة =====================
function StatusHero({ em, title, sub, tone = '' }) {
  return (
    <motion.div key={title} className={'status-hero ' + tone} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
      <motion.span className="em" animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.4 }}>{em}</motion.span>
      <div style={{ minWidth: 0 }}><b>{title}</b>{sub && <span>{sub}</span>}</div>
    </motion.div>
  )
}

export function Questions({ room, players, me, token, toast }) {
  const map = byId(players)
  const active = players.filter((p) => p.in_round)
  const t = room.turn || {}
  const asker = map[t.asker]
  const target = map[t.target]
  const mode = room.settings?.mode
  const modeObj = MODES.find((m) => m.id === mode)
  const isAsker = t.asker === me.id
  const isTarget = t.target === me.id
  const [hostA, setHostA] = useState(null)
  const [alert, setAlert] = useState(null)
  const [busy, setBusy] = useState(false)
  const secs = room.settings?.turn_seconds || 0
  const lastTurn = useRef('')

  // تنبيه كبير لما يجي دورك
  useEffect(() => {
    const k = `${t.n}-${t.asker}-${t.target}`
    if (k === lastTurn.current) return
    lastTurn.current = k
    let a = null
    if (isAsker && target) a = { title: 'دورك تسأل!', sub: `اسأل ${target.name} سؤال ذكي 🧠`, emoji: '🎤', color: '#7C5CFF' }
    else if (isAsker && !target && mode === 'chain') a = { title: 'دورك!', sub: 'اختر مين تسأل من الطاولة 👆', emoji: '👆', color: '#7C5CFF' }
    else if (isTarget) a = { title: 'انسألت!', sub: `${asker?.name} بيسألك… جاوب بحذر 😬`, emoji: '😬', color: '#FF7AA8' }
    if (!a) { if ((t.n || 0) > 1) sfx.turn(); return }
    const tm = setTimeout(() => setAlert(a), (t.n || 0) <= 1 ? 1600 : 0)
    return () => clearTimeout(tm)
  }, [t.n, t.asker, t.target]) // eslint-disable-line

  const call = async (fn) => { if (busy) return; setBusy(true); try { await fn() } catch (e) { toast(errText(e)) } finally { setBusy(false) } }
  const next = () => call(() => api.nextTurn(token))
  const voting = () => call(() => api.startVoting(token))

  const n = t.n || 0, max = t.max || active.length
  const lapDone = n > max
  const choosing = mode === 'chain' && asker && !target && (isAsker || me.is_host)
  const hostPicking = mode === 'host' && me.is_host
  const prevAsker = (t.history || []).at(-1)?.a

  // من يقدر يضغط على الطاولة؟
  let selectable = null, onSelect = null, selected = null
  if (choosing) {
    selectable = (p) => p.in_round && p.id !== t.asker && (p.id !== prevAsker || active.length <= 2)
    onSelect = (id) => call(() => api.pickTarget(token, id))
  } else if (hostPicking) {
    selectable = (p) => p.in_round && p.id !== hostA
    selected = hostA
    onSelect = (id) => {
      if (!hostA) setHostA(id)
      else call(async () => { await api.setTurn(token, hostA, id); setHostA(null) })
    }
  }

  // نص الحالة
  let hero
  if (choosing && isAsker) hero = { em: '👆', title: 'اختر مين تسأل', sub: 'اضغط على لاعب في الطاولة', tone: 'mine' }
  else if (hostPicking) hero = { em: '🎙️', title: hostA ? `${map[hostA]?.name} يسأل مين؟` : 'مين يسأل؟', sub: hostA ? 'اختر اللي يجاوب' : 'اختر السائل من الطاولة', tone: 'mine' }
  else if (isAsker && target) hero = { em: '🎤', title: `دورك تسأل ${target.name}`, sub: 'سؤال يكشف البرا بدون ما تفضح الكلمة', tone: 'mine' }
  else if (isTarget) hero = { em: '😬', title: `${asker?.name} يسألك`, sub: 'جاوب بذكاء — لا تعطي تفاصيل كثير', tone: 'hot' }
  else if (asker && target) hero = { em: '👂', title: `${asker.name} يسأل ${target.name}`, sub: 'ركّز في الجواب… مين يجاري؟' }
  else if (asker) hero = { em: '🤔', title: `${asker.name} يختار مين يسأل`, sub: 'لحظات…' }
  else hero = { em: '⏳', title: 'المقدّم يجهّز الدور', sub: modeObj?.name }

  const center = (
    <>
      <span style={{ fontSize: 12, fontWeight: 800, background: 'rgba(0,0,0,.18)', borderRadius: 12, padding: '2px 8px', maxWidth: '100%', lineHeight: 1.5 }}>{room.category_emoji} {card_cat(room)}</span>
      {secs > 0 && target ? <TurnTimer key={t.started_at} seconds={secs} startedAt={t.started_at} /> : <b style={{ fontSize: 30 }}>{Math.max(1, Math.min(n, max))}<small style={{ fontSize: 14 }}> من {max}</small></b>}
      <small>{lapDone ? 'خلصت اللفّة 🗳️' : 'سؤال'}</small>
    </>
  )

  return (
    <>
      <StatusHero {...hero} />

      <GameTable
        players={active}
        me={me}
        asker={t.asker}
        target={t.target}
        selectable={selectable}
        onSelect={onSelect}
        selected={selected}
        center={center}
      />

      <div className="btn-row" style={{ justifyContent: 'center' }}>
        <span className="pill soft" style={{ flex: 'none' }}>{modeObj?.e} {modeObj?.name}</span>
      </div>

      {hostPicking && hostA && <button className="btn sm soft" onClick={() => setHostA(null)}>إلغاء الاختيار</button>}

      {!me.is_host && target && (
        <motion.div className="center soft-text" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ fontWeight: 700, fontSize: 14 }}>
          ⏭️ المقدّم ينقلكم للسؤال الجاي لما يخلص الجواب
        </motion.div>
      )}

      <TurnAlert show={!!alert} {...(alert || {})} onDone={() => setAlert(null)} />
    </>
  )
}

const card_cat = (room) => room.category_name || ''

// ===================== التصويت =====================
export function Voting({ room, players, me, token, toast, patchMe }) {
  const active = players.filter((p) => p.in_round)
  const [choice, setChoice] = useState(null)
  const [sent, setSent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [fly, setFly] = useState(null)
  const voted = active.filter((p) => p.has_voted).length
  useEffect(() => { setSent(null); setChoice(null) }, [room.round])

  const send = async () => {
    setBusy(true)
    const prev = sent
    setSent(choice); setFly(Date.now()); patchMe?.({ has_voted: true }); sfx.vote(); buzz(30)
    try { await api.vote(token, choice) } catch (e) { setSent(prev); toast(errText(e)) } finally { setBusy(false) }
  }
  const reveal = async () => { try { await api.reveal(token) } catch (e) { toast(errText(e)) } }
  const marks = Object.fromEntries(active.filter((p) => p.has_voted).map((p) => [p.id, '✓']))
  const chosen = players.find((p) => p.id === choice)

  const center = (
    <>
      <motion.div key={voted} initial={{ scale: 1.5, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }} style={{ fontSize: 40 }}>🗳️</motion.div>
      <b style={{ fontSize: 22 }}>{voted} من {active.length}</b>
      <small>صوّتوا</small>
    </>
  )

  return (
    <>
      <StatusHero
        em={sent ? '✅' : '🎯'}
        title={!me.in_round ? 'الجولة في التصويت' : sent ? `صوّت على ${players.find((p) => p.id === sent)?.name}` : 'مين برا السالفة؟'}
        sub={!me.in_round ? 'تفرّج 👀' : sent ? 'تقدر تغيّر صوتك قبل ما يخلص الكل' : 'اضغط على اللي تشك فيه في الطاولة'}
        tone={me.in_round && !sent ? 'mine' : ''}
      />
      <GameTable
        players={active}
        me={me}
        selectable={me.in_round ? (p) => p.id !== me.id : null}
        selected={choice}
        onSelect={setChoice}
        marks={marks}
        center={center}
        fly={fly}
      />
      {me.in_round && (
        <motion.button whileTap={{ scale: 0.97 }} className="btn pink block" disabled={busy || !choice || choice === sent} onClick={send}>
          {sent && choice === sent ? '✅ تم التصويت' : chosen ? `صوّت على ${chosen.name} 🎯` : 'اختر لاعب من الطاولة'}
        </motion.button>
      )}
    </>
  )
}

// ===================== التعادل =====================
export function Tie({ room, players, me, token, toast }) {
  const map = byId(players)
  const tied = (room.results?.tied || []).map((id) => map[id]).filter(Boolean)
  const call = async (fn) => { try { await fn() } catch (e) { toast(errText(e)) } }
  return (
    <>
      <motion.div className="banner tie" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}>
        <div style={{ fontSize: 54 }}>⚖️</div>
        <h2>تعادل!</h2>
        <p>{tied.length ? 'الأصوات تساوت بين:' : 'ما أحد صوّت'}</p>
      </motion.div>
      {tied.length > 0 && (
        <div className="card"><motion.div className="players" variants={listV} initial="hidden" animate="show">
          {tied.map((p) => <motion.div variants={itemV} key={p.id} className="player"><Avatar p={p} /><div className="name">{p.name}</div></motion.div>)}
        </motion.div></div>
      )}
      <VoteBreakdown room={room} players={players} />
      {!me.is_host && <Waiting text="المقدّم يقرر: إعادة تصويت أو كشف" />}
    </>
  )
}

// ===================== التخمين الأخير =====================
export function Guess({ room, players, me, token, toast }) {
  const map = byId(players)
  const accused = map[room.results?.accused]
  const isMe = room.results?.accused === me.id
  const [opts, setOpts] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (isMe) api.guessOptions(token).then(setOpts).catch((e) => toast(errText(e))) }, [isMe, token]) // eslint-disable-line
  const guess = async (w) => { setBusy(true); try { await api.guess(token, w) } catch (e) { toast(errText(e)) } finally { setBusy(false) } }

  return (
    <>
      <motion.div className="banner lose" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.2 }}><Avatar p={accused} size="lg" /></motion.div>
        <h2 className="mt12">انكشف {isMe ? 'أمرك' : accused?.name}! 🫣</h2>
        <p>{isMe ? 'عندك فرصة أخيرة: خمّن الكلمة صح وتفوز!' : `${accused?.name} برا السالفة فعلاً… بس عنده فرصة أخيرة يخمّن الكلمة`}</p>
      </motion.div>
      {isMe ? (
        <div className="card">
          <div className="card-title">🤔 وش الكلمة؟ <small>{room.category_emoji} {room.category_name}</small></div>
          {opts ? (
            <motion.div className="options" variants={listV} initial="hidden" animate="show">
              {opts.map((w) => <motion.button variants={itemV} whileTap={{ scale: 0.94 }} key={w} className="opt" disabled={busy} onClick={() => guess(w)}>{w}</motion.button>)}
            </motion.div>
          ) : <Waiting />}
        </div>
      ) : (
        <div className="card center stack">
          <Mascot size={100} mood="shock" color="#FF7AA8" />
          <Waiting text={`${accused?.name} يفكّر…`} />
        </div>
      )}
    </>
  )
}

// ===================== النتائج =====================
function VoteBreakdown({ room, players }) {
  const map = byId(players)
  const tally = room.results?.tally || {}
  const votes = room.results?.votes || []
  const rows = Object.entries(tally).sort((a, b) => b[1] - a[1])
  const total = votes.length || 1
  if (!rows.length) return null
  return (
    <div className="card">
      <div className="card-title">📊 الأصوات</div>
      {rows.map(([id, c]) => {
        const voters = votes.filter((v) => v.t === id).map((v) => map[v.v]?.name).filter(Boolean)
        return (
          <div key={id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar p={map[id]} size="sm" />
              <b style={{ flex: 1 }}>{map[id]?.name || '—'}</b>
              <b>{c}</b>
            </div>
            <div className="bar-vote"><motion.i initial={{ width: 0 }} animate={{ width: `${(c / total) * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} /></div>
            <p className="hint" style={{ fontSize: 12.5, marginTop: 4 }}>{voters.join('، ')}</p>
          </div>
        )
      })}
    </div>
  )
}

export function Scoreboard({ players, points = {} }) {
  const sorted = [...players].sort((a, b) => b.score - a.score)
  const medals = ['🥇', '🥈', '🥉']
  return (
    <div className="card">
      <div className="card-title">🏆 الترتيب</div>
      <motion.div variants={listV} initial="hidden" animate="show">
        {sorted.map((p, i) => (
          <motion.div layout variants={itemV} key={p.id} className={'score-row' + (i === 0 && p.score > 0 ? ' gold' : '')}>
            <span className="rank">{medals[i] || i + 1}</span>
            <Avatar p={p} size="sm" />
            <span className="n">{p.name}</span>
            {points[p.id] ? <motion.span className="plus" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.6 + i * 0.05 }}>+{points[p.id]}</motion.span> : null}
            <span className="s"><CountUp from={p.score - (points[p.id] || 0)} to={p.score} delay={0.7 + i * 0.05} /></span>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}

export function Results({ room, players, me, token, toast }) {
  const map = byId(players)
  const r = room.results || {}
  const imps = (r.imposters || []).map((id) => map[id]).filter(Boolean)
  const amImp = (r.imposters || []).includes(me.id)
  const out = r.outcome
  const [stage, setStage] = useState(0) // 0 تشويق → 1 كشف
  const [busy, setBusy] = useState(false)

  const iWon = useMemo(() => {
    if (out === 'crew_wins') return !amImp
    return amImp
  }, [out, amImp])

  const [spot, setSpot] = useState(null)
  const seated = players.filter((p) => p.in_round)
  useEffect(() => {
    setStage(0)
    const ids = seated.map((p) => p.id)
    const final = (r.imposters || [])[0]
    const timers = []
    let t = 0
    const steps = Math.max(10, ids.length * 3)
    for (let i = 0; i < steps; i++) {
      t += 70 + i * i * 2.2 // يتباطأ تدريجياً مثل عجلة الحظ
      const id = i === steps - 1 ? final : ids[i % ids.length]
      timers.push(setTimeout(() => { setSpot(id); sfx.tap(); if (i === steps - 1) buzz([40, 30, 80]) }, t))
    }
    timers.push(setTimeout(() => {
      setStage(1)
      if (iWon || !me.in_round) {
        sfx.win()
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.35 }, colors: ['#7C5CFF', '#FFB547', '#FF7AA8', '#3CC48C', '#4CA8FF'], disableForReducedMotion: true })
      } else sfx.lose()
    }, t + 1100))
    return () => timers.forEach(clearTimeout)
  }, [room.round, out]) // eslint-disable-line

  const call = async (fn) => { setBusy(true); try { await fn() } catch (e) { toast(errText(e)) } finally { setBusy(false) } }
  const title = {
    crew_wins: 'انكشف اللي برا السالفة! 🎉',
    imposter_wins: 'اللي برا السالفة هرب! 😈',
    imposter_guessed: 'انكشف… بس خمّن الكلمة صح! 🤯',
  }[out]

  return (
    <>
      <AnimatePresence mode="wait">
        {stage === 0 ? (
          <motion.div key="drum" className="stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}>
            <div className="status-hero hot"><span className="em">🔦</span><div><b>واللي برا السالفة هو…</b><span>الضوء يدوّر عليه 👀</span></div></div>
            <GameTable
              players={seated}
              me={me}
              selected={spot}
              selTag="🔦"
              center={<motion.div animate={{ rotate: 360 }} transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }} style={{ fontSize: 46 }}>🔦</motion.div>}
            />
          </motion.div>
        ) : (
          <motion.div key="res" className="stack" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
            <div className={'banner ' + (out === 'crew_wins' ? 'win' : 'lose')}>
              <motion.div style={{ display: 'flex', justifyContent: 'center', gap: 10, position: 'relative' }} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...spring, delay: 0.1 }}>
                {imps.map((p) => <Avatar key={p.id} p={p} size="lg" />)}
                <motion.span
                  className={'stamp ' + (out === 'crew_wins' ? 'caught' : 'escaped')}
                  initial={{ scale: 3.2, rotate: -35, opacity: 0 }}
                  animate={{ scale: 1, rotate: -12, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.55 }}
                  onAnimationStart={() => setTimeout(() => buzz(50), 600)}
                >{out === 'crew_wins' ? 'مكشوف!' : out === 'imposter_guessed' ? 'خمّنها!' : 'هرب!'}</motion.span>
              </motion.div>
              <h2 className="mt12">{imps.map((p) => p.name).join(' و ') || '—'}</h2>
              <p style={{ fontSize: 18, color: 'var(--ink)' }}>{title}</p>
              {me.in_round && <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.4 }} style={{ fontWeight: 900, fontSize: 20, color: iWon ? 'var(--green)' : 'var(--red)' }}>{iWon ? 'فزت 🥳' : 'خسرت 😅'}</motion.p>}
            </div>
            <div className="card center">
              <p className="soft-text" style={{ fontWeight: 700 }}>الكلمة كانت</p>
              <motion.div className="word mt8" initial={{ scale: 0.6, opacity: 0, filter: 'blur(14px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.7, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}>{r.word}</motion.div>
              <span className="pill soft mt12">{r.emoji} {r.category}</span>
              {r.guess && <p className="hint mt12">التخمين: <b>{r.guess}</b> {out === 'imposter_guessed' ? '✅' : '❌'}</p>}
              {r.accused && !r.caught && <p className="hint mt8">صوّتوا على {map[r.accused]?.name} وهو بريء 😇</p>}
            </div>
            {(r.votes || []).length > 0 && (
              <div className="card" style={{ paddingBottom: 6 }}>
                <div className="card-title">🕸️ مين صوّت على مين <small>الأخضر صاب 🎯</small></div>
                <GameTable
                  players={seated}
                  me={me}
                  selected={(r.imposters || [])[0]}
                  selTag="🕵️"
                  arrows={(r.votes || []).map((v) => ({ from: v.v, to: v.t, good: (r.imposters || []).includes(v.t) }))}
                  marks={Object.fromEntries(Object.entries(r.tally || {}).map(([id, c]) => [id, String(c)]))}
                  center={<b style={{ fontSize: 15 }}>{(r.votes || []).length} أصوات</b>}
                />
              </div>
            )}
            <Scoreboard players={players} points={r.points} />
            {me.is_host ? (
              <button className="btn soft sm" disabled={busy} onClick={() => call(() => api.resetScores(token))}>🧹 تصفير النقاط</button>
            ) : <Waiting text="بانتظار المقدّم يبدأ جولة جديدة" />}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
