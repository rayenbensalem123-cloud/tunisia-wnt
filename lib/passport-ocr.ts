// Local passport OCR — NO external API.
//
// The `tesseract.js` WASM engine runs in-process; `sharp` prepares the image.
// English only (the machine-readable zone is Latin). Traineddata is fetched
// once per cold start (tesseract.js default) and cached in os.tmpdir().
import { existsSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { PSM } from 'tesseract.js'
import { bestMrz, printedBirthdate, looksLikeDocument, type MrzResult } from './mrz-extract'

const TESSDATA_REMOTE = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main'

// tesseract.js PSM constants we need.
const PSM_SINGLE_BLOCK = PSM.SINGLE_BLOCK
const PSM_SINGLE_COLUMN = PSM.SINGLE_COLUMN
const PSM_SINGLE_LINE = PSM.SINGLE_LINE
const PSM_SPARSE_TEXT = PSM.SPARSE_TEXT

interface Variant { png: Buffer; psm: PSM }

/** Several OCR-prepared images, because no single setting wins across all scans. */
async function renderVariants(buf: Buffer): Promise<Variant[]> {
  const base = sharp(buf).rotate() // auto-orient EXIF
  const meta = await base.clone().metadata()
  const w = meta.width || 1200, h = meta.height || 1600
  const gray = await base.clone().grayscale().normalize().png().toBuffer()

  const variants: Variant[] = []
  for (const scale of [1, 1.8]) {
    const png = await sharp(gray).resize({ width: Math.max(1, Math.round(w * scale)) }).png().toBuffer()
    variants.push({ png, psm: PSM_SINGLE_BLOCK }, { png, psm: PSM_SINGLE_COLUMN })
  }

  // The MRZ sits in the lowest part of a data page. Crop + upscale that band —
  // what makes the check digits come out right.
  for (const top of [0.72, 0.80]) {
    const bandTop = Math.round(h * top)
    const bandH = Math.max(1, h - bandTop)
    const png = await sharp(gray)
      .extract({ left: 0, top: bandTop, width: w, height: bandH })
      .resize({ width: Math.max(1, Math.round(w * 3)) })
      .png().toBuffer()
    variants.push({ png, psm: PSM_SINGLE_BLOCK }, { png, psm: PSM_SINGLE_LINE })
  }
  return variants
}

/**
 * Fallback for scans where the MRZ is not where a data page normally puts it:
 * sweep the whole page in overlapping strips at high scale + extra band crops.
 */
async function thoroughVariants(buf: Buffer): Promise<Variant[]> {
  const base = sharp(buf).rotate()
  const meta = await base.clone().metadata()
  const w = meta.width || 1200, h = meta.height || 1600
  const big = await base.clone().grayscale().normalize().resize({ width: Math.max(1, Math.round(w * 2.5)) }).png().toBuffer()
  const bigMeta = await sharp(big).metadata()
  const bw = bigMeta.width || Math.round(w * 2.5), bh = bigMeta.height || Math.round(h * 2.5)

  const out: Variant[] = []
  const n = 6
  for (let i = 0; i < n; i++) {
    const y0 = Math.round(bh * i / n)
    const y1 = Math.min(bh, Math.round(bh * (i + 1) / n) + Math.round(bh * 0.02))
    const png = await sharp(big).extract({ left: 0, top: y0, width: bw, height: Math.max(1, y1 - y0) }).png().toBuffer()
    out.push({ png, psm: PSM_SINGLE_BLOCK }, { png, psm: PSM_SINGLE_LINE }, { png, psm: PSM_SPARSE_TEXT })
  }
  for (const top of [0.50, 0.58, 0.64, 0.86, 0.92]) {
    const bandTop = Math.round(h * top)
    const bandH = Math.max(1, h - bandTop)
    const png = await sharp(buf).rotate().grayscale().normalize()
      .extract({ left: 0, top: bandTop, width: w, height: bandH })
      .resize({ width: Math.max(1, Math.round(w * 3)) }).png().toBuffer()
    out.push({ png, psm: PSM_SINGLE_BLOCK }, { png, psm: PSM_SINGLE_LINE })
  }
  return out
}

export interface PassportRead {
  /** ISO YYYY-MM-DD or null. */
  birthdate: string | null
  /** true when the MRZ check digits fully agree. */
  verified: boolean
  /** the date-of-birth group's own check digit agrees — the date is provably correct. */
  dobCheckOk: boolean
  source: 'mrz' | 'printed' | 'none'
  /** Every OCR pass concatenated (for debugging; never returned to clients). */
  text?: string
}

/** Read a date of birth from passport image bytes. No model, no API, no network. */
export async function readPassportBirthdate(buf: Buffer): Promise<PassportRead> {
  // Dynamically imported so the tesseract worker/core are not pulled into the
  // main route graph; `logger` is silenced. Same proven pattern as lib/ocr.ts.
  const { createWorker } = await import('tesseract.js')
  // Vendored eng.traineddata (tessdata_fast) — no cold-start download; cache a
  // writable copy in tmp; remote GitHub as a fallback if the bundle omits it.
  const vendored = path.join(process.cwd(), 'public', 'tessdata')
  const langPath = existsSync(path.join(vendored, 'eng.traineddata')) ? vendored : TESSDATA_REMOTE
  const cachePath = await mkdtemp(path.join(tmpdir(), 'tess-'))
  const worker = await createWorker('eng', 1, { logger: () => {}, langPath, cachePath, gzip: false })
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' })
    const texts: string[] = []

    for (const v of await renderVariants(buf)) {
      await worker.setParameters({ tessedit_pageseg_mode: v.psm })
      const { data } = await worker.recognize(v.png)
      texts.push(data.text)
    }

    let best: MrzResult | null = bestMrz(texts)

    // Full sweep only if the date of birth is not already provably read —
    // a partial score on OTHER fields is not a reason to stop.
    if (!best || (!best.dobCheckOk && best.score < 3)) {
      for (const v of await thoroughVariants(buf)) {
        await worker.setParameters({ tessedit_pageseg_mode: v.psm })
        const { data } = await worker.recognize(v.png)
        texts.push(data.text)
      }
      best = bestMrz(texts)
    }

    const page = texts.join('\n')

    if (best) return { birthdate: best.birthdate, verified: best.verified, dobCheckOk: best.dobCheckOk, source: 'mrz', text: page }

    // No readable MRZ. Only carry on if the page is still recognisably a document.
    if (looksLikeDocument(page)) {
      const dob = printedBirthdate(page)
      if (dob) return { birthdate: dob, verified: false, dobCheckOk: false, source: 'printed', text: page }
    }
    return { birthdate: null, verified: false, dobCheckOk: false, source: 'none', text: page }
  } finally {
    await worker.terminate()
  }
}
