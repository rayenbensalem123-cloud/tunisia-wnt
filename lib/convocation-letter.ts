import JSZip from "jszip"

/**
 * Built-in convocation letter, used when no Word model is uploaded for a
 * player's language (the model flow in lib/docx-fill stays available and
 * takes precedence). One structured letter feeds both outputs — the DOCX
 * builder below and the printable HTML/PDF view on the convocations page —
 * so the two can never drift apart.
 *
 * Layout mirrors the official FTF convocation (checked against a real
 * federation letter): FTF header with the El Menzah address block, the
 * addressee line carrying the CLUB, the "Objet" line carrying the PLAYER
 * name, then the body sentence repeating the player name, closing regards
 * and the Secretary General's signature block.
 */
export type LetterLang = "fr" | "en" | "ar"

export interface ConvocationLetterInput {
  player: string
  team: string
  lang: LetterLang
  /** Locale-formatted date, prepared by the caller (Intl in the page). */
  dateLabel: string
}

export type LetterLineKind =
  | "header" // federation name, centred, bold
  | "addr" // contact block under the header, small
  | "title" // reserved (unused currently, kept for symmetry)
  | "to" // addressee — carries the club
  | "subject" // "Objet :" — carries the player name
  | "body"
  | "date"
  | "sign"
  | "blank"
export interface LetterLine {
  text: string
  kind: LetterLineKind
  rtl: boolean
}

export function convocationLetterLines({ player, team, lang, dateLabel }: ConvocationLetterInput): LetterLine[] {
  const rtl = lang === "ar"
  const L = (text: string, kind: LetterLineKind): LetterLine => ({ text, kind, rtl })
  if (lang === "ar") {
    return [
      L("الجامعة التونسية لكرة القدم", "header"),
      L("ملعب المنزه الثاني — الملعب الأولمبي 1003 المنزه", "addr"),
      L("الهاتف: (‎+216) 71 793 760 / 761 / 767 — الفاكس: (‎+216) 71 783 843", "addr"),
      L("www.ftf.org.tu", "addr"),
      L("", "blank"),
      L(`إلى سمعة المدير الرياضي لنادي ${team}`, "to"),
      L("", "blank"),
      L(`الموضوع: استدعاء اللاعبة ${player}`, "subject"),
      L("", "blank"),
      L("سيادة المدير،", "body"),
      L(`يشرفنا أن نؤكد لكم استدعاء اللاعبة ${player} للمشاركة في التجمع التحضيري للمنتخب الوطني النسائي لكرة القدم.`, "body"),
      L("كما نرجو منكم التكرم بإبلاغ اللاعبة المذكورة بهذا الاستدعاء.", "body"),
      L("", "blank"),
      L("وتفضلوا بقبول فائق عبارات التقدير الرياضي.", "body"),
      L("", "blank"),
      L(`تونس في ${dateLabel}`, "date"),
      L("", "blank"),
      L("", "blank"),
      L("الأمين العام", "sign"),
      L("___________________________", "sign"),
    ]
  }
  if (lang === "en") {
    return [
      L("TUNISIAN FOOTBALL FEDERATION", "header"),
      L("Stade annexe d'El Menzah — Olympic City 1003 El Menzah", "addr"),
      L("Tel: (+216) 71 793 760 / 761 / 767 — Fax: (+216) 71 783 843", "addr"),
      L("www.ftf.org.tu", "addr"),
      L("", "blank"),
      L(`To the attention of the Sporting Director of ${team}`, "to"),
      L("", "blank"),
      L(`Subject: Convocation of the player ${player}`, "subject"),
      L("", "blank"),
      L("Dear Sir,", "body"),
      L(`We hereby confirm to you the convocation of the player ${player} to take part in the next training camp of the women's national football team.`, "body"),
      L("We therefore ask you to kindly inform the player of this convocation.", "body"),
      L("", "blank"),
      L("Please accept, Sir, the assurance of our best sporting regards.", "body"),
      L("", "blank"),
      L(`Tunis, ${dateLabel}`, "date"),
      L("", "blank"),
      L("", "blank"),
      L("The Secretary General", "sign"),
      L("___________________________", "sign"),
    ]
  }
  return [
    L("FÉDÉRATION TUNISIENNE DE FOOTBALL", "header"),
    L("Stade annexe d'El Menzah — Cité Olympique 1003 El Menzah", "addr"),
    L("Tél. : (+216) 71 793 760 / 761 / 767 — Fax : (+216) 71 783 843", "addr"),
    L("www.ftf.org.tu", "addr"),
    L("", "blank"),
    L(`A l'Attention de Monsieur le Directeur Sportif du ${team}`, "to"),
    L("", "blank"),
    L(`Objet : Convocation de la joueuse ${player}`, "subject"),
    L("", "blank"),
    L("Monsieur,", "body"),
    L(`Nous avons l'honneur de vous confirmer la convocation de la joueuse ${player} pour participer au prochain stage de préparation de l'Équipe Nationale Féminine.`, "body"),
    L("A cet effet, nous vous demandons de bien vouloir aviser la joueuse de cette convocation.", "body"),
    L("", "blank"),
    L("Veuillez agréer, Monsieur, nos meilleures salutations sportives.", "body"),
    L("", "blank"),
    L(`Tunis, le ${dateLabel}`, "date"),
    L("", "blank"),
    L("", "blank"),
    L("Le Secréttaire Général", "sign"),
    L("___________________________", "sign"),
  ]
}

// ── DOCX builder (minimal OOXML package, no template needed) ──────────────

const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

function paragraph(line: LetterLine): string {
  if (line.kind === "blank") return `<w:p><w:pPr><w:spacing w:after="120\"/></w:pPr></w:p>`
  const align =
    line.kind === "header" || line.kind === "title"
      ? "center"
      : line.kind === "body" || line.kind === "addr"
        ? line.rtl
          ? "right"
          : "both"
        : "right"
  const size =
    line.kind === "title" ? 36 : line.kind === "header" ? 28 : line.kind === "addr" ? 18 : line.kind === "subject" ? 24 : 24
  const bold = line.kind === "title" || line.kind === "header" || line.kind === "sign" || line.kind === "subject"
  const font = line.rtl ? "Traditional Arabic" : "Times New Roman"
  const pPr = [
    `<w:jc w:val="${align}\"/>`,
    `<w:spacing w:after="${line.kind === "addr" ? 40 : 160}\" w:lineRule="auto"/>`,
    ...(line.rtl ? [`<w:bidi/>`] : []),
  ].join("")
  const rPr = [
    `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`,
    ...(bold ? [`<w:b/>`] : []),
    `<w:sz w:val="${size}\"/>`,
    `<w:szCs w:val="${size}\"/>`,
    ...(line.rtl ? [`<w:rtl/>`] : []),
  ].join("")
  return `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${xmlEscape(line.text)}</w:t></w:r></w:p>`
}

export async function buildConvocationDocx(input: ConvocationLetterInput): Promise<Uint8Array> {
  const body = convocationLetterLines(input).map(paragraph).join("")
  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${body}` +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>` +
    `</w:body></w:document>`
  const zip = new JSZip()
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `</Types>`,
  )
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`,
  )
  zip.file("word/document.xml", documentXml)
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })
}
