import JSZip from "jszip"

/**
 * Built-in convocation letter, used when no Word model is uploaded for a
 * player's language (the model flow in lib/docx-fill stays available and
 * takes precedence). One structured letter feeds both outputs — the DOCX
 * builder below and the printable HTML/PDF view on the convocations page —
 * so the two can never drift apart.
 *
 * The wording is a standard federation draft (header, call-up, release
 * request, signature block left blank). It is deliberately generic: clubs
 * already holding an official modèle keep uploading it as before.
 */
export type LetterLang = "fr" | "en" | "ar"

export interface ConvocationLetterInput {
  player: string
  team: string
  lang: LetterLang
  /** Locale-formatted date, prepared by the caller (Intl in the page). */
  dateLabel: string
}

export type LetterLineKind = "header" | "title" | "body" | "date" | "sign" | "blank"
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
      L("الجمهورية التونسية", "header"),
      L("وزارة الشباب والرياضة", "header"),
      L("الجامعة التونسية لكرة القدم", "header"),
      L("", "blank"),
      L("الاستدعاء", "title"),
      L("", "blank"),
      L(`تشرفت الجامعة التونسية لكرة القدم باستدعاء اللاعبة ${player} (النادي: ${team}) للمشاركة في التجمع القادم للمنتخب الوطني النسائي لكرة القدم.`, "body"),
      L("نرجو منكم التكرم بإخلاء سبيل اللاعبة المذكورة أعلاه خلال فترة التجمع حتى تتمكن من الالتحاق بالمنتخب الوطني في أفضل الظروف.", "body"),
      L("وتفضلوا بقبول فائق عبارات التقدير الرياضي.", "body"),
      L("", "blank"),
      L(`تونس في ${dateLabel}`, "date"),
      L("", "blank"),
      L("", "blank"),
      L("المدير الفني الوطني", "sign"),
      L("___________________________", "sign"),
    ]
  }
  if (lang === "en") {
    return [
      L("Republic of Tunisia", "header"),
      L("Ministry of Youth and Sports", "header"),
      L("Tunisian Football Federation", "header"),
      L("", "blank"),
      L("CONVOCATION", "title"),
      L("", "blank"),
      L(`The Tunisian Football Federation is pleased to call up the player ${player} (club: ${team}) to take part in the next training camp of the women's national football team.`, "body"),
      L("Please release the above-mentioned player for the duration of the camp so that she can join the national team in the best possible conditions.", "body"),
      L("Please accept, Madam/Sir, the assurance of our distinguished sporting regards.", "body"),
      L("", "blank"),
      L(`Tunis, ${dateLabel}`, "date"),
      L("", "blank"),
      L("", "blank"),
      L("The National Technical Director", "sign"),
      L("___________________________", "sign"),
    ]
  }
  return [
    L("République Tunisienne", "header"),
    L("Ministère de la Jeunesse et des Sports", "header"),
    L("Fédération Tunisienne de Football", "header"),
    L("", "blank"),
    L("CONVOCATION", "title"),
    L("", "blank"),
    L(`La Fédération Tunisienne de Football a l’honneur de convoquer la joueuse ${player} (club : ${team}) à participer au prochain rassemblement de l’équipe nationale féminine de football.`, "body"),
    L("Nous vous prions de bien vouloir libérer la joueuse susmentionnée aux dates du rassemblement afin qu’elle puisse rejoindre la sélection nationale dans les meilleures conditions.", "body"),
    L("Veuillez agréer, Madame, Monsieur, l’expression de nos salutations sportives distinguées.", "body"),
    L("", "blank"),
    L(`Tunis, le ${dateLabel}`, "date"),
    L("", "blank"),
    L("", "blank"),
    L("Le Directeur Technique National", "sign"),
    L("___________________________", "sign"),
  ]
}

// ── DOCX builder (minimal OOXML package, no template needed) ──────────────

const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

function paragraph(line: LetterLine): string {
  if (line.kind === "blank") return `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr></w:p>`
  const align =
    line.kind === "header" || line.kind === "title" ? "center" : line.kind === "body" ? "both" : "right"
  const size = line.kind === "title" ? 36 : line.kind === "header" ? 22 : 24
  const bold = line.kind === "title" || line.kind === "header" || line.kind === "sign"
  const font = line.rtl ? "Traditional Arabic" : "Times New Roman"
  const pPr = [
    `<w:jc w:val="${align}"/>`,
    `<w:spacing w:after="160" w:lineRule="auto"/>`,
    ...(line.rtl ? [`<w:bidi/>`] : []),
  ].join("")
  const rPr = [
    `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`,
    ...(bold ? [`<w:b/>`] : []),
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`,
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
