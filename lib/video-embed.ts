// Turns a pasted address into something the browser can play.
//   iframe : YouTube (watch, youtu.be, shorts, live), Vimeo, Twitch,
//            Facebook (reels, page videos, watch)
//   file   : a direct .mp4 / .webm / .mov address, played in a <video> tag
// Anything else returns null so the form can reject it up front instead of
// saving a card that shows a broken player.

export type Playback = { type: 'iframe' | 'file'; src: string }

export function videoPlayback(raw: string, parentHost?: string): Playback | null {
  const s = (raw || '').trim()
  if (!s) return null
  let u: URL
  try { u = new URL(s) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.replace(/^www\./, '')
  const seg = u.pathname.split('/').filter(Boolean)

  // YouTube cannot remove its logo from an embed (that needs channel-level
  // branding settings), but these options hide related videos, annotations and
  // fullscreen clutter so the player reads as part of the app.
  const yt = (id?: string) => (id && /^[\w-]{6,}$/.test(id)
    ? { type: 'iframe' as const, src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&fs=0` }
    : null)

  if (host === 'youtu.be') return yt(seg[0])
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (u.pathname === '/watch') return yt(u.searchParams.get('v') || undefined)
    if (seg[0] === 'embed' || seg[0] === 'shorts' || seg[0] === 'live') return yt(seg[1])
    return null
  }
  if (host === 'vimeo.com') return /^\d+$/.test(seg[0] || '') ? { type: 'iframe', src: `https://player.vimeo.com/video/${seg[0]}` } : null
  if (host === 'player.vimeo.com') return seg[0] === 'video' && /^\d+$/.test(seg[1] || '') ? { type: 'iframe', src: s } : null
  if (host === 'twitch.tv') {
    const parent = parentHost || (typeof window !== 'undefined' ? window.location.hostname : '')
    if (!parent) return null
    if (seg[0] === 'videos' && /^\d+$/.test(seg[1] || '')) return { type: 'iframe', src: `https://player.twitch.tv/?video=${seg[1]}&parent=${parent}` }
    if (seg.length === 1 && /^\w{3,25}$/.test(seg[0])) return { type: 'iframe', src: `https://player.twitch.tv/?channel=${seg[0]}&parent=${parent}` }
    return null
  }
  // Facebook has no public player API, but it does serve an official third
  // party <iframe> for individual clips. Reels, page videos and watch links all
  // resolve through that one endpoint, so a plain permalink is enough here.
  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.watch') {
    const isClip = seg.includes('reel') || seg.includes('videos') || seg.includes('watch')
      || seg[0] === 'video.php' || /\/video\//.test(u.pathname)
    if (!isClip) return null
    return { type: 'iframe', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(s)}&show_text=0&width=560` }
  }
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { type: 'file', src: s }
  return null
}

// Preview picture for a clip, so a card shows the footage before it plays.
//   YouTube : the standard still, served straight from Google's CDN
//   Facebook: has no public oEmbed, and the page 400s a normal browser fetch,
//             so /api/video-thumb reads its og:image server side and redirects
// Anything else (Vimeo, Twitch, uploads) keeps the plain gradient tile.
export function videoThumb(raw: string): string | null {
  const p = videoPlayback(raw)
  if (!p || p.type !== 'iframe') return null
  const yt = p.src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/)
  if (yt) return `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`
  // href is already percent encoded by videoPlayback, so it drops straight
  // into the query string and the route decodes it back.
  const fb = p.src.match(/facebook\.com\/plugins\/video\.php\?href=([^&]+)/)
  if (fb) return `/api/video-thumb?url=${fb[1]}`
  return null
}
