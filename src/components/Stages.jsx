import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import confetti from 'canvas-confetti'
import { api, errText } from '../lib/api'
import { sfx, buzz } from '../lib/sfx'
import { Avatar, Mascot, Waiting, spring, softSpring, listV, itemV } from './Fun'
import { MODES } from './Rules'

const byId = (players) => Object.fromEntries(players.map((p) => [p.id, p]))

// ===================== بطاقة الكلمة =====================
export function WordCard({ card, startFlipped = false, onFlip }) {
  const [flipped, setFlipped] = useState(startFlipped)
  const imp = card?.role === 'imposter'
  const mod = card?.role === 'moderator'
  const flip = () => { setFlipped((f) => !f); sfx.flip(); buzz(20); onFlip?.() }
  return (
    <div className="flip-wrap">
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
              <motion.div animate={flipped ? { rotate: [0, -8, 8, -4, 0] } : {}} transition={{ delay: 0.35, duration: 0.6 }} style={{ fontSize: 76 }}>🕵️</motion.div>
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
    </div>
  )
}

export function Reveal({ room, players, me, card, token, toast }) {
  const [seen, setSeen] = useState(false)
  const active = players.filter((p) => p.in_round)
  const readyN = active.filter((p) => p.ready).length
  const spectator = !me.in_round && !me.is_host

  const ready = async () => { try { await api.ready(token); sfx.pop() } catch (e) { toast(errText(e)) } }
  const go = async () => { try { await api.startQuestions(token); sfx.turn() } catch (e) { toast(errText(e)) } }

  if (spectator) return <SpectatorNote />
  return (
    <>
      <div className="center">
        <span className="pill soft">الجولة {room.round}</span>
      </div>
      {card ? <WordCard card={card} onFlip={() => setSeen(true)} /> : <Waiting text="نجهّز بطاقتك…" />}
      {me.in_round && (
        me.ready
          ? <p className="center soft-text" style={{ fontWeight: 700 }}>{readyN >= active.length ? '✅ الكل جاهز! ' + (me.is_host ? 'ابدأ الأسئلة 🎤' : 'بانتظار المقدّم…') : `✅ جاهز — بانتظار الباقين (${readyN}/${active.length})`}</p>
          : <button className="btn primary block" disabled={!seen} onClick={ready}>{seen ? 'شفت كلمتي 👍' : 'اقلب البطاقة أول'}</button>
      )}
      <div className="card tight">
        <div className="progress"><i style={{ width: `${(readyN / Math.max(1, active.length)) * 100}%` }} /></div>
        <p className="hint center mt8">{readyN} من {active.length} شافوا كلماتهم</p>
      </div>
      {me.is_host && <button className="btn green block" onClick={go}>🎤 ابدأ الأسئلة {readyN < active.length ? '(بدون انتظار)' : ''}</button>}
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
export function Questions({ room, players, me, token, toast, openCard }) {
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
  const [hostB, setHostB] = useState(null)
  const secs = room.settings?.turn_seconds || 0

  useEffect(() => { sfx.turn(); if (isAsker || isTarget) buzz(40) }, [t.asker, t.target, t.n]) // eslint-disable-line

  const call = async (fn) => { try { await fn() } catch (e) { toast(errText(e)) } }
  const next = () => call(() => api.nextTurn(token))
  const pick = (id) => call(() => api.pickTarget(token, id))
  const setTurn = () => call(async () => { await api.setTurn(token, hostA, hostB); setHostA(null); setHostB(null) })
  const voting = () => call(() => api.startVoting(token))

  const n = t.n || 0, max = t.max || active.length
  const lapDone = n > max
  const choosing = mode === 'chain' && asker && !target
  const hostPicking = mode === 'host' && me.is_host

  return (
    <>
      <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="pill soft" style={{ flex: 'none' }}>{modeObj?.e} {modeObj?.name}</span>
        {me.in_round && <button className="btn sm soft" style={{ flex: 'none' }} onClick={openCard}>🃏 كلمتي</button>}
      </div>

      <div className="card">
        <AnimatePresence mode="wait">
          {asker ? (
            <motion.div key={`${t.asker}-${t.target}-${n}`} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }} transition={softSpring}>
              <div className="duel">
                <div className="side">
                  <motion.div initial={{ x: 40, rotate: 10 }} animate={{ x: 0, rotate: 0 }} transition={spring}><Avatar p={asker} size="lg" /></motion.div>
                  <b>{asker.id === me.id ? 'أنت' : asker.name}</b><span>يسأل</span>
                </div>
                <motion.div className="arrow" animate={{ x: [0, -8, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}>👈</motion.div>
                <div className="side">
                  {target ? (
                    <>
                      <motion.div initial={{ x: -40, rotate: -10 }} animate={{ x: 0, rotate: 0 }} transition={spring}><Avatar p={target} size="lg" /></motion.div>
                      <b>{target.id === me.id ? 'أنت' : target.name}</b><span>يجاوب</span>
                    </>
                  ) : (
                    <>
                      <div className="avatar lg" style={{ background: '#fff', borderStyle: 'dashed' }}>❔</div>
                      <b>…</b><span>يختار</span>
                    </>
                  )}
                </div>
              </div>
              {isAsker && target && <p className="center mt8" style={{ fontWeight: 800, color: 'var(--purple)' }}>دورك! اسأل {target.name} سؤال ذكي 🧠</p>}
              {isTarget && <p className="center mt8" style={{ fontWeight: 800, color: 'var(--pink)' }}>جاوب بحذر 😬</p>}
            </motion.div>
          ) : (
            <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Waiting text={mode === 'host' ? 'المقدّم يختار مين يسأل مين…' : 'لحظة…'} />
            </motion.div>
          )}
        </AnimatePresence>

        {secs > 0 && target && <div className="mt12"><TurnTimer key={t.started_at} seconds={secs} startedAt={t.started_at} /></div>}

        <div className="mt16">
          <div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, ((n - 1) / max) * 100))}%` }} /></div>
          <p className="hint center mt8">سؤال {Math.max(1, Math.min(n, max))} من {max} {lapDone && '— خلصت اللفّة، وقت التصويت؟ 🗳️'}</p>
        </div>
      </div>

      {/* اختيار المسؤول في نظام «اللي ينسأل يسأل» */}
      {choosing && (isAsker || me.is_host) && (
        <div className="card">
          <div className="card-title">👆 {isAsker ? 'اختر مين تسأل' : `اختر لـ${asker.name}`}</div>
          <PickGrid players={active.filter((p) => p.id !== t.asker && p.id !== t.history?.at?.(-1)?.a)} onPick={pick} fallback={active.filter((p) => p.id !== t.asker)} />
        </div>
      )}

      {/* المقدّم يحدد الدور */}
      {hostPicking && (
        <div className="card">
          <div className="card-title">🎙️ {hostA ? 'مين يجاوب؟' : 'مين يسأل؟'}</div>
          <PickGrid players={active.filter((p) => p.id !== hostA)} selected={hostA} onPick={(id) => { sfx.tap(); hostA ? setHostB(id) : setHostA(id) }} />
          {hostA && (
            <div className="btn-row mt12">
              <button className="btn sm soft" onClick={() => { setHostA(null); setHostB(null) }}>إعادة</button>
              <button className="btn sm primary" disabled={!hostB} onClick={setTurn}>{hostB ? `${map[hostA]?.name} يسأل ${map[hostB]?.name} ✅` : 'اختر المسؤول'}</button>
            </div>
          )}
        </div>
      )}

      {mode !== 'host' && target && (isAsker || isTarget || me.is_host) && (
        <motion.button whileTap={{ scale: 0.97 }} className="btn orange block" onClick={next}>
          {mode === 'chain' ? `✅ تم — ${target.id === me.id ? 'دورك تسأل' : target.name + ' يسأل الحين'}` : '⏭️ السؤال التالي'}
        </motion.button>
      )}

      {me.is_host && (
        <button className={'btn block ' + (lapDone ? 'pink' : 'soft')} onClick={voting}>🗳️ ابدأ التصويت</button>
      )}
    </>
  )
}

function PickGrid({ players, onPick, selected, fallback }) {
  const list = players.length ? players : fallback || []
  return (
    <motion.div className="players" variants={listV} initial="hidden" animate="show">
      {list.map((p) => (
        <motion.button variants={itemV} whileTap={{ scale: 0.93 }} key={p.id} className={'player pick' + (selected === p.id ? ' selected' : '')} onClick={() => onPick(p.id)}>
          <Avatar p={p} /><div className="name">{p.name}</div>
        </motion.button>
      ))}
    </motion.div>
  )
}

// ===================== التصويت =====================
export function Voting({ room, players, me, token, toast }) {
  const active = players.filter((p) => p.in_round)
  const [choice, setChoice] = useState(null)
  const [sent, setSent] = useState(null)
  const voted = active.filter((p) => p.has_voted).length
  useEffect(() => { setSent(null); setChoice(null) }, [room.round])

  const send = async () => {
    try { await api.vote(token, choice); setSent(choice); sfx.vote(); buzz(30) } catch (e) { toast(errText(e)) }
  }
  const reveal = async () => { try { await api.reveal(token) } catch (e) { toast(errText(e)) } }

  return (
    <>
      <div className="center stack" style={{ gap: 6 }}>
        <motion.div animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 2, repeat: Infinity }} style={{ fontSize: 52 }}>🗳️</motion.div>
        <h2 style={{ fontSize: 26, fontWeight: 900 }}>مين برا السالفة؟</h2>
        <p className="hint">صوّت على اللي تشك فيه — تقدر تغيّر صوتك قبل ما يخلص الكل</p>
      </div>

      {me.in_round ? (
        <div className="card">
          <motion.div className="players" variants={listV} initial="hidden" animate="show">
            {active.filter((p) => p.id !== me.id).map((p) => (
              <motion.button variants={itemV} whileTap={{ scale: 0.93 }} key={p.id} className={'player pick' + (choice === p.id ? ' selected' : '')} onClick={() => { setChoice(p.id); sfx.tap() }}>
                <Avatar p={p} /><div className="name">{p.name}</div>
                {p.has_voted && <span className="check" title="صوّت">✓</span>}
                {sent === p.id && <span className="tag">صوتك</span>}
              </motion.button>
            ))}
          </motion.div>
          <button className="btn pink block mt16" disabled={!choice || choice === sent} onClick={send}>
            {sent && choice === sent ? '✅ تم التصويت' : sent ? 'غيّر صوتي' : 'صوّت 🎯'}
          </button>
        </div>
      ) : <div className="card center"><p className="hint">الجولة في التصويت 👀</p></div>}

      <div className="card tight">
        <div className="progress"><i style={{ width: `${(voted / Math.max(1, active.length)) * 100}%`, background: 'var(--pink)' }} /></div>
        <p className="hint center mt8">صوّت {voted} من {active.length}</p>
      </div>
      {me.is_host && <button className="btn soft block" onClick={reveal}>🔓 اكشف النتيجة الحين</button>}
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
      {me.is_host ? (
        <div className="stack">
          <button className="btn primary block" onClick={() => call(() => api.startVoting(token))}>🔁 إعادة التصويت</button>
          <button className="btn soft block" onClick={() => call(() => api.tieImposterWins(token))}>🕵️ اللي برا يفوز (هرب!)</button>
        </div>
      ) : <Waiting text="المقدّم يقرر: إعادة تصويت أو كشف" />}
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
            <span className="s">{p.score}</span>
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

  useEffect(() => {
    setStage(0); sfx.drum()
    const t = setTimeout(() => {
      setStage(1)
      if (iWon || !me.in_round) {
        sfx.win()
        confetti({ particleCount: 110, spread: 75, origin: { y: 0.35 }, colors: ['#7C5CFF', '#FFB547', '#FF7AA8', '#3CC48C', '#4CA8FF'], disableForReducedMotion: true })
      } else sfx.lose()
    }, 1500)
    return () => clearTimeout(t)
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
          <motion.div key="drum" className="card center stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.18 } }}>
            <motion.div animate={{ scale: [1, 1.12, 1], rotate: [0, -4, 4, 0] }} transition={{ duration: 0.5, repeat: Infinity }}>
              <Mascot size={130} mood="shock" />
            </motion.div>
            <b style={{ fontSize: 22 }}>واللي برا السالفة هو…</b>
          </motion.div>
        ) : (
          <motion.div key="res" className="stack" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
            <div className={'banner ' + (out === 'crew_wins' ? 'win' : 'lose')}>
              <motion.div style={{ display: 'flex', justifyContent: 'center', gap: 10 }} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...spring, delay: 0.1 }}>
                {imps.map((p) => <Avatar key={p.id} p={p} size="lg" />)}
              </motion.div>
              <h2 className="mt12">{imps.map((p) => p.name).join(' و ') || '—'}</h2>
              <p style={{ fontSize: 18, color: 'var(--ink)' }}>{title}</p>
              {me.in_round && <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.4 }} style={{ fontWeight: 900, fontSize: 20, color: iWon ? 'var(--green)' : 'var(--red)' }}>{iWon ? 'فزت 🥳' : 'خسرت 😅'}</motion.p>}
            </div>
            <div className="card center">
              <p className="soft-text" style={{ fontWeight: 700 }}>الكلمة كانت</p>
              <motion.div className="word mt8" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.25 }}>{r.word}</motion.div>
              <span className="pill soft mt12">{r.emoji} {r.category}</span>
              {r.guess && <p className="hint mt12">التخمين: <b>{r.guess}</b> {out === 'imposter_guessed' ? '✅' : '❌'}</p>}
              {r.accused && !r.caught && <p className="hint mt8">صوّتوا على {map[r.accused]?.name} وهو بريء 😇</p>}
            </div>
            <VoteBreakdown room={room} players={players} />
            <Scoreboard players={players} points={r.points} />
            {me.is_host ? (
              <div className="stack">
                <button className="btn green block" disabled={busy} onClick={() => call(() => api.startRound(token))} style={{ fontSize: 19 }}>🔄 جولة جديدة</button>
                <div className="btn-row">
                  <button className="btn soft sm" disabled={busy} onClick={() => call(() => api.lobby(token))}>⚙️ الإعدادات</button>
                  <button className="btn soft sm" disabled={busy} onClick={() => call(() => api.resetScores(token))}>🧹 تصفير النقاط</button>
                </div>
              </div>
            ) : <Waiting text="بانتظار المقدّم يبدأ جولة جديدة" />}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
