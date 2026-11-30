// 曲送りの後、前の曲の歌詞が次の曲にも、その次の曲にも出続けた(実機)。
// プレイヤーバーに watch へのリンクが無い作りでは、getCurrentVideoId は URL の v= を
// 使う。その URL が前の曲のまま止まっていた(実機: URL は L2PS12dCUvA = 前の曲、
// 埋め込みプレイヤーのリンクは K4zLuOXOCKQ = 今の曲)。YTM の歌詞は videoId で
// 引くので、曲名は新しい曲なのに前の曲の歌詞を引き、曲が変わっても同じ歌詞のまま
// だった。プレイヤー自身が再生している動画(getVideoData)を一番に信じる。

import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const bridgeSource = read('src/js/page/video-id-bridge.js')
const ui = read('src/js/module/lyrics-ui.js')
const manifest = JSON.parse(read('manifest.json'))

// ページ側の橋渡しを、偽のプレイヤーで動かす
const makeBridge = ({ player }) => {
  const attrs = {}
  const listeners = {}
  const document = {
    documentElement: { getAttribute: (k) => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v } },
    getElementById: (id) => (id === 'movie_player' ? player : null),
    addEventListener: (type, fn) => { listeners[type] = fn },
  }
  vm.runInNewContext(bridgeSource, { document })
  return { attrs, fire: () => listeners['ytmi-video-id-stamp']?.() }
}
const fakePlayer = (state) => ({
  classList: { contains: (c) => !!(state.ad && c === 'ad-showing') },
  getVideoData: () => ({ video_id: state.videoId }),
})

test('橋渡しは、頼まれたらプレイヤーが再生している videoId を <html> に書く', () => {
  const state = { videoId: 'K4zLuOXOCKQ' }
  const b = makeBridge({ player: fakePlayer(state) })
  b.fire()
  assert.equal(b.attrs['data-ytmi-video-id'], 'K4zLuOXOCKQ')
  state.videoId = 'next000000a'
  b.fire()
  assert.equal(b.attrs['data-ytmi-video-id'], 'next000000a')
})

test('広告の間とプレイヤーが無い時は空にする(広告の videoId を曲として扱わない)', () => {
  const state = { videoId: 'adVideo0000', ad: true }
  const b = makeBridge({ player: fakePlayer(state) })
  b.fire()
  assert.equal(b.attrs['data-ytmi-video-id'], '')
  const none = makeBridge({ player: null })
  none.fire()
  assert.equal(none.attrs['data-ytmi-video-id'], '')
})

test('橋渡しはページ側(MAIN world)で読み込まれる', () => {
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN')
  assert.ok(main.js.includes('src/js/page/video-id-bridge.js'))
})

// lyrics-ui.js の videoId を読む所だけを切り出して動かす
const loadVideoIdReaders = ({ url, barLinkHref = null, embedHref = null, stamped }) => {
  const start = ui.indexOf('const extractVideoIdFromHref')
  const end = ui.indexOf('// === BG からの後追いメタ更新')
  assert.ok(start > 0 && end > start)
  const attrs = {}
  const document = {
    documentElement: { getAttribute: (k) => (k in attrs ? attrs[k] : null) },
    querySelector: (sel) => {
      if (sel.startsWith('ytmusic-player-bar') && barLinkHref) return { href: barLinkHref, getAttribute: () => barLinkHref }
      if (sel.includes('ytp-title-link') && embedHref) return { href: embedHref, getAttribute: () => embedHref }
      return null
    },
    // 橋渡しの代わり。投げられたら、プレイヤーの videoId を書く
    dispatchEvent: (ev) => {
      if (ev.type === 'ytmi-video-id-stamp' && stamped !== undefined) attrs['data-ytmi-video-id'] = stamped
      return true
    },
  }
  const location = new URL(url)
  class CustomEvent { constructor(type) { this.type = type } }
  return new Function('document', 'location', 'CustomEvent',
    `${ui.slice(start, end)}\nreturn { getCurrentVideoId, getCurrentVideoUrl };`)(document, location, CustomEvent)
}

test('URL が前の曲のまま止まっていても、プレイヤーが再生している曲の videoId を返す', () => {
  const r = loadVideoIdReaders({
    url: 'https://music.youtube.com/watch?v=L2PS12dCUvA',
    embedHref: 'https://music.youtube.com/watch?v=K4zLuOXOCKQ',
    stamped: 'K4zLuOXOCKQ',
  })
  assert.equal(r.getCurrentVideoId(), 'K4zLuOXOCKQ')
  assert.equal(r.getCurrentVideoUrl(), 'https://youtu.be/K4zLuOXOCKQ')
})

test('プレイヤーから読めない時(広告中・橋渡しが未読み込み)は、これまでどおり URL を使う', () => {
  const ad = loadVideoIdReaders({ url: 'https://music.youtube.com/watch?v=L2PS12dCUvA', stamped: '' })
  assert.equal(ad.getCurrentVideoId(), 'L2PS12dCUvA')
  const noBridge = loadVideoIdReaders({ url: 'https://music.youtube.com/watch?v=L2PS12dCUvA' })
  assert.equal(noBridge.getCurrentVideoId(), 'L2PS12dCUvA')
})
