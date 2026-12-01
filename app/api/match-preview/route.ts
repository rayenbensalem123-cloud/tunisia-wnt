import { NextResponse } from 'next/server'
import { requireActiveUser, userClient, safeError } from '@/lib/api-auth'
import { headToHead, type H2HMatch } from '@/lib/head-to-head'
import { apiFootballConfigured, findOpponent, opponentLastMatches, opponentTopPlayers } from '@/lib/api-football'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

    const id = Number(new URL(req.url).searchParams.get('id'))
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Invalid match' }, { status: 400 })

    const db = userClient(auth.token)
    const [{ data: match }, { data: rows }, { data: members }] = await Promise.all([
      db.from('matches').select('*').eq('id', id).maybeSingle(),
      db.from('matches').select('*').order('date', { ascending: false }),
      db.from('members').select('id,name').order('name'),
    ])
    if (!match) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const names: Record<number, string> = {}
    for (const m of members || []) names[Number(m.id)] = String(m.name || '')
    const all: H2HMatch[] = (rows || []).map((m: any) => ({
      id: m.id, opponent: m.opponent, date: m.date, result: m.result,
      competition: m.competition, venue: m.venue, teamCategory: m.team_category,
      scorers: m.scorers || [],
    }))
    const h2h = headToHead(all, String(match.opponent || ''), {
      category: match.team_category || undefined,
      excludeId: match.id,
      names,
    })

    const opponent = await findOpponent(String(match.opponent || ''))
    const season = new Date().getFullYear()
    const [last, players] = opponent
      ? await Promise.all([opponentLastMatches(opponent.id), opponentTopPlayers(opponent.id, season)])
      : [[], []]

    return NextResponse.json({ match, h2h, opponent, last, players, configured: apiFootballConfigured() })
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}
