import { NextResponse } from 'next/server'
import { requireActiveUser, can, safeError } from '@/lib/api-auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { askClaudeTool } from '@/lib/anthropic-tool'

export const runtime = 'nodejs'
export const maxDuration = 60

const MODEL = process.env.CV_PARSE_MODEL || 'claude-sonnet-5'

const TOOL = {
  name: 'arabic_names',
  description: 'Return the Arabic form of each player name and club.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'number' }, nameAr: { type: 'string' }, teamAr: { type: 'string' } },
          required: ['id', 'nameAr', 'teamAr'],
        },
      },
    },
    required: ['items'],
  },
}

// Arabic spelling of player names and clubs for convocation letters. The browser
// shows the result in editable fields, so a person always checks it before use.
export async function POST(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    if (!can(auth.caller, 'convocation')) return NextResponse.json({ error: 'Permission denied' }, { status: 403 })
    if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'not configured', code: 'not_configured' }, { status: 503 })
    const rl = await checkRateLimit(`translate-names:${auth.caller.id}`, { limit: 30, windowSeconds: 600 })
    if (!rl.ok) return NextResponse.json({ error: 'Too many requests, please try again shortly' }, { status: 429 })

    const body: any = await req.json().catch(() => null)
    const input = (Array.isArray(body?.items) ? body.items : []).slice(0, 80)
      .map((x: any) => ({ id: Number(x?.id), name: String(x?.name || '').slice(0, 80), team: String(x?.team || '').slice(0, 80) }))
      .filter((x: any) => Number.isFinite(x.id))
    if (!input.length) return NextResponse.json({ items: [] })

    const res = await askClaudeTool({
      tool: TOOL, label: 'translate-names', model: MODEL, maxTokens: 3000, timeoutMs: 50_000,
      content: 'These are Tunisian women football players and their clubs, written in Latin letters (French spelling). For each, give the Arabic spelling as used in official Tunisian documents (names transliterated the usual Tunisian way; clubs by their official Arabic name, e.g. Club Africain = النادي الإفريقي). Return every id. Keep the Arabic short and exact, no extra words.\n\n' + JSON.stringify(input),
    })
    if (!res.ok) return NextResponse.json({ error: 'unavailable' }, { status: 502 })
    const items = (Array.isArray(res.input?.items) ? res.input.items : [])
      .map((x: any) => ({ id: Number(x?.id), nameAr: typeof x?.nameAr === 'string' ? x.nameAr.trim() : '', teamAr: typeof x?.teamAr === 'string' ? x.teamAr.trim() : '' }))
      .filter((x: any) => Number.isFinite(x.id) && x.nameAr)
    return NextResponse.json({ items })
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}
