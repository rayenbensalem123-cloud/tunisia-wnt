import assert from 'node:assert/strict'
import { videoPlayback } from '../lib/video-embed.ts'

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

console.log('Video embed tests passed.')
