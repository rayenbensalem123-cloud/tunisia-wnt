// Server-only helper for the free API-Football tier.
// The key lives in Vercel env (API_FOOTBALL_KEY), never in the browser.
// Every call is best-effort: an unavailable/limited API must never break the
// match preview page — the platform's own data still renders.

const BASE = 'https://v3.football.api-sports.io'

type Envelope<T> = { response: T; errors?: Record<string, string> | string[]; results?: number }

export const apiFootballConfigured = () => Boolean(process.env.API_FOOTBALL_KEY)

async function af<T>(path: string): Promise<T | null> {
  const key = process.env.API_FOOTBALL_KEY
  if (!key) return null
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'x-apisports-key': key },
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    const body = (await res.json()) as Envelope<T>
    return body.response ?? null
  } catch {
    return null
  }
}

export type OpponentTeam = { id: number; name: string; logo?: string; country?: string }
export type OpponentMatch = { date: string; home: string; away: string; gf: number | null; ga: number | null; competition: string }
export type OpponentPlayer = { name: string; goals: number; position?: string; photo?: string }

export async function findOpponent(name: string): Promise<OpponentTeam | null> {
  const clean = name.trim().replace(/\b(women'?s?|womens|feminine|feminin|femmes?|ladies|u-?\d\d)\b/gi, ' ').replace(/\s+/g, ' ').trim()
  if (clean.length < 3) return null
  const teams = await af<any[]>(`/teams?search=${encodeURIComponent(clean)}`)
  if (!teams?.length) return null
  // Prefer a national team (country set, no club-ish name).
  const pick = teams.find((x) => x.team?.country && !/fc|club|united|acad/i.test(x.team.name)) || teams[0]
  return pick?.team ? { id: pick.team.id, name: pick.team.name, logo: pick.team.logo, country: pick.team.country } : null
}

export async function opponentLastMatches(teamId: number): Promise<OpponentMatch[]> {
  const rows = await af<any[]>(`/fixtures?team=${teamId}&last=5`)
  if (!rows?.length) return []
  return rows.slice(0, 5).map((f) => ({
    date: String(f.fixture?.date || '').slice(0, 10),
    home: f.teams?.home?.name || '',
    away: f.teams?.away?.name || '',
    gf: f.score?.fulltime?.home ?? null,
    ga: f.score?.fulltime?.away ?? null,
    competition: f.league?.name || '',
  }))
}

export async function opponentTopPlayers(teamId: number, season: number): Promise<OpponentPlayer[]> {
  const rows = await af<any[]>(`/players?team=${teamId}&season=${season}`)
  if (!rows?.length) return []
  return rows.map((r) => {
    const st = r.statistics?.[0] || {}
    return {
      name: r.player?.name || '',
      goals: Number(st.goals) || 0,
      position: st.games?.position || '',
      photo: r.player?.photo || '',
    }
  }).filter((p) => p.name).sort((a, b) => b.goals - a.goals).slice(0, 5)
}
