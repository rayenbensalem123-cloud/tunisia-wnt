import { NextResponse } from 'next/server'
import { videoPlayback } from '@/lib/video-embed'

export const dynamic = 'force-dynamic'

// Facebook has no public oEmbed endpoint and answers a normal browser fetch
// with 400, so the clip page has to be read server side with a crawler identity
// to pick up its og:image. The result is redirected to rather than proxied, so
// this route never holds image bytes.
const CRAWLER =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const FETCH_TIMEOUT_MS = 8000

// og:image lives on fbcdn and is stable for the life of the post, so resolve
// once and reuse; a cold start simply pays for the lookup again.
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const cache = new Map<string, { at: number; image: string | null }>()

// Reuse videoPlayback's own accept list rather than a second copy of the rules:
// a URL that cannot be played should not be fetched for a picture either.
function isFacebookClip(raw: string): boolean {
  const p = videoPlayback(raw)
  return !!p && p.type === 'iframe' && p.src.includes('facebook.com/plugins/video.php')
}

function extractOgImage(html: string): string | null {
  const patterns = [
    /property="og:image:secure_url"\s+content="([^"]+)"/i,
    /property="og:image"\s+content="([^"]+)"/i,
    /content="([^"]+)"\s+property="og:image"/i,
  ]
  for (const re of patterns) {
    const m = html.match(re)
    if (!m) continue
    // The markup escapes query separators; a raw '&' truncates the CDN URL.
    const url = m[1].replace(/&amp;/g, '&').trim()
    try {
      const u = new URL(url)
      if (u.protocol === 'https:' && u.hostname.endsWith('fbcdn.net')) return u.href
    } catch {
      /* not an absolute URL */
    }
  }
  return null
}

async function resolve(target: string): Promise<string | null> {
  const hit = cache.get(target)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.image

  let image: string | null = null
  try {
    const res = await fetch(target, {
      headers: { 'User-Agent': CRAWLER, 'Accept-Language': 'en-US,en;q=0.9' },
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (res.ok) image = extractOgImage(await res.text())
  } catch {
    image = null
  }

  // Cache misses too: a clip that cannot be resolved should not be retried on
  // every card render.
  cache.set(target, { at: Date.now(), image })
  return image
}

export async function GET(req: Request) {
  const target = new URL(req.url).searchParams.get('url') || ''
  if (!target || !isFacebookClip(target)) {
    return NextResponse.json({ error: 'Not a playable Facebook clip' }, { status: 400 })
  }

  const image = await resolve(target)
  if (!image) {
    // 204 so the <img> fails fast and the card falls back to its gradient tile.
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=600' } })
  }

  return NextResponse.redirect(image, {
    status: 302,
    headers: { 'Cache-Control': 'public, max-age=21600, s-maxage=21600' },
  })
}
