import type { Metadata } from "next"
import { ReportForm } from "./report-form"

export const metadata: Metadata = {
  title: "Match report · Tunisia WNT",
  description: "Post-match report for a Tunisia WNT player",
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams
  return (
    <main className="rc-page">
      <ReportForm token={String(t || "")} />
      <style>{`
        .rc-page{min-height:100dvh;background:#0A1C38;color:#f4ead8;padding:24px 16px 60px;font-family:inherit;
          background-image:radial-gradient(120% 80% at 50% -10%,rgba(227,6,44,.22),transparent 60%)}
        .rc-card{max-width:520px;margin:0 auto;background:#10254a;border:1px solid rgba(246,199,68,.25);
          border-radius:24px;padding:24px 20px 28px;box-shadow:0 24px 70px rgba(0,0,0,.45)}
        .rc-eyebrow{font-size:9px;font-weight:900;letter-spacing:.28em;color:#f6c744;text-transform:uppercase;margin:0 0 8px}
        .rc-title{font-size:26px;font-weight:900;font-style:italic;text-transform:uppercase;line-height:1.05;margin:0 0 6px}
        .rc-subtitle{font-size:12px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:#f6c744;margin:18px 0 14px}
        .rc-muted{font-size:13px;font-weight:600;color:#b9c8df;margin:0 0 4px}
        .rc-form{display:flex;flex-direction:column;gap:12px;margin-top:14px}
        .rc-field{display:flex;flex-direction:column;gap:5px;font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#9fb2cf}
        .rc-field input,.rc-field select,.rc-field textarea{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;
          border:1px solid rgba(159,178,207,.28);background:#0b1b34;color:#f4ead8;font:inherit;font-size:14px;font-weight:700;
          letter-spacing:normal;text-transform:none;outline:none}
        .rc-field input:focus,.rc-field select:focus,.rc-field textarea:focus{border-color:#f6c744}
        .rc-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .rc-submit{margin-top:8px;padding:15px;border:0;border-radius:14px;background:#E30613;color:#fff;
          font-weight:900;font-size:12px;letter-spacing:.18em;text-transform:uppercase;cursor:pointer}
        .rc-submit:disabled{opacity:.5}
        .rc-ghost{background:transparent;border:1px solid rgba(246,199,68,.4);color:#f6c744}
        .rc-error{color:#ff7d8e;font-size:12px;font-weight:800;margin:0}
        .rc-check{width:56px;height:56px;border-radius:50%;background:#2fd46b;color:#08152b;display:flex;
          align-items:center;justify-content:center;font-size:28px;font-weight:900;margin-bottom:16px}
      `}</style>
    </main>
  )
}
