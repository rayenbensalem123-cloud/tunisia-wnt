// FIFA women's world ranking: parsing a ranking table (from a web page or pasted
// text), then picking out "our place", the five teams above/below, and the CAF rank.

export interface RankRow { rank: number; team: string; points: number; conf?: string }

export const OUR_TEAM = 'Tunisia'

// CAF members of the women's ranking (used when a source shows the confederation as an icon).
export const CAF_TEAMS = new Set([
  'Nigeria', 'South Africa', 'Ghana', 'Cameroon', 'Morocco', 'Zambia', 'Ivory Coast', "Côte d'Ivoire", 'Algeria', 'Senegal', 'Mali', 'Equatorial Guinea',
  'Malawi', 'Tunisia', 'Burkina Faso', 'Tanzania', 'Congo', 'Egypt', 'DR Congo', 'Cape Verde', 'Kenya', 'Namibia', 'Togo', 'Benin', 'Gambia', 'Zimbabwe',
  'Ethiopia', 'Uganda', 'Guinea', 'Central African Republic', 'Gabon', 'Sierra Leone', 'Angola', 'Botswana', 'Chad', 'Mauritania', 'Rwanda', 'Liberia',
  'Mozambique', 'Niger', 'Guinea-Bissau', 'Lesotho', 'Seychelles', 'Burundi', 'Eswatini', 'Comoros', 'Libya', 'Madagascar', 'Sudan', 'South Sudan', 'Djibouti', 'Mauritius',
])

const CONFS = ['CONCACAF', 'CONMEBOL', 'UEFA', 'CAF', 'AFC', 'OFC']
const strip = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim()

/** A table row, whether it came as HTML (<tr><td>..) or as a line of pasted text. */
function rowText(line: string): string {
  return /<t[dh][\s>]/i.test(line) ? line.split(/<\/t[dh]>/i).map(strip).filter(Boolean).join(' | ') : line.replace(/\t+/g, ' | ')
}

function parseLine(raw: string): RankRow | null {
  const line = raw.replace(/\s+/g, ' ').trim()
  const rm = line.match(/^\D{0,3}(\d{1,3})(?!\d)/)
  if (!rm) return null
  const rank = Number(rm[1])
  // points: the last number that looks like 1,234.56 / 1234.56 / 435.47
  const nums = [...line.matchAll(/(\d{1,2},\d{3}\.\d{1,2}|\d{3,4}\.\d{1,2})/g)]
  if (!nums.length) return null
  const last = nums[nums.length - 1]
  const points = Number(last[1].replace(',', ''))
  const conf = CONFS.find(c => new RegExp(`(^|[^A-Za-z])${c}([^A-Za-z]|$)`).test(line))
  let team = line.slice(rm[0].length, last.index).replace(new RegExp(`\\b(${CONFS.join('|')})\\b`, 'g'), ' ')
    .replace(/[|•·▲▼→-]+(?=\s|$)/g, ' ').replace(/(^|\s)[+-]\d+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s|]+|[\s|]+$/g, '')
  if (!team || rank < 1 || rank > 250 || !(points > 100 && points < 3000)) return null
  team = team.replace(/\s*\|\s*/g, ' ').trim()
  return { rank, team, points, conf: conf ?? (CAF_TEAMS.has(team) ? 'CAF' : undefined) }
}

/** Reads every ranking row it can find in an HTML page or pasted text. */
export function parseRanking(input: string): RankRow[] {
  const html = /<tr[\s>]/i.test(input)
  const lines = html ? input.split(/<\/tr>/i).map(c => c.replace(/^[\s\S]*<tr[^>]*>/i, '')) : input.split(/\r?\n/)
  const out = new Map<number, RankRow>()
  for (const l of lines) {
    const r = parseLine(rowText(l))
    if (r && !out.has(r.rank)) out.set(r.rank, r)
  }
  return [...out.values()].sort((a, b) => a.rank - b.rank)
}

/** The date a page says the ranking was updated, e.g. "Updated Dec 7, 2026" -> "2026-12-07". */
export function findRankingDate(input: string): string | null {
  const text = strip(input)
  const m = text.match(/(?:updated|as of|published)\s*:?\s*([A-Z][a-z]{2,8})\.?\s+(\d{1,2}),?\s+(20\d{2})/i)
  if (!m) return null
  const d = new Date(`${m[1]} ${m[2]}, ${m[3]} 12:00:00 UTC`)
  return isNaN(+d) ? null : d.toISOString().slice(0, 10)
}

