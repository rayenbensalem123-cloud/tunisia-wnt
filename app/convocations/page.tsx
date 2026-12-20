"use client"
import React, { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import JSZip from "jszip"
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Download, Eye, FileText, Plus, Search, Upload, X, AlertTriangle } from "lucide-react"
import { useTranslate } from "@/lib/language-context"
import { fetchMembers, fetchMyProfile } from "@/lib/app-data"
import { authHeaders } from "@/lib/auth-headers"
import { arClub, arName } from "@/lib/ar-names"
import { docxHas, docxText, fillDocx, safeFileName } from "@/lib/docx-fill"
import { buildConvocationDocx, convocationLetterLines } from "@/lib/convocation-letter"
import { buildConvocationLettersPdf } from "@/lib/convocation-letter-pdf"

type ModelLang = "ar" | "fr" | "en"
type Model = { name: string; b64: string }
type Row = { id: number; name: string; team: string; lang: ModelLang; nameAr?: string; teamAr?: string; arAuto?: boolean }
type ReviewItem = { key: string; title: string; fileName: string; text: string; bytes: Uint8Array }

const SELECTION_KEY = "wnt-conv-selection"
const LS = { model: (l: ModelLang) => `wnt-conv-model-${l}`, tokens: "wnt-conv-tokens", lang: "wnt-conv-lang" }
const LANGS: ModelLang[] = ["ar", "fr", "en"]

