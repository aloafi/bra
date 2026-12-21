import { useCallback, useEffect, useRef, useState } from 'react'
import { sb, api } from './api'

// يتابع حالة الجلسة لحظياً (Realtime) مع استطلاع احتياطي
export function useRoom(session, onGone) {
  const [room, setRoom] = useState(null)
  const [players, setPlayers] = useState([])
  const [card, setCard] = useState(null)
  const [online, setOnline] = useState(true)
  const cardRound = useRef(-1)
  const timer = useRef(null)
  const goneRef = useRef(onGone)
  goneRef.current = onGone

  const roomId = session?.room_id
  const token = session?.token

  const fetchAll = useCallback(async () => {
    if (!roomId) return
    const [r, p] = await Promise.all([
      sb.from('bra_rooms').select('*').eq('id', roomId).maybeSingle(),
      sb.from('bra_players').select('*').eq('room_id', roomId).order('joined_at'),
    ])
    if (r.error || p.error) { setOnline(false); return }
    setOnline(true)
    if (!r.data) { goneRef.current?.('انتهت الجلسة'); return }
    const me = (p.data || []).find((x) => x.id === session.player_id)
    if (!me) { goneRef.current?.('تم إخراجك من الجلسة'); return }
    setRoom(r.data)
    setPlayers(p.data || [])
    if (r.data.round !== cardRound.current && r.data.round > 0) {
      cardRound.current = r.data.round
      try { setCard(await api.card(token)) } catch { cardRound.current = -1 }
    }
  }, [roomId, token, session?.player_id])

  const refresh = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(fetchAll, 60)
  }, [fetchAll])

  const reloadCard = useCallback(async () => {
    try { setCard(await api.card(token)) } catch { /* ignore */ }
  }, [token])

  useEffect(() => {
    if (!roomId) return
    fetchAll()
    const ch = sb
      .channel('room-' + roomId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bra_rooms', filter: `id=eq.${roomId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bra_players', filter: `room_id=eq.${roomId}` }, refresh)
      .subscribe()
    const poll = setInterval(fetchAll, 4000)
    const ping = setInterval(() => api.ping(token).catch(() => {}), 30000)
    const vis = () => document.visibilityState === 'visible' && fetchAll()
    document.addEventListener('visibilitychange', vis)
    return () => {
      sb.removeChannel(ch)
      clearInterval(poll); clearInterval(ping)
      document.removeEventListener('visibilitychange', vis)
      clearTimeout(timer.current)
    }
  }, [roomId, token, fetchAll, refresh])

  return { room, players, card, online, refresh: fetchAll, reloadCard }
}
