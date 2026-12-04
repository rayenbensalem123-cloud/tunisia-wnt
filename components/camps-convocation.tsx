"use client"
// Light replacement for the old camps manager. Same props as StagesManager so it is a drop-in swap.
// A camp = name, dates, place and a squad. The call-up sheet (PDF / WhatsApp text) is generated from it.
// Fields this screen does not edit (program, reports, photos, staff roles) are preserved on save.
import React, { useMemo, useState } from "react"
import { ChevronLeft, Plus, Search, Calendar, MapPin, Users, Download, Copy, Pencil, Trash2, Check, X, ChevronDown } from "lucide-react"
import ThemeToggle from "@/components/theme-toggle"
import { DatePicker } from "@/components/pickers"
import { useTranslate } from "@/lib/language-context"
import { clashingCamps } from "@/lib/clash"
import { buildConvocationPdf, buildConvocationText, dateRange, groupPlayers, toConvLang } from "@/lib/convocation"

type Stage = {
  id?: number; name: string; location: string; country: string; state: string; hotel: string
  arrivalDate: string; departureDate: string; startDate: string; endDate: string; teamCategory: string
  program: any[]; players: number[]; staff: number[]; staffRoles: { memberId: number; role: string }[]
  reportUrl: string; reportName: string; reports?: any[]; images: string[]; createdByUsername?: string
}

type Props = {
  open: boolean
  onClose: () => void
  stages: Stage[]
  members: any[]
  teamCat: string | null
  canManage: boolean
  onSave: (stage: Stage) => Promise<boolean> | boolean
  onDelete?: (id: number) => Promise<boolean> | boolean
  onRefresh?: () => void
  user?: { username?: string } | null
}

const S: Record<string, Record<string, string>> = {
  en: {
    title: "Camps", newCamp: "New camp", search: "Search a camp or place", none: "No camps yet", noneHint: "Add the first camp: a name, dates and the squad is enough.",
    live: "Live now", upcoming: "Upcoming", done: "Finished", inDays: "In {n} days", tomorrow: "Tomorrow", dayOf: "Day {a} of {b}",
    players: "players", name: "Camp name", place: "City", country: "Country", start: "Start", end: "End", squad: "Squad",
    searchPlayers: "Search a player", selected: "{n} selected", all: "Select all", clear: "Clear", more: "More details", hotel: "Hotel",
    arrival: "Arrival", departure: "Departure", save: "Save camp", saving: "Saving…", cancel: "Cancel", edit: "Edit", del: "Delete",
    pdf: "Download call-up sheet", copy: "Copy message", copied: "Copied", back: "Back", needName: "Give the camp a name", needDates: "Choose the start date",
    clashWarn: "{name} is already in {camps} on these dates", confirmDel: "Delete this camp? This cannot be undone.", yes: "Yes, delete", noSquad: "No players called up yet",
    pdfFail: "Could not create the PDF", kept: "Program, reports and photos of this camp are kept.",
  },
  fr: {
    title: "Rassemblements", newCamp: "Nouveau rassemblement", search: "Rechercher un rassemblement ou un lieu", none: "Aucun rassemblement", noneHint: "Ajoutez le premier : un nom, des dates et la liste suffisent.",
    live: "En cours", upcoming: "À venir", done: "Terminé", inDays: "Dans {n} jours", tomorrow: "Demain", dayOf: "Jour {a} sur {b}",
    players: "joueuses", name: "Nom du rassemblement", place: "Ville", country: "Pays", start: "Début", end: "Fin", squad: "Effectif",
    searchPlayers: "Rechercher une joueuse", selected: "{n} sélectionnées", all: "Tout sélectionner", clear: "Vider", more: "Plus de détails", hotel: "Hôtel",
    arrival: "Arrivée", departure: "Départ", save: "Enregistrer", saving: "Enregistrement…", cancel: "Annuler", edit: "Modifier", del: "Supprimer",
    pdf: "Télécharger la convocation", copy: "Copier le message", copied: "Copié", back: "Retour", needName: "Donnez un nom au rassemblement", needDates: "Choisissez la date de début",
    clashWarn: "{name} est déjà dans {camps} à ces dates", confirmDel: "Supprimer ce rassemblement ? Action irréversible.", yes: "Oui, supprimer", noSquad: "Aucune joueuse convoquée",
    pdfFail: "Impossible de créer le PDF", kept: "Le programme, les rapports et les photos de ce rassemblement sont conservés.",
  },
  ar: {
    title: "التجمعات", newCamp: "تجمع جديد", search: "ابحث عن تجمع أو مكان", none: "لا توجد تجمعات", noneHint: "أضف أول تجمع: يكفي الاسم والتواريخ والقائمة.",
    live: "جارٍ الآن", upcoming: "قادم", done: "انتهى", inDays: "بعد {n} أيام", tomorrow: "غدًا", dayOf: "اليوم {a} من {b}",
    players: "لاعبة", name: "اسم التجمع", place: "المدينة", country: "البلد", start: "البداية", end: "النهاية", squad: "التشكيلة",
    searchPlayers: "ابحث عن لاعبة", selected: "تم اختيار {n}", all: "تحديد الكل", clear: "مسح", more: "مزيد من التفاصيل", hotel: "الفندق",
    arrival: "الوصول", departure: "المغادرة", save: "حفظ", saving: "جارٍ الحفظ…", cancel: "إلغاء", edit: "تعديل", del: "حذف",
    pdf: "تحميل الاستدعاء", copy: "نسخ الرسالة", copied: "تم النسخ", back: "رجوع", needName: "أدخل اسم التجمع", needDates: "اختر تاريخ البداية",
    clashWarn: "{name} موجودة بالفعل في {camps} في نفس التواريخ", confirmDel: "حذف هذا التجمع؟ لا يمكن التراجع.", yes: "نعم، احذف", noSquad: "لا توجد لاعبات مستدعيات",
    pdfFail: "تعذر إنشاء ملف PDF", kept: "يتم الاحتفاظ ببرنامج التجمع وتقاريره وصوره.",
  },
}

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const dayDiff = (a: string, b: string) => Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86400000)
const emptyCamp = (cat: string | null): Stage => ({
  name: "", location: "", country: "", state: "", hotel: "", arrivalDate: "", departureDate: "", startDate: "", endDate: "",
  teamCategory: cat || "SENIORS", program: [], players: [], staff: [], staffRoles: [], reportUrl: "", reportName: "", images: [],
})