const S = {
  en: {
    back: "Back to the platform", title: "Convocation letters", sub: "Fill your letter models for each player and their club, then download them all.",
    s1: "1  Players called up", s1h: "Check each name and club, and choose the letter language for every player.",
    s2: "2  Letter models", s2h: "Optional — upload your own Word model for each language and the markers below are filled per player. Without a model, a standard built-in letter is generated for you.",
    s3: "3  Generate", count: (n: number) => `${n} letter(s) to generate`, add: "Add a player", search: "Search a player to add", none: "No player selected yet. Go back to the players list, tick the players and press “Send to convocation page”, or add them above.",
    player: "Player", team: "Team (club)", model: "Model", markerPlayer: "Marker for the player name", markerTeam: "Marker for the team name",
    upload: "Upload a model (.docx / .pdf)", replace: "Replace", noModel: "No model yet", found: "found", missing: "not found in the model",
    arabic: "Arabic", french: "French", english: "English", all: "Apply to all", preview: "Preview", generate: "Generate", generating: "Generating...",
    one: "Download the letter", many: "Download all letters (.zip)", needModels: "Upload the model for every language you chose.", needTeam: "A team is missing for:", remove: "Remove",
    doneN: (n: number) => `${n} letter(s) ready`, bad: "This file is not a Word (.docx) document.", closePrev: "Close", wrote: "Filled letter", fix: "Check these before generating",
    noAccess: "You do not have access to this page.", loading: "Loading...", warnMarker: "This model does not contain the marker, so nothing will be filled there.",
    format: "Format", word: "Word (.docx)", pdf: "PDF", pdfBtn: "Download the PDF",
    pdfHint: "Generates a real PDF file — one page per player, no model needed.",
    pdfDone: "PDF downloaded.",
    genFail: "Something went wrong while generating. Check the models and try again.",
    reviewTitle: "Review the letters", reviewSub: "Slide through every letter. Nothing is downloaded until you approve.", approve: "Approve and download", backEdit: "Back to edit",
    letterOf: (i: number, n: number) => `Letter ${i} of ${n}`, arName: "Name in Arabic", arTeam: "Club in Arabic", arHint: "Arabic letter — check the Arabic spelling.", prevL: "Previous", nextL: "Next",
    pdfModel: "This is a real PDF and it can’t be filled automatically. Upload the Word (.docx) version of your model, or use the built-in letter.",
  },
  fr: {
    back: "Retour à la plateforme", title: "Lettres de convocation", sub: "Remplissez vos modèles de lettre pour chaque joueuse et son club, puis téléchargez-les tous.",
    s1: "1  Joueuses convoquées", s1h: "Vérifiez chaque nom et chaque club, et choisissez la langue de la lettre pour chaque joueuse.",
    s2: "2  Modèles de lettre", s2h: "Facultatif — importez votre propre modèle Word pour chaque langue et les repères ci-dessous sont remplis pour chaque joueuse. Sans modèle, une lettre type intégrée est générée pour vous.",
    s3: "3  Générer", count: (n: number) => `${n} lettre(s) à générer`, add: "Ajouter une joueuse", search: "Rechercher une joueuse à ajouter", none: "Aucune joueuse sélectionnée. Retournez à la liste des joueuses, cochez-les et appuyez sur « Envoyer vers la page de convocation », ou ajoutez-les ci-dessus.",
    player: "Joueuse", team: "Équipe (club)", model: "Modèle", markerPlayer: "Repère du nom de la joueuse", markerTeam: "Repère du nom de l’équipe",
    upload: "Importer un modèle (.docx / .pdf)", replace: "Remplacer", noModel: "Pas encore de modèle", found: "trouvé", missing: "introuvable dans le modèle",
    arabic: "Arabe", french: "Français", english: "Anglais", all: "Appliquer à toutes", preview: "Aperçu", generate: "Générer", generating: "Génération...",
    one: "Télécharger la lettre", many: "Télécharger toutes les lettres (.zip)", needModels: "Importez le modèle de chaque langue choisie.", needTeam: "Équipe manquante pour :", remove: "Retirer",
    doneN: (n: number) => `${n} lettre(s) prête(s)`, bad: "Ce fichier n’est pas un document Word (.docx).", closePrev: "Fermer", wrote: "Lettre remplie", fix: "À vérifier avant de générer",
    noAccess: "Vous n’avez pas accès à cette page.", loading: "Chargement...", warnMarker: "Ce modèle ne contient pas le repère, rien ne sera rempli à cet endroit.",
    format: "Format", word: "Word (.docx)", pdf: "PDF", pdfBtn: "Télécharger le PDF",
    pdfHint: "Génère un vrai fichier PDF — une page par joueuse, aucun modèle requis.",
    pdfDone: "PDF téléchargé.",
    genFail: "Une erreur est survenue lors de la génération. Vérifiez les modèles puis réessayez.",
    reviewTitle: "Vérifier les lettres", reviewSub: "Faites défiler chaque lettre. Rien n’est téléchargé avant votre accord.", approve: "Approuver et télécharger", backEdit: "Retour à la modification",
    letterOf: (i: number, n: number) => `Lettre ${i} sur ${n}`, arName: "Nom en arabe", arTeam: "Club en arabe", arHint: "Lettre en arabe — vérifiez l’orthographe arabe.", prevL: "Précédente", nextL: "Suivante",
    pdfModel: "Ceci est un vrai PDF et il ne peut pas être rempli automatiquement. Importez la version Word (.docx) de votre modèle, ou utilisez la lettre intégrée.",
  },
  ar: {
    back: "العودة إلى المنصة", title: "رسائل الاستدعاء", sub: "املأ نماذج الرسائل لكل لاعبة ونادييها ثم نزّلها جميعًا.",
    s1: "1  اللاعبات المستدعَيات", s1h: "تحقق من كل اسم وكل نادٍ، واختر لغة الرسالة لكل لاعبة.",
    s2: "2  نماذج الرسائل", s2h: "اختياري — ارفع نموذج Word الخاص بك لكل لغة وتُملأ العلامات أدناه لكل لاعبة. بدون نموذج، تُنشأ رسالة قياسية مدمجة.",
    s3: "3  إنشاء", count: (n: number) => `${n} رسالة للإنشاء`, add: "إضافة لاعبة", search: "ابحث عن لاعبة لإضافتها", none: "لم يتم اختيار أي لاعبة. ارجع إلى قائمة اللاعبات وحدّدهن ثم اضغط «إرسال إلى صفحة الاستدعاءات»، أو أضفهن أعلاه.",
    player: "اللاعبة", team: "الفريق (النادي)", model: "النموذج", markerPlayer: "علامة اسم اللاعبة", markerTeam: "علامة اسم الفريق",
    upload: "رفع نموذج (.docx / .pdf)", replace: "استبدال", noModel: "لا يوجد نموذج بعد", found: "موجودة", missing: "غير موجودة في النموذج",
    arabic: "العربية", french: "الفرنسية", english: "الإنجليزية", all: "تطبيق على الجميع", preview: "معاينة", generate: "إنشاء", generating: "جارٍ الإنشاء...",
    one: "تنزيل الرسالة", many: "تنزيل كل الرسائل (.zip)", needModels: "ارفع نموذج كل لغة اخترتها.", needTeam: "الفريق ناقص لدى:", remove: "إزالة",
    doneN: (n: number) => `${n} رسالة جاهزة`, bad: "هذا الملف ليس مستند Word ‏(.docx).", closePrev: "إغلاق", wrote: "الرسالة بعد التعبئة", fix: "تحقق من هذا قبل الإنشاء",
    noAccess: "ليس لديك صلاحية الدخول إلى هذه الصفحة.", loading: "جارٍ التحميل...", warnMarker: "النموذج لا يحتوي هذه العلامة، لذلك لن يتم ملء شيء في ذلك المكان.",
    format: "الصيغة", word: "Word ‏(.docx)", pdf: "PDF", pdfBtn: "تنزيل ملف PDF",
    pdfHint: "ينشئ ملف PDF حقيقيًا — صفحة لكل لاعبة، لا حاجة إلى نموذج.",
    pdfDone: "تم تنزيل ملف PDF.",
    genFail: "حدث خطأ أثناء الإنشاء. تحقق من النماذج ثم حاول مجددًا.",
    reviewTitle: "مراجعة الرسائل", reviewSub: "تصفّح كل الرسائل. لن يتم تنزيل أي شيء قبل موافقتك.", approve: "موافقة وتنزيل", backEdit: "العودة للتعديل",
    letterOf: (i: number, n: number) => `الرسالة ${i} من ${n}`, arName: "الاسم بالعربية", arTeam: "النادي بالعربية", arHint: "رسالة عربية — تحقق من كتابة الاسم بالعربية.", prevL: "السابقة", nextL: "التالية",
    pdfModel: "هذا ملف PDF حقيقي ولا يمكن ملؤه تلقائيًا. ارفع نسخة Word ‏(.docx) من نموذجك، أو استخدم الرسالة المدمجة.",
  },
} as const

