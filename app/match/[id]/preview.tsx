"use client"
import React, { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft, Play, Trophy, Users, Video, CalendarDays, MapPin, Save, ShieldAlert, ClipboardList, Pencil, X, Info, Sparkles, Rocket, Flame, Brain } from "lucide-react"
import { authHeaders } from "@/lib/auth-headers"
import { useTranslate } from "@/lib/language-context"
import { CountryFlag } from "@/components/country-flag"
import { videoPlayback, videoThumb } from "@/lib/video-embed"
import { supabase } from "@/lib/supabase"

type Meeting = { id: string; date: string; competition: string; gf: number; ga: number; outcome: "W" | "D" | "L" }
type H2H = {
  played: number; w: number; d: number; l: number; gf: number; ga: number; winRate: number; cleanSheets: number
  last: Meeting[]; biggestWin: Meeting | null; heaviestLoss: Meeting | null
  scorers: { playerId: number; name: string; goals: number }[]; streak: { type: "W" | "D" | "L"; n: number } | null
}
type Data = {
  match: any; h2h: H2H
  opponent: { id: number; name: string; logo?: string; country?: string } | null
  last: any[]; players: any[]
  availability: { fit: number; injury: number; suspended: number; out: { name: string; status: string; note: string }[] }
  discipline: { played: number; corners: number; opponentCorners: number; yellows: number; reds: number; opponentYellows: number; fouls: number; possession: number }
  override: { form: any[]; players: any[] }
  manual: { form: boolean; players: boolean }
  lineup: { xi: any[]; bench: any[] }
  topScorer: string; sourceUrl: string; canEdit: boolean
}

