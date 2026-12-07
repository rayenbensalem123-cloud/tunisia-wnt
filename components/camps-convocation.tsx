"use client"
// Camps / training-sessions manager matching the "Séances d'entraînement" designs.
// A camp/session = name, dates, place, squad + a `program` of training sessions.
import React, { useMemo, useState } from "react"
import { ChevronLeft, Plus, Search, Calendar, MapPin, Users, Download, Copy, Pencil, Trash2, Check, X, ChevronDown, FileText, Upload, Clock, Play, Edit2, File, Target, Activity, ShieldCheck } from "lucide-react"
import ThemeToggle from "@/components/theme-toggle"
import { DatePicker } from "@/components/pickers"
import { authHeaders } from "@/lib/auth-headers"
import { openStored } from "@/components/stored-file"
import { useTranslate } from "@/lib/language-context"
import { clashingCamps } from "@/lib/clash"
import { buildConvocationPdf, buildConvocationText, groupPlayers } from "@/lib/convocation"

type Stage = {
  id?: number; name: string; location: string; country: string; state: string; hotel: string
  arrivalDate: string; departureDate: string; startDate: string; endDate: string; teamCategory: string
  program: any[]; players: number[]; staff: number[]; staffRoles: { memberId: number; role: string }[]
  reportUrl: string; reportName: string; reports?: any[]; images: string[]; createdByUsername?: string
}

