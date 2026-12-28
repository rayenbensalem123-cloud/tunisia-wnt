import assert from 'node:assert/strict'
import { parseRanking, findRankingDate, ourPlace, looksComplete } from '../lib/fifa-ranking.ts'

const mk = (rank, team, conf, pts) => `<tr><td>${rank}</td><td><img alt="flag"> ${team}</td><td>${conf}</td><td>${pts}</td></tr>`
const html = '<p>Updated Dec 7, 2026</p><table>' + [
  mk(1, 'Spain', 'UEFA', '2,090.00'), mk(99, 'Malawi', 'CAF', '1,198.47'), mk(100, 'Kazakhstan', 'UEFA', '1,197.20'),
  mk(101, 'Vanuatu', 'OFC', '1,191.12'), mk(102, 'Malaysia', 'AFC', '1,184.46'), mk(103, 'Latvia', 'UEFA', '1,180.92'),
  mk(104, 'Bangladesh', 'AFC', '1,180.48'), mk(105, 'Tunisia', 'CAF', '1,174.49'), mk(106, 'Indonesia', 'AFC', '1,170.29'),
  mk(107, 'New Caledonia', 'OFC', '1,169.80'), mk(108, 'Faroe Islands', 'UEFA', '1,168.21'), mk(109, 'Burkina Faso', 'CAF', '1,168.21'),
  mk(110, 'Bulgaria', 'UEFA', '1,166.44'), mk(111, 'Tanzania', 'CAF', '1,164.03'),
].join('') + '</table>'

const t = (n, f) => { f(); console.log('ok -', n) }

t('reads rank, team, points and confederation from an HTML table', () => {
  const rows = parseRanking(html)
  assert.equal(rows.length, 14)
  assert.deepEqual(rows.find(r => r.rank === 105), { rank: 105, team: 'Tunisia', points: 1174.49, conf: 'CAF' })
})
t('reads pasted text (tab separated, with change column)', () => {
  const text = '105\tTunisia\t1174.49\t▲ 2\tCAF\n106\tIndonesia\t1170.29\t-1\tAFC\nnot a row'
  const rows = parseRanking(text)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].team, 'Tunisia')
  assert.equal(rows[1].points, 1170.29)
})
t('finds the ranking date', () => assert.equal(findRankingDate(html), '2026-12-07'))
t('picks 5 above, 5 below and the Africa rank', () => {
  const p = ourPlace(parseRanking(html))
  assert.equal(p.worldRank, 105)
  assert.deepEqual(p.above.map(r => r.rank), [100, 101, 102, 103, 104])
  assert.deepEqual(p.below.map(r => r.rank), [106, 107, 108, 109, 110])
  assert.equal(p.africaRank, 2) // Malawi, then Tunisia (in this small sample)
})
t('also gives the 5 above/below among African teams', () => {
  const p = ourPlace(parseRanking(html))
  assert.deepEqual(p.africa.above.map(r => [r.team, r.africaRank]), [['Malawi', 1]])
  assert.deepEqual(p.africa.below.map(r => [r.team, r.africaRank]), [['Burkina Faso', 3], ['Tanzania', 4]])
})
t('a partial or changed page is not trusted', () => assert.equal(looksComplete(parseRanking(html)), false))
t('returns null when we are not in the table', () => assert.equal(ourPlace(parseRanking('1 Spain 2,090.00 UEFA')), null))
console.log('fifa ranking tests passed')

{
  const { estimateNext, findTeam, importanceOf } = await import('../lib/fifa-ranking.ts')
  const rows = [{ rank: 1, team: 'A', points: 1500 }, { rank: 2, team: 'Tunisia', points: 1200 }, { rank: 3, team: 'Jordan', points: 1200 }, { rank: 4, team: 'D', points: 1100 }]
  const e = estimateNext(rows, rows[1], rows[2], 15)
  assert.equal(e.win, 7.5); assert.equal(e.loss, -7.5); assert.equal(e.draw, 0)   // equal teams: even odds
  assert.equal(e.winRank, 2); assert.ok(estimateNext(rows, rows[1], rows[2], 15, 'home').win < e.win)                                                  // 1205 passes nobody but stays behind A
  assert.equal(findTeam(rows, ' jordan ')?.team, 'Jordan')
  assert.equal(importanceOf('Friendly').value, 15); assert.equal(importanceOf('AFCON qualifiers').value, 30); assert.equal(importanceOf('World Cup qualifiers').value, 45); assert.equal(importanceOf('WAFCON').value, 45)
  console.log('ok next-match estimate')
}
