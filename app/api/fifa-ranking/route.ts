import { NextResponse } from 'next/server'
import { requireActiveUser, isAdmin, safeError } from '@/lib/api-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { SEED_DATE, SEED_ROWS, SEED_SOURCE } from '@/lib/fifa-ranking-seed'
import { findRankingDate, looksComplete, ourPlace, parseRanking, type RankRow } from '@/lib/fifa-ranking'

export const runtime = 'nodejs'
export const maxDuration = 30

// FIFA offers no public data feed and its own data endpoint is closed to automated access,
// so the table is read from a site that republishes it. Change SOURCE here if it ever breaks.
const SOURCE = { name: 'globalfootballrankings.com', url: 'https://globalfootballrankings.com/rankings/fifa-world-ranking/women' }
const ROW_ID = 'women'
const REFRESH_AFTER_MS = 12 * 3600_000   // look for a new ranking twice a day at most
const RETRY_AFTER_MS = 3 * 3600_000      // after a failed attempt, wait before trying again

const view = (r: any, extra: Record<string, unknown> = {}) => {
  const place = r?.rows?.length ? ourPlace(r.rows as RankRow[]) : null
  return { place, table: r?.rows?.length ? (r.rows as RankRow[]).map(x => ({ rank: x.rank, team: x.team, points: x.points })) : [], date: r?.ranking_date ?? null, source: r?.source ?? null, fetchedAt: r?.fetched_at ?? null, error: r?.last_error ?? null, ...extra }
}

type Row = { rows: RankRow[]; ranking_date: string | null; source: string | null; fetched_at: string | null; last_attempt: string | null; last_error: string | null }
const seedRow = (): Row => ({ rows: SEED_ROWS, ranking_date: SEED_DATE, source: SEED_SOURCE, fetched_at: null, last_attempt: null, last_error: null })
// What this server instance last knew, so the page still works if the database is unreachable.
let memo: Row | null = null

async function readRow(): Promise<Row> {
  try {
    const { data, error } = await supabaseAdmin.from('fifa_ranking').select('*').eq('id', ROW_ID).maybeSingle()
    if (error) throw error
    if (data) { memo = data as Row; return memo }
  } catch { /* fall through to memory / starting snapshot */ }
  return memo ?? seedRow()
}

async function refreshFromSource(): Promise<{ ok: boolean; error?: string }> {
  const now = new Date().toISOString()
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    let html = ''
    try {
      const res = await fetch(SOURCE.url, { signal: ctrl.signal, headers: { 'user-agent': 'TunisiaWNT-platform/1.0 (ranking card; once or twice a day)', accept: 'text/html' } })
      if (!res.ok) throw new Error(`source answered ${res.status}`)
      html = await res.text()
    } finally { clearTimeout(timer) }
    const rows = parseRanking(html)
    if (!looksComplete(rows)) throw new Error('the page layout changed (could not read the table)')
    const fresh = { rows, ranking_date: findRankingDate(html), source: SOURCE.name, fetched_at: now, last_attempt: now, last_error: null }
    memo = fresh
    await supabaseAdmin.from('fifa_ranking').upsert({ id: ROW_ID, ...fresh }).then(() => null, () => null)
    return { ok: true }
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 200)
    memo = { ...(memo ?? seedRow()), last_attempt: now, last_error: msg }
    await supabaseAdmin.from('fifa_ranking').update({ last_attempt: now, last_error: msg }).eq('id', ROW_ID).then(() => null, () => null)
    return { ok: false, error: msg }
  }
}

export async function GET(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    let row = await readRow()
    const age = row?.fetched_at ? Date.now() - Date.parse(row.fetched_at) : Infinity
    const sinceTry = row?.last_attempt ? Date.now() - Date.parse(row.last_attempt) : Infinity
    if (age > REFRESH_AFTER_MS && sinceTry > RETRY_AFTER_MS) {
      await refreshFromSource()
      row = memo ?? row
    }
    return NextResponse.json(view(row, { canPaste: isAdmin(auth.caller) }))
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}

// Admin fallback: paste the table from any ranking page if the automatic read ever fails.
export async function POST(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    if (!isAdmin(auth.caller)) return NextResponse.json({ error: 'Permission denied' }, { status: 403 })
    const body: any = await req.json().catch(() => null)
    const text = typeof body?.text === 'string' ? body.text.slice(0, 400_000) : ''
    const rows = parseRanking(text)
    if (!looksComplete(rows)) return NextResponse.json({ error: `Could not read a full ranking table (found ${rows.length} rows, need the whole list including Tunisia).` }, { status: 422 })
    const now = new Date().toISOString()
    const fresh = { rows, ranking_date: findRankingDate(text) ?? now.slice(0, 10), source: `pasted by ${auth.caller.username}`, fetched_at: now, last_attempt: now, last_error: null }
    const { error } = await supabaseAdmin.from('fifa_ranking').upsert({ id: ROW_ID, ...fresh })
    if (error) throw error
    memo = fresh
    return NextResponse.json(view(fresh, { canPaste: true }))
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}
