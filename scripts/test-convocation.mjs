import assert from 'node:assert/strict'
import { groupPlayers, staffList, buildConvocationText, buildConvocationPdf, pdfSafe, dateRange } from '../lib/convocation.ts'

const members = [
  { id: 1, name: 'Zeineb', role: 'PLAYERS', position: 'FORWARD', club: 'ASF' },
  { id: 2, name: 'Amira', role: 'PLAYERS', position: 'GOALKEEPER' },
  { id: 3, name: 'Nour', role: 'PLAYERS', position: 'FORWARD' },
  { id: 4, name: 'Rim', role: 'PLAYERS' },                       // no position -> OTHER, last
  { id: 9, name: 'Coach Sami', role: 'STAFF', position: 'HEAD COACH' },
]
const camp = { name: 'Camp Tunis', location: 'Tunis', country: 'Tunisia', startDate: '2026-12-10', endDate: '2026-12-15',
  players: [1, 2, 3, 4, 999], staff: [9], staffRoles: [{ memberId: 9, role: 'Head coach' }] }

const g = groupPlayers(camp, members)
assert.deepEqual(g.map(x => x.key), ['GOALKEEPER', 'FORWARD', 'OTHER'])          // fixed order, empty groups dropped
assert.deepEqual(g[1].players.map(p => p.name), ['Nour', 'Zeineb'])              // sorted by name inside a group
assert.equal(g.flatMap(x => x.players).length, 4)                                // unknown id 999 skipped
assert.deepEqual(staffList(camp, members), [{ name: 'Coach Sami', role: 'Head coach' }])

assert.equal(dateRange(camp, 'en'), '10 December 2026 to 15 December 2026')
assert.equal(dateRange({ ...camp, endDate: '2026-12-10' }, 'fr'), '10 décembre 2026')
assert.equal(dateRange({ ...camp, startDate: '' , endDate: ''}, 'en'), '')

const txt = buildConvocationText(camp, members, 'en')
assert.ok(txt.includes('*CALL-UP SHEET*') && txt.includes('- Amira') && txt.includes('- Zeineb (ASF)'))
assert.ok(txt.includes('4 players called up') && txt.includes('Coach Sami - Head coach'))
assert.ok(buildConvocationText(camp, members, 'fr').includes('4 joueuses convoquées'))

assert.equal(pdfSafe('Amel ب Ñ'), 'Amel ? Ñ')                                    // Arabic replaced, Latin-1 kept

const pdf = await buildConvocationPdf(camp, members, 'fr')
assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), '%PDF-')
// many players -> must paginate without throwing, Arabic names must not crash
const many = Array.from({ length: 80 }, (_, i) => ({ id: 100 + i, name: i === 5 ? 'سارة' : `Player ${i}`, role: 'PLAYERS', position: 'DEFENDER' }))
const big = await buildConvocationPdf({ ...camp, players: many.map(m => m.id), staff: [] }, many, 'en')
assert.ok(big.length > pdf.length)
console.log('convocation tests passed')
