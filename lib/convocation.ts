// Call-up sheet ("convocation") builder. Pure text builder + client-side PDF via pdf-lib.
// Labels are Latin only: pdf-lib's built-in fonts cannot draw Arabic, so "ar" falls back to French.

export type ConvLang = "en" | "fr"

export interface ConvCamp {
  name: string
  location?: string
  country?: string
  hotel?: string
  startDate?: string
  endDate?: string
  arrivalDate?: string
  departureDate?: string
  teamCategory?: string
  players: number[]
  staff?: number[]
  staffRoles?: { memberId: number; role: string }[]
}

export interface ConvMember { id: number; name: string; role?: string; position?: string; club?: string }

const L = {
  en: {
    title: "CALL-UP SHEET", team: "Tunisia Women's National Team", dates: "Dates", place: "Place", hotel: "Hotel",
    arrival: "Arrival", departure: "Departure", players: "Players", staff: "Staff", total: "players called up",
    GOALKEEPER: "Goalkeepers", DEFENDER: "Defenders", MIDFIELDER: "Midfielders", FORWARD: "Forwards", OTHER: "Players",
    to: "to",
  },
  fr: {
    title: "CONVOCATION", team: "Équipe nationale féminine de Tunisie", dates: "Dates", place: "Lieu", hotel: "Hôtel",
    arrival: "Arrivée", departure: "Départ", players: "Joueuses", staff: "Staff", total: "joueuses convoquées",
    GOALKEEPER: "Gardiennes", DEFENDER: "Défenseures", MIDFIELDER: "Milieux", FORWARD: "Attaquantes", OTHER: "Joueuses",
    to: "au",
  },
} as const

export const toConvLang = (lang: string): ConvLang => (lang === "en" ? "en" : "fr")

const POS_ORDER = ["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD", "OTHER"] as const
type PosKey = (typeof POS_ORDER)[number]

const posKey = (p?: string): PosKey => {
  const s = (p || "").toUpperCase()
  return (POS_ORDER as readonly string[]).includes(s) ? (s as PosKey) : "OTHER"
}

/** Players called up by this camp, grouped by position in a fixed order. Unknown ids are skipped. */
export function groupPlayers(camp: ConvCamp, members: ConvMember[]): { key: PosKey; players: ConvMember[] }[] {
  const byId = new Map(members.map(m => [m.id, m]))
  const groups = new Map<PosKey, ConvMember[]>()
  for (const id of camp.players || []) {
    const m = byId.get(id)
    if (!m) continue
    const k = posKey(m.position)
    groups.set(k, [...(groups.get(k) || []), m])
  }
  return POS_ORDER.filter(k => groups.has(k)).map(k => ({
    key: k,
    players: (groups.get(k) as ConvMember[]).slice().sort((a, b) => a.name.localeCompare(b.name)),
  }))
}

export function staffList(camp: ConvCamp, members: ConvMember[]): { name: string; role: string }[] {
  const byId = new Map(members.map(m => [m.id, m]))
  const roles = new Map((camp.staffRoles || []).map(r => [r.memberId, r.role]))
  return (camp.staff || []).flatMap(id => {
    const m = byId.get(id)
    return m ? [{ name: m.name, role: roles.get(id) || m.position || m.role || "" }] : []
  })
}

const fmtDate = (iso?: string, lang: ConvLang = "fr"): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || ""
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  })
}

export function dateRange(camp: ConvCamp, lang: ConvLang): string {
  const a = fmtDate(camp.startDate, lang), b = fmtDate(camp.endDate, lang)
  if (a && b && camp.endDate !== camp.startDate) return `${a} ${L[lang].to} ${b}`
  return a || b
}

const placeOf = (camp: ConvCamp) => [camp.location, camp.country].filter(Boolean).join(", ")

