import { NextResponse } from 'next/server'
import { requireActiveUser, userClient, can, safeError } from '@/lib/api-auth'
import { headToHead, normOpponent, type H2HMatch } from '@/lib/head-to-head'
import { wikipediaDossier } from '@/lib/wikipedia'

export const runtime = 'nodejs'
// Match previews depend on live DB rows, so never let Next/Vercel cache them.
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    // Read as the signed-in caller, so row level security decides what comes back.
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

    const id = Number(new URL(req.url).searchParams.get('id'))
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Invalid match' }, { status: 400 })

    const db = userClient(auth.token)
    const [{ data: match }, { data: rows }, { data: members }, { data: injuries }] = await Promise.all([
      db.from('matches').select('*').eq('id', id).maybeSingle(),
      db.from('matches').select('*').order('match_date', { ascending: false }),
      db.from('members').select('id,name,role,team_category,suspended,jersey_number,position,image_url'),
      db.from('injuries').select('member_id,status,notes').order('occurred_on', { ascending: false }),
    ])
    if (!match) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const names: Record<number, string> = {}
    for (const m of members || []) names[Number(m.id)] = String(m.name || '')
    const all: H2HMatch[] = (rows || []).map((m: any) => ({
      id: m.id, opponent: m.opponent, date: m.match_date, result: m.details?.result || m.result,
      competition: m.competition, venue: m.details?.venue, teamCategory: m.category,
      scorers: m.details?.scorers || [],
    }))
    const opponentName = String(match.opponent || '')
    const h2h = headToHead(all, opponentName, {
      category: match.category || undefined, excludeId: match.id, names,
    })

    // Availability of our own squad (alongside the opponent's key players).
    const recentInjury = new Map<number, string>()
    for (const i of injuries || []) {
      const mid = Number(i.member_id)
      if (!recentInjury.has(mid) && String(i.status || '').toLowerCase() !== 'recovered') recentInjury.set(mid, String(i.notes || 'Injury'))
    }
    const squad = (members || [])
      .filter((m) => m.role === 'PLAYERS' && (!match.category || m.team_category === match.category))
      .map((m) => ({
        id: Number(m.id), name: String(m.name || ''),
        status: m.suspended ? 'suspended' : recentInjury.has(Number(m.id)) ? 'injury' : 'fit',
        note: recentInjury.get(Number(m.id)) || '',
      }))
    const availability = {
      fit: squad.filter((s) => s.status === 'fit').length,
      injury: squad.filter((s) => s.status === 'injury').length,
      suspended: squad.filter((s) => s.status === 'suspended').length,
      out: squad.filter((s) => s.status !== 'fit'),
    }

    // Set pieces / discipline from our matches against this opponent.
    const meetings = (rows || []).filter((m: any) => normOpponent(m.opponent) === normOpponent(opponentName) && String(m.id) !== String(match.id))
    // Only average meetings that actually carry set-piece/discipline stats. An
    // unplayed fixture (empty details) would otherwise drag every average to 0.
    const STAT_KEYS = ['tunisiaCorners', 'opponentCorners', 'yellowCards', 'redCards', 'opponentYellowCards', 'tunisiaFouls', 'tunisiaPossession']
    const statMeetings = meetings.filter((m: any) => STAT_KEYS.some((k) => {
      const v = m.details?.[k]
      return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== ''
    }))
    const num = (v: any) => (Array.isArray(v) ? v.length : Number(v) || 0)
    const sum = (key: string) => statMeetings.reduce((n: number, m: any) => n + num(m.details?.[key]), 0)
    const played = Math.max(1, statMeetings.length)
    const discipline = {
      played: statMeetings.length,
      corners: Math.round(sum('tunisiaCorners') / played * 10) / 10,
      opponentCorners: Math.round(sum('opponentCorners') / played * 10) / 10,
      yellows: Math.round(sum('yellowCards') / played * 10) / 10,
      reds: Math.round(sum('redCards') / played * 10) / 10,
      opponentYellows: Math.round(sum('opponentYellowCards') / played * 10) / 10,
      fouls: Math.round(sum('tunisiaFouls') / played * 10) / 10,
      possession: Math.round(sum('tunisiaPossession') / played),
    }

    // Confirmed line-up for this match: `details.squad` holds member ids, the
    // first 11 being the starting XI and anything after them the bench.
    const byId = new Map((members || []).map((m: any) => [Number(m.id), m]))
    const detailsAny = (match.details || {}) as Record<string, any>
    const squadIds: number[] = Array.isArray(detailsAny.squad)
      ? detailsAny.squad.map((x: any) => Number(x)).filter((n: number) => Number.isInteger(n) && byId.has(n))
      : []
    // `details.squadNumbers` holds the shirt numbers worn ON the day, which can
    // differ from the player's usual roster number.
    const dayNumbers: number[] = Array.isArray(detailsAny.squadNumbers) ? detailsAny.squadNumbers : []
    const pick = (mid: number, i: number) => {
      const m = byId.get(mid) as any
      const day = Number(dayNumbers[i])
      return { id: mid, name: String(m?.name || ''), jersey: Number.isInteger(day) ? day : (m?.jersey_number ?? null), position: String(m?.position || ''), photo: m?.image_url || '' }
    }
    const lineup = { xi: squadIds.slice(0, 11).map((id, i) => pick(id, i)), bench: squadIds.slice(11).map((id, i) => pick(id, i + 11)) }

    const wiki = await wikipediaDossier(opponentName)

    // Use match details data as primary source, fall back to Wikipedia
    const details = (match.details || {}) as Record<string, any>
    const last = Array.isArray(details.opponentForm) && details.opponentForm.length > 0
      ? details.opponentForm
      : wiki.last
    const players = Array.isArray(details.opponentPlayers) && details.opponentPlayers.length > 0
      ? details.opponentPlayers
      : wiki.players
    const topScorer = wiki.topScorer || (details.topScorer || '')

    return NextResponse.json({
      match, h2h, availability, discipline, lineup,
      last,
      players,
      topScorer,
      sourceUrl: wiki.url,
      canEdit: false,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } })
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}

// Staff write-back: team notes, referee / travel / timezone.
export async function POST(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    if (!can(auth.caller, 'editPlayer') && !can(auth.caller, 'addMatch')) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 })
    }
    const body = await req.json() as { id?: number; patch?: Record<string, any> }
    const id = Number(body.id)
    if (!Number.isInteger(id) || id <= 0 || !body.patch) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

    const db = userClient(auth.token)
    const { data: match } = await db.from('matches').select('details').eq('id', id).maybeSingle()
    if (!match) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const nextDetails: Record<string, any> = { ...(match.details || {}) }
    if (typeof body.patch.note === 'string' && body.patch.note.trim()) {
      const notes = Array.isArray(nextDetails.teamNotes) ? nextDetails.teamNotes : []
      nextDetails.teamNotes = [...notes, {
        text: body.patch.note.trim().slice(0, 1000),
        author: auth.caller.username,
        at: new Date().toISOString(),
      }].slice(-50)
    }
    for (const [k, v] of Object.entries(body.patch)) {
      if (['teamNotes', 'referee', 'travelNotes', 'timezone'].includes(k)) nextDetails[k] = v
    }
    const { error } = await db.from('matches').update({ details: nextDetails }).eq('id', id)
    if (error) return NextResponse.json({ error: 'Could not save' }, { status: 500 })
    return NextResponse.json({ ok: true, details: nextDetails })
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}