const b64ToBytes = (b64: string) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
const bytesToB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const lsGet = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* storage full or blocked: models just stay for this visit */ } }
const download = (blob: Blob, name: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

/** Renders a .docx exactly like a Word page: white A4 sheet on a grey desk. */
function PaperPreview({ bytes, fallback }: { bytes: Uint8Array; fallback: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setFailed(false)
    ;(async () => {
      try {
        const { renderAsync } = await import("docx-preview")
        if (!alive || !box.current) return
        box.current.replaceChildren()
        await renderAsync(bytes.slice().buffer as ArrayBuffer, box.current, undefined, { className: "docx", inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true })
        if (!alive || !box.current) return
        // shrink the A4 sheet to fit narrow screens
        const wrap = box.current.querySelector<HTMLElement>(".docx-wrapper")
        const sheet = box.current.querySelector<HTMLElement>("section.docx")
        if (wrap && sheet) { const k = Math.min(1, (box.current.clientWidth - 24) / sheet.offsetWidth); (wrap.style as any).zoom = String(k) }
      } catch { if (alive) setFailed(true) }
    })()
    return () => { alive = false }
  }, [bytes])
  return (
    <div className="flex-1 min-h-0 overflow-auto mx-5 mb-4 rounded-xl bg-[#d4d4d8] border border-[rgba(var(--line-rgb),.2)]">
      <style>{`.docx-wrapper{background:transparent!important;padding:16px 0!important}.docx-wrapper>section.docx{background:#fff!important;color:#000;box-shadow:0 2px 14px rgba(0,0,0,.28)!important;margin-bottom:12px!important}`}</style>
      <div ref={box} />
      {failed && <pre dir="auto" className="m-6 p-8 bg-white text-zinc-900 whitespace-pre-wrap text-[13px] leading-relaxed font-sans">{fallback}</pre>}
    </div>
  )
}

