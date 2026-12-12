import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { sendEmail, mailerConfigured } from '@/lib/mailer'
import { checkRateLimit } from '@/lib/rate-limit'

// SITE_URL, else the production domain Vercel provides. The request's own
// address is only trusted in local development.
function appOrigin(req: Request): string | null {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '')
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  return process.env.NODE_ENV === 'production' ? null : new URL(req.url).origin
}

// Public route — the whole point is that a logged-out user can reach it.
// No Authorization header to check here, unlike every other API route in
// this app.
// Messages and email text in the caller's language. The route is public and
// stateless, so the language is passed in the request body instead of relying
// on the client context.
const T = {
  en: {
    rate: 'Too many requests, please try again shortly',
    noMailer: "Email delivery isn't configured yet — ask an admin to reset your password",
    noKey: 'Password reset is unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured',
    noSite: 'Password reset is unavailable: SITE_URL is not configured',
    missing: 'Username and email required',
    generic: 'If that username and email match an account, a reset link has been sent.',
    subject: 'Reset your Tunisia WNT password',
    p1: 'A password reset was requested for your Tunisia WNT — Elite Squad Manager account.',
    p2: 'Click here to set a new password',
    p2b: ' (expires in 30 minutes).',
    p3: "If you didn't request this, you can ignore this email — your password won't change.",
  },
  fr: {
    rate: 'Trop de tentatives, réessayez dans quelques minutes',
    noMailer: "L'envoi d'e-mails n'est pas encore configuré — demandez à un admin de réinitialiser votre mot de passe",
    noKey: 'Réinitialisation indisponible : SUPABASE_SERVICE_ROLE_KEY n’est pas configurée',
    noSite: 'Réinitialisation indisponible : SITE_URL n’est pas configurée',
    missing: 'Nom d’utilisateur et e-mail requis',
    generic: 'Si ce nom d’utilisateur et cet e-mail correspondent à un compte, un lien de réinitialisation a été envoyé.',
    subject: 'Réinitialisez votre mot de passe Tunisia WNT',
    p1: 'Une réinitialisation de mot de passe a été demandée pour votre compte Tunisia WNT — Elite Squad Manager.',
    p2: 'Cliquez ici pour définir un nouveau mot de passe',
    p2b: ' (valable 30 minutes).',
    p3: "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail — votre mot de passe ne changera pas.",
  },
  ar: {
    rate: 'محاولات كثيرة جدًا، أعد المحاولة بعد قليل',
    noMailer: 'إرسال البريد الإلكتروني غير مهيأ بعد — اطلب من مشرف إعادة تعيين كلمة المرور',
    noKey: 'إعادة التعيين غير متاحة: SUPABASE_SERVICE_ROLE_KEY غير مهيأ',
    noSite: 'إعادة التعيين غير متاحة: SITE_URL غير مهيأ',
    missing: 'اسم المستخدم والبريد الإلكتروني مطلوبان',
    generic: 'إذا تطابق اسم المستخدم والبريد الإلكتروني مع حساب، فقد تم إرسال رابط إعادة التعيين.',
    subject: 'إعادة تعيين كلمة مرور Tunisia WNT',
    p1: 'طُلب إعادة تعيين كلمة المرور لحسابك في Tunisia WNT — Elite Squad Manager.',
    p2: 'انقر هنا لتعيين كلمة مرور جديدة',
    p2b: ' (صالح لمدة 30 دقيقة).',
    p3: 'إذا لم تطلب هذا، تجاهل هذه الرسالة — لن تتغير كلمة مرورك.',
  },
} as const

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const lang: keyof typeof T = body.lang === 'fr' || body.lang === 'ar' ? body.lang : 'en'
    const M = T[lang]
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rl = await checkRateLimit(`forgot-password:${ip}`, { limit: 5, windowSeconds: 600 })
    if (!rl.ok) {
      return NextResponse.json({ error: M.rate }, { status: 429 })
    }

    if (!mailerConfigured()) {
      return NextResponse.json(
        { error: M.noMailer },
        { status: 501 },
      )
    }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: M.noKey }, { status: 501 })
    }

    // The link in the email must never be built from anything the caller sends.
    const origin = appOrigin(req)
    if (!origin) {
      return NextResponse.json({ error: M.noSite }, { status: 501 })
    }

    const { username, email } = body
    if (typeof username !== 'string' || typeof email !== 'string') {
      return NextResponse.json({ error: M.missing }, { status: 400 })
    }
    const uname = username.trim().toLowerCase()
    const mail = email.trim().toLowerCase()

    // Generic response either way — never reveal whether a username or
    // email exists. We only do real work (and only email the ADDRESS ON
    // FILE, never the one the caller typed, in case they typo'd someone
    // else's) when both match the same row.
    const generic = { ok: true, message: M.generic }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, email, status')
      .eq('username', uname)
      .maybeSingle()

    if (!profile || !profile.email || profile.email.toLowerCase() !== mail || profile.status !== 'active') {
      return NextResponse.json(generic)
    }

    const rawToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()

    const { error: insertErr } = await supabaseAdmin.from('password_reset_tokens').insert({
      profile_id: profile.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    if (insertErr) {
      console.error('forgot-password insert error:', insertErr)
      return NextResponse.json(generic)
    }

    const resetLink = `${origin}/reset-password?token=${rawToken}`

    const { error: mailErr } = await sendEmail({
      to: profile.email,
      subject: M.subject,
      html: `
        <p>${M.p1}</p>
        <p><a href="${resetLink}">${M.p2}</a>${M.p2b}</p>
        <p>${M.p3}</p>
      `,
    })
    if (mailErr) console.error('forgot-password sendEmail error:', mailErr)

    return NextResponse.json(generic)
  } catch (e) {
    console.error('forgot-password error:', e)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
