// Server-only opponent dossier from Wikipedia's free API (no key).
// Best-effort: an unmaintained page simply yields no data, never an error.
import * as cheerio from 'cheerio'

export type WikiMatch = { date: string; home: string; away: string; gf: number; ga: number; competition: string }
export type WikiPlayer = { name: string; goals: number; position?: string; photo?: string }
export type WikiDossier = { last: WikiMatch[]; players: WikiPlayer[]; topScorer: string; url: string }

const titleCase = (s: string) => s.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

export async function wikipediaDossier(rawOpponent: string): Promise<WikiDossier> {
  const empty: WikiDossier = { last: [], players: [], topScorer: '', url: '' }
  const name = String(rawOpponent || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(women'?s?|womens|feminine|feminin|femmes?|ladies)\b/gi, ' ')
    .replace(/[^A-Za-z\s-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (name.length < 3) return empty

  const title = `${titleCase(name.toLowerCase())} women's national football team`
  const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(title)}&prop=text&format=json`,
      { headers: { 'User-Agent': 'TunisiaWNT/1.0 (squad portal)' }, next: { revalidate: 86400 } }
    )
    if (!res.ok) return { ...empty, url }
    const html = (await res.json())?.parse?.text?.['*'] || ''
    if (!html) return { ...empty, url }
    const $ = cheerio.load(html)

    const last: WikiMatch[] = []
    const goals = new Map<string, number>()
    $('table.tmpl-football-box-collapsible').each((_, table) => {
      const rows = $(table).find('tr')
      const first = rows.eq(0).find('th,td').map((__, c) => $(c).text().replace(/\s+/g, ' ').trim()).get()
      if (first.length < 4) return
      const score = /(\d+)\s*[–-]\s*(\d+)/.exec(first[2] || '')
      if (!score) return
      const rawDate = String(first[0] || '').replace(/\s*\d{1,2}:\d{2}.*$/, '').trim()
      const split = /^(\d{1,2}\s+\p{L}+(?:\s+\d{4})?)\s+(.+)$/u.exec(rawDate)
      last.push({
        date: split ? split[1] : rawDate,
        home: String(first[1] || ''), away: String(first[3] || ''),
        gf: Number(score[1]), ga: Number(score[2]),
        competition: split ? split[2] : '',
      })
      // Goalscorers live in the next row's first/third cell, e.g. "Pène 2', Diop 45'".
      const goalRow = rows.eq(1).find('th,td')
      for (const idx of [1, 3]) {
        const cell = (goalRow.eq(idx).text() || '').replace(/\{[^}]*\}/g, ' ')
        for (const m of cell.matchAll(/\b([A-Z][\p{L}'’.\-]*(?:\s+[A-Z][\p{L}'’.\-]*)*)\s*\d+(?:\+\d+)?['’]/gu)) {
          const name = m[1].trim()
          if (name.length >= 2 && name.length <= 30 && name !== 'Report') goals.set(name, (goals.get(name) || 0) + 1)
        }
      }
    })

    let topScorer = ''
    $('th').each((_, th) => {
      if (topScorer) return
      if (!/top scorer|top goalscorer/i.test($(th).text())) return
      const text = ($(th).next('td').text() || $(th).parent().text().replace($(th).text(), '')).replace(/\s+/g, ' ').trim()
      const m = /^(.+?)\s*\((\d+)\)/.exec(text)
      if (m) topScorer = `${m[1].trim()} (${m[2]})`
    })

    const players: WikiPlayer[] = [...goals.entries()]
      .sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([name, g]) => ({ name, goals: g }))

    return { last: last.slice(0, 5), players, topScorer, url }
  } catch {
    return { ...empty, url }
  }
}