const tone: Record<string, string> = { W: "bg-[#f6c744] text-[#0b1322]", D: "bg-[#e3062c]/10 text-white ring-1 ring-[#e3062c]/40 text-white", L: "bg-[#e3062c] text-white" }
const statusTone: Record<string, string> = { fit: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40", injury: "bg-amber-500/15 text-amber-400 border-amber-500/40", suspended: "bg-[#e3062c]/15 text-[#ff5f72] border-[#e3062c]/40" }

export function MatchPreview({ id }: { id: string }) {
  const router = useRouter()
  const { tr, lang } = useTranslate()
  const L = tr.matchPreview
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState("")
  const [videos, setVideos] = useState<any[]>([])
  const [playing, setPlaying] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [formText, setFormText] = useState("")
  const [playersText, setPlayersText] = useState("")
  const [note, setNote] = useState("")
  const [referee, setReferee] = useState("")
  const [travel, setTravel] = useState("")
  const [timezone, setTimezone] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")

  const reload = () => authHeaders().then(h => fetch(`/api/match-preview?id=${encodeURIComponent(id)}`, { headers: h, cache: 'no-store' }).then(async r => {
    const d = await r.json()
    if (r.ok) setData(d)
  }))

  useEffect(() => {
    let alive = true
    authHeaders().then(h => fetch(`/api/match-preview?id=${encodeURIComponent(id)}`, { headers: h, cache: 'no-store' }).then(async r => {
      const d = await r.json()
      if (!alive) return
      if (!r.ok) setError(d.error || L.error)
      else {
        setData(d)
        setFormText((d.override?.form || []).map((x: any) => `${x.date || ''} | ${x.home || ''} vs ${x.away || ''} | ${x.gf ?? ''}-${x.ga ?? ''} | ${x.competition || ''}`).join('\n'))
        setPlayersText((d.override?.players || []).map((x: any) => `${x.name || ''} | ${x.goals ?? ''} | ${x.position || ''}`).join('\n'))
        setReferee(String(d.match?.details?.referee || ''))
        setTravel(String(d.match?.details?.travelNotes || ''))
        setTimezone(String(d.match?.details?.timezone || ''))
      }
    })).catch(() => { if (alive) setError(L.error) })
    supabase.from('library_videos').select('*').order('created_at', { ascending: false }).then(({ data: v }) => { if (alive) setVideos(v || []) })
    return () => { alive = false }
  }, [id])

  const fmt = useMemo(() => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-TN' : lang === 'fr' ? 'fr-TN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), [lang])
  const day = (d?: string) => {
    if (!d) return '—'
    const s = String(d)
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return s
    const date = new Date(s.slice(0, 10) + 'T00:00:00')
    if (isNaN(date.getTime())) return s
    return fmt.format(date)
  }

  const relatedVideos = useMemo(() => {
    if (!data) return []
    const m = data.match
    const opp = String(m.opponent || '').toLowerCase()
    const date = String(m.match_date || m.date || '').slice(0, 10)
    return videos.filter(v => {
      const hay = `${v.title || ''} ${v.description || ''}`.toLowerCase()
      if (!hay.includes(opp)) return false
      // A clip stamped with a match date belongs to that fixture alone — the two
      // legs against the same opponent share a name. Undated clips keep the
      // looser opponent-only match so older library entries still show.
      const stamp = hay.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
      return stamp ? stamp === date : true
    }).slice(0, 8)
  }, [videos, data])

  const save = async (patch: Record<string, any>, okMsg: string) => {
    setSaving(true); setMsg("")
    const r = await fetch('/api/match-preview', { method: 'POST', headers: { ...await authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id: Number(id), patch }) })
    const d = await r.json()
    setSaving(false)
    setMsg(r.ok ? okMsg : (d.error || L.error))
    if (r.ok) { await reload(); if (patch.note) setNote("") }
  }

  if (error) return (
    <main className="min-h-screen bg-[#070f1c] flex items-center justify-center p-4">
      <div className="max-w-md w-full p-8 rounded-3xl bg-[#0e1a30] border border-[#f6c744]/20 shadow-2xl shadow-[#e3062c]/20 text-center">
        <ShieldAlert size={36} className="mx-auto mb-4 text-[#ff5f72] drop-shadow-[0_0_20px_rgba(227,6,44,.3)]"/>
        <h2 className="text-xl font-black uppercase tracking-tight text-[#e2e8f0] mb-2">{tr.ui.error}</h2>
        <p className="text-sm text-[#94a3b8] mb-6">{error || tr.ui.failed}</p>
        <button onClick={() => router.back()} className="flex items-center justify-center gap-2 px-6 py-3 bg-[#E30613] text-white rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all hover:brightness-110 active:scale-[.97]">
          <ChevronLeft size={14}/> {tr.common.back}
        </button>
      </div>
    </main>
  )
  if (!data) return (
    <main className="min-h-screen bg-[#070f1c] flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-4">
        <div className="relative w-12 h-12 rounded-full bg-[#E30613]/10 flex items-center justify-center animate-[spin_1s_linear_infinite]">
          <Sparkles size={16} className="text-[#f6c744] animate-pulse"/>
        </div>
        <p className="text-xs font-black uppercase tracking-wider text-[#94a3b8]">{L.loading}</p>
      </div>
    </main>
  )

  const { match, h2h, availability, discipline } = data
  const oppName = String(match.opponent || tr.matchPreview.tbd)
  // The API returns the raw `matches` row: the date lives in `match_date`, while
  // venue/result live in `details`. `matchFromDb` normally flattens these, so the
  // preview must accept both shapes.
  const matchDate = match.match_date || match.date || ''
  const venue = match.venue || match.details?.venue || ''
  const result = String(match.result || match.details?.result || '').trim()
  const played = result.length > 0
  const details = match.details || {}
  const notes: any[] = Array.isArray(details.teamNotes) ? details.teamNotes : []
  const tile = (label: string, value: string) => (
    <div className="p-4 rounded-xl bg-[#0e1a30]/80 border border-white/5 text-center">
      <b dir="ltr" className="block text-[15px] font-black text-[#e2e8f0]">{value}</b>
      <span className="block text-[9px] font-black uppercase tracking-[.2em] text-[#94a3b8]">{label}</span>
    </div>
  )

  const handleBack = () => router.back()

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#070f1c] via-[#070f1c] to-[#0e1a30]">
      {/* Decorative gradient blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[40%] bg-[#E30613]/8 blur-[140px] rounded-full animate-[pulse_7s_ease-in-out_infinite]"/>
        <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[50%] bg-[#f6c744]/8 blur-[140px] rounded-full animate-[pulse_9s_ease-in-out_infinite]"/>
        <div className="absolute top-[25%] left-[25%] w-[40%] h-[40%] bg-[#1a294d]/30 blur-[120px] rounded-full"/>
      </div>

      {/* Back nav */}
      <nav className="relative z-20 max-w-[1300px] mx-auto px-6 py-4">
        <button onClick={handleBack} className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm text-[11px] font-black uppercase tracking-widest hover:bg-white/10 transition-all text-[#e2e8f0]">
          <ChevronLeft size={15}/> {tr.common.back}
        </button>
      </nav>

      {/* Flash message */}
      {msg && <div className="relative z-20 max-w-[1300px] mx-auto px-6 mb-4">
        <div className={`px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-wider border text-[var(--c-text)] ${saving?'bg-emerald-500/10 border-emerald-500/20 text-emerald-400':'bg-[#e3062c]/10 border-[#e3062c]/20 text-[#ff5f72]'}`}>{msg}</div>
      </div>}

      {/* Edit dossier */}
      {editOpen && data.canEdit && (
        <section className="relative z-20 max-w-[1300px] mx-auto px-6 mb-8">
          <div className="rounded-3xl p-8 bg-[#0e1a30] border border-[rgba(var(--line-rgb),.25)] shadow-2xl mb-6">
            <h2 className="flex items-center gap-3 mb-5 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Pencil size={14}/> {L.editData}</h2>
            <label className="block text-[10px] font-black uppercase tracking-[.15em] text-[#94a3b8] mb-2">{L.oppFormEdit}</label>
            <textarea rows={5} value={formText} onChange={e => setFormText(e.target.value)} placeholder={L.formPh} className="mt-2 w-full p-4 rounded-xl bg-[#070f1c] border border-[#f6c744]/20 text-[#e2e8f0] font-bold outline-none focus:border-[#f6c744]/50 transition-all"/>
            <label className="block text-[10px] font-black uppercase tracking-[.15em] text-[#94a3b8] mb-2 mt-6">{L.playersEdit}</label>
            <textarea rows={4} value={playersText} onChange={e => setPlayersText(e.target.value)} placeholder={L.playersPh} className="mt-2 w-full p-4 rounded-xl bg-[#070f1c] border border-[rgba(var(--line-rgb),.25)] text-[#e2e8f0] font-bold outline-none focus:border-[#f6c744]/50 transition-all"/>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
              <label className="block text-[10px] font-black uppercase tracking-[.15em] text-[#94a3b8] mb-2">{L.referee}<input value={referee} onChange={e => setReferee(e.target.value)} className="mt-2 w-full p-3 rounded-xl bg-[#070f1c] border border-[rgba(var(--line-rgb),.25)] text-[#e2e8f0] font-bold outline-none focus:border-[#f6c744]/50 transition-all"/></label>
              <label className="block text-[10px] font-black uppercase tracking-[.15em] text-[#94a3b8] mb-2">{L.timezone}<input value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="UTC+1" className="mt-2 w-full p-3 rounded-xl bg-[#070f1c] border border-[rgba(var(--line-rgb),.25)] text-[#e2e8f0] font-bold outline-none focus:border-[#f6c744]/50 transition-all"/></label>
              <label className="block text-[10px] font-black uppercase tracking-[.15em] text-[#94a3b8] mb-2">{L.travel}<input value={travel} onChange={e => setTravel(e.target.value)} className="mt-2 w-full p-3 rounded-xl bg-[#070f1c] border border-[rgba(var(--line-rgb),.25)] text-[#e2e8f0] font-bold outline-none focus:border-[#f6c744]/50 transition-all"/></label>
            </div>
            <button disabled={saving} className="mt-6 flex items-center justify-center gap-2 px-8 py-3.5 bg-[#E30613] text-white rounded-2xl text-[11px] font-black uppercase tracking-wider shadow-lg shadow-[#E30613]/40 transition-all hover:brightness-110 active:scale-[.97]" onClick={() => save({
              opponentForm: formText.split('\n').filter(x => x.trim()).map(line => {
                const [date, teams, score, competition] = line.split('|').map(x => x?.trim() || '')
                const [home, away] = teams.replace(/\s+vs\s+/i, '|').split('|')
                const [gf, ga] = score.split('-').map(x => x === '' ? null : Number(x))
                return { date, home, away, gf, ga, competition }
              }),
              opponentPlayers: playersText.split('\n').filter(x => x.trim()).map(line => {
                const [name, goals, position] = line.split('|').map(x => x?.trim() || '')
                return { name, goals: Number(goals) || 0, position }
              }),
              referee, timezone, travelNotes: travel,
            }, L.saved)}><Save size={13}/>{saving ? L.saving : tr.common.save}</button>
          </div>
        </section>
      )}

      {/* Main content */}
      <section className="relative z-20 max-w-[1300px] mx-auto px-6 mb-10">
        {/* Hero */}
        <div className="relative rounded-[2rem] overflow-hidden border border-[rgba(var(--line-rgb),.3)] bg-gradient-to-br from-[#142c52] via-[#0b1322] to-[#0d1733] shadow-2xl mb-10">
          <div className="absolute inset-0" style={{background:"radial-gradient(600px 200px at 20% -10%, rgba(227,6,19,.35), transparent 60%)"}}/>
          <div className="relative p-6 sm:p-10">
            <div className="flex items-center justify-between mb-6">
              <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#E30613] text-white text-[10px] font-black uppercase tracking-[.15em] shadow-lg shadow-[#E30613]/40">
                <Sparkles size={11} className="animate-[spin_1s_linear_infinite]"/> {L.h2h}
              </span>
              <span className="px-3 py-1 rounded-full border border-[#f6c744]/30 text-[#f6c744] text-[10px] font-black uppercase tracking-wider">{match.competition || L.friendly}</span>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[34px] font-black uppercase tracking-tight text-white leading-none">
              <div className="flex items-center gap-2.5"><CountryFlag name="Tunisia" className="w-9 h-6 rounded-lg ring-white/25 ring-offset-2 ring-offset-[#142c52] shadow-[0_0_20px_rgba(227,6,19,.4)]"/><span>Tunisia</span></div>
              <span className="text-[#ff4f66] font-serif not-italic text-[38px]">vs</span>
              <div className="flex items-center gap-2.5"><CountryFlag name={oppName} className="w-9 h-6 rounded-lg ring-white/25 ring-offset-2 ring-offset-[#142c52] shadow-[0_0_20px_rgba(227,6,19,.4)]"/><span className="truncate">{oppName}</span></div>
            </p>
            <p className="mt-5 text-[12px] font-bold text-[#f6c744] uppercase tracking-wider">
              {day(matchDate)} · {venue || L.tbd}
            </p>
            {played && <span className="absolute bottom-0 left-0 right-0 h-[5px] bg-gradient-to-r from-[#E30613] via-[#f6c744] to-[#E30613]"/>}
          </div>
        </div>

        {/* Scoreboard */}
        {played && (
          <div className="flex justify-center mb-10">
            <div className="flex gap-3">
              <div className="relative w-20 h-20 rounded-full border-2 border-[#f6c744]/30 flex flex-col items-center justify-center px-3 bg-[#070f1c]/50 shadow-[0_0_40px_rgba(246,199,68,.25])">
                <span className="text-5xl font-black text-white tracking-none">{result.split('-')[0]}</span>
                <span className="text-[10px] font-black uppercase text-[#f6c744]/60 mt-0.5">TUN</span>
              </div>
              <div className="w-20 h-20 rounded-full border-2 border-[#e3062c]/30 flex flex-col items-center justify-center px-3 bg-[#070f1c]/50 shadow-[0_0_40px_rgba(227,6,44,.25])">
                <span className="text-5xl font-black text-white tracking-none">{result.split('-')[1]}</span>
                <span className="text-[10px] font-black uppercase text-[#e3062c]/60 mt-0.5">{oppName}</span>
              </div>
            </div>
          </div>
        )}

        {/* Starting XI + bench — only for matches that have been played. An
            upcoming fixture is opponent prep: no result, no line-ups. */}
        {played && (data.lineup?.xi?.length || 0) > 0 && (
          <section className="mt-10">
            <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Users size={14}/> {L.startingXI}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.lineup.xi.map((p: any, i: number) => (
                <div key={p.id ?? i} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
                  <span dir="ltr" className="w-8 h-8 shrink-0 rounded-full bg-[#E30613] flex items-center justify-center text-[12px] font-black text-white tabular-nums">{p.jersey ?? '—'}</span>
                  <div className="min-w-0">
                    <b className="block text-[12px] font-black text-[var(--c-text)] truncate">{p.name}</b>
                    <small className="block text-[9px] font-black uppercase tracking-wider text-[var(--c-textFaint)]">{p.position || L.player}</small>
                  </div>
                  <span className="ml-auto text-[10px] font-black text-[var(--c-textFaint)] tabular-nums">{i + 1}</span>
                </div>
              ))}
            </div>
            {data.lineup.bench.length > 0 && (
              <>
                <h3 className="mt-7 mb-4 text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textFaint)]">{L.bench}</h3>
                <div className="flex flex-wrap gap-2">
                  {data.lineup.bench.map((p: any, i: number) => (
                    <span key={p.id ?? i} dir="ltr" className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)] text-[11px] font-bold text-[var(--c-textMid)]">
                      <b className="text-[#f6c744] tabular-nums">{p.jersey ?? '—'}</b> {p.name}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* H2H */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-5 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Trophy size={14}/> {L.h2h}</h2>
          {h2h.played === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.firstMeeting.replace('{opp}', oppName)}</p>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3 mb-7">
                {tile(L.played, String(h2h.played))}
                {tile(L.goals, `${h2h.gf}–${h2h.ga}`)}
                {tile(L.winRate, `${h2h.winRate}%`)}
                {tile(L.cleanSheets, String(h2h.cleanSheets))}
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-[#0a1322] border border-[rgba(var(--line-rgb),.2)] mb-6">
                <span className="bg-[#f6c744]" style={{width:`${h2h.w/h2h.played*100}%`}}/>
                <span className="bg-[#e3062c]/10" style={{width:`${h2h.d/h2h.played*100}%`}}/>
                <span className="bg-[#e3062c]" style={{width:`${h2h.l/h2h.played*100}%`}}/>
              </div>
              <p className="mb-6 text-sm font-black text-[var(--c-textMid)]">
                {h2h.w} {L.won} · {h2h.d} {L.drawn} · {h2h.l} {L.lost}
                {h2h.streak ? ` · ${h2h.streak.type}${h2h.streak.n}` : ''}
              </p>
              <h3 className="mb-4 text-[10px] font-black uppercase tracking-[.2em] text-[var(--c-textFaint)]">{L.lastMeetings}</h3>
              <ul className="space-y-2.5">
                {h2h.last.map(m => (
                  <li key={m.id} className="flex items-center gap-3 p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
                    <span className="w-24 shrink-0 text-[11px] font-bold text-[var(--c-textMid)]">{day(m.date)}</span>
                    <span className="flex-1 min-w-0 truncate text-[12px] font-bold text-[var(--c-textMid)]">{m.competition}</span>
                    <b className={`${tone[m.outcome]} text-[13px] font-black tabular-nums dir="ltr"`}>{m.gf}–{m.ga}</b>
                  </li>
                ))}
              </ul>
              {h2h.scorers.length > 0 && (
                <p className="mt-6 text-xs font-black tracking-wider text-[var(--c-textMid)]"><b>{L.ourScorers}:</b> {h2h.scorers.map(s => `${s.name} (${s.goals})`).join(', ')}</p>
              )}
            </>
          )}
        </section>

        {/* Squad availability */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Users size={14}/> {L.availability}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {tile(L.fit, String(availability.fit))}
            {tile(L.injury, String(availability.injury))}
            {tile(L.suspended, String(availability.suspended))}
            {tile(L.keyPlayers, String(data.players.length))}
          </div>
          {availability.out.length > 0 && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {availability.out.map((p, i) => (
                <div key={i} className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
                  <span className={`px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-wider ${statusTone[p.status]}`}>{p.status}</span>
                  <span className="mt-2 block text-xs font-bold text-[var(--c-text)] truncate">{p.name}</span>
                  <small className="block mt-1 text-[10px] text-[var(--c-textFaint)]">{p.note}</small>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Opponent form */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><CalendarDays size={14}/> {L.oppForm}{data.sourceUrl && <a href={data.sourceUrl} target="_blank" rel="noreferrer" className="ml-auto px-2 py-1 rounded-full border border-[#f6c744]/20 text-[#f6c744] text-[9px] font-black uppercase tracking-wider">{L.openWiki}</a>}</h2>
          {data.last.length === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.noForm}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-[rgba(var(--line-rgb),.2)]">
                  <tr>
                    <th className="pb-3 text-[10px] font-black uppercase text-[var(--c-textFaint)]">{tr.performance.date}</th>
                    <th className="pb-3 text-[10px] font-black uppercase text-[var(--c-textFaint)]">{tr.performance.opponent}</th>
                    <th className="pb-3 text-[10px] font-black uppercase text-[var(--c-textFaint)]">{tr.performance.result}</th>
                    <th className="pb-3 text-[10px] font-black uppercase text-[var(--c-textFaint)]">{tr.misc.competition}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.last.map((m, i) => {
                    const oppIsHome = String(m.home || '').toLowerCase().includes(oppName.toLowerCase().split(' ')[0])
                    const gf = oppIsHome ? m.gf : m.ga
                    const ga = oppIsHome ? m.ga : m.gf
                    const out = gf != null && ga != null ? (gf > ga ? 'W' : gf < ga ? 'L' : 'D') : 'D'
                    return (
                      <tr key={i} className="border-b border-[rgba(var(--line-rgb),.1)] last:border-0">
                        <td className="py-3 text-[11px] font-bold text-[var(--c-text)]">{day(m.date)}</td>
                        <td className="py-3 flex-1 min-w-0 truncate text-[11px] font-bold text-[var(--c-textMid)]">{oppIsHome ? m.away : m.home}</td>
                        <td className={`py-3 text-[12px] font-black tabular-nums ${tone[out]}`} dir="ltr">{gf ?? '–'}–{ga ?? '–'}</td>
                        <td className="py-3 text-[11px] text-[var(--c-textMid)]">{m.competition}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Key players */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Users size={14}/> {L.keyPlayers}</h2>
          {data.topScorer && (
            <p className="mb-4 text-sm font-black text-[var(--c-textMid)]"><b>{L.topScorer}:</b> <span dir="ltr">{data.topScorer}</span></p>
          )}
          {data.players.length === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.noPlayers}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {data.players.map((p, i) => (
                <div key={i} className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
                  {p.photo ? (
                    <img src={p.photo} alt="" className="w-10 h-10 rounded-full mx-auto mb-2 object-cover border border-[rgba(var(--line-rgb),.2)]" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}/>
                  ) : (
                    <div className="w-10 h-10 rounded-full mx-auto mb-2 bg-[#1a294d] border border-[rgba(var(--line-rgb),.2)] flex items-center justify-center font-bold text-[10px] text-[var(--c-textFaint)]">{String(p.name || '').slice(0, 2).toUpperCase()}</div>
                  )}
                  <div><b className="block text-[11px] font-black text-[var(--c-text)] truncate">{p.name}</b><small className="text-[9px] text-[var(--c-textFaint)] uppercase tracking-wider">{p.position || L.player}</small></div>
                  <strong className="block mt-1 text-[11px] font-black text-[#f6c744]" dir="ltr">{p.goals || 0} {L.goalsShort}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Set pieces */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><ShieldAlert size={14}/> {L.setPieces}</h2>
          {discipline.played === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.noStats}</p>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3 mb-4">
                {tile(L.corners, `${discipline.corners}–${discipline.opponentCorners}`)}
                {tile(L.yellows, `${discipline.yellows}–${discipline.opponentYellows}`)}
                {tile(L.reds, String(discipline.reds))}
                {tile(L.possession, `${discipline.possession}%`)}
              </div>
              <p className="text-xs font-black tracking-wider text-[var(--c-textMid)]">{L.perGame} · {discipline.played} {L.played}</p>
            </>
          )}
        </section>

        {/* Logistics */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><MapPin size={14}/> {L.logistics}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
              <p className="text-[10px] font-black uppercase text-[var(--c-textFaint)] mb-1">{L.referee}</p>
              <p className="text-xs font-bold text-[var(--c-text)]">{details.referee || '—'}</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
              <p className="text-[10px] font-black uppercase text-[var(--c-textFaint)] mb-1">{L.timezone}</p>
              <p className="text-xs font-bold text-[var(--c-text)]">{details.timezone || '—'}</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
              <p className="text-[10px] font-black uppercase text-[var(--c-textFaint)] mb-1">{L.travel}</p>
              <p className="text-xs font-bold text-[var(--c-text)]">{details.travelNotes || '—'}</p>
            </div>
          </div>
        </section>

        {/* Team notes */}
        <section className="mt-10">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><ClipboardList size={14}/> {L.teamNotes}</h2>
          {notes.length === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.noNotes}</p>
          ) : (
            <div className="space-y-3">
              {notes.slice().reverse().map((n: any, i: number) => (
                <div key={i} className="p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.15)]">
                  <div className="flex items-center gap-2 mb-1">
                    <b className="text-xs font-black text-[#f6c744] uppercase tracking-wider">{n.author || 'staff'}</b>
                    <small className="text-[9px] text-[var(--c-textFaint)]">{n.at ? day(String(n.at).slice(0, 10)) : ''}</small>
                  </div>
                  <p className="text-xs font-bold text-[var(--c-textMid)] whitespace-pre-wrap">{n.text}</p>
                </div>
              ))}
            </div>
          )}
          {data.canEdit && (
            <div className="mt-5 flex flex-col sm:flex-row gap-3">
              <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} className="flex-1 p-3 rounded-2xl bg-[#070f1c] border border-[rgba(var(--line-rgb),.25)] text-[var(--c-text)] font-bold outline-none focus:border-[#f6c744]/50 transition-all" placeholder={L.notePh}/>
              <button disabled={saving || !note.trim()} className="flex items-center justify-center gap-2 px-8 py-3.5 bg-[#E30613] text-white rounded-2xl text-[11px] font-black uppercase tracking-wider shadow-lg shadow-[#E30613]/40 transition-all hover:brightness-110 active:scale-[.97]" onClick={() => save({ note }, L.saved)}>
                <Save size={13}/> {L.addNote}
              </button>
            </div>
          )}
        </section>

        {/* Videos */}
        <section className="mt-10 mb-12">
          <h2 className="flex items-center gap-3 mb-4 text-sm font-black uppercase tracking-[.2em] text-[#e2e8f0]"><Video size={14}/> {L.videos}</h2>
          {relatedVideos.length === 0 ? (
            <p className="rounded-2xl p-8 bg-[#0e1a30]/80 border border-[rgba(var(--line-rgb),.2)] text-center text-sm font-black text-[var(--c-textMid)]">{L.noVideos}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {relatedVideos.map(v => {
                const pb = v.source === 'link' ? videoPlayback(v.url || '') : null
                const thumb = v.source === 'link' ? videoThumb(v.url || '') : null
                return (
                  <button key={v.id} onClick={() => pb?.type === 'iframe' && setPlaying(pb.src)} className="group relative flex flex-col gap-2 p-3 rounded-2xl bg-[#0e1a30] border border-[rgba(var(--line-rgb),.2)] text-[var(--c-text)] hover:border-[#E30613]/50 hover:bg-[#0a1322] transition-all cursor-pointer">
                    <span className="relative block aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#0d1f3c] to-[#1a2f55]">
                      {thumb && (
                        <img src={thumb} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }}
                          className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity" />
                      )}
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-white transition-transform group-hover:scale-110"><Play size={16} fill="currentColor"/></span>
                      </span>
                    </span>
                    <span className="text-[11px] font-bold truncate">{v.title}</span>
                    {v.kind === 'live' && <span className="absolute top-5 left-5 px-2 py-1 rounded-full bg-[#e3062c] text-white text-[9px] font-black uppercase tracking-wider">LIVE</span>}
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </section>

      {playing && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPlaying(null)}>
          <div className="relative w-full max-w-2xl h-[70vh] bg-black rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <iframe src={playing} title="video" allow="autoplay; fullscreen" allowFullScreen className="w-full h-full"/>
          </div>
        </div>
      )}
    </main>
  )
}
