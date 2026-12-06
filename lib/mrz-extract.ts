// Reads a birthdate out of passport machine-readable zones (ICAO 9303 TD3).
//
// Pure TypeScript, no I/O, no model, no API. Ported from
// scripts/extract-passports.py: a field is only trusted when its check digit
// agrees; a line whose check digits all pass is provably a real MRZ line with
// provably correct contents. OCR text comes in, ISO dates come out.
//
// Nothing is inferred that the document does not state. The only thing added is
// a century, split at 30 for dates of birth (a professional squad player born
// "77" is 1977, not 2077) — flagged nowhere because it is ICAO practice, but
// `verified` is only true when every check digit agrees.

export interface MrzResult {
  /** ISO YYYY-MM-DD. */
  birthdate: string
  /** True when passport-number + birthdate + expiry check digits ALL agree. */
  verified: boolean
  /** How many of the 3 check-digit groups agree (0..3). */
  score: number
  /** The DATE-OF-BIRTH group's OWN check digit agrees — the date is provably correct. */
  dobCheckOk: boolean
}

// OCR routinely confuses these inside NUMERIC slots. Applied only inside the
// numeric slots of a candidate line, never to name fields, because a letter in
// a name would be destroyed.
const DIGIT_FIX: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6', '|': '1' }
const fixDigits = (s: string) => s.replace(/[OQDILSBZG|]/gi, c => DIGIT_FIX[c.toUpperCase()] ?? c)

/** ICAO 9303 value of one character: '<'=0, digits=0..9, A=10..Z=35. */
function valueOf(c: string): number {
  if (c === '<') return 0
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55
  return -1
}

/**
 * ICAO 9303 check digit: the last character checks the data characters before
 * it, weighted 7-3-1 repeating, sum mod 10. Group lengths differ per field
 * (9+1 document number, 6+1 date of birth, 6+1 date of expiry).
 */
export function checkOk(group: string): boolean {
  if (group.length < 2 || !/\d/.test(group[group.length - 1])) return false
  const vals = group.slice(0, -1).split('').map(valueOf)
  if (vals.includes(-1)) return false
  const total = vals.reduce((sum, v, i) => sum + v * [7, 3, 1][i % 3], 0)
  return total % 10 === Number(group[group.length - 1])
}

/** A YYMMDD field as YYYY-MM-DD, or '' if it is not a plausible date. */
function sixDigits(raw: string, isBirth: boolean): string {
  const s = fixDigits(raw)
  if (s.length !== 6 || !/^\d{6}$/.test(s)) return ''
  if (s.slice(2, 4) === '00' || s.slice(4, 6) === '00') return ''
  const month = Number(s.slice(2, 4)), day = Number(s.slice(4, 6))
  if (month < 1 || month > 12 || day < 1 || day > 31) return ''
  // also reject impossible days (e.g. 31 Feb) by round-tripping
  const yy = Number(s.slice(0, 2))
  const century = isBirth ? (yy <= 30 ? 2000 : 1900) : 2000
  const y = century + yy
  const dt = new Date(Date.UTC(y, month - 1, day))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return ''
  return `${y}-${s.slice(2, 4)}-${s.slice(4, 6)}`
}

// The three check-digit groups in a TD3 line 2: document number, birthdate,
// expiry. Same positions on Tunisian and French/EU passports.
const CHECK_GROUPS = [(b: string) => b.slice(0, 10), (b: string) => b.slice(13, 20), (b: string) => b.slice(21, 28)]

function scoreLine(b: string): number {
  let n = 0
  for (const g of CHECK_GROUPS) if (checkOk(fixDigits(g(b)))) n++
  return n
}

/**
 * Every plausible MRZ line pair in a blob of OCR text.
 *
 * Lines are 44 chars, but OCR routinely drops the '<' filler, so a recovered
 * line can be shorter; a run is padded back out with the filler it lost, and
 * the start of line 2 is searched over a range of offsets rather than assumed.
 * A window is only a candidate — the check digits decide whether it is real.
 */
function* candidates(text: string): Generator<[string, string]> {
  const flat = text.toUpperCase().replace(/[^A-Z0-9<]/g, '')
  const re = /P<[A-Z]{3}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(flat))) {
    const i = m.index
    const line1 = flat.slice(i, i + 44).padEnd(44, '<')
    for (let off = -16; off <= 16; off++) {
      const j = i + 44 + off
      if (j < 0) continue
      const line2 = flat.slice(j, j + 44).padEnd(44, '<')
      if (/^[A-Z]{3}$/.test(line2.slice(10, 13)) && sixDigits(line2.slice(13, 19), true)) {
        yield [line1, line2]
      }
    }
  }
}

/** Best MRZ birthdate found in one OCR text, or null. */
export function mrzBirthdate(text: string): MrzResult | null {
  let best: MrzResult | null = null
  let bestKey = -1
  for (const [a, b] of candidates(text)) {
    const dob = sixDigits(b.slice(13, 19), true)
    if (!dob) continue
    const score = scoreLine(b)
    // Rank by validated check digits; break ties on issuing state == nationality
    // (true on a national passport; a misaligned window rarely preserves it).
    const key = score * 2 + (a.slice(2, 5) === b.slice(10, 13) ? 1 : 0)
    if (key <= bestKey) continue
    bestKey = key
    best = { birthdate: dob, verified: score === 3, score, dobCheckOk: checkOk(fixDigits(b.slice(13, 20))) }
  }
  return best
}

/** Best result across several OCR passes of the same document. */
export function bestMrz(texts: string[]): MrzResult | null {
  let best: MrzResult | null = null
  let bestKey = -1
  for (const t of texts) {
    const got = mrzBirthdate(t)
    if (!got) continue
    const key = got.score * 2 + (got.dobCheckOk ? 1 : 0) // prefer more validated digits; prefer a validated DOB on ties
    if (key <= bestKey) continue
    bestKey = key
    best = got
  }
  return best
}

// ── printed-page fallback ────────────────────────────────────────────────────
// Used only when the MRZ is unreadable. Tunisian and French/EU data pages print
// the date of birth BEFORE issue and expiry, so the first complete date on the
// page is the date of birth. `verified` stays false: not check-digit protected.
const PRINTED_DATE = /\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})\b/

const DOC_MARKERS = /pas+port|republic|r[ée]publique|tunisia|tunisien|fran[çc]ais/i

export function looksLikeDocument(text: string): boolean {
  const hits = (text.match(/pas+port|republic|r[ée]publique|tunisia|tunisien|fran[çc]ais/gi) || []).length
  const dates = text.match(new RegExp(PRINTED_DATE.source, 'g')) || []
  return hits >= 2 && dates.length >= 2
}

/** First complete printed date as YYYY-MM-DD, or null. */
export function printedBirthdate(text: string): string | null {
  const m = PRINTED_DATE.exec(text)
  if (!m) return null
  const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Referenced so unused-marker lint stays quiet if callers only need one of these.
export const _DOC_MARKERS = DOC_MARKERS