type Session = {
  id: number; date: string; time: string; title: string; description: string; pdfUrl: string; pdfName: string
  endTime?: string; place?: string; category?: string; intensity?: string; objectives?: string; material?: string
  flow?: { time: string; label: string }[]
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
    pdf: "Download call-up sheet", copy: "Copy message", copied: "Copied", back: "Back", needName: "Give the camp a name", needDates: "Choose the start date", saved: "Camp saved",
    clashWarn: "{name} is already in {camps} on these dates", confirmDel: "Delete this camp? This cannot be undone.", yes: "Yes, delete", noSquad: "No players called up yet",
    pdfFail: "Could not create the PDF", kept: "Program, reports and photos of this camp are kept.", dateTo: "to",
    tabPlayers: "Players", tabStaff: "Staff", tabSessions: "Training sessions",
    empty: "No details added yet",
    categoryTactical: "Tactical", categoryTechnical: "Technical", categoryPhysical: "Physical", categoryTransition: "Transition", categorySetPiece: "Set piece",
    intensityLow: "Low", intensityModerate: "Moderate", intensityHigh: "High",
    pdfUploadFailed: "PDF upload failed",
    addSession: "Add training session", editSession: "Edit session", delSession: "Delete session",
    sessTitle: "Title", sessDate: "Date", sessTime: "Time", sessDescription: "Description", sessPdf: "PDF report",
    noSessions: "No training sessions yet", saveSession: "Save session", cancelSession: "Cancel",
    uploadPdf: "Upload PDF", removePdf: "Remove PDF",
    descHeading: "Session description", descLabel: "Describe the session content and objectives...",
    objHeading: "Pedagogical objectives", objLabel: "E.g. Improve ball circulation and recover the ball...",
    flowHeading: "Session flow", flowTime: "min", added: "Session added", updated: "Session updated",
    infoHeading: "General information", infoTitle: "Session title", infoTitlePh: "Ex. Conservation & transitions",
    infoDate: "Date", infoPlace: "Place", infoPeriod: "Stage period", infoStart: "Start time", infoEnd: "End time",
    infoCategory: "Category", infoIntensity: "Intensity",
    docsHeading: "PDF documents", docsSub: "Attach the session file: exercises, diagrams or preparation sheet.",
    docsDrop: "Attach your document here", docsBtn: "Add a PDF", docsAccepted: "Accepted format: PDF", docsNone: "No document added yet",
    practHeading: "In practice", practCategory: "Category", practIntensity: "Intensity", practPlace: "Place", practMaterial: "Material",
    flowAdd: "Add step", flowRowLabel: "Step", flowRowLabelPh: "E.g. Warm-up", flowRowTimePh: "10:00",
    editSess: "Edit session", addSess: "Add session", saveSess: "Save session", cancelSess: "Cancel",
  },
  fr: {
    title: "Rassemblements", newCamp: "Nouveau rassemblement", search: "Rechercher un rassemblement ou un lieu", none: "Aucun rassemblement", noneHint: "Ajoutez le premier : un nom, des dates et la liste suffisent.",
    live: "En cours", upcoming: "À venir", done: "Terminé", inDays: "Dans {n} jours", tomorrow: "Demain", dayOf: "Jour {a} sur {b}",
    players: "joueuses", name: "Nom du rassemblement", place: "Ville", country: "Pays", start: "Début", end: "Fin", squad: "Effectif",
    searchPlayers: "Rechercher une joueuse", selected: "{n} sélectionnées", all: "Tout sélectionner", clear: "Vider", more: "Plus de détails", hotel: "Hôtel",
    arrival: "Arrivée", departure: "Départ", save: "Enregistrer", saving: "Enregistrement…", cancel: "Annuler", edit: "Modifier", del: "Supprimer",
    pdf: "Télécharger la convocation", copy: "Copier le message", copied: "Copié", back: "Retour", needName: "Donnez un nom au rassemblement", needDates: "Choisissez la date de début", saved: "Rassemblement enregistré",
    clashWarn: "{name} est déjà dans {camps} à ces dates", confirmDel: "Supprimer ce rassemblement ? Action irréversible.", yes: "Oui, supprimer", noSquad: "Aucune joueuse convoquée",
    pdfFail: "Impossible de créer le PDF", kept: "Le programme, les rapports et les photos de ce rassemblement sont conservés.", dateTo: "au",
    tabPlayers: "Joueuses", tabStaff: "Staff", tabSessions: "Séances d'entraînement",
    empty: "Aucun détail ajouté",
    categoryTactical: "Tactique", categoryTechnical: "Technique", categoryPhysical: "Physique", categoryTransition: "Transition", categorySetPiece: "Coup de pied arrêté",
    intensityLow: "Faible", intensityModerate: "Modérée", intensityHigh: "Élevée",
    pdfUploadFailed: "Échec de l'importation du PDF",
    addSession: "Ajouter une séance", editSession: "Modifier la séance", delSession: "Supprimer la séance",
    sessTitle: "Titre", sessDate: "Date", sessTime: "Heure", sessDescription: "Description", sessPdf: "Compte-rendu PDF",
    noSessions: "Aucune séance d'entraînement", saveSession: "Enregistrer", cancelSession: "Annuler",
    uploadPdf: "Importer le PDF", removePdf: "Retirer le PDF",
    descHeading: "Description de la séance", descLabel: "Présentez le thème, le contenu et les consignes de votre séance...",
    objHeading: "Objectifs pédagogiques", objLabel: "Ex. Améliorer la circulation du ballon et réagir à la perte...",
    flowHeading: "Déroulement de la séance", flowTime: "min", added: "Séance ajoutée", updated: "Séance modifiée",
    infoHeading: "Informations générales", infoTitle: "Titre de la séance", infoTitlePh: "Ex. Conservation & transitions",
    infoDate: "Date", infoPlace: "Lieu", infoPeriod: "Période de stage", infoStart: "Heure de début", infoEnd: "Heure de fin",
    infoCategory: "Catégorie", infoIntensity: "Intensité",
    docsHeading: "Documents PDF", docsSub: "Ajoutez le support de cette séance : exercices, schémas ou fiche de préparation.",
    docsDrop: "Déposez votre document ici", docsBtn: "Ajouter un PDF", docsAccepted: "Format accepté : PDF", docsNone: "Aucun document ajouté",
    practHeading: "En pratique", practCategory: "Catégorie", practIntensity: "Intensité", practPlace: "Lieu", practMaterial: "Matériel",
    flowAdd: "Ajouter une étape", flowRowLabel: "Étape", flowRowLabelPh: "Ex. Échauffement", flowRowTimePh: "10h00",
    editSess: "Modifier la séance", addSess: "Ajouter une séance", saveSess: "Enregistrer", cancelSess: "Annuler",
  },
  ar: {
    title: "التجمعات", newCamp: "تجمع جديد", search: "ابحث عن تجمع أو مكان", none: "لا توجد تجمعات", noneHint: "أضف أول تجمع: يكفي الاسم والتواريخ والقائمة.",
    live: "جارٍ الآن", upcoming: "قادم", done: "انتهى", inDays: "بعد {n} أيام", tomorrow: "غدًا", dayOf: "اليوم {a} من {b}",
    players: "لاعبة", name: "اسم التجمع", place: "المدينة", country: "البلد", start: "البداية", end: "النهاية", squad: "التشكيلة",
    searchPlayers: "ابحث عن لاعبة", selected: "تم اختيار {n}", all: "تحديد الكل", clear: "مسح", more: "مزيد من التفاصيل", hotel: "الفندق",
    arrival: "الوصول", departure: "المغادرة", save: "حفظ", saving: "جارٍ الحفظ…", cancel: "إلغاء", edit: "تعديل", del: "حذف",
    pdf: "تحميل الاستدعاء", copy: "نسخ الرسالة", copied: "تم النسخ", back: "رجوع", needName: "أدخل اسم التجمع", needDates: "اختر تاريخ البداية", saved: "تم حفظ التجمع",
    clashWarn: "{name} موجودة بالفعل في {camps} في نفس التواريخ", confirmDel: "حذف هذا التجمع؟ لا يمكن التراجع.", yes: "نعم، احذف", noSquad: "لا توجد لاعبات مستدعيات",
    pdfFail: "تعذر إنشاء ملف PDF", kept: "يتم الاحتفاظ ببرنامج التجمع وتقاريره وصوره.", dateTo: "إلى",
    tabPlayers: "اللاعبات", tabStaff: "الطاقم", tabSessions: "حلقات التدريب",
    empty: "لم يتم إضافة تفاصيل",
    categoryTactical: "تكتيكي", categoryTechnical: "تقني", categoryPhysical: "بدني", categoryTransition: "التحويل", categorySetPiece: "كرات ثابتة",
    intensityLow: "منخفضة", intensityModerate: "متوسطة", intensityHigh: "عالية",
    pdfUploadFailed: "فشل رفع ملف PDF",
    addSession: "إضافة حلقة تدريب", editSession: "تعديل الحلقة", delSession: "حذف الحلقة",
    sessTitle: "العنوان", sessDate: "التاريخ", sessTime: "الوقت", sessDescription: "الوصف", sessPdf: "تقرير PDF",
    noSessions: "لا توجد حلقات تدريب", saveSession: "حفظ", cancelSession: "إلغاء",
    uploadPdf: "رفع ملف PDF", removePdf: "إزالة ملف PDF",
    descHeading: "وصف الجلسة", descLabel: "قدم موضوع الجلسة والمحتوى والتعليمات...",
    objHeading: "الأهداف التعليمية", objLabel: "مثال. تحسين تدوير الكرة واستعادتها...",
    flowHeading: "تنظيم الجلسة", flowTime: "دقيقة", added: "تم إضافة الحلقة", updated: "تم تعديل الحلقة",
    infoHeading: "المعلومات العامة", infoTitle: "عنوان الجلسة", infoTitlePh: "مثال. الحفاظ على الكرة والانتقال",
    infoDate: "التاريخ", infoPlace: "المكان", infoPeriod: "فترة المخيم", infoStart: "وقت البداية", infoEnd: "وقت النهاية",
    infoCategory: "الفئة", infoIntensity: "الشدة",
    docsHeading: "ملفات PDF", docsSub: "أضف ملف هذه الجلسة: تمارين أو مخططات أو ورقة تحضيرية.",
    docsDrop: "أرفق المستند هنا", docsBtn: "إضافة ملف PDF", docsAccepted: "الصيغة المقبولة: PDF", docsNone: "لا يوجد مستند مضاف حتى الآن",
    practHeading: "في الممارسة", practCategory: "الفئة", practIntensity: "الشدة", practPlace: "المكان", practMaterial: "المواد",
    flowAdd: "إضافة مرحلة", flowRowLabel: "مرحلة", flowRowLabelPh: "مثال. إحماء", flowRowTimePh: "10:00",
    editSess: "تعديل الحلقة", addSess: "إضافة حلقة", saveSess: "حفظ", cancelSess: "إلغاء",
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

const Bar = ({ title, onBack, right, backLabel }: { title: string; onBack: () => void; right?: React.ReactNode; backLabel: string }) => (
  <div className="sticky top-0 z-[100] border-b border-[rgba(var(--line-rgb),.12)] bg-[var(--c-bg)]">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onBack} aria-label={backLabel} className="p-2 rounded-lg hover:bg-[var(--c-panel3)] text-[var(--c-text)]"><ChevronLeft size={18} /></button>
        <h1 className="text-sm font-black italic uppercase tracking-wider text-[var(--c-text)] truncate">{title}</h1>
      </div>
      <div className="flex items-center gap-2">{right}<ThemeToggle className="p-2" /></div>
    </div>
  </div>
)