export function CampsConvocation({ open, onClose, stages, members, teamCat, canManage, onSave, onDelete, user }: Props) {
  const { lang } = useTranslate()
  const t = (k: string, v?: Record<string, string | number>) => {
    let s = (S[lang] || S.en)[k] ?? S.en[k] ?? k
    if (v) for (const key of Object.keys(v)) s = s.split("{" + key + "}").join(String(v[key]))
    return s
  }
  const cl = toConvLang(lang)
  const [view, setView] = useState<"list" | "detail" | "edit">("list")
  const [current, setCurrent] = useState<Stage | null>(null)
  const [draft, setDraft] = useState<Stage>(emptyCamp(teamCat))
  const [q, setQ] = useState("")
  const [pq, setPq] = useState("")
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2500) }

  const today = localToday()
  const status = (s: Stage): { key: "live" | "upcoming" | "done"; line: string } => {
    if (s.endDate && s.endDate < today) return { key: "done", line: t("done") }
    if (s.startDate && s.startDate > today) {
      const n = dayDiff(today, s.startDate)
      return { key: "upcoming", line: n <= 1 ? t("tomorrow") : t("inDays", { n }) }
    }
    const total = s.startDate && s.endDate ? dayDiff(s.startDate, s.endDate) + 1 : "?"
    return { key: "live", line: t("dayOf", { a: Math.max(1, s.startDate ? dayDiff(s.startDate, today) + 1 : 1), b: total }) }
  }

  const camps = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...stages]
      .filter(s => !teamCat || !s.teamCategory || s.teamCategory === teamCat)
      .filter(s => !needle || `${s.name} ${s.location} ${s.country}`.toLowerCase().includes(needle))
      .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""))
  }, [stages, q, teamCat])

  const roster = useMemo(() => members.filter(m => m.name && (m.role || "").toUpperCase() === "PLAYERS"), [members])
  const convMembers = useMemo(() => members.filter(m => m.name).map(m => ({ id: m.id, name: m.name, role: m.role, position: m.position, club: m.club })), [members])

  if (!open) return null

  const openDetail = (s: Stage) => { setCurrent(s); setView("detail"); setConfirmDel(false) }
  const startNew = () => { setDraft(emptyCamp(teamCat)); setCurrent(null); setMore(false); setPq(""); setView("edit") }
  const startEdit = (s: Stage) => { setDraft({ ...s }); setCurrent(s); setMore(!!(s.hotel || s.arrivalDate || s.departureDate)); setPq(""); setView("edit") }

  const togglePlayer = (id: number) =>
    setDraft(d => ({ ...d, players: d.players.includes(id) ? d.players.filter(x => x !== id) : [...d.players, id] }))

  const visiblePlayers = roster.filter(m => !pq.trim() || m.name.toLowerCase().includes(pq.trim().toLowerCase()))
  const clashOf = (id: number) => clashingCamps(draft, stages, id)

  const save = async () => {
    if (!draft.name.trim()) return flash(t("needName"))
    if (!draft.startDate) return flash(t("needDates"))
    setBusy(true)
    const payload: Stage = { ...draft, name: draft.name.trim(), endDate: draft.endDate || draft.startDate, createdByUsername: draft.createdByUsername || user?.username }
    const ok = await onSave(payload)
    setBusy(false)
    if (ok) { setView("list"); setCurrent(null) }
  }

  const remove = async () => {
    if (!current?.id || !onDelete) return
    setBusy(true)
    const ok = await onDelete(current.id)
    setBusy(false)
    if (ok) { setView("list"); setCurrent(null); setConfirmDel(false) }
  }

  const downloadPdf = async (s: Stage) => {
    try {
      const bytes = await buildConvocationPdf(s, convMembers, cl)
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${(s.name || "convocation").replace(/[^\w\-]+/g, "_")}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch { flash(t("pdfFail")) }
  }

  const copyMessage = async (s: Stage) => {
    const text = buildConvocationText(s, convMembers, cl)
    try { await navigator.clipboard.writeText(text); flash(t("copied")) }
    catch { window.prompt(t("copy"), text) }
  }

  const label = "block text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)] mb-1.5"
  const input = "w-full px-3 py-2.5 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-text)] text-[13px] font-semibold outline-none focus:border-[#f6c744]/60"
  const pill = (k: "live" | "upcoming" | "done") =>
    k === "live" ? "bg-[#E30613] text-white" : k === "upcoming" ? "bg-[#f6c744]/20 text-[var(--acc-gold)]" : "bg-[var(--c-panel3)] text-[var(--c-textDim)]"

  const Bar = ({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) => (
    <div className="sticky top-0 z-[100] border-b border-[rgba(var(--line-rgb),.12)] bg-[var(--c-bg)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} aria-label={t("back")} className="p-2 rounded-lg hover:bg-[var(--c-panel3)] text-[var(--c-text)]"><ChevronLeft size={18} /></button>
          <h1 className="text-sm font-black italic uppercase tracking-wider text-[var(--c-text)] truncate">{title}</h1>
        </div>
        <div className="flex items-center gap-2">{right}<ThemeToggle className="p-2" /></div>
      </div>
    </div>
  )

  const Toast = toast ? <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[600] px-4 py-2.5 rounded-xl bg-[var(--c-text)] text-[var(--c-bg)] text-[12px] font-bold shadow-lg">{toast}</div> : null

  // ─── LIST ───
  if (view === "list") {
    return (
      <div className="min-h-screen flex flex-col">
        <Bar title={t("title")} onBack={onClose} right={canManage ? (
          <button onClick={startNew} aria-label={t("newCamp")} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider hover:brightness-110">
            <Plus size={14} /> <span className="hidden sm:inline">{t("newCamp")}</span>
          </button>) : undefined} />
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="relative mb-5">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-textDim)]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t("search")} className={`${input} pl-10`} />
          </div>
          {camps.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-[15px] font-black uppercase tracking-wider text-[var(--c-text)]">{t("none")}</p>
              <p className="mt-2 text-[12px] text-[var(--c-textDim)]">{t("noneHint")}</p>
              {canManage && <button onClick={startNew} className="mt-5 px-4 py-2.5 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider">{t("newCamp")}</button>}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {camps.map(s => {
                const st = status(s)
                return (
                  <button key={s.id ?? s.name} onClick={() => openDetail(s)}
                    className="text-left p-4 rounded-2xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.15)] hover:border-[#f6c744]/50 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[15px] font-black uppercase leading-tight text-[var(--c-text)]">{s.name}</h3>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${pill(st.key)}`}>{st.line}</span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[var(--c-textDim)]"><Calendar size={13} />{dateRange(s, cl) || "—"}</p>
                    <p className="mt-1.5 flex items-center gap-2 text-[12px] font-semibold text-[var(--c-textDim)]"><MapPin size={13} />{[s.location, s.country].filter(Boolean).join(", ") || "—"}</p>
                    <p className="mt-1.5 flex items-center gap-2 text-[12px] font-bold text-[var(--acc-gold)]"><Users size={13} />{(s.players || []).length} {t("players")}</p>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {Toast}
      </div>
    )
  }

  // ─── DETAIL ───
  if (view === "detail" && current) {
    const groups = groupPlayers(current, convMembers)
    const st = status(current)
    const posLabel: Record<string, string> = cl === "en"
      ? { GOALKEEPER: "Goalkeepers", DEFENDER: "Defenders", MIDFIELDER: "Midfielders", FORWARD: "Forwards", OTHER: "Players" }
      : { GOALKEEPER: "Gardiennes", DEFENDER: "Défenseures", MIDFIELDER: "Milieux", FORWARD: "Attaquantes", OTHER: "Joueuses" }
    return (
      <div className="min-h-screen flex flex-col">
        <Bar title={current.name} onBack={() => setView("list")} right={canManage ? (
          <button onClick={() => startEdit(current)} aria-label={t("edit")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[11px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]">
            <Pencil size={13} /> <span className="hidden sm:inline">{t("edit")}</span>
          </button>) : undefined} />
        <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${pill(st.key)}`}>{st.line}</span>
            <span className="text-[12px] font-semibold text-[var(--c-textDim)]">{dateRange(current, cl)}</span>
            {(current.location || current.country) && <span className="flex items-center gap-1 text-[12px] font-semibold text-[var(--c-textDim)]"><MapPin size={12} />{[current.location, current.country].filter(Boolean).join(", ")}</span>}
          </div>
          <div className="flex flex-wrap gap-2 mb-6">
            <button onClick={() => downloadPdf(current)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider hover:brightness-110"><Download size={14} />{t("pdf")}</button>
            <button onClick={() => copyMessage(current)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[11px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]"><Copy size={14} />{t("copy")}</button>
          </div>
          {groups.length === 0 ? <p className="text-[13px] text-[var(--c-textDim)]">{t("noSquad")}</p> : groups.map(g => (
            <div key={g.key} className="mb-5">
              <h3 className="text-[10px] font-black uppercase tracking-[0.25em] text-[var(--acc-red)] mb-2">{posLabel[g.key]} · {g.players.length}</h3>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {g.players.map(p => (
                  <div key={p.id} className="px-3 py-2 rounded-lg bg-[var(--c-panel3)] flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[var(--c-text)] truncate">{p.name}</span>
                    {p.club && <span className="text-[10px] font-semibold text-[var(--c-textDim)] truncate">{p.club}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {canManage && onDelete && current.id != null && (
            <div className="mt-8 pt-5 border-t border-[rgba(var(--line-rgb),.12)]">
              {!confirmDel ? (
                <button onClick={() => setConfirmDel(true)} className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[var(--acc-red)]"><Trash2 size={13} />{t("del")}</button>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[12px] font-semibold text-[var(--c-text)]">{t("confirmDel")}</span>
                  <button disabled={busy} onClick={remove} className="px-3 py-2 rounded-lg bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider disabled:opacity-50">{t("yes")}</button>
                  <button onClick={() => setConfirmDel(false)} className="px-3 py-2 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[11px] font-black uppercase tracking-wider">{t("cancel")}</button>
                </div>
              )}
            </div>
          )}
        </div>
        {Toast}
      </div>
    )
  }

  // ─── EDIT / NEW ───
  const clashWarnings = draft.players.flatMap(id => {
    const c = clashOf(id)
    const m = members.find(x => x.id === id)
    return c.length && m ? [t("clashWarn", { name: m.name, camps: c.map(x => x.name || "—").join(", ") })] : []
  })
  return (
    <div className="min-h-screen flex flex-col">
      <Bar title={current ? t("edit") : t("newCamp")} onBack={() => setView(current ? "detail" : "list")} />
      <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div>
          <label className={label}>{t("name")}</label>
          <input className={input} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={label}>{t("start")}</label><DatePicker variant="stage" value={draft.startDate} onChange={(v: string) => setDraft({ ...draft, startDate: v, endDate: draft.endDate && draft.endDate >= v ? draft.endDate : v })} /></div>
          <div><label className={label}>{t("end")}</label><DatePicker variant="stage" value={draft.endDate} onChange={(v: string) => setDraft({ ...draft, endDate: v })} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={label}>{t("place")}</label><input className={input} value={draft.location} onChange={e => setDraft({ ...draft, location: e.target.value })} /></div>
          <div><label className={label}>{t("country")}</label><input className={input} value={draft.country} onChange={e => setDraft({ ...draft, country: e.target.value })} /></div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className={`${label} mb-0`}>{t("squad")} · {t("selected", { n: draft.players.length })}</label>
            <div className="flex gap-3 text-[10px] font-black uppercase tracking-wider">
              <button onClick={() => setDraft(d => ({ ...d, players: Array.from(new Set([...d.players, ...visiblePlayers.map(m => m.id)])) }))} className="text-[var(--acc-gold)]">{t("all")}</button>
              <button onClick={() => setDraft(d => ({ ...d, players: [] }))} className="text-[var(--c-textDim)]">{t("clear")}</button>
            </div>
          </div>
          <div className="relative mb-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--c-textDim)]" />
            <input value={pq} onChange={e => setPq(e.target.value)} placeholder={t("searchPlayers")} className={`${input} pl-9`} />
          </div>
          <div className="max-h-[360px] overflow-y-auto rounded-xl border border-[rgba(var(--line-rgb),.15)] divide-y divide-[rgba(var(--line-rgb),.08)]">
            {visiblePlayers.map(m => {
              const on = draft.players.includes(m.id)
              const clash = on && clashOf(m.id).length > 0
              return (
                <button key={m.id} onClick={() => togglePlayer(m.id)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--c-panel3)]">
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${on ? "bg-[#E30613] border-[#E30613] text-white" : "border-[rgba(var(--line-rgb),.35)]"}`}>{on && <Check size={13} />}</span>
                  <span className="text-[13px] font-bold text-[var(--c-text)] flex-1 truncate">{m.name}</span>
                  {clash && <span className="text-[9px] font-black uppercase tracking-wider text-[var(--acc-red)]">!</span>}
                  <span className="text-[10px] font-semibold text-[var(--c-textDim)] uppercase">{m.position || ""}</span>
                </button>
              )
            })}
          </div>
          {clashWarnings.length > 0 && (
            <div className="mt-2 p-3 rounded-xl bg-[#E30613]/10 border border-[#E30613]/30 space-y-1">
              {clashWarnings.map(w => <p key={w} className="text-[11px] font-semibold text-[var(--acc-red)]">{w}</p>)}
            </div>
          )}
        </div>

        <div>
          <button onClick={() => setMore(v => !v)} className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--c-textDim)]">
            <ChevronDown size={14} className={`transition-transform ${more ? "rotate-180" : ""}`} />{t("more")}
          </button>
          {more && (
            <div className="mt-3 space-y-3">
              <div><label className={label}>{t("hotel")}</label><input className={input} value={draft.hotel} onChange={e => setDraft({ ...draft, hotel: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={label}>{t("arrival")}</label><DatePicker variant="stage" value={draft.arrivalDate} onChange={(v: string) => setDraft({ ...draft, arrivalDate: v })} /></div>
                <div><label className={label}>{t("departure")}</label><DatePicker variant="stage" value={draft.departureDate} onChange={(v: string) => setDraft({ ...draft, departureDate: v })} /></div>
              </div>
              {current && <p className="text-[11px] text-[var(--c-textDim)]">{t("kept")}</p>}
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-2">
          <button disabled={busy} onClick={save} className="flex-1 sm:flex-none px-6 py-3 rounded-xl bg-[#E30613] text-white text-[12px] font-black uppercase tracking-wider hover:brightness-110 disabled:opacity-50">{busy ? t("saving") : t("save")}</button>
          <button onClick={() => setView(current ? "detail" : "list")} className="px-5 py-3 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[12px] font-black uppercase tracking-wider"><X size={14} className="inline -mt-0.5 mr-1" />{t("cancel")}</button>
        </div>
      </div>
      {Toast}
    </div>
  )
}
