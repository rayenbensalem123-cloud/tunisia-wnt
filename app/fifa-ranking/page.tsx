"use client"
import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Globe2, RefreshCw, Trophy } from "lucide-react"
import { useTranslate } from "@/lib/language-context"
import { fetchMyProfile } from "@/lib/app-data"
import { authHeaders } from "@/lib/auth-headers"
import { OUR_TEAM, type OurPlace, type RankRow } from "@/lib/fifa-ranking"

type Payload = { place: OurPlace | null; date: string | null; source: string | null; fetchedAt: string | null; error: string | null; canPaste?: boolean }

const S = {
  en: { back: "Back to the platform", title: "FIFA women's world ranking", world: "World rank", africa: "Africa (CAF) rank", points: "Points", of: "of", around: "Our place in the table",
    team: "Team", rank: "Rank", updated: "FIFA ranking of", source: "Source", loading: "Loading the ranking…", none: "The ranking is not available yet. An admin can paste the table below.",
    stale: "The automatic update could not read the source. Showing the last saved ranking.", paste: "Paste the table (admin)", pasteHint: "Copy the full women's ranking table from any ranking page and paste it here.",
    save: "Save ranking", saving: "Saving…", saved: "Ranking updated.", us: "Us", checked: "Checked" },
  fr: { back: "Retour à la plateforme", title: "Classement mondial FIFA féminin", world: "Rang mondial", africa: "Rang Afrique (CAF)", points: "Points", of: "sur", around: "Notre place dans le classement",
    team: "Équipe", rank: "Rang", updated: "Classement FIFA du", source: "Source", loading: "Chargement du classement…", none: "Le classement n’est pas encore disponible. Un admin peut coller le tableau ci-dessous.",
    stale: "La mise à jour automatique n’a pas pu lire la source. Dernier classement enregistré affiché.", paste: "Coller le tableau (admin)", pasteHint: "Copiez le tableau complet du classement féminin depuis une page de classement et collez-le ici.",
    save: "Enregistrer le classement", saving: "Enregistrement…", saved: "Classement mis à jour.", us: "Nous", checked: "Vérifié" },
  ar: { back: "العودة إلى المنصة", title: "تصنيف فيفا العالمي للسيدات", world: "المركز العالمي", africa: "المركز في أفريقيا (CAF)", points: "النقاط", of: "من", around: "مكاننا في الجدول",
    team: "المنتخب", rank: "المركز", updated: "تصنيف فيفا بتاريخ", source: "المصدر", loading: "جاري تحميل التصنيف…", none: "التصنيف غير متوفر بعد. يمكن للمسؤول لصق الجدول أدناه.",
    stale: "تعذّر على التحديث التلقائي قراءة المصدر. يتم عرض آخر تصنيف محفوظ.", paste: "لصق الجدول (مسؤول)", pasteHint: "انسخ جدول تصنيف السيدات كاملاً من أي صفحة تصنيف والصقه هنا.",
    save: "حفظ التصنيف", saving: "جاري الحفظ…", saved: "تم تحديث التصنيف.", us: "نحن", checked: "تم التحقق" },
} as const

