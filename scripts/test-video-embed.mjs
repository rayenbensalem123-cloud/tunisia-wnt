import assert from 'node:assert/strict'
import { videoPlayback, videoThumb } from '../lib/video-embed.ts'

const embed = videoPlayback('https://youtu.be/abc12345')
assert.equal(embed?.type, 'iframe')
assert.match(embed.src, /youtube-nocookie\.com\/embed\/abc12345/)
assert.match(embed.src, /modestbranding=1/)
assert.match(embed.src, /rel=0/)
assert.equal(videoPlayback('not a link'), null)
assert.equal(videoPlayback('https://example.com/video'), null)

// Facebook clips ride the official third party player; page and photo links
// must still be rejected so a card never opens an erroring frame.
const reel = videoPlayback('https://www.facebook.com/reel/1803229011064865')
assert.equal(reel?.type, 'iframe')
assert.match(reel.src, /facebook\.com\/plugins\/video\.php/)
assert.match(reel.src, /1803229011064865/)
assert.equal(videoPlayback('https://www.facebook.com/OnTimeSports/videos/30101876436166402')?.type, 'iframe')
assert.equal(videoPlayback('https://www.facebook.com/OnTimeSports'), null)
assert.equal(videoPlayback('https://www.facebook.com/photo/?fbid=122207003240793506'), null)

// Thumbnails: YouTube resolves straight to its CDN, Facebook is handed to our
// own resolver (its pages 400 a browser fetch), everything else stays on the
// gradient tile. The embed host is youtube-nocookie.com, so a regex that only
// knows youtube.com silently produced nothing for every clip.
assert.equal(videoThumb('https://www.youtube.com/watch?v=dPYONc_EFao'), 'https://img.youtube.com/vi/dPYONc_EFao/hqdefault.jpg')
assert.equal(videoThumb('https://youtu.be/ObanFC30Ddw'), 'https://img.youtube.com/vi/ObanFC30Ddw/hqdefault.jpg')
assert.match(videoThumb('https://www.facebook.com/reel/1803229011064865') || '', /^\/api\/video-thumb\?url=https%3A%2F%2Fwww\.facebook\.com%2Freel%2F1803229011064865/)
assert.equal(videoThumb('https://www.facebook.com/OnTimeSports'), null, 'a page link must not claim a thumbnail')
assert.equal(videoThumb('https://example.com/video'), null)
assert.equal(videoThumb('not a link'), null)
assert.equal(videoThumb(''), null)

console.log('Video embed tests passed.')