export function CampsConvocation({ open, onClose, stages, members, teamCat, canManage, onSave, onDelete, user }: Props) {
  const { lang } = useTranslate()
  const t = (k: string, v?: Record<string, string | number>) => {
    let s = (S[lang] || S.en)[k] ?? S.en[k] ?? k
    if (v) for (const key of Object.keys(v)) s = s.split("{" + key + "}").join(String(v[key]))
    return s
  }
  const LOCALES: Record<string, string> = { en: "en-GB", fr: "fr-FR", ar: "ar-TN" }
  const fmtD = (iso: string): string => {
    if (!iso) return ""
    const [y, m, d] = iso.split("-").map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(LOCALES[lang] || "fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  }
  const fmtCampRange = (s: { startDate: string; endDate: string }): string => {
    const a = fmtD(s.startDate), b = fmtD(s.endDate)
    if (a && b && s.endDate !== s.startDate) return `${a} ${t("dateTo")} ${b}`
    return a || b
  }
  const [view, setView] = useState<"list" | "detail" | "edit" | "campEdit">("list")
  const [current, setCurrent] = useState<Stage | null>(null)
  const [draft, setDraft] = useState<Stage>(emptyCamp(teamCat))
  const [q, setQ] = useState("")
  const [pq, setPq] = useState("")
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2500) }

  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [sessionFile, setSessionFile] = useState<File | null>(null)
  const [sessionBusy, setSessionBusy] = useState(false)
  const [isAddingSession, setIsAddingSession] = useState(false)
  const [tab, setTab] = useState<"players" | "staff" | "sessions">("sessions")
  const [openSession, setOpenSession] = useState<Session | null>(null)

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

  const programSessions = useMemo(() => {
    const sessions = Array.isArray(current?.program) ? current.program : []
    return [...sessions].sort((a, b) => `${a.date || ""} ${a.time || ""}`.localeCompare(`${b.date || ""} ${b.time || ""}`))
  }, [current])

  const startAddSession = () => { setEditingSession({ id: Date.now(), date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "" }); setIsAddingSession(true); setSessionFile(null); setView("edit") }
  const startEditSession = (s: any) => { setEditingSession({ id: s.id, date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "", ...s }); setIsAddingSession(false); setSessionFile(null); setView("edit") }
  const cancelSession = () => { setEditingSession(null); setSessionFile(null); setIsAddingSession(false); setView(current ? "detail" : "list") }

  const saveSession = async () => {
    const e = editingSession
    if (!e || !current?.id) return
    if (!e.title.trim() && !e.description.trim()) return flash(t("noSessions"))
    const session = { ...e, id: e.id, pdfUrl: e.pdfUrl || "", pdfName: e.pdfName || "" }
    const updated = current.program ? [...current.program] : []
    const idx = updated.findIndex((s: any) => s.id === session.id)
    if (idx >= 0) updated[idx] = session
    else updated.push(session)
    setBusy(true)
    const ok = await onSave({ ...current, program: updated })
    setBusy(false)
    if (ok) { setEditingSession(null); setSessionFile(null); setIsAddingSession(false); setCurrent(prev => prev ? { ...prev, program: updated } : prev); setOpenSession(session); setView("detail") }
    return ok
  }

  const deleteSession = async (id: number) => {
    if (!current?.id) return
    if (!window.confirm(t("confirmDel"))) return
    const updated = (current.program || []).filter((s: any) => s.id !== id)
    setBusy(true)
    const ok = await onSave({ ...current, program: updated })
    setBusy(false)
    if (ok) { setEditingSession(null); setCurrent(prev => prev ? { ...prev, program: updated } : prev); if (openSession?.id === id) setOpenSession(null); setView("detail") }
  }

  const uploadSessionPdf = async () => {
    if (!sessionFile || !editingSession?.id) return
    setSessionBusy(true)
    try {
      const fd = new FormData()
      fd.append("file", sessionFile)
      fd.append("folder", "camps-reports")
      const r = await fetch("/api/upload", { method: "POST", headers: await authHeaders(), body: fd })
      const d = await r.json()
      if (!d?.path) throw new Error(d.error || "upload failed")
      setEditingSession(prev => prev ? { ...prev, pdfUrl: `/api/image?path=${encodeURIComponent(d.path)}`, pdfName: sessionFile.name } : prev)
    } catch { flash(t("pdfUploadFailed")) }
    finally { setSessionBusy(false); setSessionFile(null) }
  }

  const label = "block text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)] mb-1.5"
  const input = "w-full px-3 py-2.5 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-text)] text-[13px] font-semibold outline-none focus:border-[#f6c744]/60"
  const pill = (k: "live" | "upcoming" | "done") =>
    k === "live" ? "bg-[#E30613] text-white" : k === "upcoming" ? "bg-[#f6c744]/20 text-[var(--acc-gold)]" : "bg-[var(--c-panel3)] text-[var(--c-textDim)]"
  const textarea = `${input} min-h-[110px] resize-y leading-relaxed`

  // squad picker helpers (camp edit view)
  const visiblePlayers = useMemo(() => {
    const needle = pq.trim().toLowerCase()
    return roster.filter(m => !needle || `${m.name} ${m.position || ""} ${m.club || ""}`.toLowerCase().includes(needle))
  }, [roster, pq])
  const clashOf = (memberId: number) => clashingCamps(draft, stages, memberId)
  const togglePlayer = (id: number) =>
    setDraft(d => ({ ...d, players: d.players.includes(id) ? d.players.filter(x => x !== id) : [...d.players, id] }))

  const startEdit = () => {
    if (!current) return
    setDraft({ ...current, players: [...(current.players || [])], staff: [...(current.staff || [])], program: [...(current.program || [])] })
    setMore(false); setPq(""); setView("campEdit")
  }

  const save = async () => {
    if (!draft.name.trim()) return flash(t("needName"))
    if (!draft.startDate) return flash(t("needDates"))
    setBusy(true)
    const ok = await onSave(draft)
    setBusy(false)
    if (ok) {
      flash(t("saved"))
      setCurrent(draft); setView("detail")
    }
  }

  const remove = async () => {
    if (!current?.id) return
    if (!window.confirm(t("confirmDel"))) return
    setBusy(true)
    const ok = onDelete ? await onDelete(current.id) : false
    setBusy(false)
    if (ok) { setCurrent(null); setView("list") }
  }

  const Toast = toast ? <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[600] px-4 py-2.5 rounded-xl bg-[var(--c-text)] text-[var(--c-bg)] text-[12px] font-bold shadow-lg">{toast}</div> : null

  // ─── LIST ───
  if (view === "list") {
    return (
      <div className="min-h-screen flex flex-col">
        <Bar backLabel={t("back")} title={t("title")} onBack={onClose} right={canManage ? (
          <button onClick={() => { setDraft(emptyCamp(teamCat)); setMore(false); setPq(""); setView("campEdit") }} aria-label={t("newCamp")} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider hover:brightness-110">
            <Plus size={14} /> <span className="hidden sm:inline">{t("newCamp")}</span>
          </button>) : undefined} />
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="relative mb-5">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-textDim)]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t("search")} className={`${input} pl-10`} />
          </div>
          {camps.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-[15px] font-black uppercase tracking-wider text-[var(--c-text)]">{t("none")}</p>
              <p className="mt-2 text-[12px] text-[var(--c-textDim)]">{t("noneHint")}</p>
              {canManage && <button onClick={() => { setDraft(emptyCamp(teamCat)); setMore(false); setPq(""); setView("campEdit") }} className="mt-5 px-4 py-2.5 rounded-xl bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider">{t("newCamp")}</button>}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {camps.map(s => {
                const st = status(s)
                return (
                  <button key={s.id ?? s.name} onClick={() => { setCurrent(s); setEditingSession(null); setView("detail") }} className="text-left p-4 rounded-2xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.15)] hover:border-[#f6c744]/50 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[15px] font-black uppercase leading-tight text-[var(--c-text)]">{s.name}</h3>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${pill(st.key)}`}>{st.line}</span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[var(--c-textDim)]"><Calendar size={13} />{fmtCampRange(s) || "—"}</p>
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

  // ─── CAMP DETAIL: Players / Staff / Sessions ───
  if (view === "detail" && current) {
    const sessions = programSessions
    const calledPlayers = ((current.players || []) as number[])
      .map(id => members.find(m => m.id === id)).filter(Boolean)
    const calledStaff = ((current.staff || []) as number[])
      .map(id => members.find(m => m.id === id)).filter(Boolean)
    const staffRole = (id: number) => ((current.staffRoles || []).find(r => r.memberId === id)?.role || "")
    const st = status(current)

    const intensityKey = (v?: string) => v === "low" ? "intensityLow" : v === "high" ? "intensityHigh" : v === "moderate" ? "intensityModerate" : ""
    const categoryKey = (v?: string) => v ? "category" + v.charAt(0).toUpperCase() + v.slice(1) : ""

    // rendered session detail
    const sessionDetail = (s: any) => {
      const flowRows: { time: string; label: string }[] = []
      if (Array.isArray(s.flow)) {
        for (const f of s.flow) { if ((f?.time || f?.label)) flowRows.push({ time: f.time || "", label: f.label || "" }) }
      }
      if (flowRows.length === 0) {
        if (s.time) flowRows.push({ time: s.time, label: s.title || t("infoTitle") })
        if (s.endTime) flowRows.push({ time: s.endTime, label: t("infoEnd") })
      }
      return (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpenSession(null)} aria-label={t("back")} className="p-2 rounded-lg hover:bg-[var(--c-panel3)] text-[var(--c-text)]"><ChevronLeft size={18} /></button>
            <h3 className="text-[22px] font-black tracking-tight text-[var(--c-text)]">{s.title}</h3>
            {canManage && (
              <div className="ml-auto flex gap-2">
                <button onClick={() => startEditSession(s)} className="px-3 py-1.5 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]">{t("editSession")}</button>
                <button onClick={() => deleteSession(s.id)} className="px-3 py-1.5 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-[10px] font-black uppercase tracking-wider text-[var(--acc-red)] hover:bg-[var(--c-panel3)]">{t("delSession")}</button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px] font-semibold text-[var(--c-textDim)]">
            {s.date && <span className="flex items-center gap-1"><Calendar size={12} /> {s.date}</span>}
            {s.time && <span className="flex items-center gap-1"><Clock size={12} /> {s.time}{s.endTime ? ` – ${s.endTime}` : ""}</span>}
            {(s.place || current.location) && <span className="flex items-center gap-1"><MapPin size={12} /> {s.place || current.location}</span>}
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: description + objectives + flow (8 cols) */}
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("descHeading")}</h3>
                {s.description ? <p className="text-[13px] text-[var(--c-textDim)] leading-relaxed whitespace-pre-line">{s.description}</p> : <p className="text-[13px] text-[var(--c-textDim)]">{t("empty")}</p>}
              </div>

              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("objHeading")}</h3>
                {s.objectives ? <p className="text-[13px] text-[var(--c-textDim)] leading-relaxed whitespace-pre-line">{s.objectives}</p> : <p className="text-[13px] text-[var(--c-textDim)]">{t("empty")}</p>}
              </div>

              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("flowHeading")}</h3>
                {flowRows.length === 0 ? (
                  <p className="text-[13px] text-[var(--c-textDim)] py-4 text-center">{t("empty")}</p>
                ) : (
                  <div className="space-y-2">
                    {flowRows.map((f, i) => (
                      <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-[var(--c-panel3)] border border-transparent hover:border-[rgba(var(--line-rgb),.2)] transition-colors">
                        <span className="w-6 h-6 rounded-full bg-[#E30613] text-white text-[10px] font-black flex items-center justify-center shrink-0">{i + 1}</span>
                        <span className="text-[12px] font-bold text-[var(--c-text)] truncate">{f.label}</span>
                        <div className="flex-1"></div>
                        <span className="text-[11px] font-semibold text-[var(--c-textDim)]">{f.time}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: PDF documents + en pratique (4 cols) */}
            <div className="lg:col-span-4 space-y-5">
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)]">{t("docsHeading")}</h3>
                  <span className="text-[11px] font-black text-[var(--c-textDim)]">{s.pdfUrl ? 1 : 0}</span>
                </div>
                <div className="rounded-lg border-2 border-dashed border-[rgba(var(--line-rgb),.3)] bg-[rgba(var(--c-text),.03)] p-6 text-center">
                  <File size={26} className="text-[var(--c-textDim)] mb-2" />
                  {s.pdfUrl ? (
                    <button onClick={() => openStored(s.pdfUrl)} className="text-[12px] text-[var(--c-textBlue)] font-semibold underline break-all">{s.pdfName || t("sessPdf")}</button>
                  ) : (
                    <p className="text-[12px] text-[var(--c-textDim)]">{t("docsNone")}</p>
                  )}
                  {canManage && !s.pdfUrl && (
                    <button onClick={() => startEditSession(s)} className="mt-3 px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-[#E30613] text-white hover:opacity-90">{t("docsBtn")}</button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("practHeading")}</h3>
                <div className="space-y-3">
                  <div className="flex items-start gap-2">
                    <Target size={14} className="text-[var(--c-textDim)] shrink-0" />
                    <span className="text-[13px] text-[var(--c-text)]">{t("practCategory")}: {s.category && categoryKey(s.category) && S.en[categoryKey(s.category)] ? t(categoryKey(s.category)) : (s.category || current.teamCategory || "—")}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck size={14} className="text-[var(--c-textDim)] shrink-0" />
                    <span className="text-[13px] text-[var(--c-text)]">{t("practIntensity")}: {s.intensity && intensityKey(s.intensity) ? t(intensityKey(s.intensity)) : "—"}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin size={14} className="text-[var(--c-textDim)] shrink-0" />
                    <span className="text-[13px] text-[var(--c-text)]">{t("practPlace")}: {s.place || current.location || "—"}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck size={14} className="text-[var(--c-textDim)] shrink-0" />
                    <span className="text-[13px] text-[var(--c-text)]">{t("practMaterial")}: {s.material || "—"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    }

    const tabs: [("players" | "staff" | "sessions"), string, number][] = [
      ["players", t("tabPlayers"), calledPlayers.length],
      ["staff", t("tabStaff"), calledStaff.length],
      ["sessions", t("tabSessions"), sessions.length],
    ]

    return (
      <div className="min-h-screen flex flex-col">
        <Bar backLabel={t("back")} title={current.name} onBack={() => { setOpenSession(null); setView("list"); setCurrent(null) }} right={canManage ? (
          <div className="flex items-center gap-2">
            <button onClick={startEdit} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[11px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]">
              <Pencil size={13} /> <span className="hidden sm:inline">{t("edit")}</span>
            </button>
          </div>) : undefined} />
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="flex items-center gap-3 mb-1">
            <h2 className="text-[28px] font-black tracking-tight text-[var(--c-text)]">{current.name}</h2>
            <span className={`shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${pill(st.key)}`}>{st.line}</span>
          </div>
          <div className="flex items-center gap-4 text-[12px] font-semibold text-[var(--c-textDim)] mb-6">
            <span className="flex items-center gap-1"><Calendar size={12} /> {fmtCampRange(current) || current.startDate}</span>
            <span className="w-px h-4 bg-[var(--c-textDim)] mx-2"></span>
            <span className="flex items-center gap-1"><MapPin size={12} /> {[current.location, current.country].filter(Boolean).join(", ") || "—"}</span>
          </div>

          {/* ─── Three tabs ─── */}
          <div className="flex gap-1 border-b border-[rgba(var(--line-rgb),.12)] mb-5">
            {tabs.map(([key, lbl, n]) => (
              <button key={key} onClick={() => { setTab(key); if (key !== "sessions") setOpenSession(null) }}
                className={`px-4 py-2.5 text-[11px] font-black uppercase tracking-wider border-b-2 -mb-px transition-colors ${tab === key ? "border-[#E30613] text-[var(--c-text)]" : "border-transparent text-[var(--c-textDim)] hover:text-[var(--c-text)]"}`}>
                {lbl} <span className="ml-1 text-[10px] opacity-60">{n}</span>
              </button>
            ))}
          </div>

          {tab === "players" && (
            <div>
              {calledPlayers.length === 0 ? (
                <p className="text-[13px] text-[var(--c-textDim)] py-8 text-center">{t("noSquad")}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {calledPlayers.map((m: any) => (
                    <div key={m.id} className="p-3 rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)]">
                      <p className="text-[13px] font-black text-[var(--c-text)] truncate">{m.name}</p>
                      <p className="mt-1 text-[11px] text-[var(--c-textDim)] truncate">{[m.position, m.club].filter(Boolean).join(" · ") || "—"}</p>
                    </div>
                  ))}
                </div>
              )}
              {canManage && calledPlayers.length > 0 && <button onClick={startEdit} className="mt-4 px-4 py-2 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]">{t("edit")}</button>}
            </div>
          )}

          {tab === "staff" && (
            <div>
              {calledStaff.length === 0 ? (
                <p className="text-[13px] text-[var(--c-textDim)] py-8 text-center">{t("empty")}</p>
              ) : (
                <div className="space-y-2">
                  {calledStaff.map((m: any) => (
                    <div key={m.id} className="flex items-center gap-3 p-3 rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)]">
                      <span className="w-9 h-9 rounded-full bg-[var(--c-panel3)] flex items-center justify-center text-[11px] font-black text-[var(--c-text)] shrink-0">{(m.name || "?").charAt(0)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="text-[13px] font-bold text-[var(--c-text)] truncate block">{m.name}</span>
                        <span className="text-[11px] text-[var(--c-textDim)] truncate block">{staffRole(m.id) || m.position || m.role || ""}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {canManage && <button onClick={startEdit} className="mt-4 px-4 py-2 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]">{t("edit")}</button>}
            </div>
          )}

          {tab === "sessions" && (
            openSession ? sessionDetail(openSession) : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[13px] font-bold text-[var(--c-text)]">{sessions.length} {t("tabSessions")}</p>
                  {canManage && (
                    <button onClick={startAddSession} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E30613] text-white text-[10px] font-black uppercase tracking-wider hover:brightness-110"><Plus size={13} /> {t("addSession")}</button>
                  )}
                </div>
                {sessions.length === 0 ? (
                  <p className="text-[13px] text-[var(--c-textDim)] py-8 text-center">{t("noSessions")}</p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s, i) => (
                      <div key={s.id} className="flex items-center gap-3 p-3 rounded-lg bg-[var(--c-panel3)] border border-transparent hover:border-[rgba(var(--line-rgb),.2)] transition-colors">
                        <span className="w-6 h-6 rounded-full bg-[#E30613] text-white text-[10px] font-black flex items-center justify-center shrink-0">{i + 1}</span>
                        <button onClick={() => setOpenSession(s)} className="flex-1 min-w-0 text-left">
                          <span className="text-[12px] font-bold text-[var(--c-text)] truncate block">{s.title}</span>
                          <span className="text-[11px] text-[var(--c-textDim)] block truncate">{[s.date, s.time].filter(Boolean).join(" · ")}</span>
                        </button>
                        {s.pdfUrl && <FileText size={13} className="text-[var(--c-textDim)] shrink-0" />}
                        {canManage && (
                          <span className="flex gap-1 shrink-0">
                            <button onClick={() => startEditSession(s)} aria-label={t("editSession")} className="p-1.5 rounded-lg hover:bg-[var(--c-panel2)] text-[var(--c-text)]"><Pencil size={13} /></button>
                            <button onClick={() => deleteSession(s.id)} aria-label={t("delSession")} className="p-1.5 rounded-lg hover:bg-[var(--c-panel2)] text-[var(--acc-red)]"><Trash2 size={13} /></button>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </div>
        {Toast}
      </div>
    )
  }

  // ─── SESSION EDIT / ADD (matches design) ───
  if (view === "edit") {
    const sess: any = editingSession || { id: 0, date: "", time: "", title: "", description: "", pdfUrl: "", pdfName: "" }
    const upd = (patch: Partial<Session>) => setEditingSession(prev => prev ? { ...prev, ...patch } : null)
    return (
      <div className="min-h-screen flex flex-col">
        <Bar backLabel={t("back")} title={sess.id && !isAddingSession ? t("editSession") : t("addSession")} onBack={cancelSession} />
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column */}
            <div className="lg:col-span-7 space-y-6">
              {/* General info */}
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-4">{t("infoHeading")}</h3>
                <div className="space-y-4">
                  <div>
                    <label className={label}>{t("infoTitle")} <span className="text-[var(--c-textDim)] text-[10px]">*</span></label>
                    <input className={input} value={sess.title} placeholder={t("infoTitlePh")} onChange={e => upd({ title: e.target.value })} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={label}>{t("infoDate")} <span className="text-[var(--c-textDim)] text-[10px]">*</span></label>
                      <input className={input} type="date" value={sess.date} onChange={e => upd({ date: e.target.value })} />
                    </div>
                    <div>
                      <label className={label}>{t("infoPlace")}</label>
                      <input className={input} value={sess.place || ""} placeholder={current?.location || ""} onChange={e => upd({ place: e.target.value })} />
                    </div>
                    <div>
                      <label className={label}>{t("infoStart")} <span className="text-[var(--c-textDim)] text-[10px]">*</span></label>
                      <input className={input} type="time" value={sess.time} onChange={e => upd({ time: e.target.value })} />
                    </div>
                    <div>
                      <label className={label}>{t("infoEnd")}</label>
                      <input className={input} type="time" value={sess.endTime || ""} onChange={e => upd({ endTime: e.target.value })} />
                    </div>
                    <div>
                      <label className={label}>{t("infoCategory")}</label>
                      <select className={input} value={sess.category || ""} onChange={e => upd({ category: e.target.value })}>
                        <option value="">—</option>
                        <option value="tactical">{t("categoryTactical")}</option>
                        <option value="technical">{t("categoryTechnical")}</option>
                        <option value="physical">{t("categoryPhysical")}</option>
                        <option value="transition">{t("categoryTransition")}</option>
                        <option value="setPiece">{t("categorySetPiece")}</option>
                      </select>
                    </div>
                    <div>
                      <label className={label}>{t("infoIntensity")}</label>
                      <select className={input} value={sess.intensity || ""} onChange={e => upd({ intensity: e.target.value })}>
                        <option value="">—</option>
                        <option value="low">{t("intensityLow")}</option>
                        <option value="moderate">{t("intensityModerate")}</option>
                        <option value="high">{t("intensityHigh")}</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Description & objectives */}
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("descHeading")}</h3>
                <label className={label}>{t("descLabel")}</label>
                <textarea className={textarea} value={sess.description} onChange={e => upd({ description: e.target.value })} />
                <div className="mt-4 rounded-lg border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel3)] p-4">
                  <div className="flex items-start gap-2 mb-1">
                    <span className="text-[10px] font-black text-[var(--acc-red)]">1</span>
                    <span className="text-[12px] font-semibold text-[var(--c-text)]">{t("objHeading")}</span>
                  </div>
                  <textarea className={textarea} value={sess.objectives || ""} placeholder={t("objLabel")} onChange={e => upd({ objectives: e.target.value })} />
                </div>
              </div>

              {/* Session flow */}
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)] mb-3">{t("flowHeading")}</h3>
                <div className="space-y-2">
                  {(Array.isArray(sess.flow) ? sess.flow : []).map((row: any, i: number) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#E30613] text-white text-[10px] font-black flex items-center justify-center shrink-0">{i + 1}</span>
                      <input className={`${input} w-[110px] shrink-0`} type="time" value={row.time || ""}
                        onChange={e => setEditingSession(prev => { if (!prev) return prev; const flow = [...(prev.flow || [])]; flow[i] = { ...flow[i], time: e.target.value }; return { ...prev, flow } })} />
                      <input className={`${input} flex-1 min-w-0`} value={row.label || ""} placeholder={t("flowRowLabelPh")}
                        onChange={e => setEditingSession(prev => { if (!prev) return prev; const flow = [...(prev.flow || [])]; flow[i] = { ...flow[i], label: e.target.value }; return { ...prev, flow } })} />
                      <button type="button" aria-label={t("del")} onClick={() => setEditingSession(prev => prev ? { ...prev, flow: (prev.flow || []).filter((_: any, x: number) => x !== i) } : prev)} className="p-1.5 rounded-lg hover:bg-[var(--c-panel3)] text-[var(--acc-red)] shrink-0"><Trash2 size={13} /></button>
                    </div>
                  ))}
                  {(!Array.isArray(sess.flow) || sess.flow.length === 0) && <p className="text-[12px] text-[var(--c-textDim)]">{t("empty")}</p>}
                  <button type="button" onClick={() => setEditingSession(prev => prev ? { ...prev, flow: [...(prev.flow || []), { time: "", label: "" }] } : prev)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)]"><Plus size={13} /> {t("flowAdd")}</button>
                </div>
              </div>
            </div>

            {/* Right column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-[rgba(var(--line-rgb),.15)] bg-[var(--c-panel2)] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[13px] font-black uppercase tracking-wider text-[var(--c-text)]">{t("docsHeading")}</h3>
                  <span className="text-[11px] font-black text-[var(--c-textDim)] uppercase">{t("docsAccepted")}</span>
                </div>
                <p className="text-[11px] text-[var(--c-textDim)] mb-3">{t("docsSub")}</p>
                <div className="rounded-lg border-2 border-dashed border-[rgba(var(--line-rgb),.3)] bg-[rgba(var(--c-text),.03)] p-6 text-center">
                  <Upload size={26} className="text-[var(--c-textDim)] mb-2" />
                  {sess.pdfUrl ? (
                    <p className="text-[12px] text-[var(--c-textBlue)] font-semibold"><button onClick={() => openStored(sess.pdfUrl)} className="underline">{sess.pdfName || t("sessPdf")}</button></p>
                  ) : (
                    <p className="text-[12px] text-[var(--c-textDim)]">{t("docsDrop")}</p>
                  )}
                  {canManage && sess.pdfUrl ? (
                    <button onClick={() => upd({ pdfUrl: "", pdfName: "" })} className="mt-2 text-[10px] font-black text-[var(--c-textDim)] hover:text-[#E30613]">{t("removePdf")}</button>
                  ) : null}
                  {canManage && !sess.pdfUrl ? (
                    <div className="relative mt-3">
                      <input className={input} type="file" accept="application/pdf" onChange={e => { if (e.target.files?.[0]) setSessionFile(e.target.files[0]) }} />
                      {sessionFile && <span className="mt-1 text-[11px] text-[var(--c-textBlue)]">{sessionFile.name}</span>}
                      <button disabled={!sessionFile || sessionBusy} onClick={uploadSessionPdf} className="mt-2 px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-[#E30613] text-white disabled:opacity-50">{sessionBusy ? t("saving") : t("uploadPdf")}</button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-8">
            <button onClick={cancelSession} className="px-5 py-2.5 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] text-[12px] font-black uppercase tracking-wider">{t("cancelSess")}</button>
            <button disabled={sessionBusy || !sess.title.trim()} onClick={saveSession} className="px-5 py-2.5 rounded-lg bg-[#E30613] text-white text-[12px] font-black uppercase tracking-wider hover:brightness-110 disabled:opacity-50">{sessionBusy ? t("saving") : t("saveSess")}</button>
          </div>
        </div>
        {Toast}
      </div>
    )
  }

  // ─── EDIT / NEW CAMP ───
  if (view === "campEdit") {
    const clashWarnings = draft.players.flatMap(id => {
      const c = clashOf(id)
      const m = members.find(x => x.id === id)
      return c.length && m ? [t("clashWarn", { name: m.name, camps: c.map(x => x.name || "—").join(", ") })] : []
    })
    return (
    <div className="min-h-screen flex flex-col">
      <Bar backLabel={t("back")} title={current ? t("edit") : t("newCamp")} onBack={() => setView(current ? "detail" : "list")} />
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
          {current?.id && onDelete && (
            <button disabled={busy} onClick={remove} className="sm:ml-auto px-5 py-3 rounded-xl border border-[rgba(var(--line-rgb),.25)] text-[var(--acc-red)] text-[12px] font-black uppercase tracking-wider hover:bg-[var(--c-panel3)] disabled:opacity-50"><Trash2 size={14} className="inline -mt-0.5 mr-1" />{t("del")}</button>
          )}
        </div>
        {Toast}
      </div>
      </div>
    )
  }
}