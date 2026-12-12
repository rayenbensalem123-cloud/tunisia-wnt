"use client"
// App Router's hook for reporting an error that crashed the whole app (one
// that even the root layout couldn't survive) to Sentry, then showing a
// plain fallback instead of a blank white screen.
import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) Sentry.captureException(error)
  }, [error])

  // This component replaces the whole app, so the language context is gone —
  // read the saved choice straight from localStorage instead.
  const lang = (() => {
    try {
      const l = localStorage.getItem("esq-lang")
      return l === "fr" || l === "ar" ? l : "en"
    } catch {
      return "en"
    }
  })()
  const S = lang === "fr"
    ? { title: "Une erreur est survenue", body: "L’erreur a été signalée. Veuillez recharger la page.", retry: "Recharger" }
    : lang === "ar"
      ? { title: "حدث خطأ ما", body: "تم الإبلاغ عن الخطأ. يرجى إعادة تحميل الصفحة.", retry: "إعادة التحميل" }
      : { title: "Something went wrong", body: "The error has been reported. Please reload the page.", retry: "Reload" }

  return (
    <html>
      <body style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", fontFamily: "sans-serif", textAlign: "center", padding: 24 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{S.title}</h2>
          <p style={{ color: "#666", marginBottom: 16 }}>{S.body}</p>
          <button onClick={() => window.location.reload()} style={{ padding: "8px 16px", borderRadius: 8, background: "#E30613", color: "#fff", border: "none", fontWeight: 700, cursor: "pointer" }}>
            {S.retry}
          </button>
        </div>
      </body>
    </html>
  )
}
