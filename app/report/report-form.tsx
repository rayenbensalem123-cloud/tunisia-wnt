"use client"
import React, { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useTranslate } from "@/lib/language-context"

type Player = { id: number; name: string; team_category: string | null; club: string | null }

const empty = {
  match_date: "", opponent: "", competition: "", result: "", notes: "",
  minutes_played: "", goals: "", assists: "", yellow_cards: "", red_cards: "",
  position_played: "", is_starting: "", rating: "", highlights_url: "",
  did_not_play: "false", had_injury: "false", injury_notes: "",
}

export function ReportForm({ token }: { token: string }) {
  const { tr } = useTranslate()
  const L = tr.reportForm
  const [player, setPlayer] = useState<Player | null>(null)
  const [state, setState] = useState<"loading" | "form" | "invalid" | "done">("loading")
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let alive = true
    if (!token) { setState("invalid"); return }
    supabase.rpc("player_by_report_token", { p_token: token }).then(({ data, error }) => {
      if (!alive) return
      if (error || !data?.length) setState("invalid")
      else { setPlayer(data[0] as Player); setState("form") }
    })
    return () => { alive = false }
  }, [token])

  const set = (k: keyof typeof empty, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.opponent.trim()) { setError(L.needOpponent); return }
    setBusy(true); setError("")
    const { error } = await supabase.rpc("submit_player_report", { p_token: token, p_data: form })
    setBusy(false)
    if (error) { setError(error.message || L.error); return }
    setState("done")
  }

  if (state === "loading") return <p className="rc-muted">{L.loading}</p>
  if (state === "invalid") return (
    <div className="rc-card">
      <h1 className="rc-title">{L.invalidTitle}</h1>
      <p className="rc-muted">{L.invalid}</p>
    </div>
  )
  if (state === "done") return (
    <div className="rc-card">
      <div className="rc-check">✓</div>
      <h1 className="rc-title">{L.success}</h1>
      <p className="rc-muted">{L.successSub}</p>
      <button onClick={() => { setForm(empty); setState("form") }} className="rc-submit rc-ghost">{L.another}</button>
    </div>
  )

  const dnp = form.did_not_play === "true"
  return (
    <div className="rc-card">
      <p className="rc-eyebrow">FÉDÉRATION TUNISIENNE DE FOOTBALL</p>
      <h1 className="rc-title">{player?.name}</h1>
      <p className="rc-muted">{player?.team_category}{player?.club ? ` · ${player.club}` : ""}</p>
      <p className="rc-subtitle">{L.title}</p>

      <form onSubmit={submit} className="rc-form">
        <label className="rc-field"><span>{L.matchDate}</span><input type="date" value={form.match_date} onChange={e => set("match_date", e.target.value)} /></label>
        <label className="rc-field"><span>{L.opponent} *</span><input value={form.opponent} onChange={e => set("opponent", e.target.value)} placeholder={L.opponentPh} /></label>
        <label className="rc-field"><span>{L.competition}</span><input value={form.competition} onChange={e => set("competition", e.target.value)} /></label>
        <label className="rc-field"><span>{L.result}</span><input value={form.result} onChange={e => set("result", e.target.value)} placeholder="2–1" /></label>
        <label className="rc-field"><span>{L.didNotPlay}</span>
          <select value={form.did_not_play} onChange={e => set("did_not_play", e.target.value)}>
            <option value="false">{L.noLabel}</option><option value="true">{L.yesLabel}</option>
          </select>
        </label>

        {!dnp && (
          <>
            <div className="rc-grid">
              <label className="rc-field"><span>{L.minutes}</span><input inputMode="numeric" value={form.minutes_played} onChange={e => set("minutes_played", e.target.value)} /></label>
              <label className="rc-field"><span>{L.goals}</span><input inputMode="numeric" value={form.goals} onChange={e => set("goals", e.target.value)} /></label>
              <label className="rc-field"><span>{L.assists}</span><input inputMode="numeric" value={form.assists} onChange={e => set("assists", e.target.value)} /></label>
              <label className="rc-field"><span>{L.yellows}</span><input inputMode="numeric" value={form.yellow_cards} onChange={e => set("yellow_cards", e.target.value)} /></label>
              <label className="rc-field"><span>{L.reds}</span><input inputMode="numeric" value={form.red_cards} onChange={e => set("red_cards", e.target.value)} /></label>
              <label className="rc-field"><span>{L.rating}</span><input inputMode="numeric" value={form.rating} onChange={e => set("rating", e.target.value)} placeholder="1–10" /></label>
            </div>
            <label className="rc-field"><span>{L.position}</span><input value={form.position_played} onChange={e => set("position_played", e.target.value)} /></label>
            <label className="rc-field"><span>{L.starting}</span>
              <select value={form.is_starting} onChange={e => set("is_starting", e.target.value)}>
                <option value="">—</option><option value="true">{L.started}</option><option value="false">{L.bench}</option>
              </select>
            </label>
            <label className="rc-field"><span>{L.highlights}</span><input value={form.highlights_url} onChange={e => set("highlights_url", e.target.value)} inputMode="url" /></label>
            <label className="rc-field"><span>{L.injury}</span>
              <select value={form.had_injury} onChange={e => set("had_injury", e.target.value)}>
                <option value="false">{L.noLabel}</option><option value="true">{L.yesLabel}</option>
              </select>
            </label>
            {form.had_injury === "true" && <label className="rc-field"><span>{L.injuryNotes}</span><textarea rows={2} value={form.injury_notes} onChange={e => set("injury_notes", e.target.value)} /></label>}
          </>
        )}
        <label className="rc-field"><span>{L.notes}</span><textarea rows={3} value={form.notes} onChange={e => set("notes", e.target.value)} /></label>
        {error && <p className="rc-error">{error}</p>}
        <button type="submit" disabled={busy} className="rc-submit">{busy ? L.submitting : L.submit}</button>
      </form>
    </div>
  )
}
