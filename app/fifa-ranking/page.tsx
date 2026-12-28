"use client"
import React, { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, RefreshCw } from "lucide-react"
import { CountryFlag } from "@/components/country-flag"
import { useTranslate } from "@/lib/language-context"
import { fetchMyProfile, fetchMatches } from "@/lib/app-data"
import { authHeaders } from "@/lib/auth-headers"
import { estimateNext, findTeam, importanceOf, type OurPlace, type RankRow } from "@/lib/fifa-ranking"

type Payload = { place: OurPlace | null; table?: RankRow[]; date: string | null; source: string | null; fetchedAt: string | null; error: string | null; canPaste?: boolean }

const S = {
  en: { nextMatch: "Next match", ifWin: "If we win", ifDraw: "If we draw", ifLose: "If we lose", estimate: "Estimate · goals also count in FIFA's formula, so a narrow win is worth a bit less", notRanked: "is not in the saved table, so points cannot be estimated.", wouldBe: "would be", back: "Back to the platform", title: "FIFA women's world ranking", world: "World rank", africa: "Africa (CAF) rank", points: "Points", of: "of", around: "Our place in the table",
    team: "Team", rank: "Rank", updated: "FIFA ranking of", source: "Source", loading: "Loading the ranking…", none: "The ranking is not available yet. An admin can paste the table below.",
    stale: "The automatic update could not read the source. Showing the last saved ranking.", paste: "Paste the table (admin)", pasteHint: "Copy the full women's ranking table from any ranking page and paste it here.",
    save: "Save ranking", saving: "Saving…", saved: "Ranking updated.", us: "Us", worldTab: "World", africaTab: "Africa", gap: "pts", toPass: "to pass", ahead: "ahead of", ofTeams: "teams in Africa", ranking: "Ranking" },
  fr: { nextMatch: "Prochain match", ifWin: "Si on gagne", ifDraw: "Si on fait match nul", ifLose: "Si on perd", estimate: "Estimation · les buts comptent aussi, une courte victoire vaut un peu moins", notRanked: "n’est pas dans le tableau enregistré, impossible d’estimer les points.", wouldBe: "serait", back: "Retour à la plateforme", title: "Classement mondial FIFA féminin", world: "Rang mondial", africa: "Rang Afrique (CAF)", points: "Points", of: "sur", around: "Notre place dans le classement",
    team: "Équipe", rank: "Rang", updated: "Classement FIFA du", source: "Source", loading: "Chargement du classement…", none: "Le classement n’est pas encore disponible. Un admin peut coller le tableau ci-dessous.",
    stale: "La mise à jour automatique n’a pas pu lire la source. Dernier classement enregistré affiché.", paste: "Coller le tableau (admin)", pasteHint: "Copiez le tableau complet du classement féminin depuis une page de classement et collez-le ici.",
    save: "Enregistrer le classement", saving: "Enregistrement…", saved: "Classement mis à jour.", us: "Nous", worldTab: "Monde", africaTab: "Afrique", gap: "pts", toPass: "pour dépasser", ahead: "devant", ofTeams: "équipes en Afrique", ranking: "Classement" },
  ar: { nextMatch: "المباراة القادمة", ifWin: "إذا فزنا", ifDraw: "إذا تعادلنا", ifLose: "إذا خسرنا", estimate: "تقدير · الأهداف تُحتسب أيضاً، لذا فالفوز بفارق ضئيل أقل قليلاً", notRanked: "غير موجود في الجدول المحفوظ، لا يمكن تقدير النقاط.", wouldBe: "سيكون", back: "العودة إلى المنصة", title: "تصنيف فيفا العالمي للسيدات", world: "المركز العالمي", africa: "المركز في أفريقيا (CAF)", points: "النقاط", of: "من", around: "مكاننا في الجدول",
    team: "المنتخب", rank: "المركز", updated: "تصنيف فيفا بتاريخ", source: "المصدر", loading: "جاري تحميل التصنيف…", none: "التصنيف غير متوفر بعد. يمكن للمسؤول لصق الجدول أدناه.",
    stale: "تعذّر على التحديث التلقائي قراءة المصدر. يتم عرض آخر تصنيف محفوظ.", paste: "لصق الجدول (مسؤول)", pasteHint: "انسخ جدول تصنيف السيدات كاملاً من أي صفحة تصنيف والصقه هنا.",
    save: "حفظ التصنيف", saving: "جاري الحفظ…", saved: "تم تحديث التصنيف.", us: "نحن", worldTab: "العالم", africaTab: "أفريقيا", gap: "نقطة", toPass: "لتجاوز", ahead: "متقدمون على", ofTeams: "منتخباً في أفريقيا", ranking: "التصنيف" },
} as const

