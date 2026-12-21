import { useCallback, useEffect, useRef, useState } from 'react'
import { sb, api, onMutation } from './api'

// متابعة الجلسة لحظياً:
// 1) السيرفر يدفع كل تغيير فور حدوثه (Realtime) ونطبّقه مباشرة بدون إعادة تحميل
// 2) بعد أي إجراء منك نحدّث فوراً بدون انتظار
// 3) بث مباشر بين الأجهزة (للتفاعلات وتنبيه التحديث)
// 4) استطلاع احتياطي فقط لو انقطع الاتصال
const byJoin = (a, b) => (a.joined_at === b.joined_at ? (a.id < b.id ? -1 : 1) : a.joined_at < b.joined_at ? -1 : 1)

export function useRoom(session, onGone) {
  const [room, setRoom] = useState(null)
  const [players, setPlayers] = useState([])
  const [card, setCard] = useState(null)
  const [online, setOnline] = useState(true)
  const [reactions, setReactions] = useState([])
  const chRef = useRef(null)
  const goneRef = useRef(onGone)
  goneRef.current = onGone
  const inflight = useRef(false)
  const again = useRef(false)

  const roomId = session?.room_id
  const token = session?.token
  const myId = session?.player_id

  const fetchAll = useCallback(async () => {
    if (!roomId) return
    if (inflight.current) { again.current = true; return }
    inflight.current = true
    try {
      const [r, p] = await Promise.all([
        sb.from('bra_rooms').select('*').eq('id', roomId).maybeSingle(),
        sb.from('bra_players').select('*').eq('room_id', roomId).order('joined_at').order('id'),
      ])
      if (r.error || p.error) { setOnline(false); return }
      setOnline(true)
      if (!r.data) { goneRef.current?.('انتهت الجلسة'); return }
      if (!(p.data || []).some((x) => x.id === myId)) { goneRef.current?.('تم إخراجك من الجلسة'); return }
      setRoom((old) => (old && old.version > r.data.version ? old : r.data))
      setPlayers(p.data || [])
    } finally {
      inflight.current = false
      if (again.current) { again.current = false; fetchAll() }
    }
  }, [roomId, myId])

  // البطاقة تتجدد مع كل جولة جديدة
  const round = room?.round
  useEffect(() => {
    if (!round) return
    let alive = true
    setCard(null)
    api.card(token).then((c) => alive && setCard(c)).catch(() => {})
    return () => { alive = false }
  }, [round, token])

  useEffect(() => {
    if (!roomId) return
    fetchAll()

    const applyPlayer = (pl) => {
      if (!pl?.id) return
      setPlayers((list) => {
        const i = list.findIndex((x) => x.id === pl.id)
        const next = i === -1 ? [...list, pl] : list.map((x) => (x.id === pl.id ? { ...x, ...pl } : x))
        return next.sort(byJoin)
      })
    }

    const ch = sb
      .channel('room-' + roomId, { config: { broadcast: { self: false } } })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bra_rooms', filter: `id=eq.${roomId}` }, (e) => {
        setRoom((old) => (old && e.new.version < old.version ? old : { ...old, ...e.new }))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'bra_rooms' }, (e) => {
        if (e.old?.id === roomId) goneRef.current?.('انتهت الجلسة')
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bra_players', filter: `room_id=eq.${roomId}` }, (e) => applyPlayer(e.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bra_players', filter: `room_id=eq.${roomId}` }, (e) => applyPlayer(e.new))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'bra_players' }, (e) => {
        if (!e.old?.id) return
        if (e.old.id === myId) { fetchAll(); return }
        setPlayers((list) => list.filter((x) => x.id !== e.old.id))
      })
      .on('broadcast', { event: 'sync' }, () => fetchAll())
      .on('broadcast', { event: 'react' }, ({ payload }) => pushReaction(payload))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') { setOnline(true); fetchAll() }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setOnline(false)
      })
    chRef.current = ch

    // بعد أي إجراء: حدّث فوراً وبلّغ الأجهزة الثانية
    const off = onMutation(() => {
      fetchAll()
      ch.send({ type: 'broadcast', event: 'sync', payload: {} }).catch(() => {})
    })

    const poll = setInterval(() => { if (document.visibilityState === 'visible') fetchAll() }, 2500)
    const ping = setInterval(() => api.ping(token).catch(() => {}), 30000)
    const vis = () => document.visibilityState === 'visible' && fetchAll()
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('online', vis)
    return () => {
      off()
      sb.removeChannel(ch)
      chRef.current = null
      clearInterval(poll); clearInterval(ping)
      document.removeEventListener('visibilitychange', vis)
      window.removeEventListener('online', vis)
    }
  }, [roomId, token, myId, fetchAll])

  const pushReaction = useCallback((r) => {
    const item = { ...r, key: Math.random().toString(36).slice(2), x: 10 + Math.random() * 80 }
    setReactions((l) => [...l.slice(-14), item])
    setTimeout(() => setReactions((l) => l.filter((x) => x.key !== item.key)), 2600)
  }, [])

  const react = useCallback((emoji, me) => {
    const payload = { emoji, name: me?.name, avatar: me?.avatar }
    pushReaction(payload)
    chRef.current?.send({ type: 'broadcast', event: 'react', payload }).catch(() => {})
  }, [pushReaction])

  // تعديل محلي فوري (قبل رد السيرفر)
  const patchMe = useCallback((patch) => {
    setPlayers((list) => list.map((x) => (x.id === myId ? { ...x, ...patch } : x)))
  }, [myId])

  return { room, players, card, online, reactions, react, patchMe, refresh: fetchAll }
}
