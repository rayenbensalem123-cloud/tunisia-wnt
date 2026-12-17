"use client"
import React, { useState, useMemo, useEffect, useRef } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import {
  Plus, X, User, Search, Edit3, Camera, Check,
  LogOut, Goal, History, Trash2, Trophy,
  Star, ClipboardCheck, Award, ShieldCheck, Briefcase, BriefcaseBusiness,
  ChevronRight, AlertTriangle, Ban, BookOpen, Save,
  Users, Calendar, ChevronUp, ChevronDown, ChevronLeft, Globe, MapPin, Bell, Key, Activity, Newspaper, IdCard, ListChecks, Download, View, CalendarRange, Minus, Gamepad2, Video, Mail, FileText, Upload, Play
} from "lucide-react"
import { openStored } from "@/components/stored-file"
import { useTranslate, uiLocale } from "@/lib/language-context"
import { posLabel, posTagLabel, competitionLabel, type Translations } from "@/lib/translations"
import { NotificationBell } from "@/components/notification-system"
import { PasswordModal, type PasswordTarget } from "@/components/password-modal"
import { EmailModal } from "@/components/email-modal"
import { PlayerCard } from "@/components/player-card"
import { CountryFlag } from "@/components/country-flag"
import { HeadToHead } from "@/components/head-to-head"
import { headToHead } from "@/lib/head-to-head"
import { FormationPitch, FORMATIONS } from "@/components/formation-pitch"
import ThemeToggle from "@/components/theme-toggle"
import LanguageToggle from "@/components/language-toggle"
import { supabase } from "@/lib/supabase"
import { videoPlayback, videoThumb } from "@/lib/video-embed"
import { authHeaders } from "@/lib/auth-headers"
import {
  signInUsername, fetchMyProfile, registerUser,
  fetchAllProfiles, updateProfile, deleteProfile,
  fetchMembers, fetchMatches, syncMembers, syncMatches, fetchCamps, syncCamps, saveCampRow, deleteCampRow,
  subscribeRealtime, changeMyPassword, adminResetPassword, fetchActivityLog,
  fetchInjuries, addInjury, updateInjury, updateInjuryStatus, deleteInjury,
  fetchMedicalFiles, addMedicalFile, deleteMedicalFile,
  fetchSquadTemplates, saveSquadTemplate, deleteSquadTemplate, signedImageUrls, signedImageUrl,
  fetchClubReports, addClubReport, deleteClubReport, linkProfileToMember,
  fetchAllInjuries, fetchAllClubReports, fetchPassportExpiries, exportMyData,
  fetchLibraryVideos, addLibraryVideo, deleteLibraryVideo, setLibraryVideoKind,
  updateMyEmail, requestPasswordReset, verifyClubReport
} from "@/lib/app-data"
import { PassportCard, TravelAlertsCard, BirthdaysEligibilityCard } from "@/components/travel"
import { CvImport } from "@/components/cv-import"
import { summarize } from "@/lib/match-stats"
import { ClubReportsPanel } from "@/components/club-reports-panel"
import { DatePicker, AgeCalendar, JerseyScale, Select, NumberStepper, MinuteBox } from "@/components/pickers"
import { cleanEventMinutes } from "@/lib/bingo-logic"
import { norm } from "@/lib/callups"
import { inCategory, memberCategories, otherCategories, categoryLabel, categoryLabel as catLabel, CATEGORIES } from "@/lib/categories"
import { useFileDrop, isImageFile } from "@/lib/use-file-drop"
import { GameErrorBoundary } from "@/components/games/error-boundary"
import { SoundToggle } from "@/components/games/fx"
import { GS as GAME_STRINGS } from "@/components/games/strings"

// Heavy screens are code-split out of the first load: the Ligue grid, camps,
// the video library, the stats chart (recharts) and the games were adding
// roughly half the initial JS that every device — including phones that
// never open them — had to download, parse and execute before becoming
// responsive. They now load on first use; ssr:false is fine (client-only app).
const ExportTools = dynamic(() => import("@/components/export-tools").then((m) => m.ExportTools), { ssr: false })
const CampsConvocation = dynamic(() => import("@/components/camps-convocation").then((m) => m.CampsConvocation), { ssr: false })
const LigueView = dynamic(() => import("@/components/league").then((m) => m.LigueView), { ssr: false })
const PerformanceCard = dynamic(() => import("@/components/performance").then((m) => m.PerformanceCard), { ssr: false })
const VideoLibrary = dynamic(() => import("@/components/video-library").then((m) => m.VideoLibrary), { ssr: false })
const WhoAmI = dynamic(() => import("@/components/games/who-am-i").then((m) => m.WhoAmI), { ssr: false })
const MatchBingo = dynamic(() => import("@/components/games/match-bingo").then((m) => m.MatchBingo), { ssr: false })

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const COACH_POSITIONS = ["HEAD COACH","ASSISTANT COACH","GOALKEEPER COACH","FITNESS COACH","MEDICAL STAFF","TECHNICAL DIRECTOR","ANALYST"]
const CAF_LICENSES = ["CAF D","CAF C","CAF B","CAF A","CAF PRO","GOALKEEPER LEVEL 1","GOALKEEPER LEVEL 2","PRÉPARATEUR PHYSIQUE"]
const LANGUAGES = ["ARABIC","FRENCH","ENGLISH","ITALIAN","SPANISH","GERMAN","PORTUGUESE"]
const PLAYER_POSITIONS = ["ALL","FORWARD","MIDFIELDER","DEFENDER","GOALKEEPER"]
type TeamCategory = "SENIORS" | "U20" | "U17" | "LIGUE"

// CAF/FIFA WOMEN'S RULE:
// 2 yellow cards in separate matches → automatic 1-match suspension
// Direct red card → automatic 1-match suspension (minimum)
const YELLOW_SUSPENSION = 2

// ─────────────────────────────────────────────
// REAL TUNISIAN WOMEN'S SENIOR SQUAD (2025)
// Source: Sofascore / WAFCON 2025 roster
// ─────────────────────────────────────────────
const REAL_TUNISIA_SENIORS: any[] = []

const titleCase=(s:string)=>s.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())
// Storage objects live in a private bucket, so `imgUrls` holds short-lived
// signed URLs minted with the signed-in user's own session (see signedImageUrls).
// Never build a public storage URL here.
const getImage2Src=(m:any,imgUrls?:Record<string,string>)=>{if(m?.image2Path)return imgUrls?.[String(m.image2Path)]||"";const i=String(m?.image2||"").trim();if(!i||i.startsWith("data:image/svg+xml"))return "";return i}
// A card shows the normal portrait and swaps to the celebration photo; if only one was uploaded, that one is the portrait.
const getCardImages=(m:any,imgUrls?:Record<string,string>)=>{const a=getImageSrc(m,imgUrls),b=getImage2Src(m,imgUrls);return a?{main:a,alt:b}:{main:b,alt:""}}
const getImageSrc=(m:any,imgUrls?:Record<string,string>)=>{if(m?.imagePath)return imgUrls?.[String(m.imagePath)]||"";const i=String(m?.image||m?.image_url||"").trim();if(!i)return "";if(i.startsWith("data:image/svg+xml"))return "";return i}
// A passport is stored as a STORAGE PATH and resolved through the same signed
// -url map as a portrait. It used to hold an /api/image?path= URL instead, but
// an <img> tag cannot send an Authorization header, so that request went out
// unauthenticated, got a 401, and onError hid the image. Resolving the path
// here means the browser gets a URL it can actually fetch.
const getPassportSrc=(m:any,imgUrls?:Record<string,string>)=>{const p=String(m?.passportImage||"");if(!p)return "";if(p.startsWith("data:")||p.startsWith("blob:"))return p;return imgUrls?.[p]||""}
const compressImage=async(file:File,maxDim=1200,quality=0.82):Promise<Blob>=>{
  const img=await new Promise<HTMLImageElement>((res,rej)=>{const o=new Image();o.onload=()=>res(o);o.onerror=rej;o.src=URL.createObjectURL(file)})
  let w=img.width,h=img.height
  if(!w||!h)throw new Error("bad image")
  if(Math.max(w,h)>maxDim){const s=maxDim/Math.max(w,h);w=Math.round(w*s);h=Math.round(h*s)}
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d');if(!ctx)throw new Error("no ctx")
  ctx.drawImage(img,0,0,w,h)
  return await new Promise<Blob>((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("no blob")),'image/jpeg',quality))
}
const calculateAge = (bd: string): number => {
  if (!bd?.includes('/')) return 0
  const [d,m,y] = bd.split('/').map(Number)
  const birth = new Date(y,m-1,d), now = new Date()
  let age = now.getFullYear()-birth.getFullYear()
  if (now.getMonth()<birth.getMonth()||(now.getMonth()===birth.getMonth()&&now.getDate()<birth.getDate())) age--
  return age
}

// CAF rule: 2 yellows = suspended for 1 match; red = suspended
const getCardStatus = (m: any) => {
  if (m.role!=="PLAYERS") return null
  const yc = m.yellowCards||0
  if (m.suspended||(m.redCards||0)>0) return "suspended"
  if (yc>=YELLOW_SUSPENSION) return "suspended"
  if (yc===YELLOW_SUSPENSION-1) return "warning"   // 1 yellow = 1 more will ban
  return null
}

// ─────────────────────────────────────────────
// USER / AUTH TYPES & HELPERS
// ─────────────────────────────────────────────
interface UserPerms {
  addPlayer: boolean; editPlayer: boolean; deletePlayer: boolean
  addMatch: boolean; deleteMatch: boolean
  exportData: boolean
  viewMedical: boolean; editMedical: boolean
  addCamps: boolean
  viewClubReports: boolean
  manageTravel: boolean
  convocation: boolean
}
interface AppUser {
  username: string; firstName: string; lastName: string; status: "active" | "pending"
  role: string
  memberId: number | null   // the player card this account is linked to
  perms: UserPerms
}

const DEFAULT_PERMS: UserPerms = { addPlayer:false, editPlayer:false, deletePlayer:false, addMatch:false, deleteMatch:false, exportData:false, viewMedical:false, editMedical:false, addCamps:false, viewClubReports:false,  manageTravel:false, convocation:false }
const FULL_PERMS: UserPerms = { addPlayer:true, editPlayer:true, deletePlayer:true, addMatch:true, deleteMatch:true, exportData:true, viewMedical:true, editMedical:true, addCamps:true, viewClubReports:true,  manageTravel:true, convocation:true }

// Maps a DB profiles row -> the shape the UI already expects
const profileToAppUser = (p: any): AppUser => ({
  username: p.username,
  firstName: p.first_name,
  lastName: p.last_name,
  role: p.role,
  memberId: p.member_id ?? null,
  status: p.status,
  perms: p.permissions,
})

const LOGIN_AND_REGISTER_STYLE = "fed-screen min-h-screen relative overflow-hidden"
const LOGIN_CARD_STYLE = "backdrop-blur-xl bg-white/[0.07] border border-white/15 rounded-3xl shadow-2xl p-7"
const B_ADORN = "absolute inset-0 bg-[radial-gradient(1100px_480px_at_50%_-180px,rgba(23,60,120,.18),transparent_70%)] pointer-events-none"
const B_FIELD = "w-full rounded-xl border border-white/15 bg-black/25 pl-11 pr-4 py-3.5 text-sm font-semibold text-white outline-none transition-all placeholder:text-white/30 focus:border-[#f6c744]/70 focus:ring-4 focus:ring-[#f6c744]/10"
const B_FIELD_KEY = "w-full rounded-xl border border-white/15 bg-black/25 pl-11 pr-4 py-3.5 text-sm font-semibold text-white outline-none transition-all placeholder:text-white/30 focus:border-[#e3062c]/80 focus:ring-4 focus:ring-[#e3062c]/15"
const B_BTN = "mt-5 w-full rounded-xl bg-gradient-to-r from-[#e3062c] to-[#8f0319] py-3.5 text-[12px] font-black uppercase tracking-[.2em] text-white shadow-lg shadow-[#e3062c]/30 hover:shadow-[#e3062c]/50 transition-all disabled:opacity-45"

// ── Header & menu button styles (unified navy/gold) ──
// Small "23'" chip for a recorded event minute (nothing is shown for older matches without minutes)
const minuteChip=(m:any,k:string)=>m?.eventMinutes?.[k]!=null?<span className="px-1.5 py-0.5 rounded bg-[var(--c-panel4)] text-[11px] font-black text-[var(--c-text)]">{m.eventMinutes[k]}{"'"}</span>:null
// Post-match video library: turn a pasted YouTube/Vimeo link into an embeddable
// player URL. Returns null for anything else so the UI can reject it up front
// rather than silently rendering a broken iframe.
const toEmbedUrl=(raw:string):string|null=>{
  const s=(raw||"").trim()
  if(!s) return null
  try{
    const u=new URL(s)
    const host=u.hostname.replace(/^www\./,"")
    if(host==="youtu.be"){const id=u.pathname.slice(1);return id?`https://www.youtube.com/embed/${id}`:null}
    if(host==="youtube.com"||host==="m.youtube.com"){
      if(u.pathname==="/watch"){const id=u.searchParams.get("v");return id?`https://www.youtube.com/embed/${id}`:null}
      if(u.pathname.startsWith("/embed/"))return s
      if(u.pathname.startsWith("/shorts/")){const id=u.pathname.split("/")[2];return id?`https://www.youtube.com/embed/${id}`:null}
      return null
    }
    if(host==="vimeo.com"){const id=u.pathname.split("/").filter(Boolean)[0];return id&&/^\d+$/.test(id)?`https://player.vimeo.com/video/${id}`:null}
    if(host==="player.vimeo.com")return s
    return null
  }catch{return null}
}
const HEADER_BTN = "flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[rgba(148,170,210,.28)] bg-[#0d1f3c]/70 backdrop-blur-md text-[11px] font-black uppercase tracking-widest transition-all fc-keep text-[#cdc2b0] hover:text-[#f6c744] hover:border-[rgba(246,199,68,.55)] whitespace-nowrap"
const HEADER_ICON_BTN = "p-2 rounded-lg border border-[rgba(148,170,210,.28)] bg-[#0d1f3c]/70 backdrop-blur-md transition-all fc-keep text-[#cdc2b0] hover:text-[#f6c744] hover:border-[rgba(246,199,68,.55)]"

const FedBg=()=>(
  <>
    <img src="/cats/home-bg.webp" alt="" className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.45] scale-110 pointer-events-none" aria-hidden="true"/>
    <div className="absolute inset-0 bg-[#e3062c]/40 mix-blend-color pointer-events-none"/>
    <div className="absolute inset-0 bg-gradient-to-b from-[#0a1c38]/78 via-[#0a1322]/52 to-[#0a1c38]/86 pointer-events-none"/>
  </>
)

