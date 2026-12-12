// Access checks for the match preview, image and password reset routes.
// No server or Supabase project: handlers are called directly with fetch stubbed.
//
// Run with:  node --import ./scripts/register-alias-loader.mjs scripts/test-route-access.mjs

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
process.env.RESEND_API_KEY = 'test-resend-key'
process.env.BLOB_READ_WRITE_TOKEN = 'test-blob-token'

import assert from 'node:assert/strict'

const calls = []
let sentHtml = ''
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url
  calls.push(url)
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  if (url.includes('/rest/v1/profiles')) return json({ id: 'u1', email: 'a@example.com', status: 'active' })
  if (url.includes('/rest/v1/password_reset_tokens')) return json([])
  if (url.includes('api.resend.com')) {
    sentHtml = JSON.parse(init.body).html
    return json({ id: 'mail' })
  }
  return json([])
}

const preview = await import('../app/api/match-preview/route.ts')
const image = await import('../app/api/image/route.ts')
const forgot = await import('../app/api/forgot-password/route.ts')

// Match preview needs a signed-in caller and reads nothing without one.
{
  calls.length = 0
  const res = await preview.GET(new Request('http://app.test/api/match-preview?id=1'))
  assert.equal(res.status, 401)
  assert.equal(calls.length, 0)
  console.log('ok - match preview: no login -> 401')
}

// The image route never fetches an outside address.
{
  calls.length = 0
  const target = 'https://someone.public.blob.vercel-storage.com/store/a/page.html'
  const res = await image.GET(new Request(`http://app.test/api/image?path=${encodeURIComponent(target)}`))
  assert.equal(res.status, 400)
  assert.equal(calls.length, 0)
  console.log('ok - image: outside address refused')
}

const askReset = () =>
  forgot.POST(new Request('http://app.test/api/forgot-password', {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'tester', email: 'a@example.com' }),
  }))

// The reset link uses the configured address, not the request's.
{
  process.env.SITE_URL = 'https://squad.example/'
  assert.equal((await askReset()).status, 200)
  assert.ok(sentHtml.includes('https://squad.example/reset-password?token='))
  assert.ok(!sentHtml.includes('evil.example'))
  console.log('ok - forgot password: link ignores the Origin header')
}

// In production with no configured address, nothing is sent.
{
  delete process.env.SITE_URL
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL
  process.env.NODE_ENV = 'production'
  sentHtml = ''
  assert.equal((await askReset()).status, 501)
  assert.equal(sentHtml, '')
  console.log('ok - forgot password: no address configured -> 501')
}