export interface OurPlace {
  us: RankRow
  worldRank: number
  africaRank: number | null
  africaTotal: number
  above: RankRow[]
  below: RankRow[]
  /** Same view among African teams only; `africaRank` is the place in CAF. */
  africa: { above: AfricaRow[]; below: AfricaRow[] } | null
}
export type AfricaRow = RankRow & { africaRank: number }

const isCaf = (r: RankRow) => r.conf === 'CAF' || CAF_TEAMS.has(r.team)

/** Our row, the `n` teams above and below, and our rank among African teams. */
export function ourPlace(rows: RankRow[], n = 5, team = OUR_TEAM): OurPlace | null {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank)
  const i = sorted.findIndex(r => r.team.toLowerCase() === team.toLowerCase())
  if (i < 0) return null
  const us = sorted[i]
  const caf = sorted.filter(isCaf)
  const ci = caf.findIndex(r => r.team === us.team)
  const ranked = caf.map((r, k): AfricaRow => ({ ...r, africaRank: k + 1 }))
  return {
    us, worldRank: us.rank, africaRank: ci >= 0 ? ci + 1 : null, africaTotal: caf.length,
    above: sorted.slice(Math.max(0, i - n), i), below: sorted.slice(i + 1, i + 1 + n),
    africa: ci >= 0 ? { above: ranked.slice(Math.max(0, ci - n), ci), below: ranked.slice(ci + 1, ci + 1 + n) } : null,
  }
}

/** Is a parsed table complete enough to trust (guards against a changed page layout)? */
export function looksComplete(rows: RankRow[]): boolean {
  return rows.length >= 150 && rows.some(r => r.team === OUR_TEAM) && rows[0].rank <= 3
}

/** Match weight K (friendly 15, Top-10 friendly 30, continental qualifier 30, finals / world-cup qualifier 45, World Cup / Olympics 60). */
export function importanceOf(competition: string | null | undefined): { value: number; label: 'friendly' | 'qualifier' | 'final' } {
  const c = (competition || '').toLowerCase()
  const big = /world cup|coupe du monde|olymp|كأس العالم|أولمب/.test(c)
  if (/qualif|éliminat|تصفي/.test(c)) return { value: big ? 45 : 30, label: 'qualifier' }
  if (/friendly|amical|ودي/.test(c) || !c.trim()) return { value: 15, label: 'friendly' }
  return { value: big ? 60 : 45, label: 'final' }
}

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')
export function findTeam(rows: RankRow[], name: string | null | undefined): RankRow | null {
  const n = norm(name || '')
  if (!n) return null
  return rows.find(r => norm(r.team) === n) ?? rows.find(r => norm(r.team).includes(n) || n.includes(norm(r.team))) ?? null
}

export interface NextEstimate { win: number; draw: number; loss: number; winRank: number; importance: number }
/**
 * ESTIMATE of what a result is worth: R' = R + K x (S - Se), Se = 1 / (1 + 10^(-d/400)), d = our rating - theirs
 * (+100 for the home side, -100 away). K and the 400 divisor come from the published reconstruction of FIFA's women's
 * method. FIFA also scores the goal difference (a narrow win gives S below 1), and that table is not public, so
 * win / loss here use the full result and the real figure for a narrow win is somewhat lower.
 */
export function estimateNext(rows: RankRow[], us: RankRow, opp: RankRow, k: number, venue: 'home' | 'away' | 'neutral' | '' = ''): NextEstimate {
  const d = us.points - opp.points + (venue === 'home' ? 100 : venue === 'away' ? -100 : 0)
  const se = 1 / (1 + Math.pow(10, -d / 400))
  const f = (w: number) => Math.round(k * (w - se) * 100) / 100
  const win = f(1)
  const after = us.points + win
  const winRank = 1 + rows.filter(r => r.team !== us.team && r.points > after).length
  return { win, draw: f(0.5), loss: f(0), winRank, importance: k }
}
