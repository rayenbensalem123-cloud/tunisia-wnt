import JSZip from "jszip"

/** One thing to find in the model and the text to put in its place. */
export interface Replacement { find: string; value: string }

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const xmlUnescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const TEXT_NODE = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g
const isPart = (name: string) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(name)

/**
 * Replace text across one XML part. Word often splits one visible word over
 * several runs ("{{pla" + "yer}}"), so matching is done on the joined text of all
 * text nodes and the replacement is written into the node where the match starts.
 */
export function fillPartXml(xml: string, reps: Replacement[]): { xml: string; count: number } {
  const nodes: { start: number; end: number; attrs: string; text: string }[] = []
  let m: RegExpExecArray | null
  TEXT_NODE.lastIndex = 0
  while ((m = TEXT_NODE.exec(xml))) {
    nodes.push({ start: m.index, end: m.index + m[0].length, attrs: m[1] || "", text: xmlUnescape(m[2]) })
  }
  if (!nodes.length) return { xml, count: 0 }
  let count = 0
  const list = reps.filter(r => r.find.trim())
  for (const r of list) {
    const re = new RegExp(escapeRe(r.find), "gi")
    for (;;) {
      const joined = nodes.map(n => n.text).join("")
      re.lastIndex = 0
      const hit = re.exec(joined)
      if (!hit) break
      const from = hit.index, to = from + hit[0].length
      let pos = 0, placed = false
      for (const n of nodes) {
        const a = pos, b = pos + n.text.length
        pos = b
        if (b <= from || a >= to) continue
        const cutA = Math.max(from, a) - a, cutB = Math.min(to, b) - a
        n.text = n.text.slice(0, cutA) + (placed ? "" : r.value) + n.text.slice(cutB)
        placed = true
      }
      count++
      if (count > 500) break
    }
  }
  let out = "", last = 0
  for (const n of nodes) {
    out += xml.slice(last, n.start)
    const attrs = /xml:space=/.test(n.attrs) ? n.attrs : `${n.attrs} xml:space="preserve"`
    out += `<w:t${attrs}>${xmlEscape(n.text)}</w:t>`
    last = n.end
  }
  out += xml.slice(last)
  return { xml: out, count }
}

/** Fill a .docx (as bytes) and return the new .docx bytes plus how many places were filled. */
export async function fillDocx(model: ArrayBuffer | Uint8Array, reps: Replacement[]): Promise<{ bytes: Uint8Array; count: number }> {
  const zip = await JSZip.loadAsync(model)
  let count = 0
  for (const name of Object.keys(zip.files)) {
    if (!isPart(name) || zip.files[name].dir) continue
    const xml = await zip.file(name)!.async("string")
    const res = fillPartXml(xml, reps)
    count += res.count
    if (res.count) zip.file(name, res.xml)
  }
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
  return { bytes, count }
}

/** Plain text of the model (one line per paragraph), to preview a filled letter. */
export async function docxText(model: ArrayBuffer | Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(model)
  const f = zip.file("word/document.xml")
  if (!f) return ""
  const xml = await f.async("string")
  return xml.split(/<\/w:p>/).map(p => {
    const parts: string[] = []
    let m: RegExpExecArray | null
    const re = new RegExp(TEXT_NODE.source, "g")
    while ((m = re.exec(p))) parts.push(xmlUnescape(m[2]))
    return parts.join("")
  }).filter(l => l.trim()).join("\n")
}

/** Which of the given words are present in the model (so the page can warn when none is found). */
export async function docxHas(model: ArrayBuffer | Uint8Array, words: string[]): Promise<Record<string, boolean>> {
  const text = (await docxText(model)).toLowerCase()
  return Object.fromEntries(words.map(w => [w, !!w.trim() && text.includes(w.toLowerCase())]))
}

export function safeFileName(s: string): string {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "file"
}