const fmtDate = (d: string | null, lang: string) => d ? new Date(d + "T12:00:00Z").toLocaleDateString(lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""

export default function FifaRankingPage() {
  const router = useRouter()
  const { lang } = useTranslate() as { lang: "en" | "fr" | "ar" }
  const T = S[lang] ?? S.en
  const rtl = lang === "ar"
  const [data, setData] = useState<Payload | null>(null)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState("")
  const [msg, setMsg] = useState("")

  const load = useCallback(async () => {
    const res = await fetch("/api/fifa-ranking", { headers: await authHeaders() })
    if (res.ok) setData(await res.json())
  }, [])

  useEffect(() => {
    ;(async () => {
      const prof = await fetchMyProfile()
      if (!prof) { router.replace("/"); return }
      load()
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
  const list: (RankRow & { us?: boolean })[] = place ? [...place.above, { ...place.us, us: true }, ...place.below] : []
  const card = "rounded-2xl border border-[rgba(var(--line-rgb),.25)] bg-[var(--c-panel)]"

  return (
    <div className="ftf-portal min-h-screen bg-[var(--c-bg)] text-[var(--c-text)]" dir={rtl ? "rtl" : "ltr"}>
      <div className="max-w-[760px] mx-auto px-4 py-6">
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-[var(--c-textMid)] hover:text-[var(--c-text)] mb-5">
          <ArrowLeft size={15} className={rtl ? "rotate-180" : ""} />{T.back}
        </button>
        <h1 className="text-[24px] md:text-[30px] font-[1000] uppercase tracking-tight flex items-center gap-3"><Globe2 size={26} className="text-[#e3062c]" />{T.title}</h1>

        {!data && <p className="mt-6 text-[13px] text-[var(--c-textMid)]">{T.loading}</p>}
        {data && !place && <p className="mt-6 text-[13px] text-[var(--c-textMid)]">{T.none}</p>}

        {place && (<>
          <div className="grid grid-cols-3 gap-3 mt-6">
            {[[T.world, `#${place.worldRank}`], [T.africa, place.africaRank ? `#${place.africaRank}` : "—"], [T.points, place.us.points.toFixed(2)]].map(([k, v]) => (
              <div key={k} className={`${card} p-4 text-center`}>
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--c-textDim)]">{k}</p>
                <p className="text-[26px] md:text-[34px] font-[1000] mt-1 leading-none tabular-nums">{v}</p>
                {k === T.africa && <p className="text-[10px] text-[var(--c-textDim)] mt-1.5">{T.of} {place.africaTotal}</p>}
              </div>
            ))}
          </div>

          <h2 className="text-[12px] font-black uppercase tracking-widest text-[var(--c-textMid)] mt-8 mb-2">{T.around}</h2>
          <div className={`${card} overflow-hidden`}>
            <table className="w-full text-[14px]">
              <thead><tr className="text-[10px] uppercase tracking-widest text-[var(--c-textDim)]"><th className="p-3 text-start w-16">{T.rank}</th><th className="p-3 text-start">{T.team}</th><th className="p-3 text-end">{T.points}</th></tr></thead>
              <tbody>
                {list.map(r => (
                  <tr key={r.rank} className={r.us ? "bg-[#e3062c]/10 font-[1000]" : "border-t border-[rgba(var(--line-rgb),.12)]"}>
                    <td className="p-3 tabular-nums">{r.rank}</td>
                    <td className="p-3">{r.team}{r.us && <span className="ms-2 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#e3062c]"><Trophy size={11} />{T.us}</span>}</td>
                    <td className="p-3 text-end tabular-nums">{r.points.toFixed(2)}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[var(--c-textDim)] mt-3">{data?.date && `${T.updated} ${fmtDate(data.date, lang)} · `}{T.source}: {data?.source}</p>
          {data?.error && <p className="text-[11px] font-semibold text-amber-500 mt-1">{T.stale}</p>}
        </>)}

        {data?.canPaste && (
          <details className={`${card} mt-8 p-4`}>
            <summary className="cursor-pointer text-[12px] font-black uppercase tracking-wider flex items-center gap-2"><RefreshCw size={13} />{T.paste}</summary>
            <p className="text-[12px] text-[var(--c-textMid)] mt-3">{T.pasteHint}</p>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={6} dir="ltr" className="w-full mt-2 rounded-xl bg-[var(--c-panel3)] border border-[rgba(var(--line-rgb),.25)] p-3 text-[12px] font-mono" />
            <div className="flex items-center gap-3 mt-2">
              <button onClick={save} disabled={busy || text.trim().length < 50} className="px-4 py-2.5 rounded-xl bg-[#e3062c] text-white text-[12px] font-black uppercase tracking-wider disabled:opacity-40">{busy ? T.saving : T.save}</button>
              {msg && <span className="text-[12px] text-[var(--c-textMid)]">{msg}</span>}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
