"use client"
import React, { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft, Play, Trophy, Users, Video, CalendarDays, MapPin, Save, ShieldAlert, ClipboardList, Pencil, X } from "lucide-react"
import { authHeaders } from "@/lib/auth-headers"
import { useTranslate } from "@/lib/language-context"
import { CountryFlag } from "@/components/country-flag"
import { videoPlayback } from "@/lib/video-embed"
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
  configured: boolean; canEdit: boolean
}

const tone: Record<string, string> = { W: "bg-[#f6c744] text-[#0c1f3d]", D: "bg-white/15 text-white", L: "bg-[#e3062c] text-white" }
const statusTone: Record<string, string> = { fit: "bg-emerald-500/15 text-emerald-400", injury: "bg-amber-500/15 text-amber-400", suspended: "bg-[#e3062c]/15 text-[#ff7d8e]" }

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

  const reload = () => authHeaders().then(h => fetch(`/api/match-preview?id=${encodeURIComponent(id)}`, { headers: h }).then(async r => {
    const d = await r.json()
    if (r.ok) setData(d)
  }))

  useEffect(() => {
    let alive = true
    authHeaders().then(h => fetch(`/api/match-preview?id=${encodeURIComponent(id)}`, { headers: h }).then(async r => {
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
  const day = (d?: string) => (d ? fmt.format(new Date(String(d).slice(0, 10) + 'T00:00:00')) : '—')

  const relatedVideos = useMemo(() => {
    if (!data) return []
    const opp = String(data.match.opponent || '').toLowerCase()
    return videos.filter(v => `${v.title || ''} ${v.description || ''}`.toLowerCase().includes(opp)).slice(0, 8)
  }, [videos, data])

  const save = async (patch: Record<string, any>, okMsg: string) => {
    setSaving(true); setMsg("")
    const r = await fetch('/api/match-preview', { method: 'POST', headers: { ...await authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id: Number(id), patch }) })
    const d = await r.json()
    setSaving(false)
    setMsg(r.ok ? okMsg : (d.error || L.error))
    if (r.ok) { await reload(); if (patch.note) setNote("") }
  }

  if (error) return <main className="mp-page"><button className="mp-back" onClick={() => router.back()}><ChevronLeft size={16}/> {tr.common.back}</button><p className="mp-error">{error}</p></main>
  if (!data) return <main className="mp-page"><p className="mp-muted">{L.loading}</p></main>

  const { match, h2h, availability, discipline, manual } = data
  const oppName = String(match.opponent || 'TBD')
  const details = match.details || {}
  const notes: any[] = Array.isArray(details.teamNotes) ? details.teamNotes : []
  const played = !!match.result && String(match.result).trim().length > 0
  const tile = (label: string, value: string) => <div className="mp-tile"><b dir="ltr">{value}</b><span>{label}</span></div>

  return (
    <main className="mp-page">
      <button className="mp-back" onClick={() => router.back()}><ChevronLeft size={16}/> {tr.common.back}</button>

      <section className="mp-hero">
        <div className="mp-eyebrow">{match.competition || L.friendly}{match.date ? ` · ${day(match.date)}` : ''}</div>
        <div className="mp-teams">
          <div><CountryFlag name="Tunisia" className="mp-flag"/><b>Tunisia</b></div>
          <span className="mp-vs">VS</span>
          <div><CountryFlag name={oppName} className="mp-flag"/><b>{oppName}</b></div>
        </div>
        <div className="mp-meta">
          {match.venue && <span><MapPin size={12}/>{match.venue}</span>}
          {match.home_away && <span>{match.home_away === 'home' ? L.home : L.away}</span>}
          {played && <span className="mp-score" dir="ltr">{String(match.result)}</span>}
        </div>
      </section>

      {data.canEdit && (
        <div className="mp-actions">
          <button onClick={() => setEditOpen(!editOpen)}><Pencil size={13}/>{editOpen ? tr.common.close : L.editData}</button>
        </div>
      )}
      {msg && <p className="mp-msg">{msg}</p>}

      {editOpen && data.canEdit && (
        <section className="mp-section mp-edit">
          <h2><Pencil size={15}/>{L.editData}</h2>
          <label className="mp-label">{L.oppFormEdit}<textarea rows={5} value={formText} onChange={e => setFormText(e.target.value)} placeholder={L.formPh}/></label>
          <label className="mp-label">{L.playersEdit}<textarea rows={4} value={playersText} onChange={e => setPlayersText(e.target.value)} placeholder={L.playersPh}/></label>
          <div className="mp-three">
            <label className="mp-label">{L.referee}<input value={referee} onChange={e => setReferee(e.target.value)}/></label>
            <label className="mp-label">{L.timezone}<input value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="UTC+1"/></label>
            <label className="mp-label">{L.travel}<input value={travel} onChange={e => setTravel(e.target.value)}/></label>
          </div>
          <button disabled={saving} className="mp-save" onClick={() => save({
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
        </section>
      )}

      <section className="mp-section">
        <h2><Trophy size={15}/>{L.h2h}</h2>
        {h2h.played === 0 ? <p className="mp-muted">{L.firstMeeting.replace('{opp}', oppName)}</p> : (
          <>
            <div className="mp-grid4">
              {tile(L.played, String(h2h.played))}{tile(L.goals, `${h2h.gf}–${h2h.ga}`)}
              {tile(L.winRate, `${h2h.winRate}%`)}{tile(L.cleanSheets, String(h2h.cleanSheets))}
            </div>
            <div className="mp-record"><span className="bg-[#f6c744]" style={{width:`${h2h.w/h2h.played*100}%`}}/><span className="bg-white/30" style={{width:`${h2h.d/h2h.played*100}%`}}/><span className="bg-[#e3062c]" style={{width:`${h2h.l/h2h.played*100}%`}}/></div>
            <p className="mp-sub">{h2h.w} {L.won} · {h2h.d} {L.drawn} · {h2h.l} {L.lost}{h2h.streak ? ` · ${h2h.streak.type}${h2h.streak.n}` : ''}</p>
            <h3>{L.lastMeetings}</h3>
            <ul className="mp-list">
              {h2h.last.map(m => <li key={m.id}><span>{day(m.date)}</span><span className="mp-grow">{m.competition}</span><b className={tone[m.outcome]} dir="ltr">{m.gf}–{m.ga}</b></li>)}
            </ul>
            {h2h.scorers.length > 0 && <p className="mp-sub"><b>{L.ourScorers}:</b> {h2h.scorers.map(s => `${s.name} (${s.goals})`).join(', ')}</p>}
          </>
        )}
      </section>

      <section className="mp-section">
        <h2><Users size={15}/>{L.availability}</h2>
        <div className="mp-grid4">
          {tile(L.fit, String(availability.fit))}{tile(L.injury, String(availability.injury))}{tile(L.suspended, String(availability.suspended))}
          {tile(L.keyPlayers, String(data.players.length))}
        </div>
        {availability.out.length > 0 && <ul className="mp-list mp-out">{availability.out.map((p, i) => <li key={i}><span className={`mp-status ${statusTone[p.status]}`}>{p.status}</span><span className="mp-grow">{p.name}</span><small>{p.note}</small></li>)}</ul>}
      </section>

      <section className="mp-section">
        <h2><CalendarDays size={15}/>{L.oppForm}{manual.form && <span className="mp-tag">{L.manual}</span>}</h2>
        {!data.configured && !manual.form ? <p className="mp-muted">{L.needKey}</p> : data.last.length === 0 ? <p className="mp-muted">{L.noForm}</p> : (
          <ul className="mp-list">
            {data.last.map((m: any, i: number) => {
              const oppIsHome = String(m.home || '').toLowerCase().includes(oppName.toLowerCase().split(' ')[0])
              const gf = oppIsHome ? m.gf : m.ga, ga = oppIsHome ? m.ga : m.gf
              const out = gf != null && ga != null ? (gf > ga ? 'W' : gf < ga ? 'L' : 'D') : 'D'
              return <li key={i}><span>{day(m.date)}</span><span className="mp-grow">{oppIsHome ? m.away : m.home}</span><b className={tone[out]} dir="ltr">{gf ?? '–'}–{ga ?? '–'}</b></li>
            })}
          </ul>
        )}
      </section>

      <section className="mp-section">
        <h2><Users size={15}/>{L.keyPlayers}{manual.players && <span className="mp-tag">{L.manual}</span>}</h2>
        {!data.configured && !manual.players ? <p className="mp-muted">{L.needKey}</p> : data.players.length === 0 ? <p className="mp-muted">{L.noPlayers}</p> : (
          <div className="mp-players">
            {data.players.map((p: any, i: number) => <div key={i} className="mp-player">
              {p.photo ? <img src={p.photo} alt="" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}/> : <span>{String(p.name || '').slice(0, 2).toUpperCase()}</span>}
              <div><b>{p.name}</b><small>{p.position || L.player}</small></div>
              <strong dir="ltr">{p.goals || 0} {L.goalsShort}</strong>
            </div>)}
          </div>
        )}
      </section>

      <section className="mp-section">
        <h2><ShieldAlert size={15}/>{L.setPieces}</h2>
        {discipline.played === 0 ? <p className="mp-muted">{L.noStats}</p> : (
          <>
            <div className="mp-grid4">
              {tile(L.corners, `${discipline.corners}–${discipline.opponentCorners}`)}
              {tile(L.yellows, `${discipline.yellows}–${discipline.opponentYellows}`)}
              {tile(L.reds, String(discipline.reds))}
              {tile(L.possession, `${discipline.possession}%`)}
            </div>
            <p className="mp-sub">{L.perGame} · {discipline.played} {L.played}</p>
          </>
        )}
      </section>

      <section className="mp-section">
        <h2><MapPin size={15}/>{L.logistics}</h2>
        <div className="mp-facts">
          <p><span>{L.referee}</span><b>{details.referee || '—'}</b></p>
          <p><span>{L.timezone}</span><b>{details.timezone || '—'}</b></p>
          <p><span>{L.travel}</span><b>{details.travelNotes || '—'}</b></p>
        </div>
      </section>

      <section className="mp-section">
        <h2><ClipboardList size={15}/>{L.teamNotes}</h2>
        {notes.length === 0 ? <p className="mp-muted">{L.noNotes}</p> : (
          <div className="mp-notes">{notes.slice().reverse().map((n: any, i: number) => <div key={i}><b>{n.author || 'staff'}</b><small>{n.at ? day(String(n.at).slice(0, 10)) : ''}</small><p>{n.text}</p></div>)}</div>
        )}
        {data.canEdit && <div className="mp-note-add">
          <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder={L.notePh}/>
          <button disabled={saving || !note.trim()} onClick={() => save({ note }, L.saved)}><Save size={13}/>{L.addNote}</button>
        </div>}
      </section>

      <section className="mp-section">
        <h2><Video size={15}/>{L.videos}</h2>
        {relatedVideos.length === 0 ? <p className="mp-muted">{L.noVideos}</p> : (
          <div className="mp-videos">
            {relatedVideos.map(v => {
              const pb = v.source === 'link' ? videoPlayback(v.url || '') : null
              return <button key={v.id} onClick={() => pb?.type === 'iframe' && setPlaying(pb.src)} className="mp-video"><Play size={16}/><span className="mp-grow">{v.title}</span>{v.kind === 'live' && <span className="mp-live">LIVE</span>}</button>
            })}
          </div>
        )}
      </section>

      {playing && <div className="mp-modal" onClick={() => setPlaying(null)}><div onClick={e => e.stopPropagation()}><iframe src={playing} title="video" allow="autoplay; fullscreen" allowFullScreen/></div></div>}

      <style>{`
        .mp-page{max-width:760px;margin:0 auto;padding:20px 16px 70px;color:var(--c-text);font-family:inherit}
        .mp-back{display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:12px;border:1px solid rgba(var(--line-rgb),.25);background:var(--c-panel2);color:var(--c-textMid);font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.14em;cursor:pointer}
        .mp-hero{margin-top:16px;padding:26px 20px;border-radius:24px;background:linear-gradient(140deg,#142c52,#0b1322 60%,#E30613 180%);color:#fff;position:relative;overflow:hidden}
        .mp-eyebrow{font-size:10px;font-weight:900;letter-spacing:.22em;text-transform:uppercase;color:#f6c744}
        .mp-teams{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:20px}
        .mp-teams>div{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;flex:1}
        .mp-teams b{font-size:16px;font-weight:900;text-transform:uppercase;text-align:center}
        .mp-flag{width:52px;height:34px;object-fit:cover;border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.4)}
        .mp-vs{color:#ff7d8e;font-size:18px;font-weight:900}
        .mp-meta{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:18px;font-size:12px;font-weight:700;color:rgba(255,255,255,.8)}
        .mp-meta span{display:flex;align-items:center;gap:5px}
        .mp-score{padding:4px 10px;border-radius:8px;background:#f6c744;color:#0c1f3d;font-weight:900}
        .mp-actions{margin-top:12px;display:flex;justify-content:flex-end}
        .mp-actions button{display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:12px;border:1px solid rgba(246,199,68,.4);background:transparent;color:#f6c744;font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.14em;cursor:pointer}
        .mp-msg{margin:8px 0 0;font-size:12px;font-weight:800;color:#7fd6a8}
        .mp-section{margin-top:16px;padding:18px;border-radius:20px;border:1px solid rgba(var(--line-rgb),.18);background:var(--c-panel2)}
        .mp-section h2{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:12px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:#f6c744}
        .mp-section h3{margin:16px 0 8px;font-size:10px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:var(--c-textFaint)}
        .mp-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .mp-tile{padding:10px;border-radius:12px;background:var(--c-raised);text-align:center}
        .mp-tile b{display:block;font-size:18px;font-weight:900}
        .mp-tile span{font-size:9px;font-weight:900;letter-spacing:.1em;text-transform:uppercase;color:var(--c-textFaint)}
        .mp-record{display:flex;height:8px;border-radius:99px;overflow:hidden;margin-top:14px}
        .mp-sub{margin:8px 0 0;font-size:12px;font-weight:700;color:var(--c-textMid)}
        .mp-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
        .mp-list li{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:var(--c-raised);font-size:12px;font-weight:700;color:var(--c-textMid)}
        .mp-list small{font-size:10px;opacity:.7}
        .mp-grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .mp-list b{padding:3px 8px;border-radius:6px;font-size:12px;font-weight:900}
        .mp-status{padding:3px 7px;border-radius:6px;font-size:9px;font-weight:900;text-transform:uppercase}
        .mp-players{display:flex;flex-direction:column;gap:8px}
        .mp-player{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:var(--c-raised)}
        .mp-player img,.mp-player>span{width:36px;height:36px;border-radius:50%;object-fit:cover;background:var(--c-panel3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900}
        .mp-player div{flex:1;min-width:0}.mp-player b{display:block;font-size:13px}.mp-player small{font-size:10px;color:var(--c-textFaint);text-transform:uppercase;font-weight:800}
        .mp-player strong{color:#f6c744;font-size:13px}
        .mp-videos{display:flex;flex-direction:column;gap:8px}
        .mp-video{display:flex;align-items:center;gap:10px;padding:12px;border-radius:12px;border:1px solid rgba(var(--line-rgb),.2);background:var(--c-raised);color:var(--c-text);font-size:12px;font-weight:800;cursor:pointer}
        .mp-live{padding:3px 7px;border-radius:6px;background:#e3062c;color:#fff;font-size:9px;font-weight:900}
        .mp-muted{font-size:12px;font-weight:700;color:var(--c-textMid)}
        .mp-error{padding:20px;color:#ff7d8e;font-weight:800}
        .mp-tag{margin-left:auto;padding:3px 7px;border-radius:6px;background:rgba(246,199,68,.15);color:#f6c744;font-size:9px;letter-spacing:.1em}
        .mp-facts p{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid rgba(var(--line-rgb),.12);font-size:12px}
        .mp-facts span{color:var(--c-textFaint);font-weight:900;text-transform:uppercase;letter-spacing:.12em}.mp-facts b{text-align:right}
        .mp-notes{display:flex;flex-direction:column;gap:8px}
        .mp-notes>div{padding:10px;border-radius:12px;background:var(--c-raised)}
        .mp-notes b{font-size:11px;color:#f6c744;text-transform:uppercase}.mp-notes small{margin-left:8px;font-size:10px;color:var(--c-textFaint)}
        .mp-notes p{margin:5px 0 0;font-size:13px;font-weight:600;white-space:pre-wrap}
        .mp-note-add{display:flex;flex-direction:column;gap:8px;margin-top:12px}
        .mp-note-add textarea,.mp-label textarea,.mp-label input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid rgba(var(--line-rgb),.25);background:var(--c-raised);color:var(--c-text);font:inherit;font-size:13px;outline:none}
        .mp-note-add button,.mp-save{display:flex;align-items:center;justify-content:center;gap:6px;padding:11px;border-radius:12px;border:0;background:#E30613;color:#fff;font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.14em;cursor:pointer}
        .mp-edit .mp-label{display:flex;flex-direction:column;gap:5px;margin-bottom:10px;font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:var(--c-textFaint)}
        .mp-three{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
        .mp-modal{position:fixed;inset:0;z-index:500;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:16px}
        .mp-modal>div{width:min(900px,100%);aspect-video;background:#000;border-radius:16px;overflow:hidden}
        .mp-modal iframe{width:100%;height:100%;border:0}
        @media(max-width:520px){.mp-grid4,.mp-three{grid-template-columns:repeat(2,1fr)}}
      `}</style>
    </main>
  )
}