/** Plain-text message, ready to paste into WhatsApp. */
export function buildConvocationText(camp: ConvCamp, members: ConvMember[], lang: ConvLang): string {
  const t = L[lang]
  const lines: string[] = [`*${t.title}*`, `${t.team}`, "", `*${camp.name}*`]
  const dr = dateRange(camp, lang)
  if (dr) lines.push(`${t.dates}: ${dr}`)
  if (placeOf(camp)) lines.push(`${t.place}: ${placeOf(camp)}`)
  if (camp.hotel) lines.push(`${t.hotel}: ${camp.hotel}`)
  if (camp.arrivalDate) lines.push(`${t.arrival}: ${fmtDate(camp.arrivalDate, lang)}`)
  if (camp.departureDate) lines.push(`${t.departure}: ${fmtDate(camp.departureDate, lang)}`)
  const groups = groupPlayers(camp, members)
  const total = groups.reduce((n, g) => n + g.players.length, 0)
  for (const g of groups) {
    lines.push("", `*${t[g.key]}*`)
    g.players.forEach(p => lines.push(`- ${p.name}${p.club ? ` (${p.club})` : ""}`))
  }
  const staff = staffList(camp, members)
  if (staff.length) {
    lines.push("", `*${t.staff}*`)
    staff.forEach(s => lines.push(`- ${s.name}${s.role ? ` - ${s.role}` : ""}`))
  }
  lines.push("", `${total} ${t.total}`)
  return lines.join("\n")
}

/** Built-in PDF fonts only cover WinAnsi: replace anything else so drawText never throws. */
export const pdfSafe = (s: string): string => (s || "").replace(/[^\x20-\x7E -ÿ]/g, "?")

export async function buildConvocationPdf(camp: ConvCamp, members: ConvMember[], lang: ConvLang): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const t = L[lang]
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const red = rgb(0.89, 0.02, 0.07), ink = rgb(0.1, 0.1, 0.1), dim = rgb(0.4, 0.4, 0.4)
  const W = 595, H = 842, M = 48
  let page = doc.addPage([W, H])
  let y = H - M

  const ensure = (need: number) => {
    if (y - need < M) { page = doc.addPage([W, H]); y = H - M }
  }
  const text = (s: string, x: number, size: number, f = font, color = ink) => {
    page.drawText(pdfSafe(s), { x, y, size, font: f, color })
  }

  page.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: red })
  y -= 18
  text(t.title, M, 24, bold, red); y -= 18
  text(t.team, M, 11, font, dim); y -= 30
  text(camp.name || "-", M, 18, bold); y -= 24

  const info: [string, string][] = [
    [t.dates, dateRange(camp, lang)], [t.place, placeOf(camp)], [t.hotel, camp.hotel || ""],
    [t.arrival, fmtDate(camp.arrivalDate, lang)], [t.departure, fmtDate(camp.departureDate, lang)],
  ]
  for (const [k, v] of info) {
    if (!v) continue
    ensure(18)
    text(k.toUpperCase(), M, 8, bold, dim)
    text(v, M + 90, 11)
    y -= 18
  }
  y -= 8

  const section = (title: string) => {
    ensure(40)
    page.drawLine({ start: { x: M, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.6, color: red })
    y -= 12
    text(title.toUpperCase(), M, 10, bold, red)
    y -= 18
  }

  const groups = groupPlayers(camp, members)
  let n = 0
  for (const g of groups) {
    section(t[g.key])
    for (const p of g.players) {
      ensure(16)
      n += 1
      text(String(n).padStart(2, "0"), M, 9, bold, dim)
      text(p.name, M + 26, 11)
      if (p.club) text(p.club, M + 300, 9, font, dim)
      y -= 16
    }
    y -= 6
  }
  const staff = staffList(camp, members)
  if (staff.length) {
    section(t.staff)
    for (const s of staff) {
      ensure(16)
      text(s.name, M + 26, 11)
      if (s.role) text(s.role, M + 300, 9, font, dim)
      y -= 16
    }
  }
  ensure(30)
  y -= 10
  text(`${n} ${t.total}`, M, 10, bold, dim)

  return doc.save()
}
