import { NextResponse } from 'next/server'
import { requireActiveUser, isAdmin, safeError } from '@/lib/api-auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { readPassportBirthdate } from '@/lib/passport-ocr'

export const runtime = 'nodejs'
export const maxDuration = 300

const BUCKET = 'members'

// Local OCR only. NO external model, NO API key. The passport image is read in
// process (tesseract.js + sharp) and ONLY the date of birth is taken out —
// from the machine-readable zone with ICAO check digits where possible, else a
// printed date on a page recognisably a document. Nothing else on the document
// is recorded or stored anywhere, and the raw OCR text is never returned.
function sniffImage(b: Uint8Array): string | null {
  const ascii = (from: number, n: number) => String.fromCharCode(...b.slice(from, from + n))
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp'
  return null
}

// Plausibility: a senior/U-20/U-17 women's player or staff member is between 12 and 60.
function plausible(iso: string): boolean {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return false
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--
  return d < now && age >= 12 && age <= 60
}

// Reads ONE member's passport and fills in her birthdate if it is missing.
// Admin-only: passports are identity documents and this writes to the roster.
export async function POST(req: Request) {
  try {
    const auth = await requireActiveUser(req)
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
    if (!isAdmin(auth.caller)) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY is missing on the server.', code: 'no_service_key' }, { status: 503 })
    }
    const rl = await checkRateLimit(`fix-birthday:${auth.caller.id}`, { limit: 60, windowSeconds: 600 })
    if (!rl.ok) return NextResponse.json({ error: 'Too many requests, please try again shortly' }, { status: 429 })

    const { memberId } = await req.json().catch(() => ({}))
    if (!memberId) return NextResponse.json({ error: 'No memberId' }, { status: 400 })

    const { data: m, error } = await supabaseAdmin
      .from('members')
      .select('id, name, birthdate, passport_image')
      .eq('id', Number(memberId))
      .maybeSingle()
    if (error) {
      console.error('fix-birthday db error', error)
      return NextResponse.json({ error: `Could not read the member: ${error.message || String(error)}` }, { status: 500 })
    }
    if (!m) return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    if (m.birthdate) return NextResponse.json({ skipped: true, name: m.name, birthdate: m.birthdate })
    const passportPath = m.passport_image
    if (!passportPath) return NextResponse.json({ skipped: true, name: m.name, birthdate: null, reason: 'no_passport' })

    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(String(passportPath), 300)
    if (signErr || !signed?.signedUrl) return NextResponse.json({ error: 'Could not open the passport' }, { status: 500 })

    const bytes = new Uint8Array(await (await fetch(signed.signedUrl)).arrayBuffer())
    const media = sniffImage(bytes)
    if (!media) return NextResponse.json({ error: 'Passport is not a supported image' }, { status: 415 })

    // ── local OCR, no API ──────────────────────────────────────────────────
    let read
    try {
      read = await readPassportBirthdate(Buffer.from(bytes))
    } catch (e) {
      console.error('fix-birthday local OCR failed', e)
      return NextResponse.json({ name: m.name, birthdate: null, reason: 'unreadable' }, { status: 200 })
    }
    const iso = read.birthdate
    // Safe to write only if the date itself is provably correct (MRZ date-of-birth
    // check digit) or it is a printed date on a recognisable document — never a
    // bare OCR guess. Plausibility still applies.
    const trusted = read.source === 'mrz' ? read.dobCheckOk : read.source === 'printed'
    if (!iso || !trusted || !plausible(iso)) return NextResponse.json({ name: m.name, birthdate: null, reason: 'unreadable' })

    // The roster stores dates as DD/MM/YYYY (that is what the age calculator parses).
    const [y, mo, d] = iso.split('-')
    const formatted = `${d}/${mo}/${y}`
    const { error: upErr } = await supabaseAdmin.from('members').update({ birthdate: formatted }).eq('id', m.id)
    if (upErr) return NextResponse.json({ error: 'Could not save the birthdate' }, { status: 500 })
    return NextResponse.json({ name: m.name, birthdate: formatted, verified: read.verified, source: read.source })
  } catch (e) {
    return NextResponse.json({ error: safeError(e) }, { status: 500 })
  }
}