export default function ConvocationsPage() {
  const router = useRouter()
  const { lang } = useTranslate()
  const T = S[(lang === "fr" || lang === "ar") ? lang : "en"]
  const rtl = lang === "ar"
  const [ready, setReady] = useState(false)
  const [allowed, setAllowed] = useState(false)
  const [players, setPlayers] = useState<any[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [models, setModels] = useState<Partial<Record<ModelLang, Model>>>({})
  const [found, setFound] = useState<Partial<Record<ModelLang, { p: boolean; t: boolean }>>>({})
  const [tokP, setTokP] = useState("{{player}}")
  const [tokT, setTokT] = useState("{{team}}")
  const [defLang, setDefLang] = useState<ModelLang>("fr")
  const [q, setQ] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [prev, setPrev] = useState<{ title: string; text: string } | null>(null)
  const [format, setFormat] = useState<"docx" | "pdf">("docx")
  const [review, setReview] = useState<{ items: ReviewItem[]; i: number; format: "docx" | "pdf" } | null>(null)
  const fileRefs = useRef<Partial<Record<ModelLang, HTMLInputElement | null>>>({})

  // sign-in + permission + data
  useEffect(() => {
    let alive = true
    ;(async () => {
      const prof: any = await fetchMyProfile()
      if (!alive) return
      if (!prof) { router.replace("/"); return }
      const perms = prof.permissions || {}
      const ok = prof.role === "admin" || !!perms.convocation
      setAllowed(ok)
      if (ok) {
        const all = await fetchMembers()
        if (!alive) return
        const ps = all.filter((m: any) => m.role === "PLAYERS")
        setPlayers(ps)
        let ids: number[] = []
        try { ids = JSON.parse(sessionStorage.getItem(SELECTION_KEY) || "[]") } catch { /* ignore */ }
        const dl = (lsGet(LS.lang) as ModelLang) || "fr"
        setDefLang(LANGS.includes(dl) ? dl : "fr")
        setRows(ids.map(id => ps.find((m: any) => m.id === id)).filter(Boolean).map((m: any) => ({ id: m.id, name: m.name || "", team: m.club || "", lang: LANGS.includes(dl) ? dl : "fr" })))
      }
      const tk = lsGet(LS.tokens)
      if (tk) { try { const o = JSON.parse(tk); if (o.p) setTokP(o.p); if (o.t) setTokT(o.t) } catch { /* ignore */ } }
      // Models are never remembered: the example changes every time, so each visit starts empty.
      for (const l of LANGS) { try { localStorage.removeItem(LS.model(l)) } catch { /* ignore */ } }
      setReady(true)
    })()
    return () => { alive = false }
  }, [router])

  // which markers each model contains
  useEffect(() => {
    let alive = true
    ;(async () => {
      const next: Partial<Record<ModelLang, { p: boolean; t: boolean }>> = {}
      for (const l of LANGS) {
        const m = models[l]; if (!m) continue
        try { const h = await docxHas(b64ToBytes(m.b64), [tokP, tokT]); next[l] = { p: !!h[tokP], t: !!h[tokT] } } catch { next[l] = { p: false, t: false } }
      }
      if (alive) setFound(next)
    })()
    return () => { alive = false }
  }, [models, tokP, tokT])

  useEffect(() => { lsSet(LS.tokens, JSON.stringify({ p: tokP, t: tokT })) }, [tokP, tokT])

  // Rows set to Arabic get a suggested Arabic name and club straight away (local
  // rules), then the AI translation replaces it if the person hasn't edited it.
  useEffect(() => {
    const need = rows.filter(r => r.lang === "ar" && r.nameAr === undefined)
    if (!need.length) return
    setRows(rs => rs.map(r => need.some(n => n.id === r.id) ? { ...r, nameAr: arName(r.name), teamAr: arClub(r.team), arAuto: true } : r))
    ;(async () => {
      try {
        const res = await fetch("/api/translate-names", { method: "POST", headers: { "content-type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ items: need.map(r => ({ id: r.id, name: r.name, team: r.team })) }) })
        if (!res.ok) return
        const j = await res.json()
        const by = new Map<number, { nameAr: string; teamAr: string }>((j.items || []).map((x: any) => [x.id, x]))
        setRows(rs => rs.map(r => { const x = by.get(r.id); return x && r.arAuto ? { ...r, nameAr: x.nameAr || r.nameAr, teamAr: x.teamAr || r.teamAr } : r }))
      } catch { /* the local suggestion stays */ }
    })()
  }, [rows])

  const upd = (id: number, patch: Partial<Row>) => setRows(rs => rs.map(r => r.id === id ? { ...r, ...patch } : r))
  const applyAll = (l: ModelLang) => { setDefLang(l); lsSet(LS.lang, l); setRows(rs => rs.map(r => ({ ...r, lang: l }))) }

  const onModel = async (l: ModelLang, file?: File | null) => {
    setErr("")
    if (!file) return
    const bytes = new Uint8Array(await file.arrayBuffer())
    const head = String.fromCharCode(...bytes.subarray(0, 4))
    // Accept .docx and .pdf pickers; a "PDF" that is really a zipped Word
    // file (common when a model is exported/renamed) is filled as DOCX.
    if (head.startsWith("%PDF")) { setErr(T.pdfModel); return }
    if (!head.startsWith("PK")) { setErr(T.bad); return }
    try { await docxText(bytes) } catch { setErr(T.bad); return }
    const m = { name: file.name, b64: bytesToB64(bytes) }
    setModels(ms => ({ ...ms, [l]: m }))
  }

  const addable = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return []
    const have = new Set(rows.map(r => r.id))
    return players.filter(p => !have.has(p.id) && `${p.name} ${p.club || ""}`.toLowerCase().includes(needle)).slice(0, 6)
  }, [q, players, rows])

  const missingTeam = rows.filter(r => !r.team.trim() || !r.name.trim())

  const letterDate = (l: ModelLang) =>
    new Intl.DateTimeFormat(l === "ar" ? "ar-TN" : l === "fr" ? "fr-TN" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date())
  // Arabic letters use the Arabic spelling of the name and club (edited by hand or suggested automatically).
  const shown = (r: Row) => r.lang === "ar" ? { name: (r.nameAr || r.name).trim(), team: (r.teamAr || r.team).trim() } : { name: r.name.trim(), team: r.team.trim() }
  const letterInputFor = (r: Row) => ({ player: shown(r).name, team: shown(r).team, lang: r.lang, dateLabel: letterDate(r.lang) })

  const fillFor = async (r: Row) => {
    const m = models[r.lang]!
    const sh = shown(r)
    const main = [{ find: tokP, value: sh.name }, { find: tokT, value: sh.team }]
    // Real models sometimes carry a one-brace typo ("{player}}" instead of
    // "{{player}}"); after the exact markers are filled, retry the
    // single-brace variant so the body sentence is not left with a marker.
    const singleP = tokP.replace(/^\{\{/, "{")
    const singleT = tokT.replace(/^\{\{/, "{")
    const typo = [
      ...(singleP && singleP !== tokP ? [{ find: singleP, value: sh.name }] : []),
      ...(singleT && singleT !== tokT ? [{ find: singleT, value: sh.team }] : []),
    ]
    return fillDocx(b64ToBytes(m.b64), [...main, ...typo])
  }

  const preview = async (r: Row) => {
    setErr("")
    const m = models[r.lang]
    if (m) {
      const f = await fillFor(r)
      setPrev({ title: `${shown(r).name} · ${shown(r).team}`, text: await docxText(f.bytes) })
      return
    }
    // No model for this language: preview the built-in letter instead of
    // refusing — it is exactly what will be generated.
    setPrev({ title: `${shown(r).name} · ${shown(r).team}`, text: convocationLetterLines(letterInputFor(r)).map(l => l.text).join("\n") })
  }

  const generate = async () => {
    setErr(""); setMsg("")
    if (rows.length === 0) return
    if (missingTeam.length) { setErr(`${T.needTeam} ${missingTeam.map(r => r.name || "?").join(", ")}`); return }
    setBusy(true)
    try {
      const items: ReviewItem[] = []
      const used = new Map<string, number>()
      for (const r of rows) {
        let base = `Convocation - ${safeFileName(r.name)} - ${safeFileName(r.team)}`
        const n = (used.get(base) || 0) + 1; used.set(base, n)
        if (n > 1) base += ` (${n})`
        const title = `${shown(r).name} · ${shown(r).team}`
        // Uploaded model for this language wins; otherwise the built-in letter. The PDF is
        // built from the same built-in letter, so the Word page is also its preview.
        const bytes = format === "docx" && models[r.lang] ? (await fillFor(r)).bytes : await buildConvocationDocx(letterInputFor(r))
        items.push({ key: String(r.id), title, fileName: format === "pdf" ? base : `${base}.docx`, text: await docxText(bytes), bytes })
      }
      // Nothing is downloaded yet: the person slides through every letter and approves.
      setReview({ items, i: 0, format })
    } catch { setErr(T.genFail) }
    finally { setBusy(false) }
  }

  const approveDownload = async () => {
    if (!review) return
    setBusy(true); setErr("")
    try {
      if (review.format === "pdf") {
        const bytes = await buildConvocationLettersPdf(rows.map(letterInputFor))
        const name = rows.length === 1
          ? `Convocation - ${safeFileName(rows[0].name)} - ${safeFileName(rows[0].team)}.pdf`
          : `Convocations (${rows.length}).pdf`
        download(new Blob([bytes as BlobPart], { type: "application/pdf" }), name)
        setMsg(T.pdfDone)
      } else {
        const files = review.items.map(it => ({ name: it.fileName, bytes: it.bytes }))
        if (files.length === 1) download(new Blob([files[0].bytes as BlobPart], { type: DOCX }), files[0].name)
        else {
          const zip = new JSZip()
          for (const f of files) zip.file(f.name, f.bytes)
          download(await zip.generateAsync({ type: "blob" }), `Convocations (${files.length}).zip`)
        }
        setMsg(T.doneN(files.length))
      }
      setReview(null)
    } catch { setErr(T.genFail) }
    finally { setBusy(false) }
  }

  const card = "rounded-2xl border border-[rgba(var(--line-rgb),.22)] bg-[var(--c-panel)] p-5 md:p-6"
  const field = "w-full px-3 py-2.5 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-text)] text-[13px] font-semibold outline-none focus:border-[#f6c744]/60"
  const langName = (l: ModelLang) => l === "ar" ? T.arabic : l === "fr" ? T.french : T.english

  if (!ready) return <main className="ftf-portal min-h-screen flex items-center justify-center text-[13px] font-bold text-[var(--c-textMid)]">{T.loading}</main>
  if (!allowed) return <main className="ftf-portal min-h-screen flex flex-col items-center justify-center gap-4 p-8 text-center"><p className="text-[14px] font-bold">{T.noAccess}</p><button onClick={() => router.replace("/")} className="px-5 py-2.5 rounded-xl bg-[#e3062c] text-white text-[12px] font-black uppercase tracking-widest">{T.back}</button></main>

  return (
    <main className="ftf-portal min-h-screen pb-32" dir={rtl ? "rtl" : "ltr"}>
      <div className="max-w-[1040px] mx-auto px-5 md:px-8 pt-8">
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-[12px] font-bold text-[var(--c-textMid)] hover:text-[var(--c-text)] transition-colors"><ArrowLeft size={15} className={rtl ? "rotate-180" : ""} />{T.back}</button>
        <div className="mt-6 flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#e3062c] text-white flex items-center justify-center shrink-0"><FileText size={22} /></div>
          <div>
            <h1 className="text-[30px] md:text-[38px] font-[1000] italic uppercase tracking-tighter leading-none">{T.title}</h1>
            <p className="text-[13px] text-[var(--c-textMid)] mt-2 max-w-[640px] leading-relaxed">{T.sub}</p>
          </div>
        </div>

        {/* 1 · players */}
        <section className={`${card} mt-8`}>
          <h2 className="text-[17px] font-[1000] uppercase tracking-tight">{T.s1}</h2>
          <p className="text-[12px] text-[var(--c-textMid)] mt-1 mb-4">{T.s1h}</p>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)]">{T.all}</span>
            {LANGS.map(l => <button key={l} onClick={() => applyAll(l)} className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border transition-all ${defLang === l && rows.every(r => r.lang === l) ? "bg-[#e3062c] border-[#e3062c] text-white" : "border-[rgba(var(--line-rgb),.3)] text-[var(--c-text)] hover:border-[#e3062c]"}`}>{langName(l)}</button>)}
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-[rgba(var(--line-rgb),.22)] p-8 text-center text-[12px] font-semibold text-[var(--c-textMid)] leading-relaxed">{T.none}</div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {rows.map(r => (
                <div key={r.id} className="grid grid-cols-1 md:grid-cols-[1.2fr_1.2fr_auto_auto] gap-2 items-center rounded-xl bg-[var(--c-panel2)] border border-[rgba(var(--line-rgb),.16)] p-2.5">
                  <input aria-label={T.player} className={field} value={r.name} onChange={e => upd(r.id, { name: e.target.value })} placeholder={T.player} />
                  <input aria-label={T.team} className={`${field} ${!r.team.trim() ? "!border-[#e3062c]" : ""}`} value={r.team} onChange={e => upd(r.id, { team: e.target.value })} placeholder={T.team} />
                  <div className="flex gap-1 justify-self-start" role="group" aria-label={T.model}>
                    {LANGS.map(l => <button key={l} onClick={() => upd(r.id, { lang: l })} className={`px-2.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${r.lang === l ? "bg-[#e3062c] text-white" : "bg-[var(--c-panel3)] text-[var(--c-textMid)] hover:text-[var(--c-text)]"}`}>{l}</button>)}
                  </div>
                  <div className="flex gap-1 justify-self-start">
                    <button onClick={() => preview(r)} title={T.preview} aria-label={T.preview} className="p-2.5 rounded-lg bg-[var(--c-panel3)] text-[var(--c-textMid)] hover:text-[var(--c-text)]"><Eye size={15} /></button>
                    <button onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))} title={T.remove} aria-label={T.remove} className="p-2.5 rounded-lg bg-[var(--c-panel3)] text-[var(--c-textMid)] hover:text-[#e3062c]"><X size={15} /></button>
                  </div>
                  {r.lang === "ar" && (
                    <div className="md:col-span-4 grid grid-cols-1 md:grid-cols-2 gap-2 pt-1" dir="rtl">
                      {r.arAuto && <p className="md:col-span-2 text-[11px] font-semibold text-amber-500" dir="auto">{T.arHint}</p>}
                      <input aria-label={T.arName} className={`${field} ${r.arAuto ? "!border-amber-400/70" : ""}`} value={r.nameAr ?? ""} onChange={e => upd(r.id, { nameAr: e.target.value, arAuto: false })} placeholder={T.arName} />
                      <input aria-label={T.arTeam} className={`${field} ${r.arAuto ? "!border-amber-400/70" : ""}`} value={r.teamAr ?? ""} onChange={e => upd(r.id, { teamAr: e.target.value, arAuto: false })} placeholder={T.arTeam} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="relative mt-4 max-w-[420px]">
            <Search size={14} className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--c-textDim)]" />
            <input aria-label={T.add} className={`${field} ps-9`} value={q} onChange={e => setQ(e.target.value)} placeholder={T.search} />
            {addable.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-xl border border-[rgba(var(--line-rgb),.3)] bg-[var(--c-panel)] shadow-2xl overflow-hidden">
                {addable.map(p => (
                  <button key={p.id} onClick={() => { setRows(rs => [...rs, { id: p.id, name: p.name || "", team: p.club || "", lang: defLang }]); setQ("") }} className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-start hover:bg-[var(--c-panel2)]">
                    <span className="text-[13px] font-bold">{p.name}</span>
                    <span className="flex items-center gap-1 text-[11px] text-[var(--c-textMid)]">{p.club || "—"}<Plus size={13} /></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2 · models — always visible; the uploaded model is used for the
            Word download, PDF always uses the built-in letter (pdfHint). */}
        <section className={`${card} mt-5`}>
          <h2 className="text-[17px] font-[1000] uppercase tracking-tight">{T.s2}</h2>
          <p className="text-[12px] text-[var(--c-textMid)] mt-1 mb-4">{T.s2h}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 max-w-[640px]">
            <label className="block"><span className="block text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)] mb-1.5">{T.markerPlayer}</span><input dir="ltr" className={`${field} font-mono`} value={tokP} onChange={e => setTokP(e.target.value)} /></label>
            <label className="block"><span className="block text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)] mb-1.5">{T.markerTeam}</span><input dir="ltr" className={`${field} font-mono`} value={tokT} onChange={e => setTokT(e.target.value)} /></label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {LANGS.map(l => {
              const m = models[l], f = found[l]
              return (
                <div key={l} className="rounded-xl border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-panel2)] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between"><span className="text-[13px] font-[1000] uppercase tracking-wide">{langName(l)}</span><span className="text-[10px] font-black uppercase text-[var(--c-textDim)]">{rows.filter(r => r.lang === l).length}</span></div>
                  {m ? (
                    <>
                      <div className="flex items-center gap-2 text-[12px] font-semibold break-all"><FileText size={14} className="shrink-0 text-[#f6c744]" />{m.name}</div>
                      <ul className="text-[11px] font-semibold flex flex-col gap-1">
                        {[[tokP, f?.p], [tokT, f?.t]].map(([k, ok]) => (
                          <li key={String(k)} className={`flex items-center gap-1.5 ${ok ? "text-emerald-500" : "text-[#e3062c]"}`}>{ok ? <Check size={12} /> : <AlertTriangle size={12} />}<span dir="ltr" className="font-mono">{String(k)}</span> {ok ? T.found : T.missing}</li>
                        ))}
                      </ul>
                    </>
                  ) : <p className="text-[12px] text-[var(--c-textMid)]">{T.noModel}</p>}
                  <input ref={el => { fileRefs.current[l] = el }} type="file" accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={e => { const fl = e.target.files?.[0]; e.target.value = ""; onModel(l, fl) }} />
                  <button onClick={() => fileRefs.current[l]?.click()} className="mt-auto flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[rgba(var(--line-rgb),.3)] text-[12px] font-black uppercase tracking-wider hover:border-[#e3062c] hover:text-[#e3062c] transition-all"><Upload size={14} />{m ? T.replace : T.upload}</button>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {/* 3 · generate bar */}
      <div className="fixed bottom-0 inset-x-0 z-[300] border-t border-[rgba(var(--line-rgb),.3)] bg-[var(--c-bg)]/95 backdrop-blur-md">
        <div className="max-w-[1040px] mx-auto px-5 md:px-8 py-3.5 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px] text-[12px] font-semibold">
            {err ? <span className="flex items-center gap-1.5 text-[#e3062c]"><AlertTriangle size={14} className="shrink-0" />{err}</span>
              : msg ? <span className="flex items-center gap-1.5 text-emerald-500"><Check size={14} />{msg}</span>
              : <span className="text-[var(--c-textMid)]">{T.count(rows.length)}</span>}
          </div>
          {format === "pdf" && <span className="hidden lg:block text-[11px] font-semibold text-[var(--c-textMid)] max-w-[260px] leading-snug">{T.pdfHint}</span>}
          <div className="flex rounded-xl border border-[rgba(var(--line-rgb),.3)] bg-[var(--c-panel3)] p-1 gap-1" role="group" aria-label={T.format}>
            <button onClick={() => setFormat("docx")} className={`px-3.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${format === "docx" ? "bg-[#e3062c] text-white" : "text-[var(--c-textMid)] hover:text-[var(--c-text)]"}`}>{T.word}</button>
            <button onClick={() => setFormat("pdf")} className={`px-3.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${format === "pdf" ? "bg-[#e3062c] text-white" : "text-[var(--c-textMid)] hover:text-[var(--c-text)]"}`}>{T.pdf}</button>
          </div>
          <button onClick={generate} disabled={busy || rows.length === 0} className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#e3062c] text-white text-[12px] font-black uppercase tracking-widest hover:brightness-110 disabled:opacity-50 transition-all">
            <Download size={15} />{busy ? T.generating : T.generate}
          </button>
        </div>
      </div>

      {review && (() => {
        const it = review.items[review.i], n = review.items.length
        const go = (d: number) => setReview(rv => rv ? { ...rv, i: Math.min(n - 1, Math.max(0, rv.i + d)) } : rv)
        return (
          <div className="fixed inset-0 z-[500] bg-black/70 flex items-center justify-center p-3 md:p-6" role="dialog" aria-modal="true" aria-label={T.reviewTitle} dir={rtl ? "rtl" : "ltr"}
            onKeyDown={e => { if (e.key === "ArrowRight") go(rtl ? -1 : 1); if (e.key === "ArrowLeft") go(rtl ? 1 : -1); if (e.key === "Escape") setReview(null) }} tabIndex={-1} ref={el => el?.focus()}>
            <div className="w-full max-w-[920px] max-h-[94vh] flex flex-col rounded-2xl bg-[var(--c-panel)] border border-[rgba(var(--line-rgb),.3)] overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-5 pb-3">
                <div><h2 className="text-[18px] font-[1000] uppercase tracking-tight">{T.reviewTitle}</h2><p className="text-[12px] text-[var(--c-textMid)] mt-1">{T.reviewSub}</p></div>
                <button onClick={() => setReview(null)} aria-label={T.closePrev} className="p-2 rounded-lg bg-[var(--c-panel3)] text-[var(--c-textMid)] hover:text-[var(--c-text)]"><X size={16} /></button>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 pb-3">
                <button onClick={() => go(-1)} disabled={review.i === 0} aria-label={T.prevL} className="p-2.5 rounded-xl bg-[var(--c-panel3)] disabled:opacity-30"><ChevronLeft size={18} className={rtl ? "rotate-180" : ""} /></button>
                <div className="text-center min-w-0"><p className="text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)]">{T.letterOf(review.i + 1, n)}</p><p className="text-[14px] font-[1000] truncate">{it.title}</p></div>
                <button onClick={() => go(1)} disabled={review.i === n - 1} aria-label={T.nextL} className="p-2.5 rounded-xl bg-[var(--c-panel3)] disabled:opacity-30"><ChevronRight size={18} className={rtl ? "rotate-180" : ""} /></button>
              </div>
              <PaperPreview bytes={it.bytes} fallback={it.text} />
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5">
                <button onClick={() => setReview(null)} className="px-4 py-2.5 rounded-xl border border-[rgba(var(--line-rgb),.3)] text-[12px] font-black uppercase tracking-wider">{T.backEdit}</button>
                <button onClick={approveDownload} disabled={busy} className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#e3062c] text-white text-[12px] font-black uppercase tracking-widest hover:brightness-110 disabled:opacity-50"><Download size={15} />{busy ? T.generating : T.approve}</button>
              </div>
            </div>
          </div>
        )
      })()}

      {prev && (
        <div className="fixed inset-0 z-[400] bg-black/60 flex items-center justify-center p-4" onClick={() => setPrev(null)}>
          <div className="w-full max-w-[640px] max-h-[85vh] overflow-auto rounded-2xl bg-[var(--c-panel)] border border-[rgba(var(--line-rgb),.3)] p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 mb-3"><div><p className="text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)]">{T.wrote}</p><p className="text-[15px] font-[1000]">{prev.title}</p></div><button onClick={() => setPrev(null)} aria-label={T.closePrev} className="p-2 rounded-lg bg-[var(--c-panel3)]"><X size={15} /></button></div>
            <pre dir="auto" className="whitespace-pre-wrap text-[13px] leading-relaxed font-sans text-[var(--c-text)]">{prev.text}</pre>
          </div>
        </div>
      )}
    </main>
  )
}