const fmtDate = (d: string | null, lang: string) => d ? new Date(d + "T12:00:00Z").toLocaleDateString(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""
const display = { fontFamily: "'Oswald','Arial Narrow',sans-serif" } as const

/** Counts up to `to` once on mount (instant when the person prefers reduced motion). */
function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(to); return }
    let raf = 0, t0 = 0
    const step = (t: number) => { if (!t0) t0 = t; const p = Math.min((t - t0) / ms, 1); setV(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return v
}

type Line = { key: string; rank: number; sub?: number; team: string; points: number; us?: boolean }

export default function FifaRankingPage() {
  const router = useRouter()
  const { lang } = useTranslate() as { lang: "en" | "fr" | "ar" }
  const T = S[lang] ?? S.en
  const rtl = lang === "ar"
  const [data, setData] = useState<Payload | null>(null)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState("")
  const [msg, setMsg] = useState("")
  const [tab, setTab] = useState<"world" | "africa">("world")
  const rowRef = useRef<HTMLDivElement>(null)
  const [next, setNext] = useState<{ opponent: string; date: string; competition: string; venue: string } | null>(null)

  const load = useCallback(async () => {
    const res = await fetch("/api/fifa-ranking", { headers: await authHeaders() })
    if (res.ok) setData(await res.json())
  }, [])

  useEffect(() => {
    ;(async () => {
      const prof = await fetchMyProfile()
      if (!prof) { router.replace("/"); return }
      load()
      try {
        const today = new Date().toLocaleDateString("en-CA")
        const up = (await fetchMatches()).filter((m: any) => m.date && m.date >= today && !m.result && (!m.teamCategory || m.teamCategory === "SENIORS"))
          .sort((a: any, b: any) => a.date.localeCompare(b.date))[0]
        if (up) setNext({ opponent: up.opponent || "", date: up.date, competition: up.competition || "", venue: up.homeAway || "" })
      } catch { /* the card is optional */ }
    })()
  }, [router, load])

  const save = async () => {
    setBusy(true); setMsg("")
    try {
      const res = await fetch("/api/fifa-ranking", { method: "POST", headers: { "content-type": "application/json", ...(await authHeaders()) }, body: JSON.stringify({ text }) })
      const j = await res.json()
      if (!res.ok) { setMsg(j.error || "Error"); return }
      setData(j); setText(""); setMsg(T.saved)
    } finally { setBusy(false) }
  }

  const place = data?.place
  const rankShown = useCountUp(place?.worldRank ?? 0)
  const lines: Line[] = !place ? [] : tab === "world"
    ? [...place.above, place.us, ...place.below].map(r => ({ key: `w${r.rank}`, rank: r.rank, team: r.team, points: r.points, us: r.team === place.us.team }))
    : place.africa
      ? [...place.africa.above, { ...place.us, africaRank: place.africaRank ?? 0 }, ...place.africa.below].map(r => ({ key: `a${r.africaRank}`, rank: r.africaRank, sub: r.rank, team: r.team, points: r.points, us: r.team === place.us.team }))
      : []
  const usIdx = lines.findIndex(l => l.us)
  const above = place && place.above.length ? place.above[place.above.length - 1] : null
  const usPts = place?.us.points ?? 0
  const opp = next && data?.table ? findTeam(data.table, next.opponent) : null
  const imp = importanceOf(next?.competition)
  const est = place && opp && data?.table ? estimateNext(data.table, place.us, opp, imp.value, next?.venue as "home" | "away" | "neutral" | "") : null

  useEffect(() => { rowRef.current?.scrollIntoView({ block: "nearest" }) }, [tab, place])

  return (
    <div className="ftf-portal min-h-screen bg-[var(--c-bg)] text-[var(--c-text)]" dir={rtl ? "rtl" : "ltr"}>
      <style>{`
        @keyframes fr-rise{from{opacity:.001;transform:translateY(12px)}to{opacity:1;transform:none}}
        @keyframes fr-glow{0%,100%{box-shadow:0 0 0 0 rgba(227,6,19,.0)}50%{box-shadow:0 0 0 4px rgba(227,6,19,.22)}}
        .fr-row{animation:fr-rise .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--k)*45ms)}
        .fr-us{animation:fr-rise .5s cubic-bezier(.2,.8,.2,1) both,fr-glow 2.6s ease-in-out 1s 2;animation-delay:calc(var(--k)*45ms),1s}
        @media (prefers-reduced-motion:reduce){.fr-row,.fr-us{animation:none!important}}
      `}</style>
      <div className="max-w-[640px] mx-auto px-4 pt-5 pb-16">
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[.14em] text-[var(--c-textMid)] hover:text-[var(--c-text)] mb-5">
          <ArrowLeft size={15} className={rtl ? "rotate-180" : ""} />{T.back}
        </button>

        {!data && <p className="mt-10 text-[13px] text-[var(--c-textMid)]">{T.loading}</p>}
        {data && !place && <p className="mt-10 text-[13px] text-[var(--c-textMid)]">{T.none}</p>}

        {place && (<>
          {/* Hero: where we stand */}
          <section className="relative overflow-hidden rounded-[22px] border border-[rgba(246,199,68,.28)] p-5 pb-6 text-white" style={{ background: "linear-gradient(135deg,#a30b1f 0%,#4a1630 58%,#112950 100%)" }}>
            <span aria-hidden className="absolute -right-2 -top-6 select-none leading-none text-white/10 italic font-bold" style={{ ...display, fontSize: 150 }}>{place.worldRank}</span>
            <div className="relative flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-[#f6c744]" style={display}>{T.title}</span>
              {data?.date && <span className="text-[11px] text-white/70 shrink-0">{fmtDate(data.date, lang)}</span>}
            </div>
            <div className="relative mt-4 flex items-center gap-3">
              <CountryFlag name={place.us.team} className="!w-9 !h-[26px]" />
              <span className="text-[20px] font-bold uppercase italic tracking-wide" style={display}>{place.us.team}</span>
            </div>
            <div className="relative mt-3 flex items-end gap-6 flex-wrap">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-white/70" style={display}>{T.world}</p>
                <p className="leading-none italic font-bold tabular-nums" style={{ ...display, fontSize: 76 }}>#{rankShown}</p>
              </div>
              <div className="pb-2">
                <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-white/70" style={display}>{T.africa}</p>
                <p className="leading-none italic font-bold text-[#f6c744] tabular-nums" style={{ ...display, fontSize: 40 }}>#{place.africaRank ?? "—"}<span className="text-[13px] not-italic font-semibold text-white/60 ms-2">{T.of} {place.africaTotal}</span></p>
              </div>
            </div>
            <div className="relative mt-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-black/25 px-4 py-2.5"><p className="text-[10px] uppercase tracking-[.16em] text-white/60">{T.points}</p><p className="text-[22px] font-bold tabular-nums" style={display}>{usPts.toFixed(2)}</p></div>
              {above && <div className="rounded-xl bg-black/25 px-4 py-2.5"><p className="text-[10px] uppercase tracking-[.16em] text-white/60">{above.team} · {T.toPass}</p><p className="text-[22px] font-bold tabular-nums text-[#f6c744]" style={display}>{(above.points - usPts + 0.01).toFixed(2)} <span className="text-[12px] text-white/60">{T.gap}</span></p></div>}
            </div>
          </section>

          {/* Next scheduled match: what a result is worth */}
          {next && (
            <section className="mt-4 rounded-[22px] border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-panel)] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#f6c744]" style={display}>{T.nextMatch}</p>
                <span className="text-[11px] text-[var(--c-textDim)]">{fmtDate(next.date, lang)}{next.competition ? ` · ${next.competition}` : ""}</span>
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                {opp && <CountryFlag name={opp.team} />}
                <span className="text-[18px] font-bold uppercase italic" style={display}>{place.us.team} – {opp?.team ?? next.opponent}</span>
                {opp && <span className="text-[12px] text-[var(--c-textMid)] ms-auto">#{opp.rank} · {opp.points.toFixed(2)}</span>}
              </div>
              {est ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {([["win", T.ifWin, est.win, "text-emerald-400"], ["draw", T.ifDraw, est.draw, "text-[var(--c-textMid)]"], ["loss", T.ifLose, est.loss, "text-rose-400"]] as const).map(([k, label, v, cls]) => (
                    <div key={k} className="rounded-xl bg-[var(--c-panel3)] px-3 py-2.5">
                      <p className="text-[10px] uppercase tracking-[.12em] text-[var(--c-textDim)]">{label}</p>
                      <p className={`text-[22px] font-bold tabular-nums ${cls}`} style={display}>{v > 0 ? "+" : v < 0 ? "−" : ""}{Math.abs(v).toFixed(2)}</p>
                      <p className="text-[11px] tabular-nums text-[var(--c-textMid)]">{(usPts + v).toFixed(2)}{k === "win" ? ` · #${est.winRank}` : ""}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 text-[12px] text-[var(--c-textMid)]">{next.opponent} {T.notRanked}</p>}
              {est && <p className="mt-2.5 text-[11px] text-[var(--c-textDim)]">{T.estimate}</p>}
            </section>
          )}

          {/* World / Africa */}
          <div className="relative mt-6 inline-grid grid-cols-2 p-1 rounded-2xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.2)]" role="tablist" aria-label={T.ranking}>
            <span aria-hidden className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-xl bg-[#e3062c] shadow-[0_4px_16px_rgba(227,6,19,.4)] transition-transform duration-300 ease-[cubic-bezier(.3,.9,.3,1)]" style={{ insetInlineStart: 4, transform: `translateX(${tab === "world" ? 0 : rtl ? "-100%" : "100%"})` }} />
            {(["world", "africa"] as const).map(k => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`relative z-10 h-10 px-7 text-[13px] font-semibold uppercase tracking-[.12em] transition-colors ${tab === k ? "text-white" : "text-[var(--c-textMid)]"}`} style={display}>{k === "world" ? T.worldTab : T.africaTab}</button>
            ))}
          </div>

          {/* The ladder */}
          <div key={tab} className="mt-4 rounded-[18px] border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-panel)] overflow-hidden">
            {lines.map((l, k) => {
              const diff = l.points - usPts
              return (
                <div key={l.key} ref={l.us ? rowRef : undefined} style={{ ["--k" as any]: k }}
                  className={`${l.us ? "fr-us relative z-[1] bg-[#e3062c]/[.14] border-y border-[#e3062c]/40" : "fr-row border-t border-[rgba(var(--line-rgb),.1)] first:border-t-0"} flex items-center gap-3 px-4 py-3`}>
                  <span className={`w-9 text-center text-[20px] italic font-bold tabular-nums ${l.us ? "text-[#ff6b78]" : "text-[var(--c-textMid)]"}`} style={display}>{l.rank}</span>
                  <span className="inline-block w-[30px] shrink-0"><CountryFlag name={l.team} /></span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[15px] ${l.us ? "font-bold" : "font-semibold"}`}>{l.team}{l.us && <span className="ms-2 align-middle rounded-md bg-[#e3062c] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[.14em] text-white">{T.us}</span>}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-[16px] font-bold tabular-nums" style={display}>{l.points.toFixed(2)}</p>
                    <p className={`text-[11px] tabular-nums ${l.us ? "text-[var(--c-textDim)]" : diff > 0 ? "text-emerald-500" : "text-[#ff6b78]"}`}>
                      {l.us ? (l.sub ? `#${l.sub} ${T.worldTab}` : "") : `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(2)}`}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="text-[11px] text-[var(--c-textDim)] mt-3">{T.source}: {data?.source}</p>
          {data?.error && <p className="text-[11px] font-semibold text-amber-500 mt-1">{T.stale}</p>}
        </>)}

        {data?.canPaste && (
          <details className="mt-8 rounded-2xl border border-[rgba(var(--line-rgb),.2)] bg-[var(--c-panel)] p-4">
            <summary className="cursor-pointer text-[12px] font-bold uppercase tracking-[.12em] flex items-center gap-2"><RefreshCw size={13} />{T.paste}</summary>
            <p className="text-[12px] text-[var(--c-textMid)] mt-3">{T.pasteHint}</p>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={6} dir="ltr" className="w-full mt-2 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.25)] p-3 text-[12px] font-mono" />
            <div className="flex items-center gap-3 mt-2">
              <button onClick={save} disabled={busy || text.trim().length < 50} className="px-4 py-2.5 rounded-xl bg-[#e3062c] text-white text-[12px] font-bold uppercase tracking-wider disabled:opacity-40">{busy ? T.saving : T.save}</button>
              {msg && <span className="text-[12px] text-[var(--c-textMid)]">{msg}</span>}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
