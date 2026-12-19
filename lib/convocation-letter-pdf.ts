// PDF export for convocation letters — a real file, no print dialog.
//
// Each letter is drawn onto an off-screen canvas at A4 size, then the
// canvases are assembled into one PDF with pdf-lib (one page per player).
// Canvas is used on purpose: the platform's text engine applies Arabic
// shaping and bidi, which pdf-lib's built-in WinAnsi fonts cannot do, and
// it also keeps the FTF logo and the exact wording of
// convocationLetterLines (the same lines the DOCX builder uses).
import { convocationLetterLines, type ConvocationLetterInput } from "./convocation-letter"

const PAGE_W = 794 // A4 at 96dpi (px)
const PAGE_H = 1123
const MARGIN = 64
const SCALE = 2 // render sharper than screen for a crisp print
const PT_W = 595.28 // A4 in PDF points
const PT_H = 841.89

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise(resolve => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null) // a missing logo must not break export
    img.src = src
  })

/** Greedy word wrap using the canvas' own measurements. */
const wrap = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let cur = ""
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (!cur || ctx.measureText(t).width <= maxW) cur = t
    else { out.push(cur); cur = w }
  }
  if (cur) out.push(cur)
  return out
}

function renderLetter(input: ConvocationLetterInput, logo: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = PAGE_W * SCALE
  canvas.height = PAGE_H * SCALE
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("canvas unavailable")
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)

  const rtl = input.lang === "ar"
  ctx.direction = rtl ? "rtl" : "ltr"
  const serif = `"Times New Roman", "Traditional Arabic", serif`
  const ink = "#111111"
  const maxW = PAGE_W - MARGIN * 2
  const xL = rtl ? PAGE_W - MARGIN : MARGIN // body block edge (right in Arabic)
  let y = 52

  if (logo) {
    const h = 64
    const w = (logo.naturalWidth || logo.width) * (h / (logo.naturalHeight || logo.height || 1))
    ctx.drawImage(logo, (PAGE_W - w) / 2, y, w, h)
    y += h + 18
  }

  const font = (px: number, bold = false) => { ctx.font = `${bold ? "700" : "400"} ${px}px ${serif}` }

  for (const line of convocationLetterLines(input)) {
    switch (line.kind) {
      case "blank":
        y += 14
        break
      case "header":
        font(17, true); ctx.fillStyle = ink; ctx.textAlign = "center"
        ctx.fillText(line.text, PAGE_W / 2, y); y += 22
        break
      case "addr":
        font(12); ctx.fillStyle = "#333333"; ctx.textAlign = "center"
        ctx.fillText(line.text, PAGE_W / 2, y); y += 16
        break
      case "to":
        font(16); ctx.fillStyle = ink; ctx.textAlign = rtl ? "right" : "left"
        ctx.fillText(line.text, xL, y); y += 28
        break
      case "subject":
        font(16, true); ctx.fillStyle = ink; ctx.textAlign = rtl ? "right" : "left"
        ctx.fillText(line.text, xL, y); y += 32
        break
      case "body":
        font(16.5); ctx.fillStyle = ink; ctx.textAlign = rtl ? "right" : "left"
        for (const ln of wrap(ctx, line.text, maxW)) { ctx.fillText(ln, xL, y); y += 28 }
        y += 4
        break
      case "date":
        font(16); ctx.fillStyle = ink; ctx.textAlign = "right"
        ctx.fillText(line.text, PAGE_W - MARGIN, y); y += 24
        break
      case "sign":
        font(16, true); ctx.fillStyle = ink; ctx.textAlign = "right"
        ctx.fillText(line.text, PAGE_W - MARGIN, y); y += 24
        break
      case "title":
        font(20, true); ctx.fillStyle = ink; ctx.textAlign = "center"
        ctx.fillText(line.text, PAGE_W / 2, y); y += 30
        break
    }
  }
  return canvas
}

/** One PDF containing every letter, one page per player. */
export async function buildConvocationLettersPdf(inputs: ConvocationLetterInput[]): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib")
  const doc = await PDFDocument.create()
  const logo = await loadImage("/ftf-logo.png")
  for (const input of inputs) {
    const canvas = renderLetter(input, logo)
    const jpg = await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.92))
    const page = doc.addPage([PT_W, PT_H])
    page.drawImage(jpg, { x: 0, y: 0, width: PT_W, height: PT_H })
  }
  return doc.save()
}
