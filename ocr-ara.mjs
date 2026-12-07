import { createWorker } from 'tesseract.js'
import fs from 'node:fs'

const input = process.argv[2]
const out = process.argv[3] || 'C:/Users/user/AppData/Local/Temp/opencode/ocr_out.png'

// Download image if URL, otherwise use local file
if (input.startsWith('http')) {
  const res = await fetch(input, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  const buf = Buffer.from(await res.arrayBuffer())
  fs.writeFileSync(out, buf)
  console.log('downloaded', buf.length, 'bytes')
} else {
  fs.copyFileSync(input, out)
  console.log('copied local file')
}

const worker = await createWorker(['ara', 'eng'], 1, {
  langPath: 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main',
  cachePath: 'C:/Users/user/AppData/Local/Temp/opencode/tessdata',
  gzip: false,
})
const { data } = await worker.recognize(out)
console.log('=== OCR TEXT (ara+eng) ===')
console.log(data.text)
await worker.terminate()