// ─────────────────────────────────────────────
// REGISTER SCREEN
// ─────────────────────────────────────────────
const RegisterScreen = ({onBack}:{onBack:()=>void}) => {
  const { tr } = useTranslate()
  const [fn,setFn]=useState(""), [ln,setLn]=useState(""), [u,setU]=useState(""), [p,setP]=useState(""), [role,setRole]=useState<"staff"|"player"|"">(""), [msg,setMsg]=useState(""), [busy,setBusy]=useState(false)
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault()
    if(!fn.trim()||!ln.trim()||!u.trim()||!p.trim()||!role){setMsg(tr.ui.regFillAll);return}
    if(p.length<6){setMsg(tr.ui.regPasswordMin);return}
    setBusy(true)
    const res = await registerUser({ firstName: fn.trim(), lastName: ln.trim(), username: u.trim().toLowerCase(), password: p, role })
    setBusy(false)
    if(res.error){setMsg(res.error);return}
    setFn(""); setLn(""); setU(""); setP(""); setRole("")
    setMsg(tr.ui.regPending)
    setTimeout(()=>{setMsg("");onBack()},2600)
  }
  return(
    <div className={LOGIN_AND_REGISTER_STYLE}>
      <FedBg/>
      <div className={B_ADORN}/>
      <ThemeToggle className="absolute top-6 right-16 z-20"/>
      <LanguageToggle className="absolute top-6 right-4 z-20"/>
      <div className="relative z-10 flex flex-col items-center justify-center min-h-[100dvh] w-full px-6 py-10">
        <div className="flex flex-col items-center text-center">
          <img src="/ftf-logo.png" className="h-20 drop-shadow-[0_12px_30px_rgba(0,0,0,.55)]" alt=""/>
          <h2 className="mt-8 text-3xl font-black uppercase tracking-tight text-white leading-none">{tr.misc.register}</h2>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[.4em] text-[#f6c744]">Fédération Tunisienne de Football</p>
        </div>
        <div className={`${LOGIN_CARD_STYLE} mt-8 w-full max-w-md`}>
          <div className="h-[3px] w-14 mx-auto rounded-full bg-gradient-to-r from-[#e3062c] to-[#f6c744]"/>
          <form onSubmit={submit} className="mt-6 space-y-3.5">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><User size={15}/></span>
              <input type="text" placeholder={tr.login.firstName} value={fn} onChange={e=>setFn(e.target.value)} className={B_FIELD}/>
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><User size={15}/></span>
              <input type="text" placeholder={tr.login.lastName} value={ln} onChange={e=>setLn(e.target.value)} className={B_FIELD}/>
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><User size={15}/></span>
              <input type="text" placeholder={tr.login.username} value={u} onChange={e=>setU(e.target.value)} className={B_FIELD}/>
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><Key size={15}/></span>
              <input type="password" placeholder={tr.login.password} value={p} onChange={e=>setP(e.target.value)} className={`${B_FIELD_KEY} tracking-[.25em]`}/>
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-white/45">{tr.ui.joiningAs}</div>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button type="button" onClick={()=>setRole("staff")} className={`relative flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-[11px] font-black uppercase tracking-widest transition-all ${role==="staff"?"border-[#f6c744] bg-[#f6c744] text-[#0c1f3d] shadow-[0_0_16px_rgba(246,199,68,.25)]":"border-white/15 bg-white/5 text-white/55 hover:border-white/35 hover:text-white"}`}>
                  <BriefcaseBusiness size={13}/>{tr.common.staff}
                </button>
                <button type="button" onClick={()=>setRole("player")} className={`relative flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-[11px] font-black uppercase tracking-widest transition-all ${role==="player"?"border-[#e3062c] bg-[#e3062c] text-white shadow-[0_0_16px_rgba(227,6,44,.3)]":"border-white/15 bg-white/5 text-white/55 hover:border-white/35 hover:text-white"}`}>
                  {tr.ui.asPlayer}
                </button>
              </div>
            </div>
            {msg&&<p className="text-center text-[11px] font-black uppercase tracking-widest text-zinc-400">{msg}</p>}
            <button disabled={busy} className={B_BTN}>{busy?"...":tr.misc.register}</button>
          </form>
          <p className="mt-5 text-center text-[10px] font-bold uppercase tracking-widest text-white/45">{tr.ui.regWait}</p>
          <button onClick={onBack} className="mt-4 w-full text-[11px] font-black uppercase tracking-widest text-white/50 hover:text-white transition-all">← {tr.forgotPassword.backToLogin}</button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// LOGIN
// ─────────────────────────────────────────────
// Simple reusable dropdown menu — click trigger to open, click outside or an item to close
// Formats a date as "7 October 2026" instead of raw numeric strings, in the
// language the app is currently showing.
const fmtDateWords = (dateStr?: string) => {
  if (!dateStr) return ""
  const d = new Date(dateStr + "T00:00:00")
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString(uiLocale(), { day: "numeric", month: "long", year: "numeric" })
}

// "Friendly" is stored as an empty competition value, and the long cup names
// are stored as English strings — all need the label for today's language
// instead of the stored code (competitionLabel in lib/translations.ts).
const compLabel = (value: string, label: string, tr: Translations) => competitionLabel(value, tr) || label

// categoryLabel() in lib/categories.ts returns fixed strings ("SENIORS"),
// which read as English in the French UI — route it through the header keys.
const catLabelT = (c: string | null, tr: Translations) =>
  c === "SENIORS" ? tr.header.seniors
    : c === "U20" ? tr.header.u20
    : c === "U17" ? tr.header.u17
    : categoryLabel(c)

const COMPETITIONS = [
  {value:"",label:"Friendly"},
  {value:"World Cup Qualification",label:"WCQ"},
  {value:"African Cup Qualification",label:"AFCONQ"},
  {value:"UNAF",label:"UNAF"},
  {value:"World Cup",label:"World Cup"},
  {value:"African Cup",label:"AFCON"},
]

const Dropdown = ({trigger,children,align="right"}:{trigger:React.ReactNode;children:React.ReactNode;align?:"left"|"right"}) => {
  const [open,setOpen]=useState(false)
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!open)return
    const onClick=(e:MouseEvent)=>{ if(ref.current&&!ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("mousedown",onClick)
    return ()=>document.removeEventListener("mousedown",onClick)
  },[open])
  return(
    <div ref={ref} className="relative">
      <div onClick={()=>setOpen(o=>!o)}>{trigger}</div>
      {open&&(
        <div onClick={()=>setOpen(false)} className={`absolute top-full mt-1.5 ${align==="right"?"right-0":"left-0"} z-[150] min-w-[180px] rounded-xl bg-white border border-zinc-200 shadow-xl py-1.5 flex flex-col max-h-[calc(100dvh-6rem)] overflow-y-auto`}>
          {children}
        </div>
      )}
    </div>
  )
}

const ForgotPasswordScreen = ({onBack}:{onBack:()=>void}) => {
  const { tr, lang } = useTranslate()
  const [uname,setUname]=useState(""), [email,setEmail]=useState(""), [msg,setMsg]=useState(""), [err,setErr]=useState(""), [busy,setBusy]=useState(false)
  const submit=async()=>{
    if(!uname.trim()||!email.trim()){setErr(tr.forgotPassword.needBoth);return}
    setBusy(true); setErr(""); setMsg("")
    const {error,message}=await requestPasswordReset(uname,email,lang)
    setBusy(false)
    if(error) setErr(error)
    else setMsg(message||tr.forgotPassword.sentGeneric)
  }
  return(
    <div className={LOGIN_AND_REGISTER_STYLE}>
      <FedBg/>
      <div className={B_ADORN}/>
      <ThemeToggle className="absolute top-6 right-16 z-20"/>
      <LanguageToggle className="absolute top-6 right-4 z-20"/>
      <div className="relative z-10 flex flex-col items-center justify-center min-h-[100dvh] w-full px-6 py-10">
        <div className="flex flex-col items-center text-center">
          <img src="/ftf-logo.png" className="h-20 drop-shadow-[0_12px_30px_rgba(0,0,0,.55)]" alt=""/>
          <h2 className="mt-8 text-3xl font-black uppercase tracking-tight text-white leading-none">{tr.forgotPassword.title}</h2>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[.4em] text-[#f6c744]">{tr.forgotPassword.subtitle}</p>
        </div>
        <div className={`${LOGIN_CARD_STYLE} mt-8 w-full max-w-md`}>
          <div className="h-[3px] w-14 mx-auto rounded-full bg-gradient-to-r from-[#e3062c] to-[#f6c744]"/>
          {msg ? (
            <div className="mt-6 space-y-4 text-center">
              <p className="text-[13px] font-bold text-white/85 leading-relaxed">{msg}</p>
              <button onClick={onBack} className={B_BTN}>{tr.forgotPassword.backToLogin}</button>
            </div>
          ) : (
            <div className="mt-6 space-y-3.5">
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><User size={15}/></span>
                <input type="text" placeholder={tr.login.username} value={uname} onChange={e=>setUname(e.target.value)} className={B_FIELD}/>
              </div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><Mail size={15}/></span>
                <input type="email" placeholder={tr.emailModal.emailLabel} value={email} onChange={e=>setEmail(e.target.value)} onKeyDown={e=>e.key==="Enter"&&submit()} className={B_FIELD}/>
              </div>
              {err&&<p className="text-center text-[11px] font-black uppercase tracking-widest text-[#ff4f66]">{err}</p>}
              <button disabled={busy} onClick={submit} className={B_BTN}>{busy?"...":tr.forgotPassword.send}</button>
              <button onClick={onBack} className="mt-1 w-full text-[11px] font-black uppercase tracking-widest text-white/50 hover:text-[#f6c744] transition-all">{tr.forgotPassword.backToLogin}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const LoginScreen = ({onLogin}:{onLogin:()=>void}) => {
  const { tr } = useTranslate()
  const [uname,setUname]=useState(""), [pw,setPw]=useState(""), [err,setErr]=useState(""), [reg,setReg]=useState(false), [forgot,setForgot]=useState(false), [busy,setBusy]=useState(false)
  if(reg) return <RegisterScreen onBack={()=>setReg(false)}/>
  if(forgot) return <ForgotPasswordScreen onBack={()=>setForgot(false)}/>
  const doLogin=async()=>{
    if(!uname.trim()||!pw){setErr(tr.ui.loginFill);setTimeout(()=>setErr(""),2000);return}
    setBusy(true)
    const { error } = await signInUsername(uname, pw)
    if(error){setBusy(false);setErr(error);setTimeout(()=>setErr(""),2500);return}
    const profile = await fetchMyProfile()
    if(!profile || profile.status!=="active"){
      await supabase.auth.signOut()
      setBusy(false)
      setErr(profile?tr.ui.pendingApproval:tr.ui.userNotFound)
      setTimeout(()=>setErr(""),2500)
      return
    }
    setBusy(false)
    onLogin()
  }
  return(
    <div className={LOGIN_AND_REGISTER_STYLE}>
      <FedBg/>
      <div className={B_ADORN}/>
      <ThemeToggle className="absolute top-6 right-16 z-20"/>
      <LanguageToggle className="absolute top-6 right-4 z-20"/>
      <div className="relative z-10 flex flex-col items-center justify-center min-h-[100dvh] w-full px-6 py-10">
        <div className="flex flex-col items-center text-center">
          <img src="/ftf-logo.png" className="h-20 drop-shadow-[0_12px_30px_rgba(0,0,0,.55)]" alt=""/>
          <h2 className="mt-8 text-3xl font-black uppercase tracking-tight text-white leading-none">{tr.login.systemLocked}</h2>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[.4em] text-[#f6c744]">{tr.login.authRequired}</p>
        </div>
        <div className={`${LOGIN_CARD_STYLE} mt-8 w-full max-w-md`}>
          <div className="h-[3px] w-14 mx-auto rounded-full bg-gradient-to-r from-[#e3062c] to-[#f6c744]"/>
          <div className="mt-6 space-y-3.5">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><User size={15}/></span>
              <input type="text" placeholder={tr.login.username} value={uname} onChange={e=>setUname(e.target.value)} className={B_FIELD}/>
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"><Key size={15}/></span>
              <input type="password" placeholder={tr.login.accessKey} value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&doLogin()} className={`${B_FIELD_KEY} tracking-[.25em] ${err?'border-[#ff4f66] ring-4 ring-[#ff4f66]/15':''}`}/>
            </div>
            {err&&<p className="text-center text-[11px] font-black uppercase tracking-widest text-[#ff4f66]">{err}</p>}
            <button disabled={busy} onClick={doLogin} className={B_BTN}>{busy?"...":tr.login.authorize}</button>
            <button onClick={()=>setForgot(true)} className="mt-1 w-full text-[11px] font-black uppercase tracking-widest text-white/50 hover:text-[#f6c744] transition-all">{tr.forgotPassword.link}</button>
            <button onClick={()=>setReg(true)} className="mt-1 w-full text-[11px] font-black uppercase tracking-widest text-white/50 hover:text-[#f6c744] transition-all">{tr.misc.register} ↗</button>
          </div>
        </div>
        <p className="mt-7 text-center text-[10px] font-bold uppercase tracking-[.3em] text-white/45">{tr.misc.authorizedMembers}</p>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// TEAM SELECTOR
// ─────────────────────────────────────────────
const TeamSelector=({onSelect,showLeague}:{onSelect:(c:TeamCategory)=>void;showLeague:boolean})=>{
  const { tr } = useTranslate()
  const allTeams:{cat:TeamCategory;label:string;sub:string;abbr:string;bar:string;img:string;tint:string;tag:string}[]=[
    {cat:"SENIORS",label:tr.header.seniors,sub:"Senior National Team",abbr:"S",bar:"from-[#ff2747] to-[#a30420]",img:"/cats/seniors.jpg",tint:"rgba(227,6,44,.14)",tag:"TUNISIA WNT"},
    {cat:"U20",label:tr.header.u20,sub:"Under 20 National Team",abbr:"20",bar:"from-[#ff2747] to-[#8f0319]",img:"/cats/u20.jpg",tint:"rgba(178,20,42,.2)",tag:"TUNISIA WNT"},
    {cat:"U17",label:tr.header.u17,sub:"Under 17 National Team",abbr:"17",bar:"from-[#ff2747] to-[#75020f]",img:"/cats/u17.jpg",tint:"rgba(150,12,32,.26)",tag:"TUNISIA WNT"},
    {cat:"LIGUE",label:tr.league.title,sub:tr.league.sub,abbr:"L",bar:"from-[#f6c744] to-[#a9822e]",img:"",tint:"rgba(246,199,68,.14)",tag:tr.ui.clubFootball},
  ]
  const teams=allTeams.filter(x=>showLeague||x.cat!=="LIGUE")
  return(
    <div className="fed-screen min-h-screen flex flex-col relative overflow-hidden">
      {/* Page background photo — blue cast matching the loading screen */}
      <img src="/cats/home-bg.webp" alt="" className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.45] scale-110 pointer-events-none" aria-hidden="true"/>
      <div className="absolute inset-0 bg-[#e3062c]/40 mix-blend-color pointer-events-none"/>
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a1c38]/78 via-[#0a1322]/52 to-[#0a1c38]/86 pointer-events-none"/>
      <div className="absolute inset-0 bg-[radial-gradient(1100px_480px_at_50%_-180px,rgba(23,60,120,.18),transparent_70%)] pointer-events-none"/>
      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-6 py-12">
        {/* Header */}
        <div className="flex flex-col items-center mb-14 animate-[fadeUp_0.7s_ease-out_both]">
          <div className="relative mb-5">
            <img src="/ftf-logo.png" className="h-14 drop-shadow-[0_8px_24px_rgba(0,0,0,.55)]" alt=""/>
          </div>
          <div className="h-px w-10 bg-[#e3062c]"/>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[.5em] text-white/60 pl-[.5em]">{tr.teamSelect.eliteSquad}</p>
          {/* Hero wordmark: HRAYER in red serif italic */}
          <h1 className="brand-serif brand-red mt-1.5 text-[54px] sm:text-[68px] md:text-[80px] leading-[.95] text-center">{tr.teamSelect.brand}</h1>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[.5em] text-white/60 pl-[.5em]">{tr.teamSelect.selectCat}</p>
        </div>
        {/* Cards — sized to the teams actually shown so a row always fills:
                players see 3 teams → 3 columns; admins see 4 → 4 columns. */}
        <div className={`grid grid-cols-1 gap-5 w-full max-w-6xl ${teams.length<=3?'lg:grid-cols-3':'md:grid-cols-2 lg:grid-cols-4'}`}>
          {teams.map((t,i)=>(
            <button key={t.cat} onClick={()=>onSelect(t.cat)} className="group relative h-[340px] rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1.5 text-left border border-[rgba(var(--line-rgb),.18)] bg-[#101b33] hover:border-[#f6c744]/60 hover:shadow-[0_22px_60px_rgba(0,0,0,.6),0_0_28px_rgba(246,199,68,.12)] animate-[fadeUp_0.55s_ease-out_both]" style={{animationDelay:`${i*130+200}ms`}}>
              {/* Full-box background photo */}
              {t.img
                ?<img src={t.img} alt={`${t.label} – Tunisia`} className="absolute inset-0 w-full h-full object-cover object-center grayscale group-hover:grayscale-0 group-hover:scale-110 transition-all duration-700"/>
                :<div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,rgba(246,199,68,.22),transparent_60%),linear-gradient(160deg,#16294d,#0a1322)] group-hover:scale-105 transition-transform duration-700"/>}
              {/* Readability overlays */}
              <div className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${t.bar}`}/>
              <div className="absolute inset-0 bg-gradient-to-t from-[#070f1c] via-[#0a1322]/45 to-[#0a1322]/15 group-hover:via-[#0a1322]/55 transition-all duration-300"/>
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#070f1c]/95 to-transparent pointer-events-none"/>
              {/* Content — category on the photo */}
              <div className="relative z-10 p-6 flex flex-col h-full text-white">
                <div className="flex items-center justify-between">
                  <svg width="40" height="46" viewBox="0 0 80 90" fill="none" className="drop-shadow-[0_2px_8px_rgba(0,0,0,.6)]">
                    <path d="M40 2 L78 18 L78 48 C78 68 40 88 40 88 C40 88 2 68 2 48 L2 18 Z" stroke="#f6c744" strokeWidth="3" strokeOpacity=".9"/>
                    <text x="40" y="50" textAnchor="middle" dominantBaseline="middle" fontSize="30" fontWeight="900" fill="#ffffff">{t.abbr}</text>
                  </svg>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/70 drop-shadow-[0_1px_4px_rgba(0,0,0,.7)]">{t.tag}</span>
                </div>
                <div className="mt-auto">
                  <h2 className={`${t.cat==="LIGUE"?"text-[24px]":"text-[30px]"} font-black uppercase tracking-tight text-white leading-none drop-shadow-[0_2px_12px_rgba(0,0,0,.65)]`}>{t.label}</h2>
                  <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[.28em] text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,.7)]">{t.cat==="SENIORS"?tr.teamSelect.seniorSub:t.cat==="U20"?tr.teamSelect.u20Sub:t.cat==="U17"?tr.teamSelect.u17Sub:t.sub}</p>
                  <div className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/25 text-[11px] font-black uppercase tracking-widest text-[#f6c744] group-hover:bg-[#e3062c] group-hover:border-[#ff5f72]/60 group-hover:text-white transition-colors duration-300">
                    {tr.teamSelect.enter} <ChevronRight size={14} className="transition-transform duration-300 group-hover:translate-x-1"/>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="relative z-10 text-center pb-6">
        <p className="text-[10px] font-black uppercase tracking-[.5em] text-[#f6c744]/80">Fédération Tunisienne de Football</p>
      </div>
    </div>
  )
}
// ─────────────────────────────────────────────
// PERMISSION LABELS
// ─────────────────────────────────────────────
// Just the keys — the display label is looked up from tr.perms at render time
// (this array lives outside the component, so it can't call useTranslate()).
const PERM_KEYS: (keyof UserPerms)[] = [
  "addPlayer","editPlayer","deletePlayer","addMatch","deleteMatch","exportData","viewMedical","editMedical","addCamps","viewClubReports","manageTravel","convocation",
]

// ═════════════════════════════════════════════
// MAIN APP
// ═════════════════════════════════════════════
export default function EliteSquadApp() {
  const router = useRouter()
  const { tr, setLang, lang } = useTranslate()
  const [user,setUser]=useState<{id:string;username:string;firstName:string;lastName:string;role:string;perms:UserPerms;memberId:number|null;leagueTeamId:number|null;email:string|null}|null>(null)
  const [authChecked,setAuthChecked]=useState(false)
  const [buffering,setBuffering]=useState(false)
  const [leaving,setLeaving]=useState(false)
  const beginFadeIn=()=>{setLeaving(true);setTimeout(()=>setLeaving(false),800)}
  const [members,setMembers]=useState<any[]>([])
  // Auto-fix: read missing birthdates from passport scans for every player.
  // Admin-only, runs once per session — nothing to click.
  const birthdayDone=useRef(false)
  useEffect(()=>{
    let active=true
    const run=async()=>{
      if(!user||user.role!=="admin"||birthdayDone.current||!members.length)return
      const pending=members.filter((m:any)=>m.role==="PLAYERS"&&(!m.birthdate||m.birthdate==="")&&m.passportImage)
      for(const m of pending){
        if(!active)break
        try{
          const r=await fetch('/api/fix-birthday',{method:'POST',headers:await authHeaders(),body:JSON.stringify({memberId:m.id})})
          const d=await r.json().catch(()=>({}))
          if(r.ok&&d.birthdate){
            setMembers(ms=>ms.map((x:any)=>x.id===m.id?{...x,birthdate:d.birthdate}:x))
            console.log('fix-birthday: read', d.name||m.name, '→', d.birthdate)
          }else{
            console.log('fix-birthday: could not read', d.name||m.name, '-', d.reason||d.error||'unknown')
          }
        }catch(e){console.error('fix-birthday error for', m.name||m.id, e)}
      }
      birthdayDone.current=true
    }
    run()
    return ()=>{active=false}
  },[user,members])
  // Short-lived signed URLs for the private storage bucket, keyed by path.
  const [imgUrls,setImgUrls]=useState<Record<string,string>>({})
  const [matches,setMatches]=useState<any[]>([])
  const [camps,setCamps]=useState<any[]>([])
  const [libraryVideos,setLibraryVideos]=useState<any[]>([])
  const membersSnapshot=useRef<Map<any,any>>(new Map())
  const matchesSnapshot=useRef<Map<any,any>>(new Map())
  const campsSnapshot=useRef<Map<any,any>>(new Map())
  const applyingRemote=useRef(false)
  const [pwTarget,setPwTarget]=useState<PasswordTarget>(null)
  const openPw=(mode:'self'|'admin',username?:string)=>setPwTarget({mode,username})
  const closePw=()=>setPwTarget(null)
  const submitPw=async(pw:string)=>{
    const mode=pwTarget?.mode
    const uname=pwTarget?.username
    const {error}=mode==="self"?await changeMyPassword(pw):await adminResetPassword(uname!,pw)
    return error?String(error):null
  }
  const handleChangePassword=()=>openPw('self')
  const [emailModalOpen,setEmailModalOpen]=useState(false)
  const submitEmail=async(email:string)=>{
    const {error}=await updateMyEmail(email)
    if(!error) setUser(u=>u?{...u,email}:u)
    return error}
  const loadMyUser=async()=>{
    const profile=await fetchMyProfile()
    if(!profile||profile.status!=="active"){ setUser(null); return null }
    const u={id:profile.id,username:profile.username,firstName:profile.first_name,lastName:profile.last_name,role:profile.role,perms:profile.permissions,memberId:profile.member_id??null,leagueTeamId:profile.league_team_id??null,email:profile.email??null}
    setUser(u)
    return u
  }
  const mergeById=(local:any[],remote:any[])=>{const m=new Map();remote.forEach(i=>m.set(i.id,i));local.forEach(i=>{const e=m.get(i.id);if(!e||(i.updatedAt||0)>=(e.updatedAt||0))m.set(i.id,i)});return[...m.values()]}
  const [activeTab,setActiveTab]=useState("PLAYERS")

  const [teamCat,setTeamCat]=useState<TeamCategory|null>(null)
  const [search,setSearch]=useState("")
  const [filterPos,setFilterPos]=useState("ALL")
  const [opponentFilter,setOpponentFilter]=useState("")
  const [rawProfiles,setRawProfiles]=useState<any[]>([])
  const fetchedUsers:AppUser[]=rawProfiles.map(profileToAppUser)
  const reloadProfiles=async()=>{const data=await fetchAllProfiles();setRawProfiles(data)}
  const syncUsers=()=>{reloadProfiles()}
  const [selMember,setSelMember]=useState<any>(null)
  // Stats → Top Scorers: click a scorer to pop up who she scored against, and when.
  const [scorerId,setScorerId]=useState<number|null>(null)
  const [profileTab,setProfileTab]=useState<"profile"|"medical"|"passport"|"club">("profile")
  const [injuries,setInjuries]=useState<any[]>([])
  const [medFiles,setMedFiles]=useState<any[]>([])
  const [medThumbs,setMedThumbs]=useState<Record<string,string>>({})
  const [medDrag,setMedDrag]=useState(false)
  const [medBusy,setMedBusy]=useState(false)
  const [passportExpiries,setPassportExpiries]=useState<Record<number,string>>({})
  useEffect(()=>{
    if(user) fetchPassportExpiries().then(setPassportExpiries)
    else setPassportExpiries({})
  },[user?.username])
  const [addInjuryOpen,setAddInjuryOpen]=useState(false)
 const [editInjuryId,setEditInjuryId]=useState<number|null>(null)
  const [injForm,setInjForm]=useState({injury_type:"",body_part:"",severity:"moderate",occurred_on:"",expected_return:"",notes:""})
  // Club match reports — a player's own self-logged stats from matches
  // played with their CLUB (not the national team squad).
  const [clubReports,setClubReports]=useState<any[]>([])
  const [addClubReportOpen,setAddClubReportOpen]=useState(false)
  const initClubReportForm={match_date:"",opponent:"",competition:"",competitionOther:"",minutes_played:"",goals:"",assists:"",yellow_cards:"",red_cards:"",result:"",notes:"",is_starting:"" as ""|"yes"|"no",rating:"",highlights_url:"",position_played:"",did_not_play:"" as ""|"yes"|"no",had_injury:"" as ""|"yes"|"no",injury_notes:""}
  const canVerifyClubReport=()=>!!(p.editPlayer||p.addPlayer||canManageUsers)
  const [clubReportForm,setClubReportForm]=useState(initClubReportForm)
  const canSeeClubReports=(m:any)=>!!m&&(p.viewClubReports||canManageUsers||user?.memberId===m.id)
  const canAddClubReport=(m:any)=>!!m&&(user?.memberId===m.id||canManageUsers||p.addPlayer||p.editPlayer)
  useEffect(()=>{
    setProfileTab("profile")
    // canSeePrivate, not a bare role check: a player opening a teammate's card
    // must not pull that player's injuries. RLS would return nothing anyway,
    // but not asking keeps the answer honest if the policy is ever widened.
    if(selMember&&canSeePrivate(selMember)) fetchInjuries(selMember.id).then(setInjuries)
    else setInjuries([])
    if(selMember&&canSeePrivate(selMember)) fetchMedicalFiles(selMember.id).then(setMedFiles)
    else setMedFiles([])
    if(canSeeClubReports(selMember)) fetchClubReports(selMember.id).then(setClubReports)
    else setClubReports([])
  },[selMember?.id])
  const [isFormOpen,setIsFormOpen]=useState(false)
  const [editingId,setEditingId]=useState<number|null>(null)
  const [confirmState,setConfirmState]=useState<{message:string;resolve:(v:boolean)=>void}|null>(null)
  // themed replacement for the old native window.prompt() "Load which lineup?"
  const [lineupPicker,setLineupPicker]=useState<{templates:any[]}|null>(null)
  const applyLineupTemplate=(t:any)=>{
    const orderedIds=(FORMATIONS[t.formation]||[]).map((s:any)=>t.slots[s.slotKey]).filter(Boolean)
    setMatchForm({...matchForm,squad:[...orderedIds,...matchForm.squad.slice(11)],formation:t.formation,formationSlots:t.slots})
    setLineupPicker(null)
  }
  const askConfirm=(message:string):Promise<boolean>=>new Promise(resolve=>setConfirmState({message,resolve}))
  const [isMatchOpen,setIsMatchOpen]=useState(false)
  const [scheduleOpen,setScheduleOpen]=useState(false)
  const [scheduleForm,setScheduleForm]=useState({opponent:"",date:"",competition:"",venue:"",homeAway:""})
  const [isHistoryOpen,setIsHistoryOpen]=useState(false)
  const [matchSheetTarget,setMatchSheetTarget]=useState<any>(null)
  // Post-match video library: which match's "add video" form is open, and its draft fields.
  const [addVideoFor,setAddVideoFor]=useState<number|null>(null)
  const [videoDraft,setVideoDraft]=useState({title:"",url:"",kind:"match"})
  // Which history-modal clip is currently expanded into a player (key "matchId:videoId").
  const [playVideo,setPlayVideo]=useState<string|null>(null)
  const [selMatch,setSelMatch]=useState<any>(null)
  const [usersOpen,setUsersOpen]=useState(false)
  const [activityLogOpen,setActivityLogOpen]=useState(false)
  const [activityLog,setActivityLog]=useState<any[]>([])
  const [newsOpen,setNewsOpen]=useState(false)
  const [upcomingOpen,setUpcomingOpen]=useState(false)
  const [gamesOpen,setGamesOpen]=useState(false)
  const [gameTab,setGameTab]=useState<"bingo"|"whoami">("bingo")
  const [newsItems,setNewsItems]=useState<any[]|null>(null)
  const [newsLoading,setNewsLoading]=useState(false)
  const [pendingReviewOpen,setPendingReviewOpen]=useState(false)
  const [pendingMatchesOpen,setPendingMatchesOpen]=useState(false)
  const [renderTick,setRenderTick]=useState(0)
  const [selectMode,setSelectMode]=useState(false)
  const [selectedIds,setSelectedIds]=useState<number[]>([])
  const [exportMsg,setExportMsg]=useState("")
  const [actionPick,setActionPick]=useState<"goal"|"yellow"|"red"|"sub"|null>(null)
  const [subOutId,setSubOutId]=useState<number|null>(null)
  const [matchStep,setMatchStep]=useState(0)
  const pendingUsers = fetchedUsers.filter(u=>u.status==="pending")
  const pendingCount = pendingUsers.length
  const fileRef=useRef<HTMLInputElement>(null)
  const fileRef2=useRef<HTMLInputElement>(null)
  const passRef=useRef<HTMLInputElement>(null)
  const [passportZoom,setPassportZoom]=useState(false)

  // The three upload boxes below (portrait, celebration photo, passport scan)
  // looked like drop zones (dashed border) but had no onDrop/onDragOver
  // handler at all - dragging a file onto one did nothing, or made the
  // browser navigate away and open the file, discarding the open form.
  // Each inline onChange below is now backed by a handleXFile(f) that both
  // the <input> and the real drop target call, so click-to-choose and
  // drag-and-drop go through the exact same upload logic.
  const handlePortraitFile=async(f:File)=>{
    try{let blob:File|Blob=f,name=f.name;if(f.type!=='image/gif'&&!/\.gif$/i.test(f.name)){blob=await compressImage(f);name=f.name.replace(/\.[^.]+$/,'')+'.jpg'}const fd=new FormData();fd.append('file',blob,name);const r=await fetch('/api/upload',{method:'POST',headers:await authHeaders(),body:fd});const d=await r.json();if(d.url&&d.url!=='/placeholder.jpg'){setForm({...form,image:d.url,imagePath:d.path});return}}catch(err){}
    const r2=new FileReader();r2.onloadend=()=>setForm({...form,image:r2.result as string});r2.readAsDataURL(f)
  }
  const portraitDrop=useFileDrop(files=>handlePortraitFile(files[0]),isImageFile)

  const handleCelebrationFile=async(f:File)=>{
    try{let blob:File|Blob=f,name=f.name;if(f.type!=='image/gif'&&!/\.gif$/i.test(f.name)){blob=await compressImage(f);name=f.name.replace(/\.[^.]+$/,'')+'.jpg'}const fd=new FormData();fd.append('file',blob,name);const r=await fetch('/api/upload',{method:'POST',headers:await authHeaders(),body:fd});const d=await r.json();if(d.url&&d.url!=='/placeholder.jpg'){setForm({...form,image2:d.url,image2Path:d.path});return}}catch(err){}
    const r2=new FileReader();r2.onloadend=()=>setForm({...form,image2:r2.result as string});r2.readAsDataURL(f)
  }
  const celebrationDrop=useFileDrop(files=>handleCelebrationFile(files[0]),isImageFile)

  const handlePassportFile=async(f:File)=>{
    try{let blob:File|Blob=f,name=f.name;if(f.type!=='image/gif'&&!/\.gif$/i.test(f.name)){blob=await compressImage(f,1800,0.85);name=f.name.replace(/\.[^.]+$/,'')+'.jpg'}const fd=new FormData();fd.append('file',blob,name);fd.append('folder','passports');const r=await fetch('/api/upload',{method:'POST',headers:await authHeaders(),body:fd});const d=await r.json();if(d.path){setForm({...form,passportImage:d.path});return}}catch(err){}
    const r2=new FileReader();r2.onloadend=()=>setForm({...form,passportImage:r2.result as string});r2.readAsDataURL(f)
  }
  const passportDrop=useFileDrop(files=>handlePassportFile(files[0]),f=>f.type==='image/jpeg'||f.type==='image/png')

  const initForm={name:"",club:"",position:"",image:"",passportImage:"",jerseyNumber:"",camps:[],natMatches:"",goals:"",assists:"",cleansheets:0,height:"",birthdate:"",yellowCards:0,redCards:0,suspended:false,history:[],foot:"R",nationality:"",languages:"",contract:"",bioQuote:"",leagueRegion:"",dualNationality:false,secondNationality:"",otherCategories:[] as string[]}
  const [form,setForm]=useState<any>(initForm)
  const initMatch={opponent:"",date:"",result:"",venue:"",homeAway:"",competition:"",squad:[] as number[],scorers:[] as {playerId:number,goals:number}[],yellowCards:[] as number[],redCards:[] as number[],subs:[] as {out:number;in:number}[],notes:"",opponentSquad:[] as string[],opponentScorers:[] as {name:string,goals:number}[],opponentYellowCards:[] as string[],opponentRedCards:[] as string[],opponentSubs:[] as {out:string;in:string}[],tunisiaPossession:"",opponentPossession:"",tunisiaShots:"",opponentShots:"",tunisiaShotsOnTarget:"",opponentShotsOnTarget:"",tunisiaCorners:"",opponentCorners:"",tunisiaFouls:"",opponentFouls:"",eventMinutes:{} as Record<string,number>,referee:"",travelNotes:"",timezone:""}
  const countryFlags:Record<string,string>={"Tunisia":"tn","Algeria":"dz","Egypt":"eg","Morocco":"ma","Senegal":"sn","Nigeria":"ng","Cameroon":"cm","Ghana":"gh","Ivory Coast":"ci","Côte d'Ivoire":"ci","Cote d'Ivoire":"ci","Mali":"ml","Burkina Faso":"bf","South Africa":"za","DR Congo":"cd","DRC":"cd","Congo":"cg","Zambia":"zm","Equatorial Guinea":"gq","Guinea":"gn","Guinea-Bissau":"gw","Benin":"bj","Togo":"tg","Sierra Leone":"sl","Liberia":"lr","Sudan":"sd","South Sudan":"ss","Uganda":"ug","Kenya":"ke","Tanzania":"tz","Rwanda":"rw","Burundi":"bi","Ethiopia":"et","Eritrea":"er","Somalia":"so","Angola":"ao","Namibia":"na","Botswana":"bw","Zimbabwe":"zw","Mozambique":"mz","Malawi":"mw","Lesotho":"ls","Eswatini":"sz","Madagascar":"mg","Mauritius":"mu","Cape Verde":"cv","Mauritania":"mr","Gambia":"gm","Gabon":"ga","Chad":"td","Niger":"ne","Libya":"ly","France":"fr","England":"gb-eng","Spain":"es","Germany":"de","Italy":"it","Netherlands":"nl","Portugal":"pt","Belgium":"be","Croatia":"hr","Switzerland":"ch","Sweden":"se","Denmark":"dk","Norway":"no","Poland":"pl","Brazil":"br","Argentina":"ar","Uruguay":"uy","Colombia":"co","Chile":"cl","Peru":"pe","Ecuador":"ec","Mexico":"mx","USA":"us","United States":"us","Canada":"ca","Japan":"jp","South Korea":"kr","Korea Republic":"kr","Saudi Arabia":"sa","Iran":"ir","Australia":"au","New Zealand":"nz"}
  const [matchForm,setMatchForm]=useState<any>(initMatch)

  const [loaded,setLoaded]=useState(false)

  // Medical history and passport scans are private per-card data. A 'player'
  // account sees the whole squad but may open these on its OWN linked card
  // only; staff need the viewMedical flag; admins always may. Every read path
  // for this data goes through here -- the tab bar, the injuries fetch, and
  // both places a passport signed URL is minted. RLS enforces the same rule
  // for injuries; the passport rule is storage-side and has no equivalent, so
  // this guard is the only thing stopping a hover from exposing a teammate's
  // identity document.
  const canSeePrivate=(m:any)=>{
    if(!m||!user)return false
    if(user.role==="admin")return true
    if(user.role==="player")return !!user.memberId&&m.id===user.memberId
    return !!user.perms?.viewMedical
  }

  // ── Medical files: IRM pictures and PDF report documents, attached to a
  // specific injury report ──
  // One file at a time, but dropping several queues them one by one.
  const uploadMedicalFile=async(f:File,injuryId:number|null)=>{
    if(!selMember)return
    const isPdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name)
    if(!isPdf&&!f.type.startsWith('image/')){alert(tr.ui.alertImgPdfOnly);return}
    if(f.size>20*1024*1024){alert(tr.ui.alertFileTooLarge);return}
    setMedBusy(true)
    try{
      let blob:File|Blob=f,name=f.name,contentType=f.type
      if(!isPdf&&f.type!=='image/gif'){blob=await compressImage(f,2400,0.85);name=f.name.replace(/\.[^.]+$/,'')+'.jpg';contentType='image/jpeg'}
      let path:string
      // Files over ~4 MB skip the app's upload API: Vercel refuses request
      // bodies above ~4.5 MB, so any bigger scan would fail there. They go
      // straight to the file storage with the signed-in session instead —
      // the same row-level rule decides who may write in both paths.
      if(blob.size>4*1024*1024){
        path=`medical/${selMember.id}/${Date.now()}-${Math.random().toString(36).slice(2,8)}-${name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-60)}`
        const { error: stErr } = await supabase.storage.from('members').upload(path, blob, {
          contentType: contentType||(isPdf?'application/pdf':'application/octet-stream'),
        })
        if(stErr){alert(tr.ui.alertUploadFailed.replace("{e}",stErr.message));return}
      }else{
        const fd=new FormData();fd.append('file',blob,name);fd.append('folder','medical');fd.append('memberId',String(selMember.id))
        const r=await fetch('/api/upload',{method:'POST',headers:await authHeaders(),body:fd})
        const d=await r.json()
        if(!d.path){alert(d.error||tr.ui.alertUploadOnly);return}
        path=d.path
      }
      const res=await addMedicalFile(selMember.id,path,name,isPdf?'pdf':'image',injuryId)
      if(res.error){alert(tr.ui.alertSaveFailed.replace("{e}",res.error));return}
      fetchMedicalFiles(selMember.id).then(setMedFiles)
    }catch{alert(tr.ui.alertUploadOnly)}
    finally{setMedBusy(false)}
  }
  const removeMedicalFile=async(mf:any)=>{
    if(!(await askConfirm(tr.ui.confirmDeleteFile.replace("{n}",mf.file_name||tr.ui.thisFile))))return
    const res=await deleteMedicalFile(mf.file_path)
    if(res.error){alert(tr.ui.alertDeleteFailed.replace("{e}",res.error));return}
    if(selMember)fetchMedicalFiles(selMember.id).then(setMedFiles)
  }
  const removeInjury=async(inj:any)=>{
    if(!(await askConfirm(tr.ui.confirmDeleteInjury.replace("{n}",inj.injury_type||tr.ui.thisInjury))))return
    const res=await deleteInjury(inj.id,medFiles.filter((f:any)=>f.injury_id===inj.id).map((f:any)=>String(f.file_path)))
    if(res.error){alert(tr.ui.alertDeleteFailed.replace("{e}",res.error));return}
    if(selMember){
      fetchInjuries(selMember.id).then(setInjuries)
      fetchMedicalFiles(selMember.id).then(setMedFiles)
    }
  }
  // One medical-file row, reused inside injury cards and the unlinked group.
  const medFileRow=(mf:any)=>(
    <div key={mf.id} className="flex items-center gap-2 rounded-lg border border-[rgba(var(--line-rgb),.14)] bg-[var(--c-deep)] p-1.5">
      {mf.file_type==='image'&&medThumbs[mf.file_path]?(
        // eslint-disable-next-line @next/next/no-img-element
        <img src={medThumbs[mf.file_path]} alt={mf.file_name||""} onClick={()=>openStored(mf.file_path)} className="w-10 h-10 rounded object-cover cursor-zoom-in shrink-0"/>
      ):(
        <button onClick={()=>openStored(mf.file_path)} className="w-10 h-10 rounded bg-[var(--c-surface)] flex items-center justify-center shrink-0"><FileText size={14} className="text-[var(--c-textDim)]"/></button>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold truncate" title={mf.file_name||""}>{(mf.file_name||String(mf.file_path||"").split("/").pop()||"file").replace(/^\d+-[a-z0-9]+-/i,"")}</p>
        <p className="text-[13px] text-[var(--c-textDim)]">{fmtDateWords((mf.created_at||"").slice(0,10))}{mf.uploaded_by_username?` · ${mf.uploaded_by_username}`:""}</p>
      </div>
      <button onClick={()=>openStored(mf.file_path)} className="px-2 py-1 rounded pm-btn-soft text-[13px] font-black uppercase tracking-wider shrink-0">{tr.misc.view}</button>
      {p.editMedical&&<button onClick={()=>removeMedicalFile(mf)} title={tr.misc2.deleteFile} className="p-1.5 rounded border border-[#e3062c]/40 text-[#ff4f66] hover:bg-[#e3062c]/10 transition-all shrink-0"><Trash2 size={11}/></button>}
    </div>
  )
  // IRM pictures show as small previews: sign each image once and keep it.
  useEffect(()=>{
    if(profileTab!=='medical'||!selMember)return
    medFiles.filter((mf:any)=>mf.file_type==='image').forEach((mf:any)=>{
      if(medThumbs[mf.file_path])return
      signedImageUrl(mf.file_path).then(u=>{if(u)setMedThumbs(prev=>({...prev,[mf.file_path]:u}))})
    })
  },[profileTab,selMember?.id,medFiles])

  // Private-bucket images: mint short-lived signed URLs with the signed-in
  // user's own session. An <img> tag cannot send an Authorization header, so
  // the URL is resolved here and handed to the plain <img src>.
  //
  // Only the cards that can actually be on screen are signed: the chosen
  // category and tab (PLAYERS/STATS → players, COACHES → staff), plus the
  // open profile card and the form being edited. Signing the whole roster
  // (both photos for ~90 people) fired scores of storage requests at login
  // and competed with the auth/data calls for bandwidth — on a phone that
  // alone could stall opening the app for many seconds. Nothing is needed
  // while the category selector is shown, so nothing is signed then either.
  useEffect(()=>{
    if(!user)return
    const role=activeTab==="COACHES"?"COACHES":"PLAYERS"
    const visible=teamCat?members.filter(m=>m.role===role&&inCategory(m,teamCat)):[] 
    const extra=[selMember?.imagePath,selMember?.image2Path,form?.imagePath,form?.image2Path,form?.passportImage]
    const paths=[...visible.map(m=>m?.imagePath),...visible.map(m=>m?.image2Path),...extra].filter(Boolean).map(String)
    if(paths.length===0)return
    let alive=true
    signedImageUrls(paths).then(next=>{if(alive)setImgUrls(prev=>({...prev,...next}))})
    return ()=>{alive=false}
  },[user,members,teamCat,activeTab,selMember?.id,form?.imagePath,form?.passportImage])

  // Passports are signed on demand, for the one card actually open. Signing all
  // 16 up front made the visible document wait behind 15 round trips it had no
  // use for, which read as a blank card for a beat before the image arrived.
  // signedImageUrl caches per path, so re-opening a card is instant.
  useEffect(()=>{
    if(!user)return
    if(!canSeePrivate(selMember))return
    const p=String(selMember?.passportImage||"")
    if(!p||p.startsWith("data:")||p.startsWith("blob:"))return
    let alive=true
    signedImageUrl(p).then(u=>{if(alive&&u)setImgUrls(prev=>(prev[p]?prev:{...prev,[p]:u}))})
    return ()=>{alive=false}
  },[user,selMember?.passportImage,selMember?.id,canSeePrivate(selMember)])

  // Hover intent. Pointing at a card is the only moment we know which passport
  // is about to be wanted, and it arrives a few hundred ms before the click --
  // enough time to mint the signed URL and pull the bytes so the modal opens
  // with the document already decoded. Signing on open alone (above) can only
  // ever start once the modal is on screen, which is the visible pause.
  //
  // This fetches through the same private bucket with the caller's own session
  // and populates the normal HTTP cache; the <img> that follows reuses those
  // bytes rather than asking again. It never widens who can read a passport.
  const warming=useRef<Set<string>>(new Set())
  const prefetchPassport=(m:any)=>{
    if(!user)return
    // Same rule as the open-card effect above: never mint a passport URL the
    // viewer is not allowed to see, or a plain hover would hand a player the
    // signed URL of a teammate's identity document.
    if(!canSeePrivate(m))return
    const p=String(m?.passportImage||"")
    if(!p||p.startsWith("data:")||p.startsWith("blob:")||warming.current.has(p))return
    warming.current.add(p)
    signedImageUrl(p).then(u=>{
      if(!u)return
      setImgUrls(prev=>(prev[p]?prev:{...prev,[p]:u}))
      const im=new Image()
      im.src=u                      // warms the HTTP cache for the real <img>
      im.decoding="async"
    }).catch(()=>{warming.current.delete(p)})
  }

  const reloadMembers=async()=>{
    const data=await fetchMembers()
    applyingRemote.current=true
    membersSnapshot.current=new Map(data.map((m:any)=>[m.id,m]))
    setMembers(data)
    setTimeout(()=>{applyingRemote.current=false},0)
  }
  const reloadMatches=async()=>{
    const data=await fetchMatches()
    applyingRemote.current=true
    matchesSnapshot.current=new Map(data.map((m:any)=>[m.id,m]))
    setMatches(data)
    setTimeout(()=>{applyingRemote.current=false},0)
  }
  const reloadCamps=async()=>{
    const data=await fetchCamps()
    applyingRemote.current=true
    campsSnapshot.current=new Map(data.map((c:any)=>[c.id,c]))
    setCamps(data)
    setTimeout(()=>{applyingRemote.current=false},0)
  }
  // The video library has no local-edit diff-sync like camps/matches: it is only
  // written through addLibraryVideo/deleteLibraryVideo, so a reload after each action is enough.
  const reloadVideos=async()=>setLibraryVideos(await fetchLibraryVideos())
  // All club-match reports across the roster, used only to drive the "new
  // club report to review" notification for staff. RLS already limits what
  // comes back for a caller without viewClubReports/editPlayer/addPlayer/
  // admin, so this is safe to call for anyone — it just won't surface
  // anything for a player beyond her own linked reports.
  const [allClubReports,setAllClubReports]=useState<any[]>([])
  const reloadClubReports=async()=>setAllClubReports(await fetchAllClubReports())

  // Check for an existing Supabase Auth session on mount, then load data.
  // A watchdog timeout guarantees the loading screen always clears, even if
  // a Supabase call hangs (never resolves instead of rejecting).
  useEffect(()=>{
    const watchdog = setTimeout(()=>{ setAuthChecked(true); setLoaded(true); beginFadeIn() }, 4000)
    ;(async()=>{
      let me:any=null
      try{
        me=await loadMyUser()
      }catch(e){console.error("loadMyUser failed",e)}
      clearTimeout(watchdog)
      setAuthChecked(true)
      if(!me){
        // Signed out: there is no roster to load (RLS returns nothing), so go
        // straight to the login screen instead of queueing five anonymous
        // table reads that left slow devices staring at the loader.
        setLoaded(true)
        beginFadeIn()
        return
      }
      try{
        await Promise.all([reloadMembers(),reloadMatches(),reloadCamps()])
      }catch(e){console.error("initial data load failed",e)}
      setLoaded(true)
      beginFadeIn()
      // Profiles (admin screens + pending counts), the video library and the
      // club-report notifications only matter once their screens open; loading
      // them in the background keeps a slow profile query from heading the
      // whole first paint, while the screens fill in a moment later.
      reloadProfiles().catch(()=>{})
      reloadVideos().catch(()=>{})
      reloadClubReports().catch(()=>{})
    })()
    const { data: sub } = supabase.auth.onAuthStateChange((event)=>{
      // A sign-out triggered from inside registerUser() is bookkeeping for a
      // pending account — there is no real user session to wind down, so the
      // logout routine should not react to it.
      if(event==="SIGNED_OUT"&&userRef.current&&!loggingOutRef.current) logout()
    })
    return ()=>{sub.subscription.unsubscribe()}
  },[])

  // (Re)subscribe to realtime whenever we have a confirmed authenticated user,
  // so the websocket carries a valid JWT for RLS-checked postgres_changes events.
  useEffect(()=>{
    if(!user)return
    let unsub=()=>{}
    let cancelled=false
    subscribeRealtime({
      onMembers:reloadMembers,
      onMatches:reloadMatches,
      onProfiles:reloadProfiles,
      onCamps:reloadCamps,
      onClubReports:reloadClubReports,
    }).then(fn=>{ if(!cancelled) unsub=fn; else fn() })
    return ()=>{cancelled=true;unsub()}
  },[user?.id])

  // Push local edits to Supabase (diffed against last known server state) whenever members/matches change
  useEffect(()=>{
    if(!loaded||applyingRemote.current)return
    if(JSON.stringify([...membersSnapshot.current.values()])===JSON.stringify(members))return
    syncMembers(membersSnapshot.current,members).then(()=>{
      membersSnapshot.current=new Map(members.map((m:any)=>[m.id,m]))
    })
  },[members])
  useEffect(()=>{
    if(!loaded||applyingRemote.current)return
    if(JSON.stringify([...matchesSnapshot.current.values()])===JSON.stringify(matches))return
    syncMatches(matchesSnapshot.current,matches).then(()=>{
      matchesSnapshot.current=new Map(matches.map((m:any)=>[m.id,m]))
    })
  },[matches])
  useEffect(()=>{
    if(!loaded||applyingRemote.current)return
    if(JSON.stringify([...campsSnapshot.current.values()])===JSON.stringify(camps))return
    syncCamps(campsSnapshot.current,camps).then(()=>{
      campsSnapshot.current=new Map(camps.map((c:any)=>[c.id,c]))
    })
  },[camps])

  const selectCat=(cat:TeamCategory)=>{
    setTeamCat(cat);setFilterPos("ALL");setActiveTab("PLAYERS");setSearch("")
  }

  // Logout must reset the selected category too. teamCat is component state that
  // survives a sign-out, so without this an admin who picked SENIORS, logged out
  // and logged back in would land straight in SENIORS — skipping the category
  // selection screen entirely.
  const loggingOutRef=useRef(false)
  const userRef=useRef<any>(null)
  userRef.current=user
  const logout=()=>{
    // supabase.auth.signOut() fires the library's SIGNED_OUT event, and the
    // auth listener below calls logout() again on it — which signed out
    // again, firing again... an endless loop that pegs the page until the
    // browser declares it unresponsive. This flag makes the re-entry a
    // no-op, so sign-out can only ever run once per click.
    if(loggingOutRef.current)return
    loggingOutRef.current=true
    setTeamCat(null);setFilterPos("ALL");setActiveTab("PLAYERS");setSearch("");setSelMember(null)
    setUser(null)
    supabase.auth.signOut().finally(()=>{
      loggingOutRef.current=false
      // A deploy can land while this page was open; its code files are gone
      // from the server by then, so the stale page keeps rendering but
      // silently fails on any click. Reloading on the way out fetches the
      // current build, so the login screen is never shown from old code.
      if(typeof window!=="undefined") window.location.reload()
    })
  }

  const [squadLabOpen,setSquadLabOpen]=useState(false)
  const [labFormation,setLabFormation]=useState("4-3-3")
  const [labSlots,setLabSlots]=useState<Record<string,number|null>>({})
  const [labPickerSlot,setLabPickerSlot]=useState<string|null>(null)
  const [labTemplates,setLabTemplates]=useState<any[]>([])
  const [labTemplateName,setLabTemplateName]=useState("")
  const [stagesOpen,setStagesOpen]=useState(false)
  const [videosOpen,setVideosOpen]=useState(false)
  const [reportsOpen,setReportsOpen]=useState(false)
  // Staff ordering: the head coach is always the first card in any category,
  // then technical staff, then medical staff; alphabetical within each group.
  const staffRank=(m:any):number=>{
    const p=String(m?.position||"").trim().toUpperCase()
    if(p==="HEAD COACH")return 0
    if(p==="MEDICAL STAFF")return 2
    return 1
  }
  const filtered=useMemo(()=>members.filter(m=>
    m.role===activeTab&&inCategory(m,teamCat)&&
    m.name.toLowerCase().includes(search.toLowerCase())&&
    (filterPos==="ALL"||m.position===filterPos)
  ).sort((a:any,b:any)=>{
    if(activeTab==="COACHES"){
      const ra=staffRank(a), rb=staffRank(b)
      if(ra!==rb)return ra-rb
      return a.name.localeCompare(b.name)
    }
    const posOrder:Record<string,number>={GOALKEEPER:0,DEFENDER:1,MIDFIELDER:2,FORWARD:3}
    const ar=a.role==="PLAYERS"?posOrder[a.position]??9:10
    const br=b.role==="PLAYERS"?posOrder[b.position]??9:10
    if(ar!==br)return ar-br
    return a.name.localeCompare(b.name)
  }),[members,activeTab,search,filterPos,teamCat])

  const catPlayers=useMemo(()=>members.filter(m=>m.role==="PLAYERS"&&inCategory(m,teamCat)),[members,teamCat])
  // A cap is a match she actually took part in — in the eleven, or on the bench
  // and brought on. It is counted from the matches themselves, so adding a
  // match raises her total and deleting one lowers it again, with nothing to
  // undo by hand. The number typed on her card stays as her record of the
  // matches played before the app.
  const capsFor=(mem:any):number=>{
    const base=Number(mem?.natMatches)||0
    if(!mem||mem.role!=="PLAYERS") return base
    const extra=matches.reduce((n:number,x:any)=>{
      if(!x.teamCategory||!memberCategories(mem).includes(x.teamCategory)||x.status!=="approved") return n
      // Only a played match earns a cap: a future fixture with a pre-selected
      // squad must not inflate her total.
      const today=localToday()
      if(!x.result&&x.date&&x.date>=today) return n
      const squad=Array.isArray(x.squad)?x.squad:[]
      const subs=Array.isArray(x.subs)?x.subs:[]
      const played=squad.slice(0,11).includes(mem.id)||subs.some((s:any)=>s["in"]===mem.id||s.out===mem.id)
      return played?n+1:n
    },0)
    return base+extra
  }
  const catMatches=useMemo(()=>matches.filter(m=>m.teamCategory===teamCat&&m.status==="approved"),[matches,teamCat])
  const pendingMatches=useMemo(()=>matches.filter(m=>m.teamCategory===teamCat&&m.status==="pending"),[matches,teamCat])
  // "Today" in the user's local calendar. toISOString() is UTC, which is a day behind
  // local time for the first hour after midnight in Tunisia (UTC+1).
  const localToday=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
  // One definition of "upcoming" shared by the Next-match banner, the Upcoming modal
  // and Match history, so all three always agree on which fixture is next.
  // A fixture stops being "upcoming" the moment its date passes OR a result is
  // recorded — that single rule is what moves a match from the Match centre into
  // Match history automatically.
  const isUpcomingFixture=(m:any,today=localToday())=>Boolean(m.date)&&m.date>=today&&!m.result
  const upcomingFixtures=():any[]=>{
    return matches.filter((m:any)=>isUpcomingFixture(m)&&(!m.teamCategory||m.teamCategory===teamCat)).sort((a:any,b:any)=>a.date.localeCompare(b.date))
  }
  // Match history = every approved match that is no longer an upcoming fixture.
  const playedMatches=useMemo(()=>{
    const today=localToday()
    return catMatches.filter((m:any)=>!isUpcomingFixture(m,today))
  },[catMatches])
  const saveForm=(e:React.FormEvent)=>{
    e.preventDefault()
    const payload={...form,id:editingId||Date.now(),role:activeTab,teamCategory:form.teamCategory||teamCat,otherCategories:Array.isArray(form.otherCategories)?form.otherCategories:[],yellowCards:Number(form.yellowCards)||0,redCards:Number(form.redCards)||0,updatedAt:Date.now()}
    const newMembers=editingId?members.map(m=>m.id===editingId?payload:m):[...members,payload]
    setMembers(newMembers)
    setIsFormOpen(false)
  }

  const handleImport=(data:{members:any[],matches:any[]})=>{
    if(data.members?.length) setMembers(data.members)
    if(data.matches?.length) setMatches(data.matches)
  }

  const handleImportPlayers=(rows:{name:string;team?:string;camp?:string}[])=>{
    if(!rows.length)return
    const list=[...members].map(m=>({...m,camps:Array.isArray(m.camps)?m.camps:[],club:m.club||""}))
    // A camp name in the scanned list should register the player in that
    // camp's real roster, not only as free text on her card.
    const campRegs=new Map<number,Set<number>>()
    const register=(memberId:number,campName?:string)=>{
      const named=(campName||"").trim()
      if(!named)return
      const target=(camps||[]).find((c:any)=>norm(c.name)===norm(named))
      if(!target||typeof target.id!=="number")return
      const ids=campRegs.get(target.id)||new Set<number>()
      ids.add(memberId);campRegs.set(target.id,ids)
    }
    let created=0,updated=0
    for(const r of rows){
      const name=(r.name||"").trim()
      if(!name)continue
      const key=norm(name)
      const existing=list.find(m=>m.role==="PLAYERS"&&norm(m.name)===key)
      let memberId:number
      if(existing){
        memberId=existing.id
        let changed=false
        const namedClub=(r.team||"").trim()
        if(namedClub&&namedClub!==existing.club){existing.club=namedClub;changed=true}
        const namedCamp=(r.camp||"").trim()
        if(namedCamp&&!existing.camps.some((x:string)=>norm(x)===norm(namedCamp))){existing.camps=[...existing.camps,namedCamp];changed=true}
        existing.updatedAt=Date.now()
        if(changed)updated++
      }else{
        memberId=Date.now()+Math.random()*1000
        list.push({
          id:memberId, role:"PLAYERS", teamCategory:teamCat,
          name, club:(r.team||"").trim(), position:"FORWARD",
          camps:(r.camp||"").trim()?[(r.camp||"").trim()]:[],
          goals:"",assists:"",cleansheets:0,height:"",birthdate:"",yellowCards:0,redCards:0,suspended:false,history:[],foot:"R",nationality:"",languages:"",contract:"",image:"",imagePath:"",passportImage:"",jerseyNumber:"",updatedAt:Date.now(),
        })
        created++
      }
      register(memberId,r.camp)
    }
    setMembers(list)
    if(campRegs.size){
      setCamps(prev=>prev.map(c=>{
        const ids=campRegs.get(c.id)
        if(!ids)return c
        const players=[...(Array.isArray(c.players)?c.players:[])]
        for(const id of ids)if(!players.includes(id))players.push(id)
        return {...c,players}
      }))
    }
    console.log(`Players import: ${created} created, ${updated} updated`)
  }

  const toggleSelect=(id:number)=>setSelectedIds(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id])
  const exitSelectMode=()=>{setSelectMode(false);setSelectedIds([]);setExportMsg("")}
  const sendToConvocations=()=>{
    const ids=members.filter((m:any)=>selectedIds.includes(m.id)&&m.role==="PLAYERS").map((m:any)=>m.id)
    if(!ids.length){setExportMsg(lang==="fr"?"Sélectionnez au moins une joueuse":lang==="ar"?"اختر لاعبة واحدة على الأقل":"Select at least one player");return}
    try{sessionStorage.setItem("wnt-conv-selection",JSON.stringify(ids))}catch{}
    router.push("/convocations")
  }
  const exportSelectedPassports=async()=>{
    const targets=members.filter(m=>selectedIds.includes(m.id)&&m.role==="PLAYERS"&&m.passportImage)
    if(targets.length===0){setExportMsg(tr.ui.noPassports);return}
    setExportMsg("")
    // Loaded on demand: statically importing jszip put it in the first-load
    // bundle for a feature (passport ZIP export) most sessions never use.
    const { default: JSZip } = await import("jszip")
    const zip=new JSZip()
    await Promise.all(targets.map(async(m)=>{
      try{
        let blob:Blob
        const src=getPassportSrc(m,imgUrls)
        if(src){const b=await fetch(src);if(b.ok)blob=await b.blob();else return}
        else return
        // The stored value is a storage path, so the extension comes off the
        // path itself rather than off a query string.
        const ext=(m.passportImage.split('?')[0].match(/\.(\w{3,4})$/)||[])[1]||"jpg"
        const safeName=m.name.replace(/[^\p{L}\p{N}]+/gu,"_")
        zip.file(`${safeName}_passport.${ext}`,blob)
      }catch(e){console.error("export fail",m.name,e)}
    }))
    if(Object.keys(zip.files).length===0){setExportMsg(tr.ui.exportFailed);return}
    const content=await zip.generateAsync({type:"blob"})
    const url=URL.createObjectURL(content)
    const a=document.createElement("a");a.href=url;a.download=`${catLabel(teamCat)}_passports.zip`;document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }

  const approveMatch=(match:any)=>{
    setMatches(p=>p.map((x:any)=>x.id===match.id?{...x,status:"approved"}:x))
    const cat=match.teamCategory
    // Accumulate yellow/red cards from match onto player records
    setMembers(p=>p.map(m=>{
      if(m.role!=="PLAYERS"||m.teamCategory!==cat) return m
      const gotYellow=match.yellowCards?.includes(m.id)?1:0
      const gotRed=match.redCards?.includes(m.id)?1:0
      const ny=(m.yellowCards||0)+gotYellow
      const nr=(m.redCards||0)+gotRed
      return {...m,yellowCards:ny,redCards:nr,suspended:ny>=YELLOW_SUSPENSION||nr>0?true:(m.suspended||false)}
    }))
    setPendingMatchesOpen(false)
  }
  // Deleting a match has to give back exactly what approving it took: the cards
  // it added to the players' records, and the suspension those cards caused. A
  // pending match never added anything, so it is left alone.
  const reverseMatchCards=(match:any)=>{
    if(!match||match.status!=="approved") return
    const cat=match.teamCategory
    const yellows:number[]=Array.isArray(match.yellowCards)?match.yellowCards:[]
    const reds:number[]=Array.isArray(match.redCards)?match.redCards:[]
    if(yellows.length===0&&reds.length===0) return
    setMembers(p=>p.map(m=>{
      if(m.role!=="PLAYERS"||m.teamCategory!==cat) return m
      const gotYellow=yellows.includes(m.id)?1:0
      const gotRed=reds.includes(m.id)?1:0
      if(!gotYellow&&!gotRed) return m
      const ny=Math.max(0,(m.yellowCards||0)-gotYellow)
      const nr=Math.max(0,(m.redCards||0)-gotRed)
      // Lift a suspension the cards caused; leave one that was set by hand.
      const wasCardSuspension=(m.yellowCards||0)>=YELLOW_SUSPENSION||(m.redCards||0)>0
      const suspended=ny>=YELLOW_SUSPENSION||nr>0?true:(m.suspended&&!wasCardSuspension)
      return {...m,yellowCards:ny,redCards:nr,suspended}
    }))
  }
  const saveMatch=(e:React.FormEvent)=>{
    e.preventDefault()
    const id=Date.now()
    const newMatch={...matchForm,eventMinutes:cleanEventMinutes(matchForm),id,teamCategory:teamCat,status:canManageUsers?"approved":"pending",submittedBy:user?.username}
    setMatches(p=>[...p,newMatch])
    if(canManageUsers) approveMatch(newMatch)
    setIsMatchOpen(false); setMatchForm(initMatch)
  }

  const toggleSquad=(id:number)=>setMatchForm((p:any)=>({...p,squad:p.squad.includes(id)?p.squad.filter((x:number)=>x!==id):[...p.squad,id]}))
  const moveDown=(id:number,i:number)=>setMatchForm((p:any)=>{const s=[...p.squad];s.splice(i,1);s.push(id);return{...p,squad:s}})
  // ✕ on a bench player takes her out of the squad altogether; ✕ on a starter
  // drops her to the bench (moveDown).
  const dropFromSquad=(id:number)=>setMatchForm((p:any)=>({...p,squad:p.squad.filter((x:number)=>x!==id)}))
  const subOut=(id:number)=>setMatchForm((p:any)=>{const bi=p.squad.slice(11);if(bi.length<1)return p;const si=bi[0];return{...p,squad:p.squad.map((x:number)=>x===id?si:x===si?id:x),subs:[...p.subs,{out:id,"in":si}]}})
  // A substitution is final: the substitute takes the starter's place in the
  // eleven, and the player coming off leaves the squad for the rest of the
  // match. She stays in `subs` for the event log, but she must not reappear on
  // the bench, in the sub picker or among the available players — she cannot
  // come back on.
  const subOutWith=(xiId:number,bnId:number)=>setMatchForm((p:any)=>{
    const squad=p.squad.map((x:number)=>x===xiId?bnId:x===bnId?xiId:x).filter((x:number)=>x!==xiId)
    return{...p,squad,subs:[...p.subs,{out:xiId,"in":bnId}]}
  })
  // Undoing a substitution puts the substitute back on the bench and restores
  // the player who came off to the eleven, in the slot the substitute holds.
  const removeSub=(idx:number)=>setMatchForm((p:any)=>{
    const s=p.subs[idx];if(!s)return p
    const squad=p.squad.map((x:number)=>x===s["in"]?s.out:x)
    const seen=new Set<number>();const unique=squad.filter((x:number)=>seen.has(x)?false:(seen.add(x),true))
    return{...p,squad:[...unique,s["in"]],subs:p.subs.filter((_:any,i:number)=>i!==idx)}
  })
  const subIn=(id:number)=>setMatchForm((p:any)=>{const xi=p.squad.slice(0,11);const so=xi[10];return{...p,squad:p.squad.map((x:number)=>x===so?id:x===id?so:x),subs:[...p.subs,{out:so,"in":id}]}})
  const undoSub=(id:number,isIn:boolean)=>setMatchForm((p:any)=>{const ms=isIn?p.subs.find((s:any)=>s["in"]===id):p.subs.find((s:any)=>s.out===id);if(!ms)return p;return{...p,squad:p.squad.map((x:number)=>x===ms.out?ms["in"]:x===ms["in"]?ms.out:x),subs:p.subs.filter((s:any)=>s.out!==ms.out||s["in"]!==ms["in"])}})
  const editGoals=(id:number,delta:number)=>setMatchForm((p:any)=>{const g=(p.scorers.find((s:any)=>s.playerId===id)?.goals||0)+delta;if(g<=0)return{...p,scorers:p.scorers.filter((s:any)=>s.playerId!==id)};if(p.scorers.find((s:any)=>s.playerId===id))return{...p,scorers:p.scorers.map((s:any)=>s.playerId===id?{...s,goals:g}:s)};return{...p,scorers:[...p.scorers,{playerId:id,goals:g}]}})
  const removeGoal=(id:number)=>setMatchForm((p:any)=>({...p,scorers:p.scorers.filter((s:any)=>s.playerId!==id)}))
  const setMinute=(k:string,v:number|undefined)=>setMatchForm((p:any)=>{const em={...(p.eventMinutes||{})};if(v===undefined)delete em[k];else em[k]=v;return{...p,eventMinutes:em}})
  const toggleYellow=(id:number)=>setMatchForm((p:any)=>({...p,yellowCards:p.yellowCards.includes(id)?p.yellowCards.filter((x:number)=>x!==id):[...p.yellowCards,id]}))
  const toggleRed=(id:number)=>setMatchForm((p:any)=>({...p,redCards:p.redCards.includes(id)?p.redCards.filter((x:number)=>x!==id):[...p.redCards,id]}))
  const NumBox=({value,set,align,max=99}:{value:string;set:(v:string)=>void;align?:"l"|"r";max?:number})=>(
    <div className={`flex items-center gap-0.5 ${align==="r"?'justify-self-end':''}`}>
      <button type="button" onClick={()=>set(String(Math.min(max,(parseInt(value)||0)+1)))} className="w-7 h-7 rounded-lg bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.18)] text-[#f6c744]/70 hover:text-[#f6c744] hover:border-[#f6c744]/40 flex items-center justify-center transition-all active:scale-90"><ChevronUp size={13}/></button>
      <input value={value} onChange={e=>set(e.target.value.replace(/\D/g,''))} placeholder="0" className="w-11 text-center py-1.5 rounded-lg border border-zinc-200 outline-none text-xs font-black"/>
      <button type="button" onClick={()=>set(String(Math.max(0,(parseInt(value)||0)-1)))} className="w-7 h-7 rounded-lg bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.18)] text-[#f6c744]/70 hover:text-[#f6c744] hover:border-[#f6c744]/40 flex items-center justify-center transition-all active:scale-90"><ChevronDown size={13}/></button>
    </div>
  )
  const PickerCard=({title,color,players,onPick,onClose,filter}:{title:string;color:"green"|"yellow"|"red"|"blue";players:number[];onPick:(id:number)=>void;onClose:()=>void;filter?:(id:number)=>boolean})=>{
    const cMap:Record<string,string>={green:"border-[#7fd6a8]/25 bg-[#7fd6a8]/10 text-[#7fd6a8] hover:bg-[#7fd6a8]/15",yellow:"border-[#f6c744]/25 bg-[#f6c744]/10 text-[#f6c744] hover:bg-[#f6c744]/15",red:"border-[#e3062c]/35 bg-[#e3062c]/10 text-[#ff4f66] hover:bg-[#e3062c]/20",blue:"border-[#7ec3ff]/25 bg-[#7ec3ff]/10 text-[#7ec3ff] hover:bg-[#7ec3ff]/15"}
    const tMap:Record<string,string>={green:"text-[#7fd6a8]",yellow:"text-[#f6c744]",red:"text-[#ff4f66]",blue:"text-[#7ec3ff]"}
    return(
      <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
        <div className="flex items-center justify-between mb-2">
          <p className={`text-[11px] font-black uppercase tracking-wider ${tMap[color]}`}>{title}</p>
          <button onClick={onClose} className="text-[11px] font-bold text-zinc-400 hover:text-zinc-600">✕ {tr.common.cancel}</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {players.filter(pid=>!filter||filter(pid)).map((pid:number)=>{
            const pl=catPlayers.find((p:any)=>p.id===pid)
            if(!pl) return null
            return(
              <button key={pid} onClick={()=>onPick(pid)} className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all ${cMap[color]}`}>
                {pl.name}
              </button>
            )
          })}
          {players.filter(pid=>!filter||filter(pid)).length===0&&<p className="text-xs text-zinc-400 py-2">{tr.misc.noAvailablePlayers}</p>}
        </div>
      </div>
    )
  }
  // A player who has been substituted off is finished for this match. She is
  // kept out of the bench, the sub pickers and the available list, because she
  // cannot come back on.
  const subbedOffIds:number[]=(matchForm.subs||[]).map((s:any)=>s.out)
  const availableForMatch:any[]=catPlayers.filter((pl:any)=>!matchForm.squad.includes(pl.id)&&!subbedOffIds.includes(pl.id))
  const homeAwayLabel=(v:string)=>v==="home"?tr.match.home:v==="away"?tr.match.away:v==="neutral"?tr.match.neutral:""
  const p = user?.perms || DEFAULT_PERMS
  const canManageUsers = user?.role === "admin"
  const canSeeWelfare = p.viewMedical||canManageUsers
  // Passport expiry dates: RLS returns everything to admins / travel managers / medical staff,
  // and only her own row to a player. The UI just asks; the database decides.
  const canManageTravel = !!(canManageUsers||p.manageTravel)
  const canSeeExpiries = canManageTravel||p.viewMedical

  // Loaded only when the Stats tab is open and the viewer can see medical
  // data — the welfare card below reads from this, nowhere else does.
  const [allInjuries,setAllInjuries]=useState<any[]>([])
  useEffect(()=>{
    if(activeTab==="STATS"&&canSeeWelfare) fetchAllInjuries().then(setAllInjuries)
  },[activeTab,canSeeWelfare])

  // Goals scored in this category's tracked matches. The members.goals column
  // is a manually maintained figure and is empty for most players, so reading
  // it alone left the Stats leaderboard frozen while new matches kept their
  // scorers. The manual value still counts when it is the higher of the two.
  const matchGoalsFor=(id:number)=>catMatches.reduce((n,x)=>{
    const sc=Array.isArray(x.scorers)?x.scorers:[]
    return n+sc.reduce((a:number,s:any)=>a+(s&&s.playerId===id?(Number(s.goals)||1):0),0)
  },0)
  const goalsFor=(m:any)=>Math.max(matchGoalsFor(m.id),Number(m.goals)||0)
  // Per-match goal log: every goal she scored in this category's tracked
  // matches, with the opponent it was scored against.
  const goalsLogFor=(id:number)=>catMatches.map((m:any)=>{
    const sc=(Array.isArray(m.scorers)?m.scorers:[]).find((s:any)=>s&&s.playerId===id)
    return sc?{matchId:m.id,date:m.date||"",opponent:m.opponent||"—",competition:m.competition||"",result:m.result||"",goals:Number(sc.goals)||1}:null
  }).filter((e:any)=>e!=null).sort((a:any,b:any)=>String(b.date).localeCompare(String(a.date)))

  // ── STATS DASHBOARD ──
  const StatsView = () => {
    const squad = catPlayers.filter(p=>p.role==="PLAYERS")
    const squadIds = new Set(squad.map((p:any)=>p.id))
    const s = summarize(catMatches)
    const topScorers = squad.map(p=>({...p,goals:goalsFor(p)})).filter(p=>p.goals>0).sort((a,b)=>b.goals-a.goals).slice(0,5)
    const topAssists = [...squad].sort((a,b)=>(b.assists||0)-(a.assists||0)).slice(0,5)
    const topCaps = [...squad].sort((a,b)=>capsFor(b)-capsFor(a)).slice(0,5)
    const recent = s.series.slice(-5).map(p=>p.outcome)
    const posCount = {GOALKEEPER:0,DEFENDER:0,MIDFIELDER:0,FORWARD:0}
    squad.forEach(p=>{if(p.position in posCount)posCount[p.position as keyof typeof posCount]++})
    // Welfare: only this team category's players, only unresolved cases.
    const byId = new Map(squad.map((m:any)=>[m.id,m]))
    const catInjuries = allInjuries.filter((i:any)=>squadIds.has(i.member_id))
    const activeInjuries = catInjuries.filter((i:any)=>i.status==="active").sort((a:any,b:any)=>(a.expected_return||"9999").localeCompare(b.expected_return||"9999"))
    const recoveringInjuries = catInjuries.filter((i:any)=>i.status==="recovering").sort((a:any,b:any)=>(a.expected_return||"9999").localeCompare(b.expected_return||"9999"))

    const CARD="relative overflow-hidden bg-white rounded-xl border border-zinc-100 shadow-sm"
    const STRIP="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#8f0319] via-[#E30613] to-[#f6c744] opacity-70"
    const LABEL="text-[9px] font-black uppercase tracking-[.22em] text-zinc-400"
    const gRed="bg-gradient-to-br from-[#ff4f66] to-[#E30613] bg-clip-text text-transparent"
    const gGold="bg-gradient-to-br from-[#fff3c4] via-[#f6c744] to-[#a9822e] bg-clip-text text-transparent"
    const gBlue="bg-gradient-to-br from-[#7ec3ff] to-[#2B6CB0] bg-clip-text text-transparent"
    const kpi=(value:React.ReactNode,label:string,grad:string)=>(
      <div className={`${CARD} px-3 py-4 flex flex-col items-center justify-center gap-1.5`}>
        <div className={STRIP}/>
        <p className={`text-[26px] font-black tracking-tight leading-none ${grad}`}>{value}</p>
        <p className={LABEL}>{label}</p>
      </div>
    )
    const medals=["bg-gradient-to-br from-[#fff3c4] via-[#f6c744] to-[#d9a916] text-[#1a1408] shadow-[0_0_10px_rgba(246,199,68,.35)]","bg-zinc-200 text-zinc-600","bg-[#f0d2b8] text-[#7c4a20]"]
    const boards=[{title:tr.league.topScorers,color:"bg-[#E30613]",data:topScorers,key:"goals"},{title:tr.league.topAssists,color:"bg-[#f6c744]",data:topAssists,key:"assists"},{title:tr.ui.mostCaps,color:"bg-[#2B6CB0]",data:topCaps.map(p=>({...p,natMatches:capsFor(p)})),key:"natMatches"}] as const
    return(
      <div className="p-4 sm:p-5 space-y-3.5">

        {/* ── BAND 1: KPI squares + recent form ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {kpi(s.played,tr.performance.played,gRed)}
          <div className={`${CARD} px-3 py-4 flex flex-col items-center justify-center gap-1.5`}>
            <div className={STRIP}/>
            <div className="flex items-baseline gap-1 leading-none">
              <span className={`text-[24px] font-black tracking-tight ${gGold}`}>{s.w}</span>
              <span className="text-[13px] font-black text-zinc-400">–</span>
              <span className={`text-[24px] font-black tracking-tight ${gBlue}`}>{s.d}</span>
              <span className="text-[13px] font-black text-zinc-400">–</span>
              <span className={`text-[24px] font-black tracking-tight ${gRed}`}>{s.l}</span>
            </div>
            <p className={LABEL}>{tr.misc.wdl}</p>
          </div>
          {kpi(`${s.winRate}%`,tr.misc.winRate,gRed)}
          {kpi(<>{s.gf}<small className="text-[13px] text-zinc-400">–{s.ga}</small></>,tr.ui.goalsFA,gGold)}
          <div className={`${CARD} col-span-2 px-3.5 py-3.5 flex flex-col justify-center gap-2.5`}>
            <div className={STRIP}/>
            <div className="flex items-center justify-between">
              <p className={LABEL}>{tr.misc.recentForm}</p>
              <p className="text-[11px] font-black text-zinc-500">{recent.filter(r=>r==="W").length}{tr.h2h.won} · {recent.filter(r=>r==="D").length}{tr.h2h.drawn} · {recent.filter(r=>r==="L").length}{tr.h2h.lost}</p>
            </div>
            <div className="flex gap-1.5">
              {recent.length===0&&<p className="text-[12px] text-zinc-400">{tr.misc.noPlayedMatches}</p>}
              {recent.map((r,i)=><div key={i} className={`w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-black ${r==="W"?"bg-gradient-to-br from-[#fff3c4] to-[#f6c744] text-[#1a1408] shadow-[0_0_14px_rgba(246,199,68,.35)]":r==="D"?"bg-white/5 text-zinc-500 border border-[rgba(213,200,174,.22)]":"bg-gradient-to-br from-[#ff4f66] to-[#E30613] text-white shadow-[0_0_12px_rgba(227,6,44,.3)]"} hover:scale-110 transition-transform`}>{r==="W"?tr.h2h.won:r==="D"?tr.h2h.drawn:tr.h2h.lost}</div>)}
            </div>
          </div>
        </div>

        {/* ── BAND 2: chart + squad composition ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <div className="lg:col-span-2"><PerformanceCard matches={catMatches}/></div>
          <div className={`${CARD} p-3.5`}>
            <div className={STRIP}/>
            <div className="flex items-center justify-between mb-3">
              <p className={LABEL}>{tr.misc.squadComposition}</p>
              <p className={LABEL}>{tr.ui.playersN.replace("{n}",String(squad.length))}</p>
            </div>
            {([["FORWARD","from-[#ff4f66] to-[#E30613]"],["MIDFIELDER","from-[#fff3c4] to-[#f6c744]"],["DEFENDER","from-[#7ec3ff] to-[#2B6CB0]"],["GOALKEEPER","from-zinc-400 to-zinc-500"]] as const).map(([pos,grad])=>{
              const n=posCount[pos as keyof typeof posCount]
              const pct=squad.length?Math.round(n/squad.length*100):0
              return(
                <div key={pos} className="flex items-center gap-2.5 mb-2.5 last:mb-0">
                  <span className="w-7 text-[9.5px] font-black tracking-[.1em] text-zinc-400">{posTagLabel(pos,tr)}</span>
                  <div className="flex-1 h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div className={`h-full rounded-full bg-gradient-to-r ${grad} transition-all duration-700`} style={{width:`${pct}%`}}/>
                  </div>
                  <span className="w-5 text-right text-[14px] font-black">{n}</span>
                </div>
              )
            })}
            {squad.length===0&&<p className="text-[12px] text-zinc-400 py-4 text-center">{tr.misc.noPlayersInCategory}</p>}
          </div>
        </div>

        {/* ── BAND 3: leaderboards ── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {boards.map(board=>(
            <div key={board.title} className={`${CARD} p-3.5`}>
              <div className={STRIP}/>
              <p className="text-[10.5px] font-black uppercase tracking-[.2em] text-zinc-600 flex items-center gap-2 mb-1.5"><span className={`w-1.5 h-1.5 rounded-full ${board.color}`}/>{board.title}</p>
              {board.data.length===0&&<p className="text-[12px] text-zinc-400 py-4 text-center">{tr.misc.noDataYet}</p>}
              {board.data.map((p,i)=>(
                <div key={p.id} onClick={board.key==="goals"?()=>setScorerId(p.id):undefined} className={`flex items-center gap-2.5 py-1.5 border-t border-zinc-100 first:border-t-0 ${board.key==="goals"?"cursor-pointer group hover:bg-[#E30613]/[.05]":""}`}>
                  <span className={`w-5.5 h-5.5 min-w-[22px] min-h-[22px] rounded-md flex items-center justify-center text-[11px] font-black ${medals[i]||"bg-zinc-100 text-zinc-400"}`}>{i+1}</span>
                  <span className="text-[8px] font-black px-1 py-0.5 rounded bg-[#E30613]/10 text-[#E30613] shrink-0">{posTagLabel(p.position,tr)}</span>
                  <span className="text-[13px] font-bold truncate text-zinc-800 flex-1 group-hover:text-[#E30613] transition-colors">{p.name}</span>
                  <span className={`text-[13px] font-black tabular-nums ${i===0?gGold:"text-zinc-500"}`}>{String((p as any)[board.key]||0)}</span>
                  {board.key==="goals"&&<span className="text-[13px] font-black text-zinc-300 group-hover:text-[#E30613] transition-colors">›</span>}
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* ── BAND 4: alerts ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {canSeeWelfare&&(
            <div className={`${CARD} p-3.5`}>
              <div className={STRIP}/>
              <div className="flex items-center justify-between mb-2">
                <p className={LABEL}>{tr.misc.playerWelfare}</p>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#e3062c]/10 text-[#E30613]">{tr.ui.outN.replace("{n}",String(activeInjuries.length))}</span>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#f6c744]/15 text-[#a9822e]">{tr.ui.recoverN.replace("{n}",String(recoveringInjuries.length))}</span>
                </div>
              </div>
              {activeInjuries.length===0&&recoveringInjuries.length===0?(
                <p className="text-[12px] text-zinc-400 py-2 text-center">{tr.misc.noActiveInjuries}</p>
              ):(
                <div className="space-y-1.5">
                  {[...activeInjuries,...recoveringInjuries].map((inj:any)=>{
                    const m:any=byId.get(inj.member_id)
                    return(
                      <div key={inj.id} className="flex items-center gap-2 text-[12px] py-1 border-t border-zinc-100 first:border-t-0">
                        <span className={`text-[8px] font-black px-1 py-0.5 rounded uppercase ${inj.status==="active"?'bg-[#e3062c]/10 text-[#E30613]':'bg-[#f6c744]/15 text-[#a9822e]'}`}>{inj.status==="active"?tr.ui.injActive:tr.ui.injRecovering}</span>
                        <span className="font-bold truncate text-zinc-800">{m?.name||tr.ui.unknownPlayer}</span>
                        <span className="text-zinc-400 truncate">{inj.injury_type}</span>
                        {inj.expected_return&&<span className="ml-auto font-black text-zinc-500 shrink-0">{tr.ui.backOn.replace("{d}",fmtDateWords(inj.expected_return))}</span>}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
          <BirthdaysEligibilityCard people={squad.map((m:any)=>({id:m.id,name:m.name,birthdate:m.birthdate}))} category={teamCat||""}/>
          {canSeeExpiries&&<TravelAlertsCard people={squad.map((m:any)=>({id:m.id,name:m.name}))} expiries={passportExpiries}/>}
        </div>

        {/* ── Scorer popup: the teams she scored against, and the dates ── */}
        {scorerId!==null&&(()=>{const sp=members.find((m:any)=>m.id===scorerId);const entries=goalsLogFor(scorerId);const total=entries.reduce((n:number,e:any)=>n+e.goals,0)
          const initials=(sp?.name||"?").split(/\s+/).filter(Boolean).map((w:string)=>w[0]).slice(0,2).join("").toUpperCase()
          const meta=[(sp?.position||"").slice(0,3),sp?.club||"TUNISIA WNT"].filter(Boolean).join(" · ").toUpperCase()
          return(
          <div className="pm-backdrop" onClick={()=>setScorerId(null)}>
            <div className="pm-panel pm-panel-md" onClick={e=>e.stopPropagation()}>
              {/* Hero header: initials badge, scorer, goal total */}
              <div className="relative shrink-0 overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#8f0319] via-[#E30613] to-[#f6c744]"/>
                <div className="absolute -top-14 -right-10 h-40 w-40 rounded-full bg-[#E30613]/10 blur-2xl"/>
                <div className="relative flex items-center gap-3 px-4 pt-4 pb-3.5">
                  <div className="w-12 h-12 shrink-0 rounded-xl bg-gradient-to-br from-[#e3062c] to-[#8f0319] ring-1 ring-white/15 shadow-[0_0_22px_rgba(227,6,44,.35)] flex items-center justify-center text-white text-[15px] font-black tracking-tight">{initials}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[9.5px] font-black uppercase tracking-[.22em] text-[#e3062c]">{tr.misc.goalsByOpponent}</p>
                    <h2 className="mt-1 text-[19px] leading-tight font-black uppercase tracking-tight text-[var(--c-text)] truncate">{titleCase(sp?.name||"")}</h2>
                    <p className="mt-0.5 text-[9.5px] font-black uppercase tracking-[.16em] text-[var(--c-textDim)] truncate">{meta}</p>
                  </div>
                  <div className="shrink-0 text-center px-1">
                    <p className="text-[30px] leading-none font-black text-transparent bg-clip-text bg-gradient-to-br from-[#ff5f74] to-[#E30613]">{total}</p>
                    <p className="mt-1 text-[8px] font-black uppercase tracking-[.18em] text-[#e3062c]">{tr.profile.goals}</p>
                  </div>
                  <button onClick={()=>setScorerId(null)} title={tr.common.close} className="pm-close"><X size={14}/></button>
                </div>
              </div>

              {/* One card per match she scored in, newest first */}
              <div className="pm-body pm-scroll space-y-2">
                {entries.map((e:any,i:number)=>{
                  const d=new Date(e.date+"T00:00:00");const ok=!isNaN(d.getTime())
                  return(
                    <div key={e.matchId} style={{animationDelay:`${i*70}ms`}} className="animate-[fadeUp_0.4s_ease-out_both] flex items-center gap-3 rounded-xl border border-[rgba(var(--line-rgb),.12)] bg-[var(--c-deep)] px-3 py-2.5 hover:border-[#E30613]/40 hover:bg-[#E30613]/[.04] transition-all">
                      <div className="w-10 shrink-0 text-center">
                        <p className="text-[17px] leading-none font-black text-[var(--c-text)]">{ok?d.getDate():String(e.date).slice(8,10)}</p>
                        <p className="mt-1 text-[8.5px] font-black uppercase tracking-[.12em] text-[var(--c-textDim)]">{ok?d.toLocaleDateString(uiLocale(),{month:"short"}):""}</p>
                      </div>
                      <div className="w-px self-stretch bg-[rgba(var(--line-rgb),.14)]"/>
                      <CountryFlag name={e.opponent} className="w-7 h-[19px] rounded-sm shrink-0"/>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-black text-[var(--c-text)] truncate">{e.opponent}</p>
                        <p className="mt-0.5 text-[10.5px] font-bold text-[var(--c-textDim)] truncate">{compLabel(e.competition,e.competition||tr.match.friendly,tr)}{e.result?` · ${e.result}`:""}</p>
                      </div>
                      <span className="shrink-0 px-2 py-1 rounded-lg bg-[#E30613] text-white text-[12px] font-black tabular-nums shadow-[0_0_14px_rgba(227,6,44,.35)]">{e.goals}⚽</span>
                    </div>
                  )
                })}
                {entries.length===0&&<p className="text-[12px] text-[var(--c-textDim)] py-6 text-center">{tr.misc.noDataYet}</p>}
              </div>

              {/* Summary strip */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[rgba(var(--line-rgb),.12)] bg-[var(--c-deep)] px-4 py-2.5">
                <span className="text-[9.5px] font-black uppercase tracking-[.18em] text-[var(--c-textDim)]">{entries.length} {tr.history.matches}</span>
                <span className="text-[11px] font-black uppercase tracking-[.16em] text-[#e3062c]">{total} {tr.profile.goals}</span>
              </div>
            </div>
          </div>
        )})()}
      </div>
    )
  }

  // ── RENDER GATES ──
  const busy=buffering||!authChecked||!loaded
  // The federation loader, shown as an overlay so it can ghost away over whichever
  // screen is beneath it without that screen ever mounting twice.
  const LoaderOverlay=({show}:{show:boolean})=>(!show?null:(
    <div data-x="loader-overlay" className={`fed-screen fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden${" loader-ghost pointer-events-none"}`}>
      <FedBg/>
      <div className="relative z-10 flex flex-col items-center gap-8">
        <div className="relative animate-[float_3s_ease-in-out_infinite]">
          <div className="w-40 h-40 rounded-full bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.18)] shadow-2xl shadow-red-500/10 flex items-center justify-center">
            <div className="w-28 h-28 rounded-full bg-[linear-gradient(135deg,var(--c-grad1),var(--c-panelG1))] border border-[rgba(246,199,68,.22)] flex items-center justify-center">
              <img src="/ftf-logo.png" className="h-16" alt=""/>
            </div>
          </div>
          <div className="absolute -inset-3 rounded-full border-[3px] border-transparent border-t-[#E30613] border-r-[#E30613]/30 animate-spin" style={{animationDuration:'1.8s'}}/>
          <div className="absolute -inset-1.5 rounded-full border border-transparent border-b-[#f6c744]/60 border-l-[#f6c744]/25 animate-spin" style={{animationDuration:'2.5s',animationDirection:'reverse'}}/>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-[#E30613] animate-[loadDot_1.4s_ease-in-out_infinite]"/>
          <div className="w-2 h-2 rounded-full bg-[#f6c744] animate-[loadDot_1.4s_ease-in-out_infinite] [animation-delay:.2s]"/>
          <div className="w-2 h-2 rounded-full bg-[#E30613] animate-[loadDot_1.4s_ease-in-out_infinite] [animation-delay:.4s]"/>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <p className="text-[13px] font-bold uppercase tracking-[0.35em] text-[var(--c-text)]">{tr.login.loadingDb}</p>
          <p className="text-[9px] font-medium uppercase tracking-[0.25em] text-[#f6c744]/70">Fédération Tunisienne de Football</p>
        </div>
      </div>
      <style>{`@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}@keyframes loadDot{0%,80%,100%{opacity:.2;transform:scale(.8)}40%{opacity:1;transform:scale(1)}}`}</style>
    </div>
  ))

  const renderTeamSelect=()=>(
    <div className="relative">
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-[999] flex items-center gap-2 sm:gap-2.5 safe-top">
        <ThemeToggle className="p-2.5"/>
        <Dropdown trigger={
          <button title={tr.common.language} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[rgba(246,199,68,.28)] bg-[#0d1f3c]/70 backdrop-blur-md text-[#f6c744] hover:bg-[#f6c744] hover:text-[#0c1f3d] hover:border-[#f6c744] hover:shadow-[0_0_16px_rgba(246,199,68,.25)] transition-all text-[11px] font-black uppercase tracking-widest flex items-center gap-1.5"><Globe size={15}/><span className="hidden sm:inline">{lang.toUpperCase()}</span><ChevronDown size={12}/></button>
        }>
          <div className="px-3.5 py-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-400">{tr.misc.language}</div>
          {(["en","fr","ar"]as const).map(l=>(
            <button key={l} onClick={()=>setLang(l)} className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-left transition-all ${lang===l?"text-[#a9822e] bg-[#fdf8ee]":"text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900"}`}>
              <Globe size={13} className={lang===l?"text-[#a9822e]":"text-[#a9822e]/50"}/>
              <span>{l==="en"?"English":l==="fr"?"Français":"العربية"}</span>
              {lang===l&&<Check size={12} className="ml-auto"/>}
            </button>
          ))}
        </Dropdown>
        <span className="hidden lg:inline px-3 py-2.5 rounded-lg border border-[rgba(246,199,68,.16)] bg-[#0d1f3c]/55 backdrop-blur-md text-[#f6c744]/90 text-[11px] font-black uppercase tracking-wider">{user?.username}</span>
        <button onClick={handleChangePassword} title={tr.common.changePassword} className="p-2.5 rounded-lg border border-[rgba(148,170,210,.25)] bg-[#0d1f3c]/70 backdrop-blur-md text-[#7ec3ff] hover:bg-[#f6c744] hover:text-[#0c1f3d] hover:border-[#f6c744] hover:shadow-[0_0_16px_rgba(246,199,68,.25)] transition-all"><Key size={15}/></button><button onClick={logout} title={tr.common.logout} className="p-2.5 rounded-lg border border-[rgba(227,6,44,.4)] bg-[#3a0b18]/70 backdrop-blur-md text-[#ff5f72] hover:bg-[#e3062c] hover:text-white hover:border-[#e3062c] hover:shadow-[0_0_16px_rgba(227,6,44,.35)] transition-all"><LogOut size={15}/></button>
      </div>
      <TeamSelector onSelect={selectCat} showLeague={user?.role==="admin"}/>
    </div>
  )
  // Loader only. The screen underneath is rendered by the gates below, exactly once:
  // rendering it here too made the category selector mount twice and look like it
  // refreshed on arrival. The loader ghosts away via CSS on its own overlay.
  if(busy||leaving) return(
    <div className="relative min-h-screen">
      <div data-x="loader-overlay" className={`fed-screen min-h-screen flex flex-col items-center justify-center relative overflow-hidden${leaving?" loader-ghost pointer-events-none":""}`}>
        <FedBg/>
        <ThemeToggle className="absolute top-6 right-6 z-20 safe-top"/>
        <div className="relative z-10 flex flex-col items-center gap-8">
          {/* Logo with floating effect */}
          <div className="relative animate-[float_3s_ease-in-out_infinite]">
            <div className="w-40 h-40 rounded-full bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.18)] shadow-2xl shadow-red-500/10 flex items-center justify-center">
              <div className="w-28 h-28 rounded-full bg-[linear-gradient(135deg,var(--c-grad1),var(--c-panelG1))] border border-[rgba(246,199,68,.22)] flex items-center justify-center">
                <img src="/ftf-logo.png" className="h-16" alt=""/>
              </div>
            </div>
            {/* Ring spinner - red */}
            <div className="absolute -inset-3">
              <div className="w-full h-full rounded-full border-[3px] border-transparent border-t-[#E30613] border-r-[#E30613]/30 animate-spin" style={{animationDuration:'1.8s'}}/>
            </div>
            {/* Ring spinner - gold */}
            <div className="absolute -inset-1.5">
              <div className="w-full h-full rounded-full border border-transparent border-b-[#f6c744]/60 border-l-[#f6c744]/25 animate-spin" style={{animationDuration:'2.5s',animationDirection:'reverse'}}/>
            </div>
          </div>
          {/* Loading dots */}
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-[#E30613] animate-[loadDot_1.4s_ease-in-out_infinite]"/>
            <div className="w-2 h-2 rounded-full bg-[#f6c744] animate-[loadDot_1.4s_ease-in-out_infinite_0.2s]"/>
            <div className="w-2 h-2 rounded-full bg-[#E30613] animate-[loadDot_1.4s_ease-in-out_infinite_0.4s]"/>
          </div>
          {/* Text */}
          <div className="flex flex-col items-center gap-1.5">
            <p className="text-[13px] font-bold uppercase tracking-[0.35em] text-[var(--c-text)]">{tr.login.loadingDb}</p>
            <p className="text-[9px] font-medium uppercase tracking-[0.25em] text-[#f6c744]/70">Fédération Tunisienne de Football</p>
          </div>
        </div>
        <style>{`@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}@keyframes loadDot{0%,80%,100%{opacity:0.2;transform:scale(0.8)}40%{opacity:1;transform:scale(1)}}`}</style>
      </div>
    </div>
  )
  if(authChecked&&!user) return <LoginScreen onLogin={()=>{
    setBuffering(true);setLoaded(false);
    // The watchdog must clear BOTH flags: previously it only set Loaded, so
    // one stalled request kept Buffering (and therefore the loader) up
    // indefinitely — the "admin account won't open, then opens later" hang.
    // It also must not depend on the loads finishing: the finally below used
    // to add a fixed 2.5 s on top of every login, however fast they were.
    const watchdog=setTimeout(()=>{setLoaded(true);setBuffering(false);beginFadeIn()},4000)
    ;(async()=>{
      try{
        // The session already exists (sign-in just completed), so the
        // profile read and the roster loads can run in parallel instead of
        // strictly one after another.
        const meP=loadMyUser()
        const dataP=Promise.all([reloadMembers(),reloadMatches(),reloadCamps()])
        await meP
        await dataP
        // Background: only needed by the admin screens / notifications.
        reloadProfiles().catch(()=>{})
        reloadVideos().catch(()=>{})
        reloadClubReports().catch(()=>{})
      }catch(e){console.error("re-login data load failed",e)}
      clearTimeout(watchdog)
      setLoaded(true)
      setBuffering(false)
      beginFadeIn()
    })()}}/>
  // Ligue Féminine. A club account lives entirely inside its own team page; only an
  // admin can open the grid of clubs. Both are separate screens, so nothing below
  // (national-team data, medical, camps...) is ever rendered for a club login.
  if(user?.role==="club") return <LigueView mode="club" clubTeamId={user.leagueTeamId} members={members} setMembers={setMembers} onLogout={logout}/>
  if(teamCat==="LIGUE"&&user?.role==="admin") return <LigueView mode="admin" clubTeamId={null} members={members} setMembers={setMembers} onBack={()=>{setTeamCat(null);setSearch("")}} onLogout={logout}/>
  if(!teamCat) return <><LoaderOverlay show={leaving}/>{renderTeamSelect()}</>

  // ── MAIN SQUAD VIEW ──
  return(
    <main className="ftf-portal min-h-screen bg-zinc-50 text-zinc-900 relative">
      {!loaded&&<div className="fixed inset-0 z-[999] bg-white flex items-center justify-center"><div className="flex flex-col items-center gap-3"><div className="w-6 h-6 border-2 border-[#E30613] border-t-transparent rounded-full animate-spin"/><p className="text-[11px] font-black uppercase tracking-widest text-zinc-400">{tr.misc.loading}</p></div></div>}
      {/* Ambient rotating logo background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center">
          <img src="/ftf-logo.png" className="w-[60%] opacity-[0.03] grayscale animate-[spin_60s_linear_infinite]" alt=""/>
        </div>
      </div>

      {stagesOpen ? (
        <CampsConvocation open onClose={()=>setStagesOpen(false)} stages={camps} members={members} teamCat={teamCat} canManage={!!(canManageUsers||p.addCamps)} onSave={async(stage)=>{const isNew=!(camps||[]).some((c:any)=>(c.id||0)===stage.id);const payload=isNew?{...stage,createdByUsername:user?.username}:stage;const res=await saveCampRow(payload,isNew);if(res.error){alert(tr.ui.alertCampSave.replace("{e}",res.error));return false}await reloadCamps();return true}} onDelete={async(id)=>{const res=await deleteCampRow(id);if(res.error){alert(tr.ui.alertCampDelete.replace("{e}",res.error));return false}await reloadCamps();return true}} onRefresh={reloadCamps} user={user}/>
      ) : videosOpen ? (
        <VideoLibrary onClose={()=>setVideosOpen(false)} videos={libraryVideos} canManage={!!canManageUsers} teamCat={teamCat}
          onAdd={async(v)=>{const res=await addLibraryVideo(v);await reloadVideos();return res}}
          onDelete={async(v)=>{if(!(await askConfirm(tr.library.confirmDelete)))return;const res=await deleteLibraryVideo(v);if(res.error)alert(res.error);await reloadVideos()}}
          onReload={reloadVideos}
          onEndStream={async(v)=>{if(!(await askConfirm(tr.library.endStreamConfirm)))return;const res=await setLibraryVideoKind(v.id,"match");if(res.error)alert(res.error);await reloadVideos()}}
          tr={tr}/>
      ) : reportsOpen ? (
        <ClubReportsPanel open onClose={()=>setReportsOpen(false)} reports={allClubReports} members={members} teamCat={teamCat}
          canVerify={canVerifyClubReport()} canDelete={!!(canManageUsers||p.addPlayer||p.editPlayer)}
          onVerify={async(id,verified)=>{const res=await verifyClubReport(id,verified,user?.username||"");if(!res.error)await reloadClubReports();return res}}
          onDelete={async(id)=>{if(await askConfirm(tr.clubReports.confirmDelete)){const{error}=await deleteClubReport(id);if(error){alert(tr.ui.alertFailed.replace("{e}",error));return}await reloadClubReports()}}}
          onSelectPlayer={(memberId)=>{const m=members.find((x:any)=>x.id===memberId);if(m){setSelMember(m);setProfileTab("club");setReportsOpen(false)}}}
          tr={tr}/>
      ) : (
      <>
      {/* ─── HEADER ─── */}
      <header className="sticky top-0 z-[100] border-b relative pt-safe-header">
        <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#E30613]/40 to-transparent animate-[pulse_3s_ease-in-out_infinite]"/>
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6 pt-3 pb-2 flex items-center justify-between gap-x-4 gap-y-2 flex-wrap xl:flex-nowrap">
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={()=>{setTeamCat(null);setSearch("")}} title={tr.misc2.backToCats} className={`${HEADER_ICON_BTN} shrink-0`}><ChevronLeft size={16}/></button>
            <img src="/ftf-logo.png" className="h-10 sm:h-11 w-auto object-contain shrink-0" alt={tr.misc2.federationCrest}/>
            <div className="leading-tight min-w-0 max-w-[15rem] sm:max-w-[22rem]">
              <p className="hdr-kicker text-[9px] sm:text-[10px] font-black uppercase text-white/70 truncate">{tr.header.eliteSquad}</p>
              <h1 className="brand-serif brand-red text-[26px] sm:text-[32px] leading-[1.05] -ml-0.5">{tr.header.brand}</h1>
              <p className="text-[10px] sm:text-[11px] font-black text-[#E30613] uppercase tracking-[0.3em] truncate">{catLabelT(teamCat,tr)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap justify-end w-full lg:w-auto lg:grow lg:flex-nowrap min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap justify-center grow min-w-0 lg:flex-nowrap">
            <div className="portal-search hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border w-44 transition-all focus-within:border-[#E30613]/50 focus-within:shadow-[0_0_0_3px_rgba(227,6,44,.1)]">
              <Search size={13} className="text-[var(--c-textDim)] shrink-0"/>
              <input placeholder={tr.header.search} value={search} onChange={e=>setSearch(e.target.value)} className="bg-transparent text-[12px] font-bold outline-none w-full uppercase text-[var(--c-text)] placeholder-[var(--c-textMid)]"/>
            </div>
            <button onClick={()=>{setIsHistoryOpen(true);reloadVideos()}} title={tr.misc2.matchHistory} className={HEADER_BTN}>
              <BookOpen size={14} className="text-[#f6c744]"/>
              <span className="hidden sm:inline">{tr.header.matches}</span>
              {canManageUsers&&pendingMatches.length>0&&<span className="bg-amber-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] font-black">{pendingMatches.length}</span>}
              {playedMatches.length>0&&<span className="bg-[#E30613] text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] font-black">{playedMatches.length}</span>}
            </button>
            {p.addMatch&&<button onClick={()=>{setMatchForm(initMatch);setIsMatchOpen(true)}} title={tr.misc2.addMatch} className={HEADER_BTN}>
              <Users size={14} className="text-[#f6c744]"/><span className="hidden sm:inline">{tr.misc.addMatch}</span>
            </button>}
            {p.addMatch&&<button onClick={()=>{setScheduleForm({opponent:"",date:"",competition:"",venue:"",homeAway:""});setScheduleOpen(true)}} title={tr.misc2.scheduleFixture} className={HEADER_BTN}>
              <Calendar size={14} className="text-[#f6c744]"/><span className="hidden sm:inline">{tr.misc.scheduleMatch}</span>
            </button>}
            {user&&<button onClick={()=>setGamesOpen(true)} title={GAME_STRINGS[lang].gamesTitle} className={HEADER_BTN}>
              <Gamepad2 size={14} className="text-[#f6c744]"/><span className="hidden sm:inline">{GAME_STRINGS[lang].gamesTitle}</span>
            </button>}
            <div className="hidden md:block w-px h-6 bg-zinc-200 mx-0.5"/>
            <ThemeToggle className="p-2.5"/>
            <Dropdown trigger={
              <button title={tr.common.language} className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[rgba(148,170,210,.28)] bg-[#0d1f3c]/70 backdrop-blur-md text-[11px] font-black uppercase tracking-widest transition-all fc-keep text-[#cdc2b0] hover:text-[#f6c744] hover:border-[rgba(246,199,68,.55)]">
                <Globe size={14} className="text-[#f6c744]"/><span className="hidden sm:inline">{lang.toUpperCase()}</span><ChevronDown size={11}/>
              </button>
            }>
              <div className="px-3.5 py-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-400">{tr.common.language}</div>
              {(["en","fr","ar"]as const).map(l=>(
                <button key={l} onClick={()=>setLang(l)} className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider transition-all text-left ${lang===l?"text-[#a9822e] bg-[#fdf8ee]":"text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900"}`}>
                  <Globe size={13} className={lang===l?"text-[#a9822e]":"text-[#a9822e]/50"}/>
                  <span>{l==="en"?"English":l==="fr"?"Français":"العربية"}</span>
                  {lang===l&&<Check size={12} className="ml-auto"/>}
                </button>
              ))}
            </Dropdown>
            <div className="hidden md:block w-px h-6 bg-zinc-200 mx-0.5"/>
            <NotificationBell members={members} matches={matches} teamCat={teamCat} onSelectMember={setSelMember} pendingUsers={pendingUsers} canManageUsers={canManageUsers} onOpenApprovals={()=>setPendingReviewOpen(true)}
              clubReports={allClubReports} canReviewClubReports={canVerifyClubReport()}
              onOpenClubReport={(memberId)=>{const m=members.find((x:any)=>x.id===memberId);if(m){setSelMember(m);setProfileTab("club")}}}
            />

            <div className="hidden md:block w-px h-6 bg-zinc-200 mx-0.5"/>

            <Dropdown trigger={
              <button title={tr.common.menu} className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[rgba(246,199,68,.35)] bg-[#0d1f3c]/75 backdrop-blur-md text-[11px] font-black uppercase tracking-widest transition-all fc-keep text-[#f6c744] hover:bg-[#f6c744] hover:text-[#0d1f3d] hover:border-[#f6c744] hover:shadow-[0_0_16px_rgba(246,199,68,.22)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span className="hidden sm:inline">{tr.common.menu}</span><ChevronDown size={11}/>
                {canManageUsers&&pendingCount>0&&<span className="absolute -top-1.5 -right-1.5 bg-[#E30613] text-white rounded-full w-4 h-4 flex items-center justify-center text-[8px] font-black">{pendingCount}</span>}
              </button>
            }>
              {canManageUsers&&(<>
                <button onClick={()=>setPendingReviewOpen(true)} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                  <Bell size={14} className="text-[#a9822e]"/>{tr.common.pendingApprovals}{pendingCount>0&&<span className="ml-auto bg-[#E30613] text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] font-black">{pendingCount}</span>}
                </button>
                <button onClick={()=>setUsersOpen(true)} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                  <Users size={14} className="text-[#a9822e]"/>{tr.common.manageUsers}
                </button>
                <button onClick={async()=>{setActivityLogOpen(true);setActivityLog(await fetchActivityLog())}} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                  <Activity size={14} className="text-[#a9822e]"/>{tr.common.activityLog}
                </button>
                <div className="h-px bg-zinc-200 my-1 mx-2"/>
              </>)}
              {p.exportData&&<div className="px-1"><ExportTools members={members} matches={matches} teamCat={teamCat} onImport={handleImport} onImportPlayers={handleImportPlayers} camps={camps}
                fetchInjuriesAll={(p.viewMedical||canManageUsers)?fetchAllInjuries:undefined}
                fetchClubReportsAll={(p.viewClubReports||canManageUsers)?fetchAllClubReports:undefined}
              /></div>}
              <button onClick={()=>window.print()} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#a9822e]"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                {tr.common.print}
              </button>
              <button onClick={()=>setUpcomingOpen(true)} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Calendar size={14} className="text-[#a9822e]"/>{tr.misc2.upcomingMatches}
              </button>
              {p.addMatch&&<button onClick={async()=>{setLabSlots({});setLabTemplateName("");setSquadLabOpen(true);setLabTemplates(await fetchSquadTemplates(teamCat))}} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Users size={14} className="text-[#a9822e]"/>{tr.common.squadLab}
              </button>}
              <button onClick={()=>setStagesOpen(true)} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <CalendarRange size={14} className="text-[#a9822e]"/>{tr.common.camps}
              </button>
              {(canManageUsers||p.convocation)&&<button onClick={()=>router.push("/convocations")} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <FileText size={14} className="text-[#a9822e]"/>{lang==="ar"?"رسائل الاستدعاء":"Convocations"}
              </button>}
              <button onClick={()=>{setVideosOpen(true);reloadVideos()}} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Video size={14} className="text-[#a9822e]"/>{tr.library.title}
              </button>
              <button onClick={()=>{setNewsOpen(true);if(newsItems===null){setNewsLoading(true);fetch('/api/news').then(r=>r.json()).then(d=>{setNewsItems(d.items||[]);setNewsLoading(false)}).catch(()=>setNewsLoading(false))}}} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Newspaper size={14} className="text-[#a9822e]"/>{tr.ui.newsTitle}
              </button>
              {p.addPlayer&&<button onClick={selectMode?exitSelectMode:()=>{setSelectMode(true);setSelectedIds([]);setExportMsg("")}} className="flex md:hidden items-center gap-2 px-3.5 py-2 text-[12px] font-bold text-zinc-600 hover:bg-zinc-50 transition-all text-left">
                <ListChecks size={14} className="text-[#a9822e]"/>{tr.ui.selectPlayersPassports}
              </button>}
              {p.addPlayer&&<button onClick={()=>{setEditingId(null);setForm(initForm);setIsFormOpen(true)}} className="flex md:hidden items-center gap-2 px-3.5 py-2 text-[12px] font-bold text-zinc-600 hover:bg-zinc-50 transition-all text-left">
                <Plus size={14} className="text-[#a9822e]"/>{tr.misc2.addPlayerStaff}
              </button>}
            </Dropdown>
          </div>

            <Dropdown trigger={
              <button title={tr.common.account} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[rgba(148,170,210,.28)] bg-[#0d1f3c]/70 backdrop-blur-md text-[#cdc2b0] hover:text-[#f6c744] hover:border-[rgba(246,199,68,.55)] transition-all fc-keep">
                <div className="w-6 h-6 rounded-full border border-[#f6c744]/60 bg-gradient-to-br from-[#12305a] to-[#0c1f3d] text-[#f6c744] flex items-center justify-center text-[11px] font-black uppercase shrink-0">{(user?.username||"?")[0]}</div>
                <span className="hidden sm:inline text-[10px] font-black uppercase tracking-wider">{user?.username}</span>
                <ChevronDown size={11} className="text-[#a89c89]"/>
              </button>
            }>
              <button onClick={handleChangePassword} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Key size={14} className="text-[#a9822e]"/>{tr.common.changePassword}
              </button>
              <button onClick={()=>setEmailModalOpen(true)} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Mail size={14} className="text-[#a9822e]"/>{tr.emailModal.menuLabel}
              </button>
              <button onClick={async()=>{const d=await exportMyData();if(!d){alert(tr.account.downloadFailed);return}const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:"application/json"}));a.download=`my-data-${user?.username||"account"}.json`;a.click();URL.revokeObjectURL(a.href)}} className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-black uppercase tracking-wider text-zinc-600 hover:bg-[#fdf8ee] hover:text-zinc-900 transition-all text-left">
                <Download size={14} className="text-[#a9822e]"/>{tr.account.downloadData}
              </button>
              <button onClick={logout} className="flex items-center gap-2 px-3.5 py-2 text-[12px] font-bold text-[#ff4f66] hover:bg-[#e3062c]/15 transition-all text-left">
                <LogOut size={14}/>{tr.common.logout}
              </button>
            </Dropdown>

            {(p.addPlayer||p.convocation)&&<button onClick={selectMode?exitSelectMode:()=>{setSelectMode(true);setSelectedIds([]);setExportMsg("")}} title={selectMode?tr.ui.exitSelection:tr.ui.selectToExport} className={`hidden md:flex p-2 rounded-lg border backdrop-blur-md transition-all fc-keep ${selectMode?'bg-[#f6c744] border-[#f6c744] text-[#0c1f3d] shadow-[0_0_14px_rgba(246,199,68,.3)]':'border-[rgba(246,199,68,.35)] bg-[#0d1f3c]/70 text-[#f6c744] hover:bg-[#f6c744] hover:text-[#0d1f3d]'}`}><ListChecks size={16}/></button>}
            {p.addPlayer&&<button onClick={()=>{setEditingId(null);setForm(initForm);setIsFormOpen(true)}} title={tr.misc2.addPlayerStaff} className="hidden md:flex p-2 rounded-lg border border-[rgba(227,6,44,.4)] bg-[#3a0b18]/70 backdrop-blur-md text-[#ff5f72] hover:bg-[#e3062c] hover:text-white hover:border-[#e3062c] hover:shadow-[0_0_14px_rgba(227,6,44,.35)] transition-all fc-keep"><Plus size={16}/></button>}
          </div>
        </div>
        <div className="max-w-[1800px] mx-auto px-6 pb-3 flex items-center justify-center gap-3 flex-wrap">
          <div className="flex p-1 rounded-xl bg-zinc-100 border border-zinc-200">
            <button onClick={()=>{setActiveTab("STATS");setFilterPos("ALL")}} className={`px-5 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all ${activeTab==="STATS"?'bg-[#E30613] text-white':'text-zinc-500 hover:text-zinc-800'}`}>{tr.misc.stats}</button>
            <button onClick={()=>{setActiveTab("PLAYERS");setFilterPos("ALL")}} className={`px-5 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all ${activeTab==="PLAYERS"?'bg-[#E30613] text-white':'text-zinc-500 hover:text-zinc-800'}`}>{tr.header.players}</button>
            <button onClick={()=>{setActiveTab("COACHES");setFilterPos("ALL")}} className={`px-5 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all ${activeTab==="COACHES"?'bg-[#E30613] text-white':'text-zinc-500 hover:text-zinc-800'}`}>{tr.header.staff}</button>
          </div>
        </div>

        </header>

      {/* ─── NEXT MATCH + FILTERS ─── */}
      {(()=>{
        const nx:any=upcomingFixtures()[0]
        const d=nx?Math.ceil((new Date(nx.date+"T00:00:00").getTime()-new Date(new Date().toDateString()).getTime())/86400000):0
        return(
      <div className="max-w-[1800px] mx-auto px-6 pt-4 pb-1 flex flex-col gap-3">
        {nx&&(
          <div className="relative rounded-2xl overflow-hidden border border-[rgba(148,170,210,.2)] px-5 py-3 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-x-6 gap-y-2 text-center" style={{background:"linear-gradient(120deg,#142c52 0%,#0b1322 62%,rgba(227,6,19,.45) 175%)"}}>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#f6c744] sm:text-left">{tr.misc.nextMatch}</span>
            <div className="flex items-center justify-center gap-x-4 gap-y-1 flex-wrap">
              <span className="flex items-center gap-2 text-[17px] font-black uppercase tracking-tight text-white">
                <CountryFlag name="Tunisia" className="w-6 h-4 rounded-sm"/>{tr.ui.tunisia} <span className="text-[#ff4f66]">{tr.misc.versus}</span> <CountryFlag name={nx.opponent} className="w-6 h-4 rounded-sm"/>{nx.opponent||tr.matchPreview.tbd}
              </span>
              <span className="text-[12px] font-bold text-white/70">{fmtDateWords(nx.date)}{nx.venue?` · ${nx.venue}`:""}</span>
            </div>
            <div className="flex items-center justify-center sm:justify-end gap-4">
              <span className="text-[13px] font-black uppercase tracking-wider text-white">{d<=0?tr.ui.dayToday:d===1?tr.ui.dayTomorrow:tr.ui.dayInDays.replace("{n}",String(d))}</span>
              <button onClick={()=>setUpcomingOpen(true)} style={{background:"#f6c744",color:"#0b1322"}} className="px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest hover:brightness-110 transition-all">{tr.misc.matchCentre}</button>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#E30613]"/>
          </div>
        )}
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <div className="flex p-1 rounded-xl bg-zinc-100 border border-zinc-200">
            {(["SENIORS","U20","U17"] as TeamCategory[]).map(c=>(
              <button key={c} onClick={()=>selectCat(c)} className={`px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all ${teamCat===c?'bg-[#E30613] text-white':'text-zinc-500 hover:text-zinc-800'}`}>
                {c==="SENIORS"?tr.header.seniors:c==="U20"?tr.header.u20:tr.header.u17}
              </button>
            ))}
          </div>
          {(canVerifyClubReport()||p.viewClubReports)&&(<>
            <div className="w-px h-6 bg-zinc-200"/>
            <button onClick={()=>setReportsOpen(true)} className="relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 transition-all">
              <ClipboardCheck size={13} className="text-[#a9822e]"/>{tr.clubReportsPage.title}
              {allClubReports.filter((r:any)=>!r.verified&&inCategory(members.find((m:any)=>m.id===r.member_id),teamCat)).length>0&&(
                <span className="ml-0.5 bg-[#E30613] text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] font-black">{allClubReports.filter((r:any)=>!r.verified&&inCategory(members.find((m:any)=>m.id===r.member_id),teamCat)).length}</span>
              )}
            </button>
          </>)}
          <div className="w-px h-6 bg-zinc-200"/>
          <div className="flex gap-1.5 flex-wrap">
            {(activeTab==="PLAYERS"?PLAYER_POSITIONS:["ALL",...COACH_POSITIONS]).map(pos=>(
              <button key={pos} onClick={()=>setFilterPos(pos)} className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all ${filterPos===pos?'bg-[#E30613] border-[#E30613] text-white':'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50'}`}>{posLabel(pos,tr)}</button>
            ))}
          </div>
        </div>
      </div>
        )
      })()}

      {/* ─── DISCIPLINE LEGEND ─── */}
      {activeTab==="PLAYERS"&&(
        <div className="max-w-[1800px] mx-auto px-6 py-2 flex items-center gap-3 flex-wrap border-b border-zinc-200">
          <div className="flex items-center gap-3 flex-wrap">
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">{tr.discipline.key}</p>
            <div className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-[3px] bg-[#f6c744] inline-block shadow-sm"/><span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">{tr.discipline.oneYellow}</span></div>
            <div className="flex items-center gap-1.5"><span className="flex -space-x-1"><span className="w-3 h-2.5 rounded-[3px] bg-[#f6c744] inline-block shadow-sm"/><span className="w-3 h-2.5 rounded-[3px] bg-[#f6c744]/70 inline-block shadow-sm"/></span><span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">{tr.discipline.twoYellows}</span></div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-2.5 rounded-[3px] bg-[#e3062c] inline-block shadow-sm"/><span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">{tr.discipline.redCard}</span></div>
          </div>
          <span className="text-[9px] text-zinc-300 italic hidden sm:block">{tr.discipline.cafRule}</span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={async()=>{if(await askConfirm(tr.ui.confirmResetCards)){setMembers((p:any[])=>p.map(m=>inCategory(m,teamCat)?{...m,yellowCards:0,redCards:0,suspended:false}:m))}}}
              className="px-2 py-1 rounded-lg border border-zinc-200 text-[8px] font-black uppercase tracking-widest text-zinc-400 hover:text-[#ff4f66] hover:border-[#e3062c]/40 hover:bg-[#e3062c]/15 transition-all">{tr.misc.reset}</button>
          </div>
        </div>
      )}

      {/* ─── STATS DASHBOARD ─── */}
      {activeTab==="STATS"&&<StatsView/>}

      {/* ─── PLAYER GRID ─── */}
      <div className="max-w-[1400px] mx-auto px-6 py-10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filtered.length===0&&(
          <div className="col-span-6 flex flex-col items-center justify-center py-24 gap-6 text-zinc-300"><User size={64}/><p className="text-[13px] font-black uppercase tracking-[0.4em]">{tr.empty.noRecords}</p></div>
        )}
        {(()=>{const numCounters: Record<string, number> = { GOALKEEPER: 0, DEFENDER: 0, MIDFIELDER: 0, FORWARD: 0, STAFF: 0 }
        return filtered.map((m,i)=>{
          const cs=getCardStatus(m)
          const counterKey=m.role==="PLAYERS" ? ((m.position||"FORWARD") in numCounters ? (m.position||"FORWARD") : "FORWARD") : "STAFF"
          const autoN = ++numCounters[counterKey]
          const n = m.jerseyNumber != null && m.jerseyNumber !== "" ? Number(m.jerseyNumber) : autoN
          return(
            <div key={m.id} onClick={()=>selectMode?toggleSelect(m.id):setSelMember(m)} onPointerEnter={()=>prefetchPassport(m)} className={`group cursor-pointer relative animate-[fadeUp_0.5s_ease-out_both] ${selectMode?'select-none':''}`} style={{animationDelay:`${i*60}ms`}}>
              {/* Logged-in player's own card: gold ring + MY CARD badge so she can spot it
                  instantly. The ring/badge mirror the card's hover transform (scale 1.07,
                  lift) or the ring would poke out from under the card on hover. */}
              {user?.role==="player"&&!!user.memberId&&m.id===user.memberId&&(
                <div className="absolute inset-0 z-[5] rounded-[0.8rem] pointer-events-none transition-all duration-[550ms] [transition-timing-function:cubic-bezier(.16,.84,.44,1)] group-hover:scale-[1.07] group-hover:-translate-y-2">
                  <div className="absolute inset-0 rounded-[0.8rem] ring-1 ring-[#f6c744]/60 shadow-[0_0_24px_rgba(246,199,68,.25)] group-hover:ring-[#f6c744] group-hover:shadow-[0_0_34px_rgba(246,199,68,.4)] transition-all duration-300"/>
                  <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#f6c744] text-[#0b1322] text-[8px] font-black uppercase tracking-[.2em] shadow-lg shadow-[#f6c744]/30">{tr.misc.myCard}</div>
                </div>
              )}
              {selectMode&&(
                <div className={`absolute top-3 left-3 z-20 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${selectedIds.includes(m.id)?'bg-[#e3062c] border-[#e3062c] text-white':'bg-[var(--c-bg)]/80 border-white/60 text-transparent'}`}>
                  <Check size={13}/>
                </div>
              )}
              {selectMode&&(
                <div className={`absolute inset-0 z-[15] rounded-2xl pointer-events-none transition-all ${selectedIds.includes(m.id)?'ring-[3px] ring-[#e3062c] bg-[#e3062c]/10':'ring-2 ring-white/30'}`}/>
              )}
              {cs&&(
                <div className={`absolute z-10 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider translate-x-3 translate-y-3 ${cs==="suspended"?'bg-red-600 text-white':'bg-yellow-400 text-yellow-900'}`}>
                  {cs==="suspended"?tr.ui.banned:tr.ui.warn}
                </div>
              )}
              <PlayerCard
                name={m.name}
                club={m.role==="PLAYERS"?m.club||"TUNISIA":m.nationality||"TUNISIA"}
                position={m.position||"PLAYER"}
                age={calculateAge(m.birthdate)}
                caps={m.role==="PLAYERS"?capsFor(m):undefined}
                goals={m.role==="PLAYERS"?goalsFor(m):undefined}
                imageSrc={getCardImages(m,imgUrls).main}
                image2Src={getCardImages(m,imgUrls).alt}
                fullPosition={m.role!=="PLAYERS"}
                license={m.role!=="PLAYERS"?m.natMatches:undefined}
                n={n}
                nationality={m.nationality}
                height={m.height}
                foot={m.foot}
                assists={m.role==="PLAYERS"?Number(m.assists)||0:undefined}
                yellows={m.yellowCards}
                reds={m.redCards}
                categoryBadge={otherCategories(m,teamCat).map(c=>catLabelT(c,tr)).join(' · ')}
                entranceDelay={i*60}
              />
            </div>
          )
        })})()}

      </div>

      {/* ─── PASSPORT SELECTION EXPORT BAR ─── */}
      {selectMode&&(
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[300] flex items-center gap-3 px-5 py-3 rounded-2xl bg-[var(--c-bg)] border border-[rgba(var(--line-rgb),.35)] shadow-2xl">
          <span className="text-[11px] font-black uppercase tracking-[.2em] text-[var(--c-cream)]">{selectedIds.length} selected</span>
          <button onClick={()=>setSelectedIds(filtered.map((m:any)=>m.id))} className="px-2.5 py-1.5 rounded-lg bg-white/10 text-[var(--c-cream)] text-[10px] font-black uppercase tracking-widest hover:bg-white/20 transition-all">{tr.misc.selectAll}</button>
          <button onClick={exportSelectedPassports} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#e3062c] text-white text-[11px] font-black uppercase tracking-widest hover:bg-red-700 transition-all"><Download size={11}/>{tr.common.export}</button>
          {(canManageUsers||p.convocation)&&<button disabled={selectedIds.length===0} onClick={sendToConvocations} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#f6c744] text-[#0c1f3d] text-[11px] font-black uppercase tracking-widest hover:brightness-110 disabled:opacity-40 transition-all"><FileText size={11}/>{lang==="fr"?"Envoyer vers les convocations":lang==="ar"?"إرسال إلى صفحة الاستدعاءات":"Send to convocation page"}</button>}
          <button onClick={exitSelectMode} className="px-2.5 py-1.5 rounded-lg bg-white/10 text-[var(--c-textMid)] text-[10px] font-black uppercase tracking-widest hover:bg-white/20 transition-all">{tr.common.cancel}</button>
          {exportMsg&&<span className="text-[10px] font-black uppercase tracking-widest text-[#f6c744]">{exportMsg}</span>}
        </div>
      )}

      {/* ═══════════════════════════════════════════
          PROFILE MODAL
      ═══════════════════════════════════════════ */}
      {selMember&&(()=>{
        const cs=getCardStatus(selMember)
        const isPlayer=selMember.role==="PLAYERS"
        // A logged-in player viewing HER OWN card gets the special "My Card"
        // treatment (gold crest accents). Teammates' and staff cards are unchanged.
        const isOwnCard=user?.role==="player"&&!!user.memberId&&selMember.id===user.memberId
        const yc=selMember.yellowCards||0
        const rc=selMember.redCards||0
        const ringPct=Math.min(yc/YELLOW_SUSPENSION,1)
        const mcode = isPlayer ? ({GOALKEEPER:"GK",DEFENDER:"DEF",MIDFIELDER:"MID",FORWARD:"FWD"} as Record<string,string>)[selMember.position] || String(selMember.position).slice(0,3) : "STAFF"
        return(
          <div className="pm-backdrop" onClick={()=>setSelMember(null)}>
            <div className={`pm-panel pm-panel-lg ${isOwnCard?'ring-1 ring-[#f6c744]/40 shadow-[0_0_60px_rgba(246,199,68,.12)]':''}`} onClick={e=>e.stopPropagation()}>

              {/* Header */}
              <div className="pm-head relative">
                {isOwnCard&&<div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#8f0319] via-[#E30613] to-[#f6c744]"/>}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={`relative w-16 h-16 shrink-0 rounded-lg overflow-hidden border ${isOwnCard?'border-[#f6c744]/50':'border-[rgba(var(--line-rgb),.2)]'} bg-[var(--c-deep)]`}>
                    {getImageSrc(selMember,imgUrls)?<img src={getImageSrc(selMember,imgUrls)} onError={e=>{(e.target as HTMLImageElement).style.display='none'}} className="w-full h-full object-cover object-top" alt=""/>:<div className="w-full h-full flex items-center justify-center text-lg font-black text-[#e3062c]/40">{mcode}</div>}
                    <div className={`absolute inset-x-0 bottom-0 h-[3px] ${isOwnCard?'bg-[#f6c744]':'bg-[#e3062c]'}`} />
                  </div>
                  {getImage2Src(selMember,imgUrls)&&getImageSrc(selMember,imgUrls)&&(
                    <div className="relative w-16 h-16 shrink-0 rounded-lg overflow-hidden border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-deep)]">
                      <img src={getImage2Src(selMember,imgUrls)} onError={e=>{(e.target as HTMLImageElement).style.display='none'}} className="w-full h-full object-cover object-top" alt=""/>
                      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#f6c744]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[var(--c-textMid)] truncate">{memberCategories(selMember).map(c=>catLabelT(c,tr)).join(' · ')}{selMember.club?` · ${selMember.club}`:""}</p>
                    <h2 className={`mt-0.5 text-[22px] leading-[1.05] font-black uppercase tracking-tight truncate ${isOwnCard?'text-transparent bg-clip-text bg-gradient-to-r from-[#f6c744] via-[#fff3c4] to-[#f6c744]':'text-[var(--c-text)]'}`}>{titleCase(selMember.name)}</h2>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded-sm text-white text-[10px] font-black uppercase tracking-[.18em] ${isOwnCard?'bg-[#f6c744] text-[#0b1322]':'bg-[#e3062c]'}`}>{mcode}</span>
                      <span className="text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textMid)]">{isPlayer?"TUNISIA WNT":tr.ui.delegationStaff}</span>
                      {isOwnCard&&<span className="px-1.5 py-0.5 rounded-sm bg-[#e3062c] text-white text-[10px] font-black uppercase tracking-[.18em]">{tr.misc.myCard}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {p.editPlayer&&<button onClick={()=>{setEditingId(selMember.id);setForm({...selMember});setSelMember(null);setIsFormOpen(true)}} className="pm-close" title={tr.common.edit}><Edit3 size={13}/></button>}
                  {p.deletePlayer&&<button onClick={async()=>{if(await askConfirm(tr.profile.delete+"?")){{setMembers(members.filter(m=>m.id!==selMember.id));setSelMember(null)}}}} className="pm-close" title={tr.common.delete}><Trash2 size={13}/></button>}
                  <button onClick={()=>setSelMember(null)} title={tr.common.close} className="pm-close"><X size={14}/></button>
                </div>
              </div>

              {/* Stat band */}
              <div className={`grid ${isPlayer?'grid-cols-5':'grid-cols-4'} border-b border-[rgba(var(--line-rgb),.12)] ${isOwnCard?'bg-[#f6c744]/[.05]':'bg-[var(--c-deep)]'} divide-x divide-[rgba(var(--line-rgb),.1)]`}>
                <div className="py-3 px-1 text-center">
                  <p className={`text-lg font-black ${isOwnCard?'text-[#f6c744]':'text-[var(--c-text)]'}`}>{calculateAge(selMember.birthdate)}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.age}</p>
                </div>
                {isPlayer&&<div className="py-3 px-1 text-center">
                  <p className={`text-lg font-black ${isOwnCard?'text-[#f6c744]':'text-[var(--c-text)]'}`}>{capsFor(selMember)||"—"}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.caps}</p>
                </div>}
                {isPlayer&&<div className="py-3 px-1 text-center">
                  <p className="text-lg font-black text-[#e3062c]">{goalsFor(selMember)}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.goals}</p>
                </div>}
                {isPlayer&&<div className="py-3 px-1 text-center">
                  <p className={`text-lg font-black ${isOwnCard?'text-[#f6c744]':'text-[var(--c-text)]'}`}>{selMember.height||"—"}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.height}</p>
                </div>}
                {isPlayer&&<div className="py-3 px-1 text-center">
                  <p className={`text-lg font-black ${isOwnCard?'text-[#f6c744]':'text-[var(--c-text)]'}`}>{selMember.foot||"R"}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.foot}</p>
                </div>}
                {!isPlayer&&<div className="py-3 px-1 text-center">
                  <p className="text-lg font-black text-[#e3062c] uppercase truncate">{posLabel(selMember.position||"COACH",tr)}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.responsibility}</p>
                </div>}
                {!isPlayer&&<div className="py-3 px-1 text-center">
                  <p className="text-lg font-black text-[#f6c744]">{selMember.natMatches||"—"}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.license}</p>
                </div>}
                {/* Was captured by the "Preferred Tactics / Formation" picker in the
                    edit form but never saved or shown anywhere — now it is. */}
                {!isPlayer&&<div className="py-3 px-1 text-center">
                  <p className="text-lg font-black text-[var(--c-text)]">{selMember.formation||"—"}</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.coach.formationShort}</p>
                </div>}
              </div>

              {/* Body */}
              <div className="pm-body pm-scroll">

                {isPlayer?(
                  (canSeePrivate(selMember)||canSeeClubReports(selMember))&&(
                    <div className="flex gap-1 -mt-1 mb-2">
                      <button onClick={()=>setProfileTab("profile")} className={`pm-chip flex-1 justify-center ${profileTab==="profile"?'pm-chip-on':''}`}>{tr.misc.profile}</button>
                      {canSeePrivate(selMember)&&<button onClick={()=>setProfileTab("medical")} className={`pm-chip flex-1 justify-center ${profileTab==="medical"?'pm-chip-on':''}`}>{tr.misc.medical}</button>}
                      {canSeeClubReports(selMember)&&<button onClick={()=>setProfileTab("club")} className={`pm-chip flex-1 justify-center ${profileTab==="club"?'pm-chip-on':''}`}>{tr.clubReports.tab}</button>}
                      {(canSeePrivate(selMember)||(isPlayer&&!!user?.perms?.manageTravel))&&<button onClick={()=>setProfileTab("passport")} className={`pm-chip flex-1 justify-center ${profileTab==="passport"?'pm-chip-on':''}`}>{tr.profile.passport}</button>}
                    </div>
                  )
                ):(
                  <div className="flex gap-1 -mt-1 mb-2">
                    <button onClick={()=>setProfileTab("profile")} className={`pm-chip flex-1 justify-center ${profileTab==="profile"?'pm-chip-on':''}`}>{tr.misc.profile}</button>
                    <button onClick={()=>setProfileTab("medical")} className={`pm-chip flex-1 justify-center ${profileTab==="medical"?'pm-chip-on':''}`}>{tr.misc.info}</button>
                  </div>
                )}

                {profileTab==="profile"&&(<>
                {/* Status banner */}
                {cs&&isPlayer&&(
                  <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[14px] font-bold ${cs==="suspended"?'pm-err':'pm-warn'}`}>
                    {cs==="suspended"?<Ban size={14}/>:<AlertTriangle size={14}/>}
                    {cs==="suspended"?tr.profile.suspended:tr.profile.oneMoreSuspended}
                  </div>
                )}

                {/* Goals scored, and against whom */}
                {isPlayer&&goalsLogFor(selMember.id).length>0&&(
                  <section>
                    <p className="pm-label mb-1.5">{tr.misc.goalsByOpponent}</p>
                    <div className="rounded-lg border border-[rgba(var(--line-rgb),.14)] bg-[var(--c-deep)] divide-y divide-[rgba(var(--line-rgb),.1)]">
                      {goalsLogFor(selMember.id).map((e:any)=>(
                        <div key={e.matchId} className="flex items-center justify-between gap-3 px-3 py-2">
                          <span className="text-[12.5px] font-bold text-[var(--c-text)] truncate">{fmtDateWords(e.date)} <span className="font-black uppercase tracking-[.14em] text-[10px] text-[var(--c-textDim)]">{tr.misc.versus}</span> {e.opponent}</span>
                          <span className="text-[12px] font-black tabular-nums text-[#e3062c] shrink-0">{e.goals}⚽</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {isPlayer&&(
                  <>
                  {/* Discipline */}
                  <section>
                    <p className="pm-label mb-1.5">{tr.misc.discipline}</p>
                    <div className="rounded-lg border border-[rgba(var(--line-rgb),.14)] bg-[var(--c-deep)] px-3 py-3.5">
                      <div className="grid grid-cols-3 divide-x divide-[rgba(var(--line-rgb),.1)]">
                        <div className="text-center">
                          <p className="text-xl font-black text-[#f6c744]">{yc}</p>
                          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.yellowCards}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-black text-[#ff4f66]">{rc}</p>
                          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.redCards}</p>
                        </div>
                        <div className="text-center">
                          <p className={`text-xl font-black ${cs==="suspended"?'text-[#ff4f66]':yc===0?'text-[#7fd6a8]':'text-[#f6c744]'}`}>{cs==="suspended"?tr.ui.discOut:yc===0?tr.ui.discClean:tr.ui.discLeft.replace("{n}",String(YELLOW_SUSPENSION-yc))}</p>
                          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.status}</p>
                        </div>
                      </div>
                      <div className="mt-3.5 h-1.5 rounded-full bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.1)] overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${cs==="suspended"?'bg-[#e3062c]':yc===0?'bg-[#f6c744]/15':'bg-[#f6c744]'}`} style={{width:`${Math.min(100,ringPct*100)}%`}}/>
                      </div>
                      <p className="mt-2 text-[9.5px] font-bold uppercase tracking-[.18em] text-[var(--c-textDim)]">{cs==="suspended"?tr.ui.suspNow:yc===YELLOW_SUSPENSION-1?tr.ui.oneMoreYellow:yc===0?tr.ui.cleanRecord:tr.ui.yellowsToSusp.replace("{n}",String(YELLOW_SUSPENSION-yc))}</p>
                    </div>
                    <div className="mt-2 rounded-lg border border-[rgba(var(--line-rgb),.1)] px-3 py-2.5 flex items-center justify-between bg-[var(--c-deep)]">
                      <span className="text-[13px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.profile.suspended}</span>
                      <span className={`px-2 py-0.5 rounded-sm text-[11px] font-black uppercase tracking-wider ${selMember.suspended?'bg-[#e3062c] text-white':'bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.18)] text-[var(--c-textDim)]'}`}>{selMember.suspended?tr.profile.yes:tr.profile.no}</span>
                    </div>
                    {selMember.fifaConnectId&&<div className="mt-2 rounded-lg border border-[rgba(var(--line-rgb),.1)] px-3 py-2.5 flex items-center justify-between bg-[var(--c-deep)]">
                      <span className="text-[13px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.form.fifaConnectId}</span>
                      <span className="text-[13px] font-black text-[var(--c-text)] tracking-wider">{selMember.fifaConnectId}</span>
                    </div>}
                  </section>
                  </>
                )}

                {/* Staff info — Profile tab: core bio only */}
                {!isPlayer&&(()=>{
                  const validYears=(selMember.history||[]).map((h:any)=>parseInt(h?.year)).filter((y:number)=>!isNaN(y)&&y>1900)
                  const sinceYear=validYears.length>0?Math.min(...validYears):null
                  return(
                  <div className="space-y-3">
                    {sinceYear&&(
                      <div className="flex justify-center">
                        <span className="text-[11px] font-black uppercase tracking-wider px-3 py-1.5 rounded-full bg-[var(--c-deep)] border border-[rgba(246,199,68,.3)] text-[#f6c744]">{tr.ui.withSince.replace("{y}",String(sinceYear))}</span>
                      </div>
                    )}
                    <div className="rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#e3062c]/10 text-[#ff4f66] flex items-center justify-center shrink-0"><Award size={14}/></span>
                        <div className="min-w-0"><p className="text-[13px] font-black text-[var(--c-text)] uppercase truncate">{posLabel(selMember.position||"COACH",tr)}</p><span className="text-[11px] text-[var(--c-textDim)] uppercase font-bold tracking-wider">{tr.profile.responsibility}</span></div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#f6c744]/10 text-[#f6c744] flex items-center justify-center shrink-0"><ShieldCheck size={14}/></span>
                        <div className="min-w-0"><p className="text-[13px] font-black text-[var(--c-text)] uppercase truncate">{selMember.natMatches||'N/A'}</p><span className="text-[11px] text-[var(--c-textDim)] uppercase font-bold tracking-wider">{tr.profile.license}</span></div>
                      </div>
                      {selMember.nationality&&<div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#2a6d4a]/15 text-[#7fd6a8] flex items-center justify-center shrink-0"><Globe size={14}/></span>
                        <CountryFlag name={selMember.nationality} className="w-6 h-[15px] rounded-sm"/>
                        <div className="min-w-0"><p className="text-[13px] font-black text-[var(--c-text)] uppercase truncate">{selMember.nationality}</p><span className="text-[11px] text-[var(--c-textDim)] uppercase font-bold tracking-wider">{tr.profile.nationality}</span></div>
                      </div>}
                      {selMember.languages&&<div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[var(--c-blue)]/15 text-[var(--c-blueSoft)] flex items-center justify-center shrink-0"><BookOpen size={14}/></span>
                        <div className="min-w-0"><p className="text-[13px] font-black text-[var(--c-text)] uppercase truncate">{selMember.languages}</p><span className="text-[11px] text-[var(--c-textDim)] uppercase font-bold tracking-wider">{tr.profile.languages}</span></div>
                      </div>}
                      {selMember.contract&&<div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[var(--c-blue)]/15 text-[var(--c-blueSoft)] flex items-center justify-center shrink-0"><Calendar size={14}/></span>
                        <div className="min-w-0"><p className="text-[13px] font-black text-[var(--c-text)] uppercase truncate">{selMember.contract}</p><span className="text-[11px] text-[var(--c-textDim)] uppercase font-bold tracking-wider">{tr.profile.contract}</span></div>
                      </div>}
                    </div>
                  </div>
                  )
                })()}

              {/* Career history */}
                <section className="mt-4">
                  <p className="pm-label mb-1.5">{tr.profile.careerHistory}</p>
                  <div className="rounded-lg border border-[rgba(var(--line-rgb),.14)] overflow-hidden">
                    {selMember.history?.filter((h:any)=>h&&h.year&&!h.year.startsWith("0000")).length>0?(
                      <div>
                        {selMember.history.filter((h:any)=>h&&h.year&&!h.year.startsWith("0000")).map((h:any,i:number)=>(
                          <div key={i} className={`flex items-center gap-2.5 px-3 py-2.5 ${i>0?'border-t border-[rgba(var(--line-rgb),.1)]':''}`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-[#f6c744] shrink-0"/>
                            <span className="text-[14px] font-black text-[#f6c744] w-12 shrink-0">{h.year}</span>
                            <span className="text-[14px] font-medium text-[var(--c-textBlue)] truncate">{h.event}</span>
                          </div>
                        ))}
                      </div>
                    ):<p className="text-[14px] text-[var(--c-textDim)] py-4 text-center">{tr.misc.noCareerHistory}</p>}
                  </div>
                </section>

                {/* Camps participated — the camps she was registered into on the
                    camp page, plus the older free-text list kept on her card. */}
                <section className="mt-4">
                  <p className="pm-label mb-1.5">{tr.misc.camps}</p>
                  <div className="rounded-lg border border-[rgba(var(--line-rgb),.14)] overflow-hidden">
                    {(()=> {
                      const legacy=(selMember.camps||[]).filter(Boolean) as string[]
                      const held=new Set<string>(legacy.map((s:string)=>String(s).trim().toLowerCase()))
                      const registered=(camps||[]).filter((c:any)=>Array.isArray(c.players)&&c.players.includes(selMember.id))
                      const registeredFresh=registered.filter((c:any)=>!held.has(String(c.name||"").trim().toLowerCase()))
                      const rows=[
                        ...registeredFresh.map((c:any)=>({
                          name:String(c.name||""),
                          when:fmtDateWords(c.arrivalDate||c.startDate||""),
                          place:!!(c.location||c.country),
                          location:[c.location,c.country].filter(Boolean).join(", "),
                        })),
                        ...legacy.map((s:string)=>({name:s,when:"",place:false,location:""})),
                      ]
                      if(rows.length===0)return <p className="text-[14px] text-[var(--c-textDim)] py-4 text-center">{tr.misc.noCamps}</p>
                      return(
                        <div>
                          {rows.map((row,i)=>(
                            <div key={i} className={`flex items-center gap-2.5 px-3 py-2.5 ${i>0?'border-t border-[rgba(var(--line-rgb),.1)]':''}`}>
                              <span className="w-1.5 h-1.5 rounded-full bg-[#e3062c] shrink-0"/>
                              <span className="text-[14px] font-medium text-[var(--c-textBlue)] truncate">{row.name}</span>
                              {row.when&&<span className="text-[12px] font-bold text-[var(--c-textFaint)] uppercase tracking-wider ml-auto shrink-0">{row.when}</span>}
                              {row.place&&<span className="text-[12px] text-[var(--c-textDim)] shrink-0 truncate">{row.location}</span>}
                            </div>
                          ))}
                        </div>
                      )
                    })()}
                  </div>
                </section>

              </>)}

              {profileTab==="club"&&isPlayer&&canSeeClubReports(selMember)&&(
                <div className="space-y-2.5">
                  {canAddClubReport(selMember)&&(
                    <button onClick={()=>{setClubReportForm(initClubReportForm);setAddClubReportOpen(true)}} className="w-full py-2 rounded-lg border border-dashed border-[#e3062c]/40 text-[14px] font-black uppercase tracking-wider text-[#ff4f66] hover:bg-[#e3062c]/5 transition-all flex items-center justify-center gap-1.5">
                      <Plus size={11}/>{tr.clubReports.logMatch}
                    </button>
                  )}
                  {clubReports.length===0&&<p className="text-[14px] text-[var(--c-textDim)] py-6 text-center">{tr.clubReports.none}</p>}
                  {clubReports.map((r:any)=>(
                    <div key={r.id} className="rounded-lg border border-[rgba(var(--line-rgb),.14)] bg-[var(--c-deep)] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[14px] font-bold text-[var(--c-text)]">{r.opponent||tr.clubReports.unknownOpponent}</p>
                          <p className="text-[14px] text-[var(--c-textMid)] mt-0.5">{r.match_date||""}{r.competition?` · ${compLabel(r.competition,r.competition,tr)}`:""}{r.position_played?` · ${r.position_played}`:""}</p>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          {typeof r.rating==="number"&&<span className="text-[13px] font-black px-2 py-1 rounded bg-[#f6c744]/15 text-[#c89a1e] border border-[#f6c744]/30">{r.rating}/10</span>}
                          {r.result&&<span className="text-[13px] font-black uppercase px-2 py-1 rounded bg-[var(--c-surface)] text-[var(--c-textDim)] border border-[rgba(var(--line-rgb),.18)]">{r.result}</span>}
                          {r.verified&&<span title={r.verified_by_username?`${tr.clubReports.verified} · ${tr.clubReports.verifiedBy} ${r.verified_by_username}`:tr.clubReports.verified} className="w-2.5 h-2.5 rounded-full bg-[#2fd46b] shadow-[0_0_8px_rgba(47,212,107,.6)] shrink-0"/>}
                        </div>
                      </div>
                      {r.did_not_play?(
                        <p className="mt-2 text-[14px] font-bold text-[var(--c-textDim)] italic">{tr.clubReports.didNotPlay}</p>
                      ):(
                        <div className="flex flex-wrap gap-3 mt-2 text-[14px] font-bold text-[var(--c-textMid)]">
                          {r.is_starting!=null&&<span className={r.is_starting?"text-[#7ec3ff]":"text-[var(--c-textDim)]"}>{r.is_starting?tr.clubReports.startedLabel:tr.clubReports.benchLabel}</span>}
                          <span>{r.minutes_played??0}&apos; {tr.clubReports.mins}</span>
                          <span className="text-[#7fd6a8]">{r.goals||0} {tr.clubReports.goals}</span>
                          <span className="text-[#7ec3ff]">{r.assists||0} {tr.clubReports.assists}</span>
                          {!!r.yellow_cards&&<span className="text-[#f6c744]">{r.yellow_cards} YC</span>}
                          {!!r.red_cards&&<span className="text-[#ff5f72]">{r.red_cards} RC</span>}
                        </div>
                      )}
                      {r.had_injury&&(
                        <div className="mt-2 rounded-lg border border-[#ff4f66]/30 bg-[#ff4f66]/10 px-2.5 py-1.5 flex items-start gap-1.5">
                          <AlertTriangle size={12} className="text-[#ff4f66] shrink-0 mt-0.5"/>
                          <p className="text-[13px] font-bold text-[#ff4f66]">{tr.clubReports.injuryFlag}{r.injury_notes?` — ${r.injury_notes}`:""}</p>
                        </div>
                      )}
                      {r.notes&&<p className="text-[14px] text-[var(--c-textMid)] mt-1.5">{r.notes}</p>}
                      {r.highlights_url&&(()=>{const embed=toEmbedUrl(r.highlights_url);return embed?(
                        <div className="mt-2 rounded-lg overflow-hidden aspect-video bg-black">
                          <iframe src={embed} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>
                        </div>
                      ):(
                        <a href={r.highlights_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[13px] font-black uppercase tracking-wider text-[#7ec3ff] hover:underline">{tr.clubReports.watchHighlights} ↗</a>
                      )})()}
                      <div className="flex items-center gap-3 mt-2">
                        {canAddClubReport(selMember)&&(
                          <button onClick={async()=>{if(await askConfirm(tr.clubReports.confirmDelete)){const{error}=await deleteClubReport(r.id);if(error){alert(tr.ui.alertFailed.replace("{e}",error));return}fetchClubReports(selMember.id).then(setClubReports)}}} className="text-[13px] font-black uppercase tracking-wider text-[#ff4f66] hover:underline">{tr.common.remove}</button>
                        )}
                        {canVerifyClubReport()&&(
                          <button onClick={async()=>{const{error}=await verifyClubReport(r.id,!r.verified,user?.username||"");if(error){alert(tr.ui.alertFailed.replace("{e}",error));return}fetchClubReports(selMember.id).then(setClubReports)}} className="text-[13px] font-black uppercase tracking-wider text-[#7fd6a8] hover:underline">{r.verified?tr.clubReports.unverify:tr.clubReports.verify}</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {profileTab==="passport"&&isPlayer&&(canSeePrivate(selMember)||canManageTravel)&&(
                <PassportCard memberId={selMember.id} expiry={passportExpiries[selMember.id]||""} canEdit={canManageTravel}
                  onSaved={v=>setPassportExpiries(e=>({...e,[selMember.id]:v}))}/>
              )}

              {profileTab==="passport"&&isPlayer&&canSeePrivate(selMember)&&(
                <div className="flex items-center justify-center py-4">
                  {selMember.passportImage?(
                    <button type="button" onClick={()=>setPassportZoom(true)} className="group relative rounded-xl border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-deep)] overflow-hidden max-w-full cursor-zoom-in" title={tr.misc2.clickZoom}>
                      <img src={getPassportSrc(selMember,imgUrls)} onError={e=>{(e.target as HTMLImageElement).style.display='none'}} alt={`${selMember.name} passport`} className="max-h-[46vh] max-w-full object-contain" style={{imageRendering:"auto"}}/>
                      <span className="absolute inset-x-0 bottom-0 py-1.5 text-[11px] font-black uppercase tracking-[.25em] text-center text-[#fff] bg-gradient-to-t from-black/80 to-transparent">{tr.profile.passport} · {titleCase(selMember.name)}</span>
                    </button>
                  ):(
                    <div className="flex flex-col items-center gap-3 py-10 text-center">
                      <span className="w-14 h-14 rounded-2xl bg-[var(--c-deep)] border border-[rgba(var(--line-rgb),.16)] flex items-center justify-center text-[var(--c-textDim)]"><IdCard color="var(--c-textDim)" size={24}/></span>
                      <p className="max-w-[260px] text-[14px] font-semibold text-[var(--c-textDim)]">{tr.profile.noPassport}</p>
                      {p.editPlayer&&<button type="button" onClick={()=>{setEditingId(selMember.id);setForm({...selMember});setSelMember(null);setIsFormOpen(true)}} className="px-3 py-1.5 rounded-lg pm-btn-soft text-[13px] font-black uppercase tracking-wider">{tr.misc.uploadScan}</button>}
                    </div>
                  )}
                </div>
              )}

              {profileTab==="medical"&&(isPlayer?(
                <div className="space-y-2.5">
                  {p.editMedical&&(
                    <button onClick={()=>{setInjForm({injury_type:"",body_part:"",severity:"moderate",occurred_on:"",expected_return:"",notes:""});setEditInjuryId(null);setAddInjuryOpen(true)}} className="w-full py-2 rounded-lg border border-dashed border-[#e3062c]/40 text-[14px] font-black uppercase tracking-wider text-[#ff4f66] hover:bg-[#e3062c]/5 transition-all flex items-center justify-center gap-1.5">
                      <Plus size={11}/>{tr.misc2.logInjury}
                    </button>
                  )}
                  {injuries.length===0&&<p className="text-[14px] text-[var(--c-textDim)] py-6 text-center">{tr.misc.noMedicalHistory}</p>}
                  {injuries.map((inj:any)=>{
                    const colors=inj.status==="active"?{bg:"bg-[#e3062c]/5",border:"border-[#e3062c]/40",text:"text-[#ff4f66]",pill:"bg-[#e3062c] text-white"}
                      :inj.status==="recovering"?{bg:"bg-[#f6c744]/5",border:"border-[#f6c744]/40",text:"text-[#f6c744]",pill:"bg-[#f6c744] text-[#0c1f3d]"}
                      :{bg:"bg-[var(--c-deep)]",border:"border-[rgba(var(--line-rgb),.14)]",text:"text-[var(--c-textMid)]",pill:"bg-[var(--c-surface)] text-[var(--c-textDim)] border border-[rgba(var(--line-rgb),.18)]"}
                    return(
                      <div key={inj.id} className={`rounded-lg border ${colors.border} ${colors.bg} p-3 ${inj.status==="recovered"?'opacity-70':''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className={`text-[14px] font-bold ${colors.text}`}>{inj.injury_type}</p>
                            <p className="text-[14px] text-[var(--c-textMid)] mt-0.5">{inj.body_part?`${inj.body_part} · `:""}{inj.occurred_on?`occurred ${fmtDateWords(inj.occurred_on)}`:""}</p>
                          </div>
                          <span className={`shrink-0 text-[14px] font-black uppercase px-2 py-1 rounded ${colors.pill}`}>{inj.status}</span>
                        </div>
                        {inj.expected_return&&<p className="text-[14px] text-[var(--c-textDim)] mt-1.5">Expected return: {fmtDateWords(inj.expected_return)}</p>}
                        {inj.notes&&<p className="text-[14px] text-[var(--c-textMid)] mt-1.5">{inj.notes}</p>}
                        <p className="text-[13px] text-[var(--c-textDim)] mt-1.5">Logged by {inj.logged_by_username||"unknown"}</p>
                        {p.editMedical&&(
                          <div className="flex gap-1.5 mt-2">
                            {inj.status==="active"&&<button onClick={()=>{updateInjuryStatus(inj.id,"recovering").then(()=>fetchInjuries(selMember.id).then(setInjuries))}} className="px-2.5 py-1 rounded-lg pm-btn-soft text-[13px] font-black uppercase tracking-wider">{tr.misc.markRecovering}</button>}
                            {inj.status!=="recovered"&&<button onClick={()=>{updateInjuryStatus(inj.id,"recovered").then(()=>fetchInjuries(selMember.id).then(setInjuries))}} className="px-2.5 py-1 rounded-lg pm-btn-ghost text-[13px] font-black uppercase tracking-wider">{tr.misc.markRecovered}</button>}
                            {/* Every report can be corrected afterwards — even a
                                recovered one stays open to fixing. */}
                            <button onClick={()=>{setInjForm({injury_type:inj.injury_type||"",body_part:inj.body_part||"",severity:inj.severity||"moderate",occurred_on:inj.occurred_on||"",expected_return:inj.expected_return||"",notes:inj.notes||""});setEditInjuryId(inj.id);setAddInjuryOpen(true)}} className="px-2.5 py-1 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-[var(--c-textBlue)] text-[13px] font-black uppercase tracking-wider hover:bg-[var(--c-surface)] transition-all inline-flex items-center gap-1"><Edit3 size={10}/>{tr.misc.modify}</button>
                            <button onClick={()=>removeInjury(inj)} className="px-2.5 py-1 rounded-lg border border-[#e3062c]/40 text-[#ff4f66] text-[13px] font-black uppercase tracking-wider hover:bg-[#e3062c]/10 transition-all inline-flex items-center gap-1"><Trash2 size={10}/>{tr.common.delete}</button>
                          </div>
                        )}
                        {(()=>{const injFiles=medFiles.filter((x:any)=>x.injury_id===inj.id);return(
                          <div className="mt-2 pt-2 border-t border-[rgba(var(--line-rgb),.12)]">
                            <p className="text-[13px] font-black uppercase tracking-wider text-[var(--c-textMid)] mb-1.5">{tr.misc.files}</p>
                            {injFiles.length===0?(
                              <p className="text-[13px] text-[var(--c-textDim)]">{tr.ui.noIrM}</p>
                            ):(
                              <div className="space-y-1.5">{injFiles.map((mf:any)=>medFileRow(mf))}</div>
                            )}
                            {p.editMedical&&(
                              <label
                                onDragOver={e=>{e.preventDefault();setMedDrag(true)}}
                                onDragLeave={()=>setMedDrag(false)}
                                onDrop={e=>{e.preventDefault();setMedDrag(false);const files=Array.from(e.dataTransfer.files||[]);if(files.length>0){(async()=>{for(const f of files)await uploadMedicalFile(f,inj.id)})()}}}
                                className={`mt-2 flex items-center justify-center gap-1.5 p-2 rounded-lg border border-dashed text-center cursor-pointer transition-all ${medDrag?'border-[#e3062c] bg-[#e3062c]/10':'border-[#e3062c]/40 hover:bg-[#e3062c]/5'}`}>
                                <input type="file" accept="image/*,.pdf" multiple className="hidden" disabled={medBusy}
                                  onChange={async e=>{const files=Array.from(e.target.files||[]);e.target.value="";for(const f of files)await uploadMedicalFile(f,inj.id)}}/>
                                <Upload size={11} className="text-[#ff4f66]"/>
                                <span className="text-[13px] font-black uppercase tracking-wider text-[#ff4f66]">{medBusy?"Uploading…":"Add IRM / PDF (drop or tap)"}</span>
                              </label>
                            )}
                          </div>
                        )})}
                      </div>
                    )
                  })}
                  {/* Files uploaded before the per-report linking (they belong to
                      no injury report) stay reachable here rather than vanishing. */}
                  {medFiles.filter((mf:any)=>!mf.injury_id).length>0&&(
                    <div className="pt-2 border-t border-[rgba(var(--line-rgb),.14)]">
                      <p className="text-[13px] font-black uppercase tracking-wider text-[var(--c-textMid)] mb-1.5">{tr.misc.otherMedicalFiles}</p>
                      <div className="space-y-1.5">{medFiles.filter((mf:any)=>!mf.injury_id).map((mf:any)=>medFileRow(mf))}</div>
                    </div>
                  )}
                </div>
              ):(()=>{
                const catMatchesPlayed=matches.filter((m:any)=>m.teamCategory===selMember.teamCategory&&m.result)
                let wins=0,draws=0,losses=0
                let biggestWin:{opponent:string,result:string,diff:number}|null=null
                catMatchesPlayed.forEach((m:any)=>{
                  const parts=(m.result||"").split("-").map((x:string)=>parseInt(x))
                  if(parts.length===2&&!isNaN(parts[0])&&!isNaN(parts[1])){
                    if(parts[0]>parts[1]){
                      wins++
                      const diff=parts[0]-parts[1]
                      if(!biggestWin||diff>biggestWin.diff)biggestWin={opponent:m.opponent,result:m.result,diff}
                    }
                    else if(parts[0]<parts[1])losses++
                    else draws++
                  }
                })
                const posGroup=(pos:string)=>{
                  const P=(pos||"").toUpperCase()
                  if(P.includes("GOAL")||P==="GK")return null
                  if(P.includes("DEF"))return "DEF"
                  if(P.includes("MID"))return "MID"
                  return "FWD"
                }
                const formationCounts:Record<string,number>={}
                catMatchesPlayed.forEach((m:any)=>{
                  const xi=(m.squad||[]).slice(0,11).map((pid:number)=>members.find((mm:any)=>mm.id===pid)).filter(Boolean)
                  if(xi.length<11)return
                  let def=0,mid=0,fwd=0
                  xi.forEach((pl:any)=>{const g=posGroup(pl.position);if(g==="DEF")def++;else if(g==="MID")mid++;else if(g==="FWD")fwd++})
                  if(def+mid+fwd===0)return
                  const shape=`${def}-${mid}-${fwd}`
                  formationCounts[shape]=(formationCounts[shape]||0)+1
                })
                const signatureFormation=Object.entries(formationCounts).sort((a,b)=>b[1]-a[1])[0]?.[0]
                const milestones:string[]=[]
                if(catMatchesPlayed.length>=50)milestones.push(tr.ui.ms50)
                else if(catMatchesPlayed.length>=20)milestones.push(tr.ui.ms20)
                if(wins>=10)milestones.push(tr.ui.ms10)
                const sortedByDate=[...catMatchesPlayed].sort((a,b)=>(a.date||"").localeCompare(b.date||""))
                if(sortedByDate.length>=5&&sortedByDate.slice(0,5).every((m:any)=>{const parts=(m.result||"").split("-").map((x:string)=>parseInt(x));return !(parts[0]<parts[1])}))milestones.push(tr.ui.msUnbeaten)
                return(
                <div className="space-y-3">
                  {selMember.bioQuote?(
                    <p className="text-[14px] italic text-[var(--c-textBlue)] text-center px-2 leading-snug">&quot;{selMember.bioQuote}&quot;</p>
                  ):(
                    <p className="text-[13px] text-[var(--c-textDim)] text-center px-2 italic">{tr.misc.noPhilosophy}</p>
                  )}
                  <div className="grid grid-cols-3 divide-x divide-[rgba(var(--line-rgb),.1)] rounded-lg border border-[rgba(var(--line-rgb),.14)] bg-[var(--c-deep)] overflow-hidden">
                    <div className="py-3.5 text-center">
                      <p className="text-xl font-black text-[var(--c-text)]">{String(catMatchesPlayed.length).padStart(2,'0')}</p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.overseen}</p>
                    </div>
                    <div className="py-3.5 text-center">
                      <p className="text-xl font-black"><span className="text-[#7fd6a8]">{wins}</span><span className="text-[var(--c-textDim)] mx-0.5">-</span><span className="text-[var(--c-textBlue)]">{draws}</span><span className="text-[var(--c-textDim)] mx-0.5">-</span><span className="text-[#ff4f66]">{losses}</span></p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.wdl}</p>
                    </div>
                    <div className="py-3.5 text-center">
                      <p className="text-xl font-black text-[#f6c744]">{catMatchesPlayed.length>0?Math.round((wins/catMatchesPlayed.length)*100):0}%</p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--c-textMid)]">{tr.misc.winRate}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[rgba(227,6,44,.35)] bg-[#e3062c]/5 p-3 text-[var(--c-text)]">
                      <p className="text-[11px] font-black uppercase tracking-wider text-[#ff4f66]">{tr.misc.biggestWin}</p>
                      {biggestWin?(()=>{const bw=biggestWin as {opponent:string,result:string,diff:number};return(<>
                        <p className="text-lg font-black mt-0.5 text-[#ff4f66]">{bw.result}</p>
                        <p className="text-[12px] font-bold text-[var(--c-textBlue)] truncate flex items-center gap-1.5"><span className="italic shrink-0">vs</span><CountryFlag name={bw.opponent} className="w-4 h-2.5 rounded-[2px]"/><span className="truncate">{bw.opponent}</span></p>
                      </>)})():(
                        <p className="text-[12px] font-bold text-[var(--c-textDim)] mt-1.5">{tr.misc.noWins}</p>
                      )}
                    </div>
                    <div className="rounded-lg border border-[rgba(246,199,68,.35)] bg-[#f6c744]/5 p-3 text-[var(--c-text)] flex flex-col justify-center text-center">
                      <p className="text-[11px] font-black uppercase tracking-wider text-[#f6c744]">{tr.misc.preferredFormation}</p>
                      <p className="text-lg font-black mt-0.5 text-[#f6c744]">{signatureFormation||"—"}</p>
                    </div>
                  </div>

                  {milestones.length>0&&(
                    <div className="flex flex-wrap gap-1.5">
                      {milestones.map(ms=>(
                        <span key={ms} className="text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[var(--c-deep)] border border-[rgba(246,199,68,.3)] text-[#f6c744]"><span className="mr-1">◆</span>{ms}</span>
                      ))}
                    </div>
                  )}
                </div>
                )
              })())}

              </div>
            </div>
          </div>
        )
      })()}

      {/* ═══════════════════════════════════════════
          LOG INJURY FORM
      ═══════════════════════════════════════════ */}
      {addInjuryOpen&&selMember&&(()=>{
        return(
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight">{editInjuryId?"Modify":"Log"} Injury — {selMember.name}</h2>
              <button onClick={()=>setAddInjuryOpen(false)} title={tr.common.close} className="p-1.5 rounded-lg hover:bg-zinc-100"><X size={18}/></button>
            </div>
            <input placeholder={tr.misc2.injuryTypePh} value={injForm.injury_type} onChange={e=>setInjForm({...injForm,injury_type:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
            <input placeholder={tr.misc2.bodyPartPh} value={injForm.body_part} onChange={e=>setInjForm({...injForm,body_part:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1.5">{tr.misc.severity}</p>
              <div className="flex gap-1.5">
                {["minor","moderate","severe"].map(sev=>(
                  <button key={sev} type="button" onClick={()=>setInjForm({...injForm,severity:sev})} className={`flex-1 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${injForm.severity===sev?'bg-[#E30613] text-white':'bg-zinc-100 text-zinc-500 hover:bg-zinc-200/60'}`}>{sev}</button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <div className="flex-1"><DatePicker variant="zinc" value={injForm.occurred_on} onChange={(v)=>setInjForm({...injForm,occurred_on:v})} placeholder={tr.misc2.dateOccurredPh}/></div>
              <div className="flex-1"><DatePicker variant="zinc" value={injForm.expected_return} onChange={(v)=>setInjForm({...injForm,expected_return:v})} placeholder={tr.misc2.expectedReturnPh}/></div>
            </div>
            <textarea placeholder={tr.misc2.notesOptPh} value={injForm.notes} onChange={e=>setInjForm({...injForm,notes:e.target.value})} rows={2} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none resize-none"/>
            <div className="flex gap-2 pt-1">
              <button onClick={()=>setAddInjuryOpen(false)} className="flex-1 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-zinc-300 bg-zinc-100">{tr.common.cancel}</button>
              <button onClick={()=>{
                if(!injForm.injury_type.trim()){alert(tr.ui.alertEnterInjury);return}
                const save=async()=>{
                  const res=editInjuryId!=null
                    ?await updateInjury(editInjuryId,{
                        injury_type:injForm.injury_type.trim(),
                        body_part:injForm.body_part.trim()||null,
                        severity:injForm.severity,
                        occurred_on:injForm.occurred_on||null,
                        expected_return:injForm.expected_return||null,
                        notes:injForm.notes.trim()||null,
                      })
                    :await addInjury(selMember.id,injForm)
                  if(res.error){alert(tr.ui.alertFailed.replace("{e}",res.error));return}
                  setAddInjuryOpen(false);setEditInjuryId(null)
                  setInjForm({injury_type:"",body_part:"",severity:"moderate",occurred_on:"",expected_return:"",notes:""})
                  fetchInjuries(selMember.id).then(setInjuries)
                }
                save()
              }} className="flex-[2] py-2.5 bg-[#E30613] text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-lg hover:scale-[1.02] transition-all">{tr.common.save}</button>
            </div>
          </div>
        </div>
      )})()}

      {addClubReportOpen&&selMember&&(()=>{
        const setN=(k:string,v:string)=>setClubReportForm({...clubReportForm,[k]:v.replace(/[^0-9]/g,"")})
        const setRating=(v:string)=>{
          const cleaned=v.replace(/[^0-9.]/g,"")
          const n=parseFloat(cleaned)
          if(cleaned!==""&&!isNaN(n)&&n>10)return
          setClubReportForm({...clubReportForm,rating:cleaned})
        }
        // Competitions are picked from a short list; anything not on it is typed
        // after choosing "Other". Positions are tapped, not typed, and several
        // can be picked — the stored text is the picked labels joined with " / ".
        const compOptions=[{value:tr.clubReports.compOptionLeague,label:tr.clubReports.compOptionLeague},
          {value:tr.clubReports.compOptionCup,label:tr.clubReports.compOptionCup},
          {value:tr.clubReports.compOptionChampions,label:tr.clubReports.compOptionChampions},
          {value:tr.clubReports.compOptionFriendly,label:tr.clubReports.compOptionFriendly},
          {value:"__other__",label:tr.clubReports.compOptionOther}]
        const compStd=compOptions.slice(0,4).map(o=>o.value)
        const compValue=compStd.includes(clubReportForm.competition)?clubReportForm.competition:(clubReportForm.competition?"__other__":"")
        const posOptions=[tr.clubReports.posGk,tr.clubReports.posRb,tr.clubReports.posCb,tr.clubReports.posLb,tr.clubReports.posDm,tr.clubReports.posCm,tr.clubReports.posAm,tr.clubReports.posRw,tr.clubReports.posLw,tr.clubReports.posSt]
        const chosenPos=String(clubReportForm.position_played||"").split(" / ").filter(Boolean)
        const togglePos=(posLabel:string)=>setClubReportForm({...clubReportForm,
          position_played:chosenPos.includes(posLabel)?chosenPos.filter(x=>x!==posLabel).join(" / "):[...chosenPos,posLabel].join(" / ")})
        return(
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight">{tr.clubReports.logMatch} — {selMember.name}</h2>
              <button onClick={()=>setAddClubReportOpen(false)} title={tr.common.close} className="p-1.5 rounded-lg hover:bg-zinc-100"><X size={18}/></button>
            </div>
            <DatePicker variant="zinc" value={clubReportForm.match_date} onChange={(v)=>setClubReportForm({...clubReportForm,match_date:v})} placeholder={tr.form.date}/>
            <input placeholder={tr.clubReports.opponentPh} value={clubReportForm.opponent} onChange={e=>setClubReportForm({...clubReportForm,opponent:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.competitionLabel}</p>
              <Select value={compValue} onChange={v=>setClubReportForm({...clubReportForm,competition:v})}
                options={compOptions} placeholder={tr.clubReports.competitionPh} className="mb-1.5"/>
              {compValue==="__other__"&&<input placeholder={tr.clubReports.competitionOtherPh} value={clubReportForm.competitionOther||""} onChange={e=>setClubReportForm({...clubReportForm,competitionOther:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>}
            </div>
            <input placeholder={tr.clubReports.resultPh} value={clubReportForm.result} onChange={e=>setClubReportForm({...clubReportForm,result:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.playedQuestion}</p>
              <div className="flex gap-2">
                <button type="button" onClick={()=>setClubReportForm({...clubReportForm,did_not_play:"no"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.did_not_play==="no"?"bg-[#E30613] border-[#E30613] text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.playedYes}</button>
                <button type="button" onClick={()=>setClubReportForm({...clubReportForm,did_not_play:"yes"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.did_not_play==="yes"?"bg-[#E30613] border-[#E30613] text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.playedNo}</button>
              </div>
            </div>
            {clubReportForm.did_not_play!=="yes"&&(<>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.positionLabel}</p>
                <div className="flex flex-wrap gap-1.5">
                  {posOptions.map(posLabel=>(
                    <button key={posLabel} type="button" onClick={()=>togglePos(posLabel)}
                      className={`px-2.5 py-1.5 rounded-lg text-[12px] font-black uppercase tracking-wide transition-all ${chosenPos.includes(posLabel)?'bg-[#E30613] border border-[#E30613] text-white':'bg-zinc-50 border border-zinc-200 text-zinc-500 hover:border-[#E30613]/40'}`}>
                      {posLabel}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.mins}</p>
                  <input inputMode="numeric" placeholder="0" value={clubReportForm.minutes_played} onChange={e=>setN("minutes_played",e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.goals}</p>
                  <input inputMode="numeric" placeholder="0" value={clubReportForm.goals} onChange={e=>setN("goals",e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.assists}</p>
                  <input inputMode="numeric" placeholder="0" value={clubReportForm.assists} onChange={e=>setN("assists",e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">YC</p>
                    <input inputMode="numeric" placeholder="0" value={clubReportForm.yellow_cards} onChange={e=>setN("yellow_cards",e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                  </div>
                  <div className="flex-1">
                    <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">RC</p>
                    <input inputMode="numeric" placeholder="0" value={clubReportForm.red_cards} onChange={e=>setN("red_cards",e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.startingQuestion}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={()=>setClubReportForm({...clubReportForm,is_starting:"yes"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.is_starting==="yes"?"bg-[#E30613] border-[#E30613] text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.startedLabel}</button>
                  <button type="button" onClick={()=>setClubReportForm({...clubReportForm,is_starting:"no"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.is_starting==="no"?"bg-[#E30613] border-[#E30613] text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.benchLabel}</button>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.ratingLabel}</p>
                <input inputMode="decimal" placeholder={tr.clubReports.ratingPh} value={clubReportForm.rating} onChange={e=>setRating(e.target.value)} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.highlightsLabel}</p>
                <input placeholder={tr.clubReports.highlightsPh} value={clubReportForm.highlights_url} onChange={e=>setClubReportForm({...clubReportForm,highlights_url:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1">{tr.clubReports.injuryQuestion}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={()=>setClubReportForm({...clubReportForm,had_injury:"no"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.had_injury==="no"?"bg-zinc-800 border-zinc-800 text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.noLabel}</button>
                  <button type="button" onClick={()=>setClubReportForm({...clubReportForm,had_injury:"yes"})} className={`flex-1 py-2 rounded-lg border text-[13px] font-black uppercase tracking-wider transition-all ${clubReportForm.had_injury==="yes"?"bg-[#ff4f66] border-[#ff4f66] text-white":"bg-zinc-50 border-zinc-200 text-zinc-500"}`}>{tr.clubReports.yesLabel}</button>
                </div>
              </div>
              {clubReportForm.had_injury==="yes"&&(
                <textarea placeholder={tr.clubReports.injuryNotesPh} value={clubReportForm.injury_notes} onChange={e=>setClubReportForm({...clubReportForm,injury_notes:e.target.value})} rows={2} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-[#ff4f66]/40 text-[13px] font-bold outline-none resize-none"/>
              )}
            </>)}
            <textarea placeholder={tr.clubReports.notesPh} value={clubReportForm.notes} onChange={e=>setClubReportForm({...clubReportForm,notes:e.target.value})} rows={2} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[13px] font-bold outline-none resize-none"/>
            <div className="flex gap-2 pt-1">
              <button onClick={()=>setAddClubReportOpen(false)} className="flex-1 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-zinc-300 bg-zinc-100">{tr.common.cancel}</button>
              <button onClick={async()=>{
                if(!clubReportForm.opponent.trim()){alert(tr.clubReports.needOpponent);return}
                const didNotPlay=clubReportForm.did_not_play==="yes"
                const {error}=await addClubReport(selMember.id,{
                  match_date:clubReportForm.match_date||undefined,
                  opponent:clubReportForm.opponent.trim(),
                  competition:(clubReportForm.competition==="__other__"?clubReportForm.competitionOther.trim():clubReportForm.competition.trim())||undefined,
                  did_not_play:didNotPlay,
                  minutes_played:didNotPlay?0:(clubReportForm.minutes_played?parseInt(clubReportForm.minutes_played,10):undefined),
                  goals:didNotPlay?0:(clubReportForm.goals?parseInt(clubReportForm.goals,10):0),
                  assists:didNotPlay?0:(clubReportForm.assists?parseInt(clubReportForm.assists,10):0),
                  yellow_cards:didNotPlay?0:(clubReportForm.yellow_cards?parseInt(clubReportForm.yellow_cards,10):0),
                  red_cards:didNotPlay?0:(clubReportForm.red_cards?parseInt(clubReportForm.red_cards,10):0),
                  result:clubReportForm.result.trim()||undefined,
                  notes:clubReportForm.notes.trim()||undefined,
                  position_played:didNotPlay?undefined:(clubReportForm.position_played.trim()||undefined),
                  is_starting:didNotPlay?undefined:(clubReportForm.is_starting?clubReportForm.is_starting==="yes":undefined),
                  rating:didNotPlay?undefined:(clubReportForm.rating?parseFloat(clubReportForm.rating):undefined),
                  highlights_url:didNotPlay?undefined:(clubReportForm.highlights_url.trim()||undefined),
                  had_injury:didNotPlay?undefined:(clubReportForm.had_injury?clubReportForm.had_injury==="yes":undefined),
                  injury_notes:didNotPlay?undefined:(clubReportForm.injury_notes.trim()||undefined),
                })
                if(error){alert(tr.ui.alertFailed.replace("{e}",error));return}
                setAddClubReportOpen(false)
                setClubReportForm(initClubReportForm)
                fetchClubReports(selMember.id).then(setClubReports)
              }} className="flex-[2] py-2.5 bg-[#E30613] text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-lg hover:scale-[1.02] transition-all">{tr.common.save}</button>
            </div>
          </div>
        </div>
      )})()}

      {/* ═══════════════════════════════════════════
          ADD / EDIT MEMBER MODAL
      ═══════════════════════════════════════════ */}
      {isFormOpen&&(
        <div className="pm-backdrop" style={{zIndex:200}}>
          <div className="pm-panel pm-panel-md">
            <div className="pm-head">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="pm-tick"/>
                <div className="min-w-0">
                  <h2 className="pm-title truncate">{editingId?tr.form.update:tr.form.newEntry}</h2>
                  <p className="pm-sub">{catLabelT(teamCat,tr)} · {activeTab==="STATS"?tr.misc.stats:activeTab==="PLAYERS"?tr.header.players:tr.header.staff}</p>
                </div>
              </div>
              <button onClick={()=>setIsFormOpen(false)} title={tr.common.close} className="pm-close"><X size={14}/></button>
            </div>
            <form onSubmit={saveForm} className="pm-body">
              <CvImport role={activeTab==="COACHES"?"COACHES":"PLAYERS"} form={form} setForm={setForm}/>
              <div className="relative">
                <div onClick={()=>fileRef.current?.click()} {...portraitDrop.dropProps} className={`flex flex-col items-center gap-2 py-5 rounded-lg border border-dashed cursor-pointer bg-[var(--c-deep)] transition-all ${portraitDrop.isDragging?'border-[#e3062c] bg-[#e3062c]/10 scale-[1.01]':'border-[rgba(var(--line-rgb),.25)] hover:border-[#e3062c]/60'}`}>
                  <input type="file" ref={fileRef} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)handlePortraitFile(f)}}
className="hidden" accept="image/jpeg,image/png,image/gif"/>
                  {form.image?<img src={form.imagePath?(imgUrls[String(form.imagePath)]||form.image):form.image} onError={e=>{const t=e.target as HTMLImageElement;if(t.src!==t.getAttribute('data-fallback')){t.setAttribute('data-fallback','/placeholder.jpg');t.src='/placeholder.jpg'}}} className="w-14 h-14 rounded-lg object-cover" alt=""/>:<Camera size={20} className="text-[var(--c-textDim)]"/>}
                  <span className="text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textMid)]">{tr.form.portraitUpload}</span>
                </div>
                {form.image&&<button type="button" onClick={e=>{e.stopPropagation();setForm({...form,image:""})}} className="absolute -top-1 -right-1 p-1.5 bg-[#e3062c] text-white rounded-full"><Trash2 size={11}/></button>}
              </div>
              <div className="relative mt-3">
                <div onClick={()=>fileRef2.current?.click()} {...celebrationDrop.dropProps} className={`flex flex-col items-center gap-2 py-4 rounded-lg border border-dashed cursor-pointer bg-[var(--c-deep)] transition-all ${celebrationDrop.isDragging?'border-[#e3062c] bg-[#e3062c]/10 scale-[1.01]':'border-[rgba(var(--line-rgb),.25)] hover:border-[#e3062c]/60'}`}>
                  <input type="file" ref={fileRef2} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)handleCelebrationFile(f)}} className="hidden" accept="image/jpeg,image/png,image/gif"/>
                  {form.image2?<img src={form.image2Path?(imgUrls[String(form.image2Path)]||form.image2):form.image2} onError={e=>{const t=e.target as HTMLImageElement;if(t.src!==t.getAttribute('data-fallback')){t.setAttribute('data-fallback','/placeholder.jpg');t.src='/placeholder.jpg'}}} className="w-14 h-14 rounded-lg object-cover" alt=""/>:<Camera size={20} className="text-[var(--c-textDim)]"/>}
                  <span className="text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textMid)]">{tr.form.celebrationUpload}</span>
                </div>
                {form.image2&&<button type="button" onClick={e=>{e.stopPropagation();setForm({...form,image2:"",image2Path:""})}} className="absolute -top-1 -right-1 p-1.5 bg-[#e3062c] text-white rounded-full"><Trash2 size={11}/></button>}
              </div>
              {activeTab==="PLAYERS"&&(
                <div className="relative mt-3">
                  <div onClick={()=>passRef.current?.click()} {...passportDrop.dropProps} className={`flex flex-col items-center gap-2 py-4 rounded-lg border border-dashed cursor-pointer bg-[var(--c-deep)] transition-all ${passportDrop.isDragging?'border-[#f6c744] bg-[#f6c744]/10 scale-[1.01]':'border-[rgba(var(--line-rgb),.25)] hover:border-[#f6c744]/60'}`}>
                    <input type="file" ref={passRef} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)handlePassportFile(f)}}
 className="hidden" accept="image/jpeg,image/png"/>
                    {form.passportImage?<img src={getPassportSrc(form,imgUrls)} onError={e=>{const t=e.target as HTMLImageElement;if(t.src!==t.getAttribute('data-fallback')){t.setAttribute('data-fallback','/placeholder.jpg');t.src='/placeholder.jpg'}}} className="max-h-24 rounded-lg object-contain" alt=""/>:<IdCard size={20} className="text-[var(--c-textDim)]"/>}
                    <span className="text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textMid)]">{tr.form.passportUpload}</span>
                  </div>
                  {form.passportImage&&<button type="button" onClick={e=>{e.stopPropagation();setForm({...form,passportImage:""})}} className="absolute -top-1 -right-1 p-1.5 bg-[#e3062c] text-white rounded-full"><Trash2 size={11}/></button>}
                </div>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="col-span-2"><input placeholder={tr.form.fullName} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className="pm-field" required/></div>
                <input placeholder={tr.form.clubTeam} value={form.club} onChange={e=>setForm({...form,club:e.target.value})} className="pm-field"/>
                <AgeCalendar value={form.birthdate} onChange={v=>setForm({...form,birthdate:v})} placeholder={tr.form.date}/>
              </div>
              {activeTab==="PLAYERS"?(
                <>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Select value={form.position} onChange={v=>setForm({...form,position:v})} placeholder={tr.form.position} required
                      options={PLAYER_POSITIONS.filter(p=>p!=="ALL").map(p=>({value:p,label:posLabel(p,tr)}))}/>
                    <JerseyScale value={form.jerseyNumber} onChange={v=>setForm({...form,jerseyNumber:v})} placeholder={tr.form.jersey}/>
                    <input placeholder={tr.form.heightCm} value={form.height} onChange={e=>setForm({...form,height:e.target.value})} className="pm-field"/>
                    {(()=>{
                      // Show the total including matches played since the app
                      // started; typing a new total adjusts the stored number,
                      // so the two never count the same match twice.
                      const extra=capsFor({...form,role:"PLAYERS",teamCategory:form.teamCategory||teamCat,natMatches:0})
                      const shown=(Number(form.natMatches)||0)+extra
                      return <input placeholder={tr.form.caps} value={shown||""} inputMode="numeric"
                        onChange={e=>{const n=parseInt(e.target.value.replace(/\D/g,""),10)||0;setForm({...form,natMatches:String(Math.max(0,n-extra))})}} className="pm-field"/>
                    })()}
                    <div className="grid grid-cols-2 gap-3">
                      <input placeholder={tr.form.goals} value={form.goals} onChange={e=>setForm({...form,goals:e.target.value})} className="pm-field"/>
                      <input placeholder={tr.form.assists} value={form.assists} onChange={e=>setForm({...form,assists:e.target.value})} className="pm-field"/>
                    </div>
                    <input placeholder={tr.form.fifaConnectId} value={form.fifaConnectId||""} onChange={e=>setForm({...form,fifaConnectId:e.target.value})} className="pm-field col-span-2"/>
                    <div className="col-span-2">
                      <p className="pm-label mb-1.5">{tr.form.alsoPlaysIn}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {CATEGORIES.filter(c=>c!==(form.teamCategory||teamCat)).map(c=>{
                          const current:string[]=Array.isArray(form.otherCategories)?form.otherCategories:[]
                          const active=current.includes(c)
                          return <button type="button" key={c}
                            onClick={()=>setForm({...form,otherCategories:active?current.filter(x=>x!==c):[...current,c]})}
                            className={`pm-chip ${active?'pm-chip-on':''}`}>{catLabelT(c,tr)}</button>
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pm-tile">
                    <p className="pm-label flex items-center gap-1.5"><AlertTriangle size={10} className="text-[#f6c744]"/> {tr.form.discipline}</p>
                    <div className="grid grid-cols-3 gap-2">
                      <div><label className="pm-label">{tr.form.yellowCards}</label><NumberStepper min={0} max={10} accent="text-[#f6c744]" value={form.yellowCards} onChange={v=>setForm({...form,yellowCards:v})}/></div>
                      <div><label className="pm-label">{tr.form.redCards}</label><NumberStepper min={0} max={5} accent="text-[#e3062c]" value={form.redCards} onChange={v=>setForm({...form,redCards:v})}/></div>
                      <div><label className="pm-label">{tr.form.suspended}</label><button type="button" onClick={()=>setForm({...form,suspended:!form.suspended})} className={`pm-chip pm-field justify-start ${form.suspended?'pm-chip-on':''}`}>{form.suspended?tr.profile.yes:tr.profile.no}</button></div>
                    </div>
                  </div>
                </>
              ):(
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Select className="col-span-2" value={form.position} onChange={v=>setForm({...form,position:v})} placeholder={tr.form.coachingRole} required
                    options={COACH_POSITIONS.map(p=>({value:p,label:posLabel(p,tr)}))}/>
                  <Select value={form.natMatches} onChange={v=>setForm({...form,natMatches:v})} placeholder={tr.form.license}
                    options={CAF_LICENSES.map(l=>({value:l,label:l}))}/>
                  <input placeholder={tr.form.nationality} value={form.nationality} onChange={e=>setForm({...form,nationality:e.target.value})} className="pm-field"/>
                  <div className="col-span-2 pm-tile">
                    <p className="pm-label">{tr.ui.prefTactics}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.keys(FORMATIONS).map(f=>(
                        <button key={f} type="button" onClick={()=>setForm({...form,formation:form.formation===f?"":f})}
                          className={`pm-chip ${form.formation===f?'pm-chip-on':''}`}>{f}</button>
                      ))}
                    </div>
                    {form.formation&&<p className="text-[10px] font-black text-[var(--c-red)] uppercase ml-2 mt-1.5 tracking-tight">{tr.ui.prefers.replace("{f}",form.formation)}</p>}
                  </div>
                  <input placeholder={tr.form.languages} value={form.languages} onChange={e=>setForm({...form,languages:e.target.value})} className="pm-field"/>
                  <div className="col-span-2">
                    <div className="flex flex-wrap gap-1.5">
                      {LANGUAGES.map(l=>{
                        const sel=(form.languages||"").split(",").map((s:string)=>s.trim()).includes(l)
                        return(
                          <button key={l} type="button" onClick={()=>{
                            const current=(form.languages||"").split(",").map((s:string)=>s.trim()).filter(Boolean)
                            const next=sel?current.filter((s:string)=>s!==l):[...current,l]
                            setForm({...form,languages:next.join(", ")})
                          }} className={`pm-chip ${sel?'pm-chip-on':''}`}>{l}</button>
                        )
                      })}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <textarea placeholder={tr.misc2.coachingPhilosophyPh} value={form.bioQuote||""} onChange={e=>setForm({...form,bioQuote:e.target.value})} rows={2} maxLength={140} className="pm-field resize-none"/>
                  </div>
                  <input placeholder={tr.form.contract} value={form.contract} onChange={e=>setForm({...form,contract:e.target.value})} className="pm-field"/>
                </div>
              )}
              {/* History */}
              <div className="mt-3 pm-tile space-y-2">
                <p className="pm-label flex items-center gap-1.5"><Briefcase size={10}/> {tr.form.history}</p>
                <div className="max-h-[80px] overflow-y-auto space-y-1.5">
                  {form.history?.map((h:any,i:number)=>(
                    <div key={i} className="flex gap-1.5">
                      <input placeholder={tr.form.year} value={h.year} onChange={e=>{const nh=[...form.history];nh[i].year=e.target.value;setForm({...form,history:nh})}} className="w-16 pm-field py-1.5 text-[12px]"/>
                      <input placeholder={tr.form.event} value={h.event} onChange={e=>{const nh=[...form.history];nh[i].event=e.target.value;setForm({...form,history:nh})}} className="flex-1 pm-field py-1.5 text-[12px]"/>
                      <button type="button" onClick={()=>setForm({...form,history:form.history.filter((_:any,idx:number)=>idx!==i)})} className="p-1 text-[var(--c-textMid)] hover:text-red-400"><X size={11}/></button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={()=>setForm({...form,history:[...(form.history||[]),{year:"",event:""}]})} className="w-full py-2 border border-dashed border-[#e3062c]/30 rounded-lg text-[9px] font-black text-[#e3062c] hover:bg-[#e3062c]/8 uppercase tracking-widest transition-all">{tr.form.addEntry}</button>
              </div>
              <div className="pt-1 flex gap-2">
                <button type="button" onClick={()=>setIsFormOpen(false)} className="pm-btn pm-btn-ghost flex-1 py-2.5">{tr.form.cancel}</button>
                <button type="submit" className="pm-btn pm-btn-red flex-[2] py-2.5">{tr.form.saveRecord}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          PASSPORT ZOOM LIGHTBOX
      ═══════════════════════════════════════════ */}
      {passportZoom&&selMember?.passportImage&&(
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-black/90" onClick={()=>setPassportZoom(false)}>
          <button onClick={()=>setPassportZoom(false)} title={tr.common.close} className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 text-white hover:bg-[#e3062c] transition-all"><X size={18}/></button>
          <img src={getPassportSrc(selMember,imgUrls)} alt={`${selMember.name} passport`} className="max-h-[92vh] max-w-[92vw] object-contain rounded-lg shadow-2xl" onClick={e=>e.stopPropagation()}/>
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[11px] font-black uppercase tracking-[.3em] text-white/70">{tr.profile.passport} · {titleCase(selMember.name)}</p>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          PENDING USERS REVIEW
      ═══════════════════════════════════════════ */}
      {pendingReviewOpen&&(
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-200 shrink-0">
              <div>
                <h2 className="text-2xl font-black uppercase tracking-tight">{tr.users.pendingTitle}</h2>
                <p className="text-[10px] font-black text-[#E30613] uppercase tracking-[0.3em] mt-0.5">{pendingCount} {tr.users.awaitingReview}</p>
              </div>
              <button onClick={()=>setPendingReviewOpen(false)} title={tr.common.close} className="p-2 rounded-xl border border-zinc-200 hover:bg-red-500 hover:text-white transition-all"><X size={18}/></button>
            </div>
            <div className="p-6 space-y-5 overflow-y-auto">
              {pendingUsers.map((u)=>{
                const allUsers=fetchedUsers
                const realIdx=allUsers.findIndex(x=>x.username===u.username)
                const togglePerm=(perm:keyof UserPerms)=>{
                  updateProfile(u.username,{permissions:{...allUsers[realIdx].perms,[perm]:!allUsers[realIdx].perms[perm]}}).then(reloadProfiles)
                }
                const doApprove=async()=>{
                  const res=await updateProfile(u.username,{status:"active"})
                  if(res.error){alert(tr.ui.alertApproveFailed.replace("{e}",res.error));return}
                  await reloadProfiles()
                }
                const doHold=()=>{ setPendingReviewOpen(false) }
                const doDelete=async()=>{
                  if(!(await askConfirm(tr.ui.confirmDeleteReg.replace("{u}",u.username))))return
                  const res=await deleteProfile(u.username)
                  if(res.error){alert(tr.ui.alertDeleteFailed.replace("{e}",res.error));return}
                  await reloadProfiles()
                }
                return(
                  <div key={u.username} className="rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
                    <div className="p-5 pb-4 border-b border-zinc-200">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-[#E30613]/10 border border-[#E30613]/20 flex items-center justify-center"><User size={22} className="text-[#E30613]"/></div>
                        <div>
                          <p className="text-lg font-black uppercase leading-tight">{u.firstName} {u.lastName}</p>
                          <p className="text-[11px] font-medium tracking-wide text-zinc-500">@{u.username}</p>
                          <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">{tr.users.awaitingYourReview}</p>
                        </div>
                      </div>
                    </div>
                    <div className="p-5 space-y-4">
                      <p className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">{tr.users.assignPermissions}</p>
                      <div className="flex flex-wrap gap-2">
                        {PERM_KEYS.map((key)=>{
                          const on=allUsers[realIdx]?.perms[key]
                          return(
                            <button key={key} onClick={()=>togglePerm(key)}
                              className={`px-3.5 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider border transition-all ${on?'bg-[#E30613] border-[#E30613] text-white shadow-md shadow-[#E30613]/30':'bg-white border-zinc-200 text-zinc-500 hover:border-[#E30613]/30'}`}>
                              {on&&<Check size={10} className="inline mr-1"/>}{tr.perms[key]}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="flex gap-3 px-5 pb-5">
                      <button onClick={doApprove} className="flex-1 py-3 rounded-full bg-[#E30613] text-white text-[10px] font-black uppercase tracking-wider hover:bg-red-700 transition-all shadow-lg shadow-[#E30613]/30"><Check size={12} className="inline mr-1.5"/>{tr.users.saveAndApprove}</button>
                      <button onClick={doHold} className="flex-1 py-3 rounded-xl border border-zinc-300 bg-white text-zinc-500 text-[10px] font-black uppercase tracking-wider hover:bg-zinc-100 transition-all">{tr.common.hold}</button>
                      <button onClick={doDelete} className="py-3 px-4 rounded-xl border border-[#e3062c]/40 text-[#ff4f66] text-[10px] font-black uppercase tracking-wider hover:bg-[#e3062c]/15 transition-all"><Trash2 size={12}/></button>
                    </div>
                  </div>
                )
              })}
              {pendingCount===0&&(
                <div className="flex flex-col items-center justify-center py-16 gap-4 text-zinc-300">
                  <Bell size={48}/>
                  <p className="text-[13px] font-black uppercase tracking-[0.3em]">{tr.common.noPendingUsers}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          PENDING MATCHES REVIEW
      ═══════════════════════════════════════════ */}
      {pendingMatchesOpen&&(
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-200 shrink-0">
              <div>
                <h2 className="text-2xl font-black uppercase tracking-tight">{tr.match.pendingTitle}</h2>
                <p className="text-[10px] font-black text-[#e3062c] uppercase tracking-[0.3em] mt-0.5">{pendingMatches.length} {tr.match.awaitingApproval}</p>
              </div>
              <button onClick={()=>setPendingMatchesOpen(false)} title={tr.common.close} className="pm-close shrink-0"><X size={18}/></button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              {pendingMatches.map(m=>(
                <div key={m.id} className="rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
                  <div className="p-5 pb-4 border-b border-zinc-200">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#f6c744]/10 border border-[#f6c744]/30 flex items-center justify-center"><BookOpen size={18} className="text-[#f6c744]"/></div>
                        <div>
                          <div className="flex items-center gap-2"><CountryFlag name={m.opponent} className="w-6 h-4 rounded-sm"/><p className="font-black uppercase text-sm leading-tight">{m.opponent}</p></div>
                          <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">{fmtDateWords(m.date)} · {compLabel(m.competition,m.competition||tr.match.friendly,tr)} · {tr.match.by} @{m.submittedBy}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-black text-[#f6c744] bg-[#f6c744]/15 border border-[#f6c744]/30 px-2.5 py-1 rounded-lg uppercase">{tr.users.pending}</span>
                    </div>
                  </div>
                  <div className="p-5 space-y-2 text-[11px] font-bold text-zinc-600">
                    {m.venue&&<p>{tr.match.venue2}: {m.venue}</p>}
                    {m.result&&<p>{tr.match.result}: {m.result}</p>}
                    <p>{tr.match.squad}: {m.squad?.length||0} · {tr.match.scorers2}: {m.scorers?.length||0}</p>
                  </div>
                  <div className="flex gap-3 px-5 pb-5">
                    <button onClick={()=>approveMatch(m)} className="flex-1 py-3 rounded-full bg-[#E30613] text-white text-[10px] font-black uppercase tracking-wider hover:bg-red-700 transition-all shadow-lg shadow-[#E30613]/30"><Check size={12} className="inline mr-1.5"/>{tr.match.approveMatch}</button>
                    <button onClick={()=>{reverseMatchCards(m);setMatches(p=>p.filter((x:any)=>x.id!==m.id));setPendingMatchesOpen(false)}} className="py-3 px-5 rounded-xl border border-[rgba(255,79,102,.35)] text-[#ff4f66] text-[10px] font-black uppercase tracking-wider hover:bg-[#e3062c]/10 transition-all"><Trash2 size={12} className="inline mr-1"/>{tr.match.reject}</button>
                  </div>
                </div>
              ))}
              {pendingMatches.length===0&&(
                <div className="flex flex-col items-center justify-center py-16 gap-4 text-zinc-300">
                  <BookOpen size={48}/>
                  <p className="text-[13px] font-black uppercase tracking-[0.3em]">{tr.match.noPendingMatches}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          USER MANAGEMENT MODAL
      ═══════════════════════════════════════════ */}
      {usersOpen&&(()=>{const users=fetchedUsers;return(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 shrink-0">
              <h2 className="text-lg font-black uppercase tracking-tight">{tr.common.userManagement}</h2>
              <div className="flex items-center gap-2">
                <button onClick={()=>{syncUsers()}} className="p-2 rounded-xl border border-zinc-200 hover:bg-zinc-100 transition-all" title={tr.common.refresh}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg></button>
                <button onClick={()=>setUsersOpen(false)} title={tr.common.close} className="p-2 rounded-xl border border-zinc-200 hover:bg-red-500 hover:text-white transition-all"><X size={16}/></button>
              </div>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              {users.map((u,i)=>{
                const currentUser=u.username===user?.username
                const togglePerm=(perm:keyof UserPerms)=>{
                  const newPerms={...u.perms,[perm]:!u.perms[perm]}
                  updateProfile(u.username,{permissions:newPerms}).then(reloadProfiles)
                  if(currentUser) setUser({...user!,perms:newPerms})
                }
                const approveUser=async()=>{
                  const res=await updateProfile(u.username,{status:"active"})
                  if(res.error){alert(tr.ui.alertApproveFailed.replace("{e}",res.error));return}
                  await reloadProfiles()
                }
                const linkedMember=members.find((m:any)=>m.id===u.memberId)
                return(
                  <div key={i} className="p-3 rounded-xl border border-zinc-200 bg-zinc-50">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="text-[13px] font-black uppercase leading-tight">{u.username}{currentUser&&<span className="text-[#E30613] ml-2 text-[10px]">{tr.users.you}</span>}</p>
                        <p className="text-[9px] font-black uppercase tracking-wider" style={{color:u.status==="active"?"#16a34a":"#E30613"}}>{u.status==="active"?tr.users.active:tr.users.pending}</p>
                      </div>
                      <div className="flex gap-1.5">
                        {u.status==="pending"&&canManageUsers&&<button onClick={approveUser} className="px-3 py-1.5 rounded-lg border border-[#7fd6a8]/30 text-[#7fd6a8] text-[9px] font-black uppercase tracking-wider hover:bg-[#7fd6a8]/10 transition-all">{tr.common.approve}</button>}
                        {canManageUsers&&!currentUser&&(<>
                          <button onClick={()=>openPw('admin',u.username)} className="px-3 py-1.5 rounded-lg border border-[#7ec3ff]/30 text-[#7ec3ff] text-[9px] font-black uppercase tracking-wider hover:bg-[#7ec3ff]/10 transition-all">{tr.common.resetPw}</button>
                          <button onClick={async()=>{
                            if(!(await askConfirm(tr.ui.confirmDeleteUser.replace("{u}",u.username))))return
                            const res=await deleteProfile(u.username)
                            if(res.error){alert(tr.ui.alertDeleteFailed.replace("{e}",res.error));return}
                            await reloadProfiles()
                          }} className="px-3 py-1.5 rounded-lg border border-[#e3062c]/40 text-[#ff4f66] text-[9px] font-black uppercase tracking-wider hover:bg-[#e3062c]/15 transition-all">{tr.common.remove}</button>
                        </>)}
                      </div>
                    </div>
                    {/* LINKED CARD — a 'player' account sees only this one row */}
                    {canManageUsers&&u.role==="player"&&(
                      <div className="mt-2 pt-2 border-t border-zinc-200">
                        <p className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-400 mb-1.5">{tr.misc.linkedPlayer}</p>
                        <div className="flex items-center gap-2">
                          <select
                            value={u.memberId??""}
                            onChange={e=>linkProfileToMember(u.username, e.target.value?Number(e.target.value):null).then(reloadProfiles)}
                            className="flex-1 min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-700 outline-none focus:border-[#E30613]/60"
                          >
                            <option value="">{tr.ui.notLinked}</option>
                            {members.map((m:any)=>(
                              <option key={m.id} value={m.id}>{m.name} · {m.teamCategory?catLabelT(m.teamCategory,tr):"—"}{m.position?` · ${posLabel(m.position,tr)}`:""}</option>
                            ))}
                          </select>
                          {linkedMember&&(
                            <button onClick={()=>setSelMember(linkedMember)} className="shrink-0 px-2.5 py-1.5 rounded-lg border border-[#7ec3ff]/30 text-[#7ec3ff] text-[9px] font-black uppercase tracking-wider hover:bg-[#7ec3ff]/10 transition-all">{tr.misc.view}</button>
                          )}
                        </div>
                        {!u.memberId&&<p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-[#E30613]">{tr.misc.notLinked}</p>}
                      </div>
                    )}
                    {canManageUsers&&u.role!=="player"&&(
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {PERM_KEYS.map((key)=>{
                          const on=u.perms[key]
                          return(
                            <button key={key} onClick={()=>togglePerm(key)}
                              className={`px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider border transition-all ${on?'bg-[#E30613]/15 border-[#E30613]/40 text-[#E30613]':'bg-zinc-100 border-zinc-200 text-zinc-400 hover:bg-zinc-200'}`}>
                              {tr.perms[key]}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )})()}

      {/* ═══════════════════════════════════════════
          ACTIVITY LOG — WHO CHANGED WHAT, WHEN
      ═══════════════════════════════════════════ */}
      {activityLogOpen&&(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-6 pt-5 pb-4 border-b border-zinc-100 shrink-0 flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2"><Activity size={16}/>{tr.common.activityLog}</h2>
              <button onClick={()=>setActivityLogOpen(false)} title={tr.common.close} className="p-1.5 rounded-lg hover:bg-zinc-100 transition-all"><X size={18}/></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-1.5">
              {activityLog.length===0&&<p className="text-[12px] text-zinc-400 text-center py-8">{tr.misc.noActivity}</p>}
              {activityLog.map((a:any)=>{
                const actionColor=a.action==="insert"?"text-[#7fd6a8]":a.action==="delete"?"text-[#ff4f66]":"text-[#7ec3ff]"
                const actionVerb=a.action==="insert"?tr.ui.actAdded:a.action==="delete"?tr.ui.actDeleted:tr.ui.actUpdated
                const fmt=(s:string,p:Record<string,string>)=>Object.entries(p).reduce((acc,[k,v])=>acc.split(`{${k}}`).join(v),s)
                // Fills the translated sentence and re-applies the emphasis the
                // English version had inline: actor plain-bold, verb coloured,
                // subject in near-black.
                const say=(tpl:string,nm:string,v:string=actionVerb,color:string=actionColor)=>{
                  const full=fmt(tpl,{a:a.actor_username||tr.common.none,v,n:nm})
                  const marks=(["a","v","n"] as const).filter(k=>tpl.includes(`{${k}}`)).map(k=>({
                    t:k==="a"?(a.actor_username||tr.common.none):k==="v"?v:nm,
                    c:k==="a"?"font-black":k==="v"?`font-bold ${color}`:"font-bold text-zinc-800",
                  })).filter(m=>m.t)
                  const out:React.ReactNode[]=[]
                  let rest=full
                  for(const m of marks){
                    const i=rest.indexOf(m.t)
                    if(i<0)continue
                    if(i>0)out.push(rest.slice(0,i))
                    out.push(<span key={out.length} className={m.c}>{m.t}</span>)
                    rest=rest.slice(i+m.t.length)
                  }
                  if(rest)out.push(rest)
                  return out
                }
                const name=String(a.entity_label||"")
                const buildSentence=()=>{
                  if(a.entity_type==="injuries") return say(tr.ui.actInjury,name.split(" — ")[0])
                  if(a.entity_type==="members"){
                    if(a.action==="insert") return say(tr.ui.actNewMember,name)
                    if(a.action==="delete") return say("{a} {v} {n}",name,tr.ui.actRemoved,"text-[#ff4f66]")
                    return say(tr.ui.actProfile,name,tr.ui.actUpdated,"text-[#7ec3ff]")
                  }
                  if(a.entity_type==="matches") return say(`{v} ${tr.misc2.actTheMatchVs} {n}`,name)
                  if(a.entity_type==="club_match_reports") return say(`{v} ${tr.misc2.actClubReportVs} {n}`,name||tr.misc.opponent)
                  if(a.entity_type==="camps") return say(tr.ui.actCamp,name)
                  if(a.entity_type==="squad_templates") return say(`{v} ${tr.misc2.actSquadTemplate} {n}`,name)
                  return say(tr.ui.actAccount,name)
                }
                const hiddenFields=new Set(["id","image_url","image_path","image2_url","image2_path","history","details"])
                const changeEntries=a.changes?Object.entries(a.changes).filter(([k]:any)=>!hiddenFields.has(k)):[]
                const fieldLabel=(k:string)=>k.replace(/_/g," ").replace(/\b\w/g,(c:string)=>c.toUpperCase())
                const fmtVal=(v:any)=>{
                  if(v===null||v===undefined)return "—"
                  if(typeof v==="object")return JSON.stringify(v)
                  return String(v)
                }
                const dt=new Date(a.created_at)
                const dateStr=dt.toLocaleDateString(uiLocale(),{day:"2-digit",month:"short",year:"numeric"})
                const timeStr=dt.toLocaleTimeString(uiLocale(),{hour:"2-digit",minute:"2-digit",second:"2-digit"})
                return(
                  <details key={a.id} className="group rounded-lg bg-zinc-50 border border-zinc-100 overflow-hidden">
                    <summary className="flex items-start justify-between gap-2 p-2.5 cursor-pointer list-none">
                      <div className="min-w-0">
                        <p className="text-[13px] leading-snug">
                          {buildSentence()}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-0.5">{tr.ui.atTime.replace("{d}",dateStr).replace("{t}",timeStr)}</p>
                      </div>
                      {changeEntries.length>0&&<ChevronDown size={13} className="shrink-0 text-zinc-400 mt-0.5 group-open:rotate-180 transition-transform"/>}
                    </summary>
                    {changeEntries.length>0&&(
                      <div className="px-2.5 pb-2.5 space-y-1 border-t border-zinc-200 pt-2 mt-0.5">
                        {changeEntries.map(([field,val]:any)=>(
                          <div key={field} className="flex items-center gap-1.5 text-[11px]">
                            <span className="font-bold text-zinc-500 shrink-0">{fieldLabel(field)}:</span>
                            <span className="text-[#ff4f66] line-through truncate">{fmtVal(val.from)}</span>
                            <span className="text-zinc-300">→</span>
                            <span className="text-[#7fd6a8] font-bold truncate">{fmtVal(val.to)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </details>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          UPCOMING MATCHES — its own special, featured space
      ═══════════════════════════════════════════ */}
      {gamesOpen&&user&&(()=>{
        const G=GAME_STRINGS[lang]
        const catPlayersForGames=members.filter((m:any)=>m.role==="PLAYERS"&&inCategory(m,teamCat))
        const catMatchesForGames=matches.filter((m:any)=>m.teamCategory===teamCat)
        const gameUser={id:user.id,username:user.username}
        return(
          <div className="pm-backdrop" style={{zIndex:350}} onClick={()=>setGamesOpen(false)}>
            <div className="pm-panel pm-panel-md" onClick={e=>e.stopPropagation()}>
              <div className="pm-head">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#f6c744]/12 border border-[#f6c744]/35 flex items-center justify-center">
                    <Gamepad2 size={14} className="text-[#f6c744]"/>
                  </div>
                  <div>
                    <span className="pm-title block">{G.gamesTitle}</span>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--c-textFaint)] mt-0.5">{G.gamesSub}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <SoundToggle onLabel={G.soundOn} offLabel={G.soundOff}/>
                  <button onClick={()=>setGamesOpen(false)} className="pm-close"><X size={14}/></button>
                </div>
              </div>
              <div className="pm-body">
                <div className="flex gap-1.5 mb-4">
                  {([["bingo",G.bgTitle],["whoami",G.waTitle]] as ["bingo"|"whoami",string][]).map(([k,label])=>(
                    <button key={k} onClick={()=>setGameTab(k)}
                      className={`flex-1 px-3 py-2.5 rounded-lg text-[12px] font-black uppercase tracking-wider transition-all border ${gameTab===k?"bg-[#E30613]/12 border-[#E30613]/60 text-[#E30613]":"bg-[var(--c-panel4)] border-[rgba(var(--line-rgb),.16)] text-[var(--c-textMid)] hover:text-[var(--c-text)]"}`}>{label}</button>
                  ))}
                </div>
                <GameErrorBoundary key={gameTab} message={tr.ui.gameError}>
                  {gameTab==="bingo"
                    ?<MatchBingo matches={catMatchesForGames} user={gameUser} lang={lang}/>
                    :<WhoAmI players={catPlayersForGames} user={gameUser} lang={lang} getImage={(m:any)=>getImageSrc(m,imgUrls)}/>}
                </GameErrorBoundary>
              </div>
            </div>
          </div>
        )
      })()}

      {upcomingOpen&&(()=>{
        const upcoming=upcomingFixtures()
        const next=upcoming[0]
        const rest=upcoming.slice(1)
        const daysUntil=(dateStr:string)=>{
          const diff=Math.ceil((new Date(dateStr+"T00:00:00").getTime()-new Date(new Date().toDateString()).getTime())/86400000)
          return diff
        }
        return(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/80">
          <div className="w-full max-w-lg rounded-3xl bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.16)] shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">

            <div className="px-6 pt-5 pb-4 border-b border-[rgba(var(--line-rgb),.14)] shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#E30613]/15 border border-[#E30613]/40 flex items-center justify-center">
                  <Calendar size={14} className="text-[#ff5f72]"/>
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-tight text-[var(--c-text)]">{tr.misc2.upcomingMatches}</h2>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--c-textFaint)] mt-0.5">{upcoming.length===1?tr.ui.fixtureOne:tr.ui.fixturesN.replace("{n}",String(upcoming.length))}</p>
                </div>
              </div>
              <button onClick={()=>setUpcomingOpen(false)} title={tr.common.close} className="w-7 h-7 rounded-lg bg-[var(--c-panel2)] border border-[rgba(var(--line-rgb),.18)] hover:bg-[#e3062c]/20 hover:text-[#ff5f72] hover:border-[#e3062c]/40 flex items-center justify-center transition-all"><X size={14} className="text-[var(--c-textFaint)]"/></button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">

              {/* Empty state */}
              {!next&&(
                <div className="flex flex-col items-center justify-center py-12 text-center opacity-90">
                  <div className="w-16 h-16 rounded-2xl border border-dashed border-[rgba(246,199,68,.4)] bg-[#f6c744]/5 flex items-center justify-center mb-4">
                    <Calendar size={22} className="text-[#f6c744]"/>
                  </div>
                  <p className="text-[14px] font-black uppercase tracking-widest text-[var(--c-text)]">{tr.misc.noFixtures}</p>
                  <p className="text-[12px] text-[var(--c-textFaint)] mt-1.5 max-w-[220px]">{tr.misc.scheduleHint}</p>
                </div>
              )}

              {/* Featured hero card — the very next match, given real visual weight.
                  Stays a dark navy banner in BOTH themes (it's a hero accent, not a panel). */}
              {next&&(
                <div onClick={()=>router.push(`/match/${next.id}`)} className="relative rounded-3xl overflow-hidden cursor-pointer hover:brightness-110 transition-all" style={{background:"linear-gradient(140deg, #142c52 0%, #0b1322 58%, #E30613 175%)"}}>
                  <div className="absolute inset-0" style={{background:"radial-gradient(600px 200px at 20% -10%, rgba(227,6,19,.25), transparent 60%)"}}/>
                  <div className="relative p-6">
                    <div className="flex items-center justify-between mb-5">
                      <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E30613] text-white text-[10px] font-black uppercase tracking-[0.2em] shadow-lg shadow-[#E30613]/30">
                        Next Match {daysUntil(next.date)===0?`· ${tr.ui.dayToday}`:daysUntil(next.date)===1?`· ${tr.ui.dayTomorrow}`:`· ${tr.ui.dayInDays.replace("{n}",String(daysUntil(next.date)))}`}
                      </span>
                      <span className="px-2.5 py-1 rounded-full border border-[#f6c744]/40 text-[#f6c744] text-[10px] font-black uppercase tracking-wider">{compLabel(next.competition,next.competition,tr)}</span>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[26px] font-black uppercase tracking-tight text-white leading-none">
                      <span className="flex items-center gap-2.5"><CountryFlag name="Tunisia" className="w-8 h-[22px] rounded-md ring-white/20"/><span>{tr.ui.tunisia}</span></span>
                      <span className="text-[#ff4f66] not-italic font-serif text-[30px]">{tr.misc.versus}</span>
                      <span className="flex items-center gap-2.5"><CountryFlag name={next.opponent} className="w-8 h-[22px] rounded-md ring-white/20"/><span>{next.opponent||tr.matchPreview.tbd}</span></span>
                    </p>
                    <p className="text-[12px] font-bold text-white/70 mt-3.5">{fmtDateWords(next.date)}</p>
                    <div className="flex items-center gap-2 mt-5">
                      <MapPin size={11} className="text-[#f6c744]"/><span className="text-[12px] font-bold text-white/85">{next.venue||tr.ui.venueTbd}</span>
                      <View size={11} className="text-[#f6c744] ml-2"/><span className="text-[12px] font-bold text-white/85">{compLabel(next.competition,next.competition,tr)}</span>
                      {next.homeAway&&<><span className="w-px h-3 bg-white/20 mx-1"/><span className="text-[11px] font-black uppercase tracking-wider text-[#f6c744]">{homeAwayLabel(next.homeAway)}</span></>}
                    </div>
                    <p className="mt-4 text-[10px] font-black uppercase tracking-[.2em] text-[#f6c744]">{tr.ui.matchPreviewCta}</p>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#E30613]"/>
                </div>
              )}

              {/* Later fixtures — smaller, secondary treatment */}
              {next&&<HeadToHead matches={catMatches} members={members} opponent={next.opponent||""} category={teamCat} excludeId={next.id}/>}

              {rest.length>0&&(
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[var(--c-textFaint)] mb-2.5">{tr.misc.alsoComingUp}</p>
                  <div className="space-y-2">
                    {rest.map((m:any)=>(
                      <div key={m.id} onClick={()=>router.push(`/match/${m.id}`)} className="cursor-pointer flex items-center gap-4 p-3.5 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] hover:border-[#E30613]/40 hover:shadow-[0_10px_40px_rgba(0,0,0,.5)] transition-all">
                        <div className="w-11 shrink-0 text-center rounded-xl bg-[var(--c-panel2)] border border-[rgba(var(--line-rgb),.16)] py-2">
                          <p className="text-[9px] font-black uppercase text-[#f6c744]">{(m.date||"").split("-")[1]}</p>
                          <p className="text-lg font-black leading-none text-[var(--c-text)]">{(m.date||"").split("-")[2]}</p>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="flex items-center gap-1.5 text-[13px] font-black text-[var(--c-text)] truncate"><CountryFlag name="Tunisia" className="w-5 h-3 rounded-[2px]"/><span className="shrink-0">{tr.ui.tunisia}</span><span className="text-[#ff4f66] font-serif not-italic shrink-0">{tr.misc.versus}</span><CountryFlag name={m.opponent} className="w-5 h-3 rounded-[2px]"/><span className="truncate">{m.opponent||tr.matchPreview.tbd}</span></p>
                          <p className="text-[11px] text-[var(--c-textFaint)] mt-0.5 truncate">{compLabel(m.competition,m.competition,tr)}{m.venue?` · ${m.venue}`:""}{m.homeAway?` · ${homeAwayLabel(m.homeAway)}`:""}</p>
                        </div>
                        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#f6c744]/10 border border-[#f6c744]/30 text-[#f6c744]">{tr.ui.inDaysShort.replace("{n}",String(Math.max(0,daysUntil(m.date))))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )})()}

      {/* ═══════════════════════════════════════════
          WOMEN'S FOOTBALL NEWS — automated feed
      ═══════════════════════════════════════════ */}
      {newsOpen&&(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/80">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[88vh]">
            <div className="px-6 pt-5 pb-4 border-b border-zinc-100 shrink-0 flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2"><Newspaper size={16}/>{tr.ui.newsTitle}</h2>
              <button onClick={()=>setNewsOpen(false)} title={tr.common.close} className="p-1.5 rounded-lg hover:bg-zinc-100 transition-all"><X size={18}/></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2">
              <div className="flex items-center justify-end mb-1">
                <span className="text-[10px] text-zinc-400">{tr.ui.autoUpdated}</span>
              </div>
              {newsLoading&&<p className="text-[12px] text-zinc-400 py-6 text-center">{tr.ui.loadingNews}</p>}
              {!newsLoading&&newsItems&&newsItems.length===0&&<p className="text-[12px] text-zinc-400 py-6 text-center">{tr.misc.noNews}</p>}
              {!newsLoading&&newsItems&&newsItems.map((n:any,i:number)=>(
                <a key={i} href={n.link} target="_blank" rel="noopener noreferrer" className="block p-3 rounded-lg bg-white border border-zinc-200/60 hover:border-[#E30613]/30 hover:bg-[#E30613]/5 transition-all">
                  <p className="text-[13px] font-bold text-zinc-800 leading-snug">{n.title}</p>
                  <p className="text-[11px] text-zinc-400 mt-1">{n.source}{n.pubDate?` · ${new Date(n.pubDate).toLocaleDateString(uiLocale())}`:""}</p>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          SQUAD LAB — test formations & lineups, FPL-style
      ═══════════════════════════════════════════ */}
      {squadLabOpen&&(()=>{
        const categoryPlayers=members.filter((m:any)=>m.role==="PLAYERS"&&inCategory(m,teamCat))
        const usedIds=new Set(Object.values(labSlots).filter(Boolean))
        const availableForPicker=categoryPlayers.filter((m:any)=>!usedIds.has(m.id))
        const filledCount=Object.values(labSlots).filter(Boolean).length
        return(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/80">
          <div className="w-full max-w-2xl rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[92vh]">
            <div className="px-6 pt-5 pb-4 border-b border-zinc-100 shrink-0 flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2"><Users size={16}/>{tr.common.squadLab}</h2>
              <button onClick={()=>{setSquadLabOpen(false);setLabPickerSlot(null)}} title={tr.common.close} className="p-1.5 rounded-lg hover:bg-zinc-100 transition-all"><X size={18}/></button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(FORMATIONS).map(f=>(
                    <button key={f} onClick={()=>{setLabFormation(f);setLabSlots({})}} className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${labFormation===f?'bg-[#E30613] text-white':'bg-zinc-100 text-zinc-500 hover:bg-zinc-200/60'}`}>{f}</button>
                  ))}
                </div>
                <span className="text-[12px] font-bold text-zinc-500">{filledCount}/11 filled</span>
              </div>

              <FormationPitch
                formation={labFormation}
                slots={labSlots}
                members={categoryPlayers}
                editable
                onSlotClick={(slotKey)=>setLabPickerSlot(slotKey)}
              />

              {/* Player picker for the selected slot */}
              {labPickerSlot&&(
                <div className="rounded-xl bg-white border border-zinc-200 p-3 space-y-1.5 max-h-52 overflow-y-auto">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Assign to {labPickerSlot.toUpperCase()}</p>
                    <button onClick={()=>setLabPickerSlot(null)} className="text-[10px] font-bold text-zinc-400 hover:text-zinc-600">{tr.common.cancel}</button>
                  </div>
                  {labSlots[labPickerSlot]&&(
                    <button onClick={()=>{setLabSlots({...labSlots,[labPickerSlot]:null});setLabPickerSlot(null)}} className="w-full flex items-center gap-2 p-2 rounded-lg bg-[#e3062c]/15 text-[#ff4f66] text-[13px] font-bold text-left">
                      <X size={12}/>Remove {categoryPlayers.find((m:any)=>m.id===labSlots[labPickerSlot!])?.name}
                    </button>
                  )}
                  {availableForPicker.length===0&&<p className="text-[12px] text-zinc-400 py-3 text-center">{tr.misc.noAvailablePlayers}</p>}
                  {availableForPicker.map((pl:any)=>(
                    <button key={pl.id} onClick={()=>{setLabSlots({...labSlots,[labPickerSlot]:pl.id});setLabPickerSlot(null)}} className="w-full flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-zinc-50 text-left transition-all">
                      <span className="text-[13px] font-bold">{pl.name}</span>
                      <span className="text-[10px] font-black uppercase text-zinc-400">{posLabel(pl.position,tr)}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Save as template */}
              <div className="flex gap-2">
                <input placeholder={tr.misc2.lineupNamePh} value={labTemplateName} onChange={e=>setLabTemplateName(e.target.value)} className="flex-1 p-2.5 bg-white rounded-lg border border-zinc-200 text-[13px] font-bold outline-none"/>
                <button onClick={async()=>{
                  if(!labTemplateName.trim()){alert(tr.ui.alertNameLineup);return}
                  const {error}=await saveSquadTemplate({teamCategory:teamCat!,name:labTemplateName.trim(),formation:labFormation,slots:labSlots})
                  if(error){alert(tr.ui.alertFailed.replace("{e}",error));return}
                  setLabTemplateName("")
                  setLabTemplates(await fetchSquadTemplates(teamCat!))
                }} className="px-4 py-2.5 bg-[#E30613] text-white rounded-full text-[11px] font-black uppercase tracking-wider shadow-lg hover:scale-[1.02] transition-all shrink-0">{tr.common.save}</button>
              </div>

              {/* Saved templates */}
              {labTemplates.length>0&&(
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">{tr.misc.savedLineups}</p>
                  <div className="space-y-1.5">
                    {labTemplates.map((t:any)=>(
                      <div key={t.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-zinc-200/60">
                        <button onClick={()=>{setLabFormation(t.formation);setLabSlots(t.slots||{})}} className="flex-1 text-left">
                          <p className="text-[13px] font-bold text-zinc-800">{t.name}</p>
                          <p className="text-[10px] text-zinc-400">{t.formation} · by {t.created_by_username||"unknown"}</p>
                        </button>
                        <button onClick={async()=>{if(await askConfirm(tr.ui.confirmDeleteTemplate.replace("{n}",t.name))){await deleteSquadTemplate(t.id);setLabTemplates(await fetchSquadTemplates(teamCat!))}}} className="p-1.5 rounded-lg text-zinc-300 hover:text-[#ff4f66] hover:bg-[#e3062c]/15 transition-all"><Trash2 size={12}/></button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )})()}

      {isMatchOpen&&(
        <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-2xl rounded-3xl bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.16)] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">

            {/* ── HEADER ── */}
            <div className="px-6 pt-5 pb-4 border-b border-[rgba(var(--line-rgb),.14)] shrink-0">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#E30613]/15 border border-[#E30613]/40 flex items-center justify-center">
                    <Plus size={14} className="text-[#ff5f72]"/>
                  </div>
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-tight text-[var(--c-text)]">{matchForm.id?tr.common.edit:tr.match.newMatch}</h2>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--c-textFaint)] mt-0.5">{[tr.ui.stepOpponentFirst,tr.ui.stepLockSquad,tr.ui.stepOppLineup,tr.ui.stepMatchActions][matchStep]}</p>
                  </div>
                </div>
                <button onClick={()=>setIsMatchOpen(false)} title={tr.common.close} className="w-7 h-7 rounded-lg bg-[var(--c-panel2)] border border-[rgba(var(--line-rgb),.18)] hover:bg-[#e3062c]/20 hover:text-[#ff5f72] hover:border-[#e3062c]/40 flex items-center justify-center transition-all"><X size={14} className="text-[var(--c-textFaint)]"/></button>
              </div>

              {/* Stepper */}
              <div className="flex items-center">
                {[tr.misc.info,tr.match.squad,tr.misc.opponent,tr.ui.actions].map((label,i)=>(
                  <div key={i} className={`flex items-center ${i<=matchStep?"":"opacity-40"}`}>
<div className="flex items-center gap-1.5">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black border transition-all ${i<matchStep?'bg-[#E30613] border-[#E30613] text-white':i===matchStep?'bg-[#E30613] border-[#E30613] text-white shadow-lg shadow-[#E30613]/30':'bg-[var(--c-surface)] border-[rgba(var(--line-rgb),.25)] text-[var(--c-textFaint)]'}`}>{i<matchStep?<Check size={10}/>:i+1}</div>
                      <span className={`text-[10px] font-bold uppercase tracking-wider hidden sm:inline ${i<=matchStep?'text-[var(--c-text)]':'text-[var(--c-textDim)]'}`}>{label}</span>
                    </div>
                    {i<3&&<span className={`h-px w-7 mx-2 ${i<matchStep?'bg-[#E30613]/60':'bg-[rgba(var(--line-rgb),.2)]'}`}/>}
                  </div>
                ))}
              </div>
            </div>

            {/* ── BODY ── */}
            <div className="flex-1 overflow-y-auto px-6 py-4">

              {/* ── STEP 1: MATCH INFO ── */}
              {matchStep===0&&(
                <div className="space-y-4">

                  <div className="grid grid-cols-[1fr_220px] gap-3">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.opponent}</label>
                      <input placeholder={tr.misc2.oppPh} value={matchForm.opponent} onChange={e=>setMatchForm({...matchForm,opponent:e.target.value.charAt(0).toUpperCase()+e.target.value.slice(1).toLowerCase()})}
                        className="w-full rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] focus:border-[#E30613]/50 px-4 py-4 text-xl font-black uppercase tracking-tight outline-none text-[var(--c-text)] placeholder-[var(--c-textDim)] transition-all"/>
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.matchDate}</label>
                      <DatePicker variant="big" value={matchForm.date} onChange={(v)=>setMatchForm({...matchForm,date:v})} placeholder={tr.misc2.matchDatePh}/>
                    </div>
                  </div>

                  {matchForm.opponent.trim().length>=3&&<HeadToHead compact matches={catMatches} members={members} opponent={matchForm.opponent} category={teamCat} excludeId={matchForm.id}/>}

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.competition}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {COMPETITIONS.map(comp=>(
                        <button key={comp.label} type="button" onClick={()=>setMatchForm({...matchForm,competition:comp.value})}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${matchForm.competition===comp.value?'bg-[#E30613] text-white shadow-lg shadow-[#E30613]/20':'bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-textFaint)] hover:bg-[var(--c-panel2)] hover:border-[#e3062c]/40'}`}>
                          {compLabel(comp.value,comp.label,tr)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.match.homeAway}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {([["home",tr.match.home],["away",tr.match.away],["neutral",tr.match.neutral]] as const).map(([v,lbl])=>(
                        <button key={v} type="button" onClick={()=>setMatchForm({...matchForm,homeAway:v})}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${matchForm.homeAway===v?'bg-[#E30613] text-white shadow-lg shadow-[#E30613]/20':'bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-textFaint)] hover:bg-[var(--c-panel2)] hover:border-[#e3062c]/40'}`}>
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.venue}</label>
                      <input placeholder={tr.misc2.stadiumNamePh} value={matchForm.venue} onChange={e=>setMatchForm({...matchForm,venue:e.target.value})} className="w-full p-3 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] outline-none text-xs font-bold uppercase text-[var(--c-text)] placeholder-[var(--c-textDim)] focus:border-[#E30613]/50 transition-all"/>
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.score}</label>
                      <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)]">
                        <NumBox value={matchForm.result.split('-')[0]||''} set={(v:string)=>{const a=matchForm.result.split('-')[1]||'';setMatchForm({...matchForm,result:a?v+'-'+a:v})}}/>
                        <span className="text-sm font-black text-[#ff4f66]">–</span>
                        <NumBox value={matchForm.result.split('-')[1]||''} set={(v:string)=>{const h=matchForm.result.split('-')[0]||'';setMatchForm({...matchForm,result:h?h+'-'+v:v})}}/>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    <div><label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.referee}</label><input placeholder={tr.misc2.refereeNamePh} value={matchForm.referee||''} onChange={e=>setMatchForm({...matchForm,referee:e.target.value})} className="w-full p-3 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] outline-none text-xs font-bold text-[var(--c-text)] placeholder-[var(--c-textDim)] focus:border-[#E30613]/50 transition-all"/></div>
                    <div><label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.kickoffTz}</label><input placeholder={tr.misc2.tzPh} value={matchForm.timezone||''} onChange={e=>setMatchForm({...matchForm,timezone:e.target.value})} className="w-full p-3 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] outline-none text-xs font-bold text-[var(--c-text)] placeholder-[var(--c-textDim)] focus:border-[#E30613]/50 transition-all"/></div>
                    <div><label className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-2 block">{tr.misc.travelNotes}</label><input placeholder={tr.misc2.travelPh} value={matchForm.travelNotes||''} onChange={e=>setMatchForm({...matchForm,travelNotes:e.target.value})} className="w-full p-3 rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] outline-none text-xs font-bold text-[var(--c-text)] placeholder-[var(--c-textDim)] focus:border-[#E30613]/50 transition-all"/></div>
                  </div>

                  {/* ── MATCH STATS ── */}
                  <div className="rounded-2xl bg-[var(--c-raised)] border border-[rgba(var(--line-rgb),.14)] p-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--c-textFaint)] mb-3 flex items-center gap-2"><Activity size={11} className="text-[#f6c744]"/>{tr.misc.matchStats} <span className="font-bold text-[var(--c-textDim)] normal-case tracking-normal">(optional)</span></p>
                    <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-2.5 items-center text-[12px] font-bold">
                      <span className="flex items-center justify-end gap-1.5 text-right text-[var(--c-text)]"><CountryFlag name="Tunisia" className="w-5 h-3"/><span>Tunisia</span></span><span className="text-[9px] font-black text-[#ff4f66] text-center">vs</span><span className="flex items-center justify-start gap-1.5 text-left text-[var(--c-text)]"><CountryFlag name={matchForm.opponent} className="w-5 h-3"/><span>{matchForm.opponent||"Opponent"}</span></span>
                      <NumBox align="r" max={100} value={matchForm.tunisiaPossession} set={(v:string)=>setMatchForm({...matchForm,tunisiaPossession:v})}/><span className="text-[9px] font-black text-[#f6c744]">{tr.misc.poss}</span><NumBox max={100} value={matchForm.opponentPossession} set={(v:string)=>setMatchForm({...matchForm,opponentPossession:v})}/>
                      <NumBox align="r" value={matchForm.tunisiaShots} set={(v:string)=>setMatchForm({...matchForm,tunisiaShots:v})}/><span className="text-[9px] font-black text-[#f6c744]">{tr.misc.shots}</span><NumBox value={matchForm.opponentShots} set={(v:string)=>setMatchForm({...matchForm,opponentShots:v})}/>
                      <NumBox align="r" value={matchForm.tunisiaShotsOnTarget} set={(v:string)=>setMatchForm({...matchForm,tunisiaShotsOnTarget:v})}/><span className="text-[9px] font-black text-[#f6c744]">{tr.misc.sot}</span><NumBox value={matchForm.opponentShotsOnTarget} set={(v:string)=>setMatchForm({...matchForm,opponentShotsOnTarget:v})}/>
                      <NumBox align="r" value={matchForm.tunisiaCorners} set={(v:string)=>setMatchForm({...matchForm,tunisiaCorners:v})}/><span className="text-[9px] font-black text-[#f6c744]">{tr.misc.corn}</span><NumBox value={matchForm.opponentCorners} set={(v:string)=>setMatchForm({...matchForm,opponentCorners:v})}/>
                      <NumBox align="r" value={matchForm.tunisiaFouls} set={(v:string)=>setMatchForm({...matchForm,tunisiaFouls:v})}/><span className="text-[9px] font-black text-[#f6c744]">{tr.misc.fouls}</span><NumBox value={matchForm.opponentFouls} set={(v:string)=>setMatchForm({...matchForm,opponentFouls:v})}/>
                    </div>
                  </div>
                </div>
              )}

              {/* ── STEP 2: OUR SQUAD ── */}
              {matchStep===1&&(
                <div className="space-y-5">
                  <button type="button" onClick={async()=>{
                    const templates=await fetchSquadTemplates(teamCat!)
                    setLineupPicker({templates})
                  }} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[#f6c744]/40 bg-[#f6c744]/5 text-[#f6c744] text-[11px] font-black uppercase tracking-wider hover:bg-[#f6c744]/10 transition-all">
                    <Users size={12}/>{tr.misc2.loadFromSquadLab}
                  </button>
                  <div className="grid grid-cols-2 gap-4">
                    {/* Starting XI */}
                    <div className="bg-zinc-50 rounded-xl border border-zinc-100 p-4">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#E30613] mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#E30613]"/> {tr.misc.startingXI}
                        <span className="text-zinc-300 font-normal ml-auto text-[9px]">1–11</span>
                      </p>
                      <div className="space-y-1.5">
                        {matchForm.squad.slice(0,11).length>0?matchForm.squad.slice(0,11).map((pid:number,i:number)=>{
                          const pl=catPlayers.find((p:any)=>p.id===pid)
                          if(!pl) return null
                          return(
                            <div key={pl.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-zinc-200/60 text-xs">
                              <span className="text-[10px] font-black text-zinc-300 w-4 shrink-0">{i+1}</span>
                              <span className="text-[8px] font-black px-1 py-0.5 rounded bg-[#E30613]/10 text-[#E30613] shrink-0">{(pl.position||"").slice(0,3)}</span>
                              <span className="font-bold truncate text-zinc-800">{pl.name}</span>
                              <button onClick={()=>moveDown(pl.id,i)} className="ml-auto text-zinc-300 hover:text-red-500 text-[11px] leading-none">✕</button>
                            </div>
                          )
                        }):<p className="text-[11px] text-zinc-400 text-center py-4">{tr.misc.addPlayersBelow}</p>}
                      </div>
                    </div>

                    {/* Bench */}
                    <div className="bg-zinc-50 rounded-xl border border-zinc-100 p-4">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#f6c744] mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#f6c744]"/> {tr.misc.bench}
                        <span className="text-zinc-300 font-normal ml-auto text-[9px]">{matchForm.squad.slice(11).length} players</span>
                      </p>
                      <div className="space-y-1.5">
                        {matchForm.squad.slice(11).length>0?matchForm.squad.slice(11).map((pid:number,i:number)=>{
                          const pl=catPlayers.find((p:any)=>p.id===pid)
                          if(!pl) return null
                          return(
                            <div key={pl.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-zinc-200/60 text-xs">
                              <span className="text-[8px] font-black px-1 py-0.5 rounded bg-[#f6c744]/10 text-[#f6c744] shrink-0">BN</span>
                              <span className="font-bold truncate flex-1 text-zinc-800">{pl.name}</span>
                              <button onClick={()=>dropFromSquad(pl.id)} className="text-zinc-300 hover:text-red-500 text-[11px] leading-none" title={tr.misc2.removeFromSquad}>✕</button>
                            </div>
                          )
                        }):<p className="text-[11px] text-zinc-400 text-center py-4">{tr.misc.noSubs}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Available */}
                  {availableForMatch.length>0&&(
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mb-2">{tr.misc.availablePlayers}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {availableForMatch.map((pl:any)=>(
                          <div key={pl.id} onClick={()=>toggleSquad(pl.id)} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-500 cursor-pointer hover:border-[#E30613]/30 hover:bg-[#E30613]/5 hover:text-[#E30613] transition-all">
                            <span className="text-[8px] font-black px-1 py-0.5 rounded bg-zinc-100 text-zinc-400">{(pl.position||"").slice(0,3)}</span>
                            <span className="font-semibold">{pl.name}</span>
                            <span className="text-zinc-300 text-[12px]">+</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {matchForm.squad.length>0&&<p className="text-[10px] text-zinc-400 font-semibold text-center">{matchForm.squad.length}/11 selected {matchForm.squad.length<11&&`· Need ${11-matchForm.squad.length} more`}</p>}
                </div>
              )}

              {/* ── STEP 3: OPPONENT SQUAD ── */}
              {matchStep===2&&(
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-3">{tr.misc.oppositionLineup}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {matchForm.opponentSquad.map((name:string,i:number)=>(
                      <div key={i} className="flex items-center gap-2 bg-zinc-50 rounded-lg border border-zinc-100 px-3 py-2">
                        <span className="text-[10px] font-black text-zinc-300 w-4 shrink-0">{i+1}.</span>
                        <input value={name} onChange={e=>{const s=[...matchForm.opponentSquad];s[i]=e.target.value;setMatchForm({...matchForm,opponentSquad:s})}} placeholder={tr.ui.playerN.replace("{n}",String(i+1))} className="flex-1 bg-transparent outline-none text-xs font-bold text-zinc-700 placeholder-zinc-300"/>
                        <button onClick={()=>setMatchForm({...matchForm,opponentSquad:matchForm.opponentSquad.filter((_:any,idx:number)=>idx!==i)})} className="text-zinc-300 hover:text-red-500 text-[12px]">✕</button>
                      </div>
                    ))}
                    <button onClick={()=>setMatchForm({...matchForm,opponentSquad:[...matchForm.opponentSquad,""]})} className="col-span-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border-2 border-dashed border-zinc-200 text-xs font-bold text-zinc-400 hover:border-[#E30613]/30 hover:text-[#E30613] transition-all">{tr.ui.addPlayerBtn}</button>
                  </div>
                </div>
              )}

              {/* ── STEP 4: MATCH ACTIONS ── */}
              {matchStep===3&&(
                <div className="space-y-4">
                  {/* Action buttons */}
                  <div className="flex flex-wrap gap-2">
                    <button onClick={()=>setActionPick("goal")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7fd6a8]/10 border border-[#7fd6a8]/25 text-[#7fd6a8] text-[11px] font-black uppercase tracking-wider hover:bg-[#7fd6a8]/15 transition-all shadow-sm">⚽ {tr.misc.goal}</button>
                    <button onClick={()=>setActionPick("yellow")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f6c744]/10 border border-[#f6c744]/25 text-[#f6c744] text-[11px] font-black uppercase tracking-wider hover:bg-[#f6c744]/15 transition-all shadow-sm">🟨 {tr.misc.yellow}</button>
                    <button onClick={()=>setActionPick("red")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#e3062c]/10 border border-[#e3062c]/35 text-[#ff4f66] text-[11px] font-black uppercase tracking-wider hover:bg-[#e3062c]/20 transition-all shadow-sm">🟥 {tr.misc.red}</button>
                    <button onClick={()=>{setActionPick("sub");setSubOutId(null)}} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7ec3ff]/10 border border-[#7ec3ff]/25 text-[#7ec3ff] text-[11px] font-black uppercase tracking-wider hover:bg-[#7ec3ff]/15 transition-all shadow-sm">↔ {tr.misc.sub}</button>
                  </div>

                  {/* Pickers */}
                  {actionPick==="goal"&&<PickerCard title={tr.misc2.selectGoalScorer} color="green" onClose={()=>setActionPick(null)} players={matchForm.squad.filter((pid:number)=>!matchForm.subs.find((s:any)=>s.out===pid))} onPick={(pid)=>editGoals(pid,1)}/>}
                  {actionPick==="yellow"&&<PickerCard title={tr.misc2.selectYellow} color="yellow" onClose={()=>setActionPick(null)} players={matchForm.squad} onPick={(pid)=>toggleYellow(pid)} filter={(pid)=>!matchForm.redCards.includes(pid)}/>}
                  {actionPick==="red"&&<PickerCard title={tr.misc2.selectRed} color="red" onClose={()=>setActionPick(null)} players={matchForm.squad} onPick={(pid)=>toggleRed(pid)}/>}
                  {actionPick==="sub"&&!subOutId&&<PickerCard title={tr.misc2.selectSubOut} color="blue" onClose={()=>{setActionPick(null);setSubOutId(null)}} players={matchForm.squad.slice(0,11)} onPick={(pid)=>{setSubOutId(pid)}} filter={(pid)=>!matchForm.redCards.includes(pid)}/>}
                  {actionPick==="sub"&&subOutId&&<PickerCard title={tr.ui.replaceWith.replace("{n}",members.find((m:any)=>m.id===subOutId)?.name||'?')} color="blue" onClose={()=>{setActionPick(null);setSubOutId(null)}} players={matchForm.squad.slice(11)} onPick={(pid)=>{subOutWith(subOutId,pid);setActionPick(null);setSubOutId(null)}} filter={(pid)=>!matchForm.subs.find((s:any)=>s["in"]===pid)}/>}

                  {/* Event cards */}
                  <div className="grid grid-cols-1 gap-2">
                    {matchForm.scorers.length>0&&<div className="bg-[#7fd6a8]/5 border border-[#7fd6a8]/15 rounded-xl p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#7fd6a8] mb-2">{tr.ui.goalsHead}</p>
                      <div className="space-y-1">
                        {matchForm.scorers.map((s:any)=>{
                          const pl=members.find((m:any)=>m.id===s.playerId)
                          if(!pl)return null
                          return(
                            <div key={s.playerId} className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#7fd6a8]/15 group">
                              <span className="font-bold text-xs flex-1 text-zinc-800">{pl.name}</span>
                              <div className="flex items-center gap-1">
                                <span onClick={()=>editGoals(pl.id,-1)} className={`w-4 h-4 rounded flex items-center justify-center text-[11px] font-black cursor-pointer ${s.goals>1?'bg-[#7fd6a8]/25 text-[#7fd6a8]':'text-[#7fd6a8]/30'}`}>–</span>
                                <span className="w-4 text-center text-xs font-black text-zinc-800">{s.goals}</span>
                                <span onClick={()=>editGoals(pl.id,1)} className="w-4 h-4 rounded flex items-center justify-center text-[11px] font-black cursor-pointer bg-[#7fd6a8]/25 text-[#7fd6a8]">+</span>
                              </div>
                              <button onClick={()=>removeGoal(pl.id)} title={tr.common.close} className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 transition-all"><X size={10}/></button>
                              <div className="basis-full flex flex-wrap items-center gap-1.5">
                                {Array.from({length:s.goals}).map((_,gi)=>(<MinuteBox key={gi} label={s.goals>1?`#${gi+1}`:"Min"} title={tr.misc2.minGoalPh} value={matchForm.eventMinutes?.[`g:${s.playerId}:${gi+1}`]} onChange={v=>setMinute(`g:${s.playerId}:${gi+1}`,v)}/>))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>}

                    {(matchForm.yellowCards.length>0||matchForm.redCards.length>0)&&<div className="bg-zinc-50/50 border border-zinc-100 rounded-xl p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-600 mb-2">{tr.ui.cardsHead}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {matchForm.yellowCards.map((pid:number)=>{
                          const pl=members.find((m:any)=>m.id===pid)
                          if(!pl)return null
                          return(
                            <span key={"y"+pid} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#f6c744]/25 text-[12px] font-bold group">
                              <span className="w-3 h-4 rounded-[2px] bg-yellow-400"/> {pl.name.split(' ').slice(-1)}
                              <MinuteBox title={tr.misc2.minYellowPh} value={matchForm.eventMinutes?.[`y:${pid}`]} onChange={v=>setMinute(`y:${pid}`,v)}/>
                              <button onClick={()=>toggleYellow(pid)} title={tr.common.close} className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 transition-all"><X size={10}/></button>
                            </span>
                          )
                        })}
                        {matchForm.redCards.map((pid:number)=>{
                          const pl=members.find((m:any)=>m.id===pid)
                          if(!pl)return null
                          return(
                            <span key={"r"+pid} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#e3062c]/30 text-[12px] font-bold group">
                              <span className="w-3 h-4 rounded-[2px] bg-red-600"/> {pl.name.split(' ').slice(-1)}
                              <MinuteBox title={tr.misc2.minRedPh} value={matchForm.eventMinutes?.[`r:${pid}`]} onChange={v=>setMinute(`r:${pid}`,v)}/>
                              <button onClick={()=>toggleRed(pid)} title={tr.common.close} className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 transition-all"><X size={10}/></button>
                            </span>
                          )
                        })}
                      </div>
                    </div>}

                    {matchForm.subs.length>0&&<div className="bg-[#7ec3ff]/5 border border-[#7ec3ff]/15 rounded-xl p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#7ec3ff] mb-2">{tr.ui.subsHead}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {matchForm.subs.map((s:any,i:number)=>{
                          const on=members.find((m:any)=>m.id===s.out)?.name||'?'
                          const inn=members.find((m:any)=>m.id===s["in"])?.name||'?'
                          return(
                            <div key={i} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#7ec3ff]/20 text-[12px] font-bold group">
                              <span className="text-red-500 line-through">{on}</span>
                              <span className="text-zinc-300">→</span>
                              <span className="text-[#7fd6a8]">{inn}</span>
                              <MinuteBox title={tr.misc2.minSubPh} value={matchForm.eventMinutes?.[`s:${s.out}:${s["in"]}`]} onChange={v=>setMinute(`s:${s.out}:${s["in"]}`,v)}/>
                              {i===matchForm.subs.length-1&&<button onClick={()=>removeSub(i)} title={tr.misc2.undoSub} className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 transition-all"><X size={10}/></button>}
                            </div>
                          )
                        })}
                      </div>
                    </div>}
                  </div>

                  {matchForm.scorers.length===0&&matchForm.yellowCards.length===0&&matchForm.redCards.length===0&&matchForm.subs.length===0&&(
                    <div className="flex flex-col items-center justify-center py-8 opacity-40">
                      <p className="text-sm font-black text-zinc-400">{tr.misc.noEvents}</p>
                      <p className="text-[12px] text-zinc-400 mt-1">{tr.ui.useButtons}</p>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* ── FOOTER ── */}
            <div className="px-6 py-4 border-t border-[rgba(var(--line-rgb),.14)] flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--c-textFaint)]">
                {matchStep===1&&`👥 ${tr.ui.squadCount.replace("{n}",String(matchForm.squad.length))}`}
                {matchStep===2&&`📋 ${tr.ui.oppCount.replace("{n}",String(matchForm.opponentSquad.filter((n:string)=>n.trim()).length))}`}
                {matchStep===3&&`${matchForm.scorers.reduce((a:number,s:any)=>a+s.goals,0)}⚽ ${matchForm.yellowCards.length}🟨 ${matchForm.redCards.length}🟥${matchForm.subs.length>0&&` ${matchForm.subs.length}↔`}`}
              </span>
              <div className="flex gap-2">
                {matchStep>0&&<button onClick={()=>setMatchStep(matchStep-1)} className="px-4 py-2 rounded-lg border border-[rgba(var(--line-rgb),.25)] text-xs font-bold text-[var(--c-textBlue)] hover:bg-[var(--c-surface)] hover:border-[rgba(var(--line-rgb),.4)] transition-all">{tr.common.back}</button>}
                {matchStep<3&&<button onClick={()=>setMatchStep(matchStep+1)} disabled={matchStep===0&&!matchForm.opponent.trim()} className="px-5 py-2 rounded-full bg-[#E30613] text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-[#E30613]/20 hover:bg-red-700 transition-all disabled:opacity-40">{tr.misc.next}</button>}
                {matchStep===3&&<button onClick={()=>()=>{
                  // Editing keeps the match's own id, its status and who logged
                  // it; a new match keeps today's behaviour exactly.
                  const editing=!!matchForm.id
                  const id=matchForm.id||Date.now()
                  const nm={...matchForm,eventMinutes:cleanEventMinutes(matchForm),id,teamCategory:matchForm.teamCategory||teamCat,status:matchForm.status||(canManageUsers?"approved":"pending"),submittedBy:matchForm.submittedBy||user?.username}
                  if(editing){
                    // The cards the old version put on the players are taken
                    // back before the new version puts its own on, so totals
                    // never double up.
                    const old=(matches||[]).find((x:any)=>x.id===nm.id)
                    reverseMatchCards(old)
                    setMatches((p2:any[])=>p2.map((x:any)=>x.id===nm.id?nm:x))
                    if(nm.status==="approved")approveMatch(nm)
                  }else{
                    setMatches((p2:any[])=>[...p2,nm])
                    if(canManageUsers)approveMatch(nm)
                  }
                  setIsMatchOpen(false);setMatchForm(initMatch);setMatchStep(0)
                }} className="px-5 py-2 rounded-full bg-[#E30613] text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-[#E30613]/20 hover:bg-red-700 transition-all">{matchForm.id?tr.common.save:tr.match.saveMatch}</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          CUSTOM CONFIRM DIALOG — replaces native browser confirm()
      ═══════════════════════════════════════════ */}
      {lineupPicker&&(
        <div className="pm-backdrop" style={{zIndex:400}} onClick={()=>setLineupPicker(null)}>
          <div className="pm-panel pm-panel-sm" onClick={e=>e.stopPropagation()}>
            <div className="pm-head">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#f6c744]/12 border border-[#f6c744]/35 flex items-center justify-center">
                  <Users size={14} className="text-[#f6c744]"/>
                </div>
                <span className="pm-title">{tr.misc.loadLineup}</span>
              </div>
              <button onClick={()=>setLineupPicker(null)} className="pm-close"><X size={14}/></button>
            </div>
            <div className="pm-body">
              {lineupPicker.templates.length===0?(
                <p className="text-[14px] font-semibold text-[var(--c-textMid)] leading-relaxed">{tr.ui.noLineups}</p>
              ):(
                <div className="flex flex-col gap-1.5 max-h-[50dvh] overflow-y-auto pk-scroll">
                  {lineupPicker.templates.map((t:any,i:number)=>(
                    <button key={t.id??i} type="button" onClick={()=>applyLineupTemplate(t)}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[var(--c-panel4)] border border-[rgba(var(--line-rgb),.14)] hover:border-[#E30613]/50 hover:bg-[#E30613]/8 text-left transition-all">
                      <span className="text-[14px] font-black uppercase tracking-wide text-[var(--c-text)] truncate">{t.name}</span>
                      <span className="shrink-0 px-2 py-1 rounded-lg bg-[#f6c744]/12 text-[#f6c744] text-[12px] font-black">{t.formation}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="pm-foot">
              <button onClick={()=>setLineupPicker(null)} className="pm-btn pm-btn-ghost">{tr.common.cancel}</button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          SCHEDULE MATCH — lightweight fixture planner
          (no result/squad/staff required — just the essentials for planning ahead)
      ═══════════════════════════════════════════ */}
      {scheduleOpen&&(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-tight flex items-center gap-2 text-[var(--c-text)]"><Calendar size={16}/>{tr.misc.scheduleMatch}</h2>
              <button onClick={()=>setScheduleOpen(false)} title={tr.common.close} className="pm-close"><X size={18}/></button>
            </div>

            <input placeholder={tr.misc.opponent} value={scheduleForm.opponent} onChange={e=>setScheduleForm({...scheduleForm,opponent:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[14px] font-bold outline-none"/>

            <DatePicker variant="zinc" value={scheduleForm.date} onChange={(v)=>setScheduleForm({...scheduleForm,date:v})} placeholder={tr.misc2.matchDatePh}/>

            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1.5">{tr.misc.competition}</p>
              <div className="flex flex-wrap gap-1.5">
                {COMPETITIONS.map(comp=>(
                  <button key={comp.label} onClick={()=>setScheduleForm({...scheduleForm,competition:comp.value})}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${scheduleForm.competition===comp.value?'bg-[#E30613] text-white shadow-lg shadow-[#E30613]/20':'bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-textFaint)] hover:bg-[var(--c-panel2)] hover:border-[#e3062c]/40'}`}>
                    {compLabel(comp.value,comp.label,tr)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-1.5">{tr.match.homeAway}</p>
              <div className="flex flex-wrap gap-1.5">
                {([["home",tr.match.home],["away",tr.match.away],["neutral",tr.match.neutral]] as const).map(([v,lbl])=>(
                  <button key={v} onClick={()=>setScheduleForm({...scheduleForm,homeAway:v})}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all ${scheduleForm.homeAway===v?'bg-[#E30613] text-white shadow-lg shadow-[#E30613]/20':'bg-zinc-50 border border-zinc-200 text-zinc-500 hover:border-[#E30613]/40'}`}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <input placeholder={tr.misc2.venueOptPh} value={scheduleForm.venue} onChange={e=>setScheduleForm({...scheduleForm,venue:e.target.value})} className="w-full p-2.5 bg-zinc-50 rounded-lg border border-zinc-200 text-[14px] font-bold outline-none"/>

            <div className="flex gap-2 pt-1">
              <button onClick={()=>setScheduleOpen(false)} className="flex-1 py-2.5 rounded-full text-[11px] font-black uppercase tracking-wider border border-[rgba(var(--line-rgb),.25)] bg-[var(--c-surface)] text-[var(--c-textBlue)] hover:bg-[var(--c-panel2)] hover:border-[rgba(var(--line-rgb),.4)] transition-all">{tr.common.cancel}</button>
              <button onClick={()=>{
                if(!scheduleForm.opponent.trim()){alert(tr.ui.alertEnterOpponent);return}
                if(!scheduleForm.date){alert(tr.ui.alertPickDate);return}
                const id=Date.now()
                const nm={...initMatch,id,opponent:scheduleForm.opponent.trim(),date:scheduleForm.date,competition:scheduleForm.competition,venue:scheduleForm.venue,homeAway:scheduleForm.homeAway,teamCategory:teamCat,status:canManageUsers?"approved":"pending",submittedBy:user?.username}
                setMatches((p:any)=>[...p,nm])
                if(canManageUsers)approveMatch(nm)
                setScheduleOpen(false)
              }} className="flex-[2] py-2.5 bg-[#E30613] text-white rounded-full text-[11px] font-black uppercase tracking-wider shadow-lg shadow-[#E30613]/25 hover:bg-red-700 hover:scale-[1.02] transition-all">{tr.misc.saveFixture}</button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════
          MATCH HISTORY MODAL
      ═══════════════════════════════════════════ */}
      <PasswordModal target={pwTarget} onClose={closePw} onSubmit={submitPw}/>
      <EmailModal open={emailModalOpen} currentEmail={user?.email??null} onClose={()=>setEmailModalOpen(false)} onSubmit={submitEmail}/>
      {isHistoryOpen&&(()=>{
        // History shows only matches that have actually been played — upcoming
        // fixtures live exclusively in the Match centre / Next-match banner.
        const uniqueOpponents=[...new Set(playedMatches.map((m:any)=>m.opponent).filter(Boolean))].sort()
        const filteredMatches=opponentFilter?playedMatches.filter((m:any)=>m.opponent===opponentFilter):playedMatches
        // Numeric parse via lib/head-to-head (the old inline version compared the score
        // parts as strings, so "10" > "2" was false and double-digit wins went uncounted).
        const h2h=opponentFilter?(()=>{const r=headToHead(filteredMatches,opponentFilter);return{w:r.w,d:r.d,l:r.l}})():null
        return(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/80 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-[var(--c-cream2)] text-zinc-900 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-[rgba(var(--line-rgb),.14)] shrink-0">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <h2 className="text-xl font-black uppercase tracking-tight text-[var(--c-text)]">{tr.history.matchHistory}</h2>
                      <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e3062c]/15 border border-[#e3062c]/30 text-[#ff4f66] text-[10px] font-black tracking-wider whitespace-nowrap"><Calendar size={10}/>{filteredMatches.length} {tr.history.matches}</span>
                    </div>
                  </div>
                <div className="flex items-center gap-3 shrink-0">
                  {h2h&&<div className="flex items-center gap-1">
                    <span className="w-9 h-7 rounded-lg bg-[#f6c744] text-[#0c1f3d] text-[12px] font-black flex items-center justify-center">{h2h.w}W</span>
                    <span className="w-9 h-7 rounded-lg bg-[rgba(var(--line-rgb),.1)] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-textBlue)] text-[12px] font-black flex items-center justify-center">{h2h.d}D</span>
                    <span className="w-9 h-7 rounded-lg bg-[#e3062c] text-white text-[12px] font-black flex items-center justify-center">{h2h.l}L</span>
                  </div>}
                  {uniqueOpponents.length>0&&<Select variant="mini" value={opponentFilter} onChange={setOpponentFilter} placeholder={tr.misc2.allOpponents}
                    options={uniqueOpponents.map((o:any)=>({value:String(o),label:String(o)}))}/>}
                </div>
                <button onClick={()=>{setIsHistoryOpen(false);setSelMatch(null);setOpponentFilter("")}} className="pm-close shrink-0"><X size={15}/></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              {opponentFilter&&<HeadToHead matches={playedMatches} members={members} opponent={opponentFilter} category={teamCat}/>}
              {filteredMatches.length===0&&(
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#e3062c]/10 border border-[#e3062c]/25 flex items-center justify-center"><Calendar size={26} className="text-[#ff4f66]/70"/></div>
                  <p className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-400">{tr.history.noMatches}</p>
                </div>
              )}
              {filteredMatches.map(match=>{
                let rs=match.result&&match.result!==''?String(match.result).trim().replace(/\s*-\s*/g,'-'):''
                if(rs&&!rs.includes('-')){const d=rs.replace(/\D/g,'');rs=d.length<2?'':d.slice(0,-1)+'-'+d.slice(-1)}
                const a=parseInt(rs.split('-')[0]), b=parseInt(rs.split('-')[1])
                const isWin=!isNaN(a)&&!isNaN(b)&&a>b
                const isDraw=!isNaN(a)&&!isNaN(b)&&a===b
                const isLoss=!isNaN(a)&&!isNaN(b)&&a<b
                const scoreBg=isWin?'bg-[#f6c744] text-[#0c1f3d]':isDraw?'bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.22)] text-[var(--c-textBlue)]':isLoss?'bg-[#e3062c] text-white':'bg-[var(--c-surface)] text-[var(--c-textDim)]'
                return(
                <div key={match.id} className={`rounded-xl bg-[var(--c-deep)] overflow-hidden shadow-md border ${isWin?'border-[rgba(246,199,68,.28)]':isLoss?'border-[rgba(227,6,44,.35)]':'border-[rgba(var(--line-rgb),.14)]'}`}>
                  <button onClick={()=>setSelMatch(selMatch?.id===match.id?null:match)} className="w-full text-left transition-all hover:bg-[var(--c-surface)]">
                    {/* Scoreboard bar */}
                    <div className="flex items-center px-4 py-2.5 border-b border-[rgba(var(--line-rgb),.1)]">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <span className={`text-[10px] font-black tracking-wider px-2 py-0.5 rounded-md shrink-0 ${isWin?'bg-[#f6c744] text-[#0c1f3d]':isLoss?'bg-[#e3062c] text-white':isDraw?'bg-[rgba(var(--line-rgb),.15)] text-[var(--c-textBlue)]':'bg-[rgba(var(--line-rgb),.1)] text-[var(--c-textDim)]'}`}>{isWin?'WIN':isLoss?'LOSS':isDraw?'DRAW':'—'}</span>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <span className="text-[var(--c-textBlue)]">{fmtDateWords(match.date)}</span>
                          {match.competition&&<><span className="text-[#3a4a63]">·</span><span className="text-[var(--c-textMid)]">{compLabel(match.competition,match.competition,tr)}</span></>}
                          {match.homeAway&&<><span className="text-[#3a4a63]">·</span><span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${match.homeAway==='home'?'bg-[#f6c744]/25 text-[#a9822e]':'bg-[rgba(var(--line-rgb),.12)] text-[var(--c-textMid)]'}`}>{homeAwayLabel(match.homeAway)}</span></>}
                        </div>
                      </div>
                      <ChevronDown size={12} className={`text-[var(--c-textDim)] transition-transform shrink-0 ${selMatch?.id===match.id?'rotate-180':''}`}/>
                    </div>
                    {/* Score */}
                    <div className="flex items-center justify-center gap-3 px-4 py-3.5">
                      <div className="flex items-center flex-1 justify-end gap-2 min-w-0">
                        <span className="text-[10px] font-black text-[var(--c-textDim)] uppercase tracking-wider shrink-0">TUN</span>
                        <span className="text-sm font-black text-[var(--c-text)] truncate">Tunisia</span>
                        <CountryFlag name="Tunisia" className="w-5 h-3 rounded-[2px]"/>
                      </div>
                      <div className="flex flex-col items-center shrink-0">
                        <span className={`text-2xl font-black px-5 py-1.5 rounded-xl tracking-widest shadow-lg ${scoreBg}`}>{match.result||"—"}</span>
                        <span className={`mt-1.5 text-[9px] font-black uppercase tracking-[0.2em] ${isWin?'text-[#f6c744]':isLoss?'text-[#ff4f66]':'text-[var(--c-textDim)]'}`}>{isWin?'Full-time win':isLoss?'Full-time loss':isDraw?'Full-time draw':'Final score'}</span>
                      </div>
                      <div className="flex items-center flex-1 justify-start gap-2 min-w-0">
                        <CountryFlag name={match.opponent} className="w-5 h-3 rounded-[2px]"/>
                        <span className="text-sm font-black text-[var(--c-text)] truncate">{match.opponent||'Opponent'}</span>
                        <span className="text-[10px] font-black text-[var(--c-textDim)] uppercase tracking-wider shrink-0">OPP</span>
                      </div>
                    </div>
                  </button>
                  {selMatch?.id===match.id&&(
                    <div className="border-t border-[rgba(var(--line-rgb),.1)] bg-[var(--c-surface)] p-4 space-y-4">

                      {/* Lineup */}
                      {Array.isArray(match.squad)&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                          <p className="text-[9px] font-black uppercase tracking-wider text-[#ff4f66] mb-2">{tr.misc.startingXI}</p>
                          <div className="space-y-1">
                            {match.squad.slice(0,11).map((pid:number,i:number)=>{
                              const pl=members.find((m:any)=>m.id===pid)
                              if(!pl) return null
                              const isOut=match.subs?.find((s:any)=>s.out===pl.id)
                              return(
                                <div key={pid} className="flex items-center gap-2 text-[12px]">
                                  <span className="text-zinc-300 font-black w-4 shrink-0 text-right">{i+1}</span>
                                  <span className="text-[8px] font-black px-1 py-0.5 rounded bg-[#e3062c]/15 text-[#ff4f66]">{(pl.position||"").slice(0,3)}</span>
                                  <span className={`font-bold truncate ${isOut?'line-through text-[var(--c-textDim)]':''}`}>{pl.name}</span>
                                  {isOut&&<span className="text-[9px] font-black text-[#ff4f66] ml-auto">OUT</span>}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                        <div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                          <p className="text-[9px] font-black uppercase tracking-wider text-[#f6c744] mb-2">{tr.misc.bench}</p>
                          <div className="space-y-1">
                            {match.squad.slice(11).map((pid:number)=>{
                              const pl=members.find((m:any)=>m.id===pid)
                              if(!pl) return null
                              const isIn=match.subs?.find((s:any)=>s["in"]===pl.id)
                              return(
                                <div key={pid} className="flex items-center gap-2 text-[12px]">
                                  <span className="text-[8px] font-black px-1 py-0.5 rounded bg-[#f6c744]/15 text-[#f6c744]">BN</span>
                                  <span className={`font-bold truncate ${isIn?'line-through text-[var(--c-textDim)]':''}`}>{pl.name}</span>
                                  {isIn&&<span className="text-[9px] font-black text-[#7fd6a8] ml-auto">IN</span>}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </div>}

                      {/* Opponent */}
                      {Array.isArray(match.opponentSquad)&&match.opponentSquad.length>0&&<div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-500 mb-2">{match.opponent}</p>
                        <div className="space-y-1">
                          {match.opponentSquad.map((name:string,i:number)=>(
                            <div key={i} className="flex items-center gap-2 text-[12px]">
                              <span className="text-zinc-300 font-black w-4 shrink-0 text-right">{i+1}</span>
                              <span className="font-bold truncate">{name}</span>
                            </div>
                          ))}
                        </div>
                      </div>}

                      {/* Events */}
                      <div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-2"><span className="w-3 h-[2px] rounded bg-[#f6c744]"/>{tr.misc.matchEvents}</p>
                        <div className="space-y-1.5 relative before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-[rgba(var(--line-rgb),.15)]">
                          {(Array.isArray(match.scorers)?match.scorers:[]).map((s:any,si:number)=>{
                            const pl=members.find((m:any)=>m.id===s.playerId)
                            if(!pl) return null
                            return Array.from({length:s.goals}).map((_,gi)=>(
                              <div key={`g-${s.playerId}-${gi}`} className="flex items-center gap-3 pl-0 relative">
                                <div className="w-[19px] h-[19px] rounded-full bg-[#f6c744]/15 border-2 border-[#f6c744] flex items-center justify-center shrink-0 z-10 text-[11px]">⚽</div>
                                <span className="font-bold text-xs text-zinc-800">{pl.name}</span>
                                <span className="ml-auto flex items-center gap-1.5">{minuteChip(match,`g:${s.playerId}:${gi+1}`)}<span className="text-[9px] font-bold text-[#f6c744] uppercase tracking-wider">{tr.misc.goal}</span></span>
                              </div>
                            ))
                          }).flat()}
                          {(Array.isArray(match.yellowCards)?match.yellowCards:[]).map((pid:number)=>{
                            const pl=members.find((m:any)=>m.id===pid)
                            if(!pl) return null
                            return(
                              <div key={`y-${pid}`} className="flex items-center gap-3 pl-0 relative">
                                <div className="w-[19px] h-[19px] rounded-full bg-[#f6c744]/10 border-2 border-[#f6c744]/60 shrink-0 z-10"/>
                                <span className="font-bold text-xs text-zinc-800">{pl.name}</span>
                                <span className="ml-auto flex items-center gap-1.5">{minuteChip(match,`y:${pid}`)}<span className="text-[9px] font-bold text-[#f6c744] uppercase tracking-wider">{tr.misc.yellow}</span></span>
                              </div>
                            )
                          })}
                          {(Array.isArray(match.redCards)?match.redCards:[]).map((pid:number)=>{
                            const pl=members.find((m:any)=>m.id===pid)
                            if(!pl) return null
                            return(
                              <div key={`r-${pid}`} className="flex items-center gap-3 pl-0 relative">
                                <div className="w-[19px] h-[19px] rounded-full bg-[#e3062c]/15 border-2 border-[#e3062c] shrink-0 z-10"/>
                                <span className="font-bold text-xs text-zinc-800">{pl.name}</span>
                                <span className="ml-auto flex items-center gap-1.5">{minuteChip(match,`r:${pid}`)}<span className="text-[9px] font-bold text-[#ff4f66] uppercase tracking-wider">{tr.misc.red}</span></span>
                              </div>
                            )
                          })}
                          {(Array.isArray(match.subs)?match.subs:[]).map((s:any,i:number)=>{
                            const on=members.find((m:any)=>m.id===s.out)?.name||'?'
                            const inn=members.find((m:any)=>m.id===s["in"])?.name||'?'
                            return(
                              <div key={`s-${i}`} className="flex items-center gap-3 pl-0 relative">
                                <div className="w-[19px] h-[19px] rounded-full bg-[var(--c-blue)]/20 border-2 border-[var(--c-blue)] flex items-center justify-center shrink-0 z-10 text-[11px]">↔</div>
                                <span className="font-bold text-xs text-zinc-800"><span className="text-[#ff4f66] line-through">{on}</span> → <span className="text-[#7fd6a8]">{inn}</span></span>
                                <span className="ml-auto flex items-center gap-1.5">{minuteChip(match,`s:${s.out}:${s["in"]}`)}<span className="text-[9px] font-bold text-[var(--c-blueSoft)] uppercase tracking-wider">{tr.misc.sub}</span></span>
                              </div>
                            )
                          })}
                          {(Array.isArray(match.opponentScorers)?match.opponentScorers:[]).map((s:any,si:number)=>Array.from({length:s.goals}).map((_,gi)=>(
                            <div key={`og-${si}-${gi}`} className="flex items-center gap-3 pl-0 relative">
                              <div className="w-[19px] h-[19px] rounded-full bg-[#4a4f5e]/40 border-2 border-[var(--c-textMid)] flex items-center justify-center shrink-0 z-10 text-[11px]">⚽</div>
                              <span className="font-bold text-xs text-zinc-600">{s.name}</span>
                              <span className="text-[9px] font-bold text-[var(--c-textMid)] ml-auto uppercase tracking-wider">{match.opponent} Goal</span>
                            </div>
                          ))).flat()}
                          {(Array.isArray(match.opponentYellowCards)?match.opponentYellowCards:[]).map((name:string,i:number)=>(
                            <div key={`oy-${i}`} className="flex items-center gap-3 pl-0 relative">
                              <div className="w-[19px] h-[19px] rounded-full bg-[#f6c744]/10 border-2 border-[#f6c744]/60 shrink-0 z-10"/>
                              <span className="font-bold text-xs text-zinc-600">{name}</span>
                              <span className="text-[9px] font-bold text-[#f6c744] ml-auto uppercase tracking-wider">{match.opponent} Yellow</span>
                            </div>
                          ))}
                          {(Array.isArray(match.opponentRedCards)?match.opponentRedCards:[]).map((name:string,i:number)=>(
                            <div key={`or-${i}`} className="flex items-center gap-3 pl-0 relative">
                              <div className="w-[19px] h-[19px] rounded-full bg-[#e3062c]/15 border-2 border-[#e3062c] shrink-0 z-10"/>
                              <span className="font-bold text-xs text-zinc-600">{name}</span>
                              <span className="text-[9px] font-bold text-[#ff4f66] ml-auto uppercase tracking-wider">{match.opponent} Red</span>
                            </div>
                          ))}
                          {(Array.isArray(match.opponentSubs)?match.opponentSubs:[]).map((s:any,i:number)=>(
                            <div key={`os-${i}`} className="flex items-center gap-3 pl-0 relative">
                              <div className="w-[19px] h-[19px] rounded-full bg-[var(--c-blue)]/20 border-2 border-[var(--c-blue)] flex items-center justify-center shrink-0 z-10 text-[11px]">↔</div>
                              <span className="font-bold text-xs text-zinc-600"><span className="text-[#ff4f66] line-through">{s.out}</span> → <span className="text-[#7fd6a8]">{s.in}</span></span>
                              <span className="text-[9px] font-bold text-[var(--c-blueSoft)] ml-auto uppercase tracking-wider">{match.opponent} Sub</span>
                            </div>
                          ))}
                          {(!match.scorers||match.scorers.length===0)&&(!match.yellowCards||match.yellowCards.length===0)&&(!match.redCards||match.redCards.length===0)&&(!match.subs||match.subs.length===0)&&(!match.opponentScorers||match.opponentScorers.length===0)&&(!match.opponentYellowCards||match.opponentYellowCards.length===0)&&(!match.opponentRedCards||match.opponentRedCards.length===0)&&(!match.opponentSubs||match.opponentSubs.length===0)&&(
                            <div className="flex items-center justify-center py-6"><span className="text-[11px] text-zinc-400 font-semibold">{tr.misc.noEventsRecorded}</span></div>
                          )}
                      </div>
                    </div>

                      {/* Match Stats */}
                      {(match.tunisiaPossession||match.opponentPossession||match.tunisiaShots||match.opponentShots)&&<div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-[var(--c-textMid)] mb-2 flex items-center gap-2"><span className="w-3 h-[2px] rounded bg-[#e3062c]"/>{tr.misc.matchStatsShort}</p>
                        <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-1 text-[12px] font-bold items-center">
                          <span className="text-right text-zinc-700">{match.tunisiaPossession||"0"}%</span><span className="text-[9px] font-black text-zinc-400">{tr.misc.poss}</span><span className="text-zinc-500">{match.opponentPossession||"0"}%</span>
                          <span className="text-right text-zinc-700">{match.tunisiaShots||"0"}</span><span className="text-[9px] font-black text-zinc-400">{tr.misc.shots}</span><span className="text-zinc-500">{match.opponentShots||"0"}</span>
                          <span className="text-right text-zinc-700">{match.tunisiaShotsOnTarget||"0"}</span><span className="text-[9px] font-black text-zinc-400">{tr.misc.sot}</span><span className="text-zinc-500">{match.opponentShotsOnTarget||"0"}</span>
                          <span className="text-right text-zinc-700">{match.tunisiaCorners||"0"}</span><span className="text-[9px] font-black text-zinc-400">{tr.misc.corn}</span><span className="text-zinc-500">{match.opponentCorners||"0"}</span>
                          <span className="text-right text-zinc-700">{match.tunisiaFouls||"0"}</span><span className="text-[9px] font-black text-zinc-400">{tr.misc.fouls}</span><span className="text-zinc-500">{match.opponentFouls||"0"}</span>
                        </div>
                      </div>}

                      {/* Post-match video library — clips come from the shared
                          library_videos store (the same source /match/[id] reads),
                          filtered to this fixture by opponent + date stamp. */}
                      {(()=>{
                        const opp=String(match.opponent||"").toLowerCase()
                        const date=String(match.date||"").slice(0,10)
                        const vids=libraryVideos.filter(v=>{
                          const hay=`${v.title||""} ${v.description||""}`.toLowerCase()
                          if(opp&&!hay.includes(opp))return false
                          // A clip stamped with a match date belongs to that fixture
                          // alone — the two legs against the same opponent share a name.
                          const stamp=hay.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
                          return stamp?stamp===date:true
                        })
                        return(
                        <div className="bg-[var(--c-deep)] rounded-lg border border-[rgba(var(--line-rgb),.14)] p-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[9px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-2"><span className="w-3 h-[2px] rounded bg-[#7ec3ff]"/>{tr.videos.label}</p>
                          {(p.addMatch||canManageUsers)&&(
                            <button onClick={()=>{setAddVideoFor(addVideoFor===match.id?null:match.id);setVideoDraft({title:"",url:"",kind:"match"})}} className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[#7ec3ff] hover:text-[#a9dcff] transition-all"><Plus size={10}/> {tr.videos.addVideo}</button>
                          )}
                        </div>
                        {addVideoFor===match.id&&(
                          <div className="mb-3 p-2.5 rounded-lg bg-[var(--c-surface)] border border-[rgba(var(--line-rgb),.14)] space-y-2">
                            <input value={videoDraft.title} onChange={e=>setVideoDraft({...videoDraft,title:e.target.value})} placeholder={tr.videos.titlePh} className="w-full px-2.5 py-2 rounded-lg bg-[var(--c-deep)] border border-[rgba(var(--line-rgb),.18)] text-[var(--c-text)] placeholder-[var(--c-textFaint)] text-[12px] font-bold outline-none focus:border-[#7ec3ff]/50"/>
                            <input value={videoDraft.url} onChange={e=>setVideoDraft({...videoDraft,url:e.target.value})} placeholder={tr.videos.urlPh} className="w-full px-2.5 py-2 rounded-lg bg-[var(--c-deep)] border border-[rgba(var(--line-rgb),.18)] text-[var(--c-text)] placeholder-[var(--c-textFaint)] text-[12px] font-bold outline-none focus:border-[#7ec3ff]/50"/>
                            <Select variant="mini" value={videoDraft.kind} onChange={k=>setVideoDraft({...videoDraft,kind:k})}
                              options={(["match","highlight","training","live"] as const).map(k=>({value:k,label:tr.library.kindOne[k]}))}/>
                            <div className="flex justify-end gap-2">
                              <button onClick={()=>setAddVideoFor(null)} className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-[var(--c-textDim)]">{tr.common.cancel}</button>
                              <button onClick={async()=>{
                                const url=videoDraft.url.trim()
                                if(!videoPlayback(url)){alert(tr.videos.invalidUrl);return}
                                // The description carries the fixture date + opponent so the
                                // date-stamped filter binds the clip to this match only.
                                const res=await addLibraryVideo({
                                  title:videoDraft.title.trim()||tr.videos.label,
                                  description:`${date} vs ${match.opponent||""}`.trim(),
                                  kind:videoDraft.kind as "match"|"highlight"|"training"|"live",
                                  teamCategory:match.teamCategory||teamCat,
                                  source:"link",url,
                                })
                                if(res.error){alert(res.error);return}
                                await reloadVideos()
                                setAddVideoFor(null)
                              }} className="px-3 py-1.5 rounded-lg bg-[#7ec3ff] text-[#0c1f3d] text-[10px] font-black uppercase tracking-wider">{tr.common.save}</button>
                            </div>
                          </div>
                        )}
                        {vids.length===0?(
                          <p className="text-[11px] text-zinc-400 font-semibold text-center py-2">{tr.videos.none}</p>
                        ):(
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {vids.map((v:any)=>{
                              const key=`${match.id}:${v.id}`
                              const pb=v.source==="link"?videoPlayback(v.url||""):null
                              const thumb=v.source==="link"?videoThumb(v.url||""):null
                              const playing=playVideo===key
                              return(
                              <div key={v.id} className="rounded-lg overflow-hidden border border-[rgba(var(--line-rgb),.14)] bg-black/20">
                                <button onClick={()=>{if(pb?.type==="iframe")setPlayVideo(playing?null:key)}} className="group relative block aspect-video w-full overflow-hidden bg-gradient-to-br from-[#0d1f3c] to-[#1a2f55]">
                                  {playing&&pb?(
                                    <iframe src={pb.src} title={v.title} className="absolute inset-0 w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>
                                  ):(
                                    <>
                                      {thumb&&<img src={thumb} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display="none"}} className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"/>}
                                      {pb?.type==="iframe"&&(
                                        <span className="absolute inset-0 flex items-center justify-center">
                                          <span className="w-10 h-10 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-white transition-transform group-hover:scale-110"><Play size={16} fill="currentColor"/></span>
                                        </span>
                                      )}
                                    </>
                                  )}
                                </button>
                                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                                  <span className="text-[11px] font-bold text-[var(--c-text)] truncate">{v.title}</span>
                                  {(p.deleteMatch||canManageUsers)&&(
                                    <button onClick={async()=>{if(await askConfirm(tr.videos.confirmDelete)){const res=await deleteLibraryVideo(v);if(res.error)alert(res.error);await reloadVideos()}}} className="shrink-0 text-[var(--c-textDim)] hover:text-[#ff4f66] transition-all"><Trash2 size={11}/></button>
                                  )}
                                </div>
                              </div>
                            )})}
                          </div>
                        )}
                        </div>
                        )
                      })()}

                      {/* Match Sheet + Modify + Delete */}
                      <div className="flex justify-end gap-2">
                        <button onClick={()=>setMatchSheetTarget(match)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg pm-btn-soft text-[#ffbfca] text-[10px] font-black uppercase tracking-wider"><ClipboardCheck size={11}/> {tr.misc.matchSheet}</button>
                        {(p.addMatch||canManageUsers)&&<button onClick={()=>{setMatchForm({...initMatch,...match,eventMinutes:match.eventMinutes||{}});setMatchStep(0);setActionPick(null);setSubOutId(null);setIsMatchOpen(true)}} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[rgba(var(--line-rgb),.22)] text-[var(--c-textBlue)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--c-surface)] transition-all"><Edit3 size={11}/> {tr.common.edit}</button>}
                        {p.deleteMatch&&<button onClick={async()=>{if(await askConfirm(tr.league.confirmDeleteMatch)){reverseMatchCards(match);setMatches(m=>m.filter((x:any)=>x.id!==match.id));setSelMatch(null)}}} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[rgba(255,79,102,.35)] bg-[#e3062c]/10 text-[#ff4f66] text-[10px] font-black uppercase tracking-wider hover:bg-[#e3062c] hover:text-white transition-all"><Trash2 size={11}/> {tr.history.delete}</button>}
                      </div>
                    </div>
                  )}
                </div>
              )})}
            </div>
          </div>
        </div>
      )})()}

      {/* ═══════════════════════════════════════════
          OFFICIAL MATCH SHEET (FEUILLE DE MATCH)
      ═══════════════════════════════════════════ */}
      {matchSheetTarget&&(()=>{
        const match=matchSheetTarget
        const xi=(match.squad||[]).slice(0,11).map((pid:number)=>members.find((m:any)=>m.id===pid)).filter(Boolean)
        const bench=(match.squad||[]).slice(11).map((pid:number)=>members.find((m:any)=>m.id===pid)).filter(Boolean)
        const staff=members.filter((m:any)=>m.role==="COACHES"&&inCategory(m,match.teamCategory))
        const rowFor=(pos:string)=>{
          const P=(pos||"").toUpperCase()
          if(P.includes("GOAL")||P==="GK") return 0
          if(P.includes("DEF")||P==="CB"||P==="LB"||P==="RB") return 1
          if(P.includes("MID")) return 2
          return 3
        }
        const rows=[[],[],[],[]] as any[][]
        xi.forEach((pl:any)=>rows[rowFor(pl.position)].push(pl))
        const scorerNames=(match.scorers||[]).flatMap((s:any)=>{
          const pl=members.find((m:any)=>m.id===s.playerId); return pl?Array(s.goals).fill(pl.name):[]
        })
        return(
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-2 sm:p-4 bg-black/85 match-sheet-print">
          <div className="w-full max-w-3xl bg-[var(--c-cream2)] text-zinc-900 rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">

            <div className="match-sheet-print-btn flex items-center justify-between px-6 py-3 border-b border-zinc-100 bg-[var(--c-cream3)] rounded-t-2xl sticky top-0">
              <span className="text-[12px] font-black uppercase tracking-widest text-zinc-500">{tr.misc.officialMatchSheet}</span>
              <div className="flex gap-2">
                <button onClick={()=>window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E30613] text-white text-[11px] font-black uppercase tracking-wider hover:bg-red-700 transition-all">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                  Print / Save PDF
                </button>
                <button onClick={()=>setMatchSheetTarget(null)} title={tr.common.close} className="w-8 h-8 rounded-lg bg-zinc-100 hover:bg-[#e3062c]/20 hover:text-[#ff4f66] flex items-center justify-center transition-all"><X size={15} className="text-zinc-400"/></button>
              </div>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto flex-1">
              {/* Document header */}
              <div className="flex items-center gap-4 pb-4 border-b-2 border-zinc-900">
                <img src="/ftf-logo.png" className="h-16 w-16 object-contain" alt=""/>
                <div className="flex-1">
                  <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-zinc-500">Fédération Tunisienne de Football</p>
                  <h1 className="text-xl font-black uppercase tracking-tight">{tr.misc.officialMatchSheet}</h1>
                  <p className="text-[12px] font-bold text-[#E30613] uppercase tracking-wider">{catLabelT(match.teamCategory,tr)} {match.competition&&`· ${compLabel(match.competition,match.competition,tr)}`}</p>
                </div>
                <div className="text-right text-[12px] font-bold text-zinc-500">
                  <p>{fmtDateWords(match.date)||"—"}</p>
                  <p className="mt-0.5">{match.venue||tr.ui.venueTbd}{match.homeAway?` · ${homeAwayLabel(match.homeAway)}`:""}</p>
                </div>
              </div>

              {/* Score line */}
              <div className="flex items-center justify-center gap-6 py-6">
                <span className="text-lg font-black uppercase">Tunisia</span>
                <span className="text-3xl font-black bg-zinc-900 text-white px-6 py-1.5 rounded-xl tracking-widest">{match.result||"—"}</span>
                <span className="text-lg font-black uppercase">{match.opponent||"Opponent"}</span>
              </div>

              {/* Formation pitch — uses the real saved formation if this match was built in Squad Lab, else auto-groups by position */}
              {match.formation&&match.formationSlots?(
                <div className="mb-6">
                  <FormationPitch formation={match.formation} slots={match.formationSlots} members={members} compact/>
                </div>
              ):(
              <div className="relative rounded-2xl overflow-hidden mb-6 max-h-56" style={{background:"linear-gradient(180deg, #2d7a3a 0%, #26692f 100%)", aspectRatio:"16/6"}}>
                <div className="absolute inset-3 border-2 border-white/40 rounded-lg"/>
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border-2 border-white/40"/>
                <div className="absolute left-1/2 top-3 -translate-x-1/2 w-1/3 h-[15%] border-2 border-t-0 border-white/40"/>
                <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-1/3 h-[15%] border-2 border-b-0 border-white/40"/>
                <div className="absolute inset-0 flex flex-col-reverse justify-around py-2">
                  {rows.map((row,ri)=>row.length>0&&(
                    <div key={ri} className="flex items-center justify-center gap-3 flex-wrap px-4">
                      {row.map((pl:any,i:number)=>{
                        const overallIdx=xi.findIndex((x:any)=>x.id===pl.id)
                        return(
                          <div key={pl.id} className="flex flex-col items-center">
                            <div className="w-6 h-6 rounded-full bg-white text-zinc-900 flex items-center justify-center text-[11px] font-black shadow-md">{overallIdx+1}</div>
                            <span className="text-[9px] font-bold text-white mt-0.5 max-w-[60px] text-center truncate drop-shadow">{pl.name}</span>
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* XI / Bench / Staff */}
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-[#E30613] mb-2 pb-1 border-b border-zinc-200">{tr.misc.startingXI}</p>
                  <div className="space-y-1">
                    {xi.map((pl:any,i:number)=>(
                      <div key={pl.id} className="flex items-center gap-2 text-[13px]">
                        <span className="font-black text-zinc-300 w-4">{i+1}</span>
                        <span className="font-bold truncate">{pl.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-amber-600 mb-2 pb-1 border-b border-zinc-200">{tr.misc.substitutes}</p>
                  <div className="space-y-1">
                    {bench.map((pl:any,i:number)=>(
                      <div key={pl.id} className="flex items-center gap-2 text-[13px]">
                        <span className="font-black text-zinc-300 w-4">{i+12}</span>
                        <span className="font-bold truncate">{pl.name}</span>
                      </div>
                    ))}
                    {bench.length===0&&<p className="text-[12px] text-zinc-300 italic">{tr.misc.noneListed}</p>}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500 mb-2 pb-1 border-b border-zinc-200">{tr.misc.coachingStaff}</p>
                  <div className="space-y-1">
                    {staff.map((pl:any)=>(
                      <div key={pl.id} className="text-[13px]">
                        <span className="font-bold truncate block">{pl.name}</span>
                        <span className="text-[11px] text-zinc-400">{posLabel(pl.position,tr)}</span>
                      </div>
                    ))}
                    {staff.length===0&&<p className="text-[12px] text-zinc-300 italic">{tr.misc.noneListed}</p>}
                  </div>
                </div>
              </div>

              {/* Cards & scorers */}
              <div className="grid grid-cols-3 gap-4 mb-6 text-[13px]">
                <div className="bg-zinc-50 rounded-lg p-3">
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500 mb-1.5">{tr.misc.scorers}</p>
                  {scorerNames.length>0?scorerNames.map((n:string,i:number)=><p key={i} className="font-bold">⚽ {n}</p>):<p className="text-zinc-300 italic text-[12px]">{tr.misc.none}</p>}
                </div>
                <div className="bg-zinc-50 rounded-lg p-3">
                  <p className="text-[11px] font-black uppercase tracking-wider text-yellow-600 mb-1.5">{tr.misc.yellowCards}</p>
                  {(match.yellowCards||[]).length>0?(match.yellowCards||[]).map((pid:number)=>{const pl=members.find((m:any)=>m.id===pid);return pl&&<p key={pid} className="font-bold">🟨 {pl.name}</p>}):<p className="text-zinc-300 italic text-[12px]">{tr.misc.none}</p>}
                </div>
                <div className="bg-zinc-50 rounded-lg p-3">
                  <p className="text-[11px] font-black uppercase tracking-wider text-red-600 mb-1.5">{tr.misc.redCards}</p>
                  {(match.redCards||[]).length>0?(match.redCards||[]).map((pid:number)=>{const pl=members.find((m:any)=>m.id===pid);return pl&&<p key={pid} className="font-bold">🟥 {pl.name}</p>}):<p className="text-zinc-300 italic text-[12px]">{tr.misc.none}</p>}
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8 mt-4 border-t border-zinc-200">
                <div>
                  <div className="h-12 border-b border-zinc-300"/>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mt-1">{tr.misc.teamOfficialSig}</p>
                </div>
                <div>
                  <div className="h-12 border-b border-zinc-300"/>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mt-1">{tr.misc.matchRefSig}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )})()}

      </>
      )}

      {confirmState&&(
        <div className="pm-backdrop" style={{zIndex:400}}>
          <div className="pm-panel pm-panel-sm">
            <div className="pm-head">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e3062c]/12 border border-[#e3062c]/35 flex items-center justify-center">
                  <AlertTriangle size={14} className="text-[#ff5f72]"/>
                </div>
                <span className="pm-title">{tr.common.confirm}</span>
              </div>
              <button onClick={()=>{confirmState.resolve(false);setConfirmState(null)}} className="pm-close"><X size={14}/></button>
            </div>
            <div className="pm-body">
              <p className="text-[14px] font-semibold text-[var(--c-text2)] leading-relaxed whitespace-pre-line">{confirmState.message}</p>
            </div>
            <div className="pm-foot">
              <button onClick={()=>{confirmState.resolve(false);setConfirmState(null)}} className="pm-btn pm-btn-ghost">{tr.common.cancel}</button>
              <button onClick={()=>{confirmState.resolve(true);setConfirmState(null)}} className="pm-btn pm-btn-red">{tr.common.confirm}</button>
            </div>
          </div>
        </div>
      )}

    </main>
  )
}
