// Run with:  node --import ./scripts/register-alias-loader.mjs scripts/convocation.test.ts
import assert from "node:assert/strict"
import JSZip from "jszip"
import { fillPartXml, fillDocx, docxText, docxHas, safeFileName } from "../lib/docx-fill"
import { arName, arClub } from "../lib/ar-names"

let n = 0
const t = (name: string, fn: () => void | Promise<void>) => Promise.resolve(fn()).then(() => { n++; console.log("ok -", name) })

const run = (s: string) => `<w:r><w:t>${s}</w:t></w:r>`
const para = (...runs: string[]) => `<w:p>${runs.join("")}</w:p>`

async function main() {
await t("fills a marker that Word split across several runs", () => {
  const xml = para(run("Dear {{pla"), run("yer}}, club "), run("{{te"), run("am}}"))
  const r = fillPartXml(xml, [{ find: "{{player}}", value: "Sarra" }, { find: "{{team}}", value: "BH" }])
  assert.equal(r.count, 2)
  assert.ok(!r.xml.includes("{{"))
  assert.match(r.xml.replace(/<[^>]+>/g, ""), /Dear Sarra, club BH/)
})

await t("matches markers case-insensitively and escapes XML characters", () => {
  const r = fillPartXml(para(run("{{Player}} / {{TEAM}}")), [{ find: "{{player}}", value: "A & B <x>" }, { find: "{{team}}", value: "C" }])
  assert.equal(r.count, 2)
  assert.ok(r.xml.includes("A &amp; B &lt;x&gt;"))
})

await t("leaves the text alone when a marker is missing", () => {
  const xml = para(run("No markers here"))
  const r = fillPartXml(xml, [{ find: "{{player}}", value: "X" }])
  assert.equal(r.count, 0)
  assert.equal(r.xml.replace(/<[^>]+>/g, ""), "No markers here")
})

await t("fills a real .docx (body and header) and reads it back", async () => {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document><w:body>${para(run("Convocation of {{player}}"), run(" from {{team}}"))}</w:body></w:document>`)
  zip.file("word/header1.xml", `<w:hdr>${para(run("{{team}}"))}</w:hdr>`)
  const model = await zip.generateAsync({ type: "uint8array" })
  assert.deepEqual(await docxHas(model, ["{{player}}", "{{team}}", "{{nope}}"]), { "{{player}}": true, "{{team}}": true, "{{nope}}": false })
  const out = await fillDocx(model, [{ find: "{{player}}", value: "Sarra" }, { find: "{{team}}", value: "BH" }])
  assert.equal(out.count, 3)
  assert.match(await docxText(out.bytes), /Convocation of Sarra from BH/)
})

await t("builds safe file names", () => {
  assert.ok(!/[\\/:*?"<>|]/.test(safeFileName('A/B:C*"D')))
})

await t("verified Tunisian women's clubs get their Arabic names", () => {
  assert.equal(arClub("BH"), "الجمعية الرياضية لبنك الإسكان")
  assert.equal(arClub("ASF SOUSSE"), "الجمعية الرياضية النسائية بسوسة")
  assert.equal(arClub("Jawhra sfax"), "الجوهرة الرياضية النسائية بصفاقس")
  assert.equal(arClub("BO U HAJ LA"), "الجمعية الرياضية النسائية ببوحجلة")
})

await t("transliterates names: known words use the dictionary, others get Arabic letters", () => {
  assert.equal(arName("Sarra Trabelsi"), "سارة الطرابلسي")
  const o = arName("Placeholder Zed")
  assert.match(o, /^[\u0600-\u06FF ]+$/)
  assert.equal(arName(""), "")
})

  console.log(`${n} tests passed`)
}
main().catch(e => { console.error(e); process.exit(1) })
