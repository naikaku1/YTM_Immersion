// 曲送りの後、前の曲の歌詞が新しい曲に出たままになることがあった(報告)。
// MediaSession が前の曲のまま 1.5 秒(META_SETTLE_MAX_MS)を越えると、待つのを
// やめて MediaSession の曲名を使っていた。前の曲の曲名で歌詞を引き、新しい曲の
// 動画として扱っていた。待ちきれなかった時は、MediaSession が変わるまで
// プレイヤーバーの曲名を使う。

import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const ui = fs.readFileSync(new URL('../src/js/module/lyrics-ui.js', import.meta.url), 'utf8')

const loadGetMetadata = ({ session, bar }) => {
  const start = ui.indexOf('let _untrustedSessionKey = null;')
  const end = ui.indexOf('\n};\n', ui.indexOf('const getMetadata = () => {')) + 4
  const document = {
    querySelector: (sel) => {
      if (sel === 'TITLE') return bar.title === null ? null : { textContent: bar.title }
      if (sel === 'BYLINE') return bar.title === null ? null : { textContent: bar.byline }
      return null
    },
  }
  const navigator = { mediaSession: { get metadata() { return session.metadata } } }
  return new Function('document', 'navigator', 'PlayerBar', 'pickArtworkSrc',
    'PLAYER_BAR_TITLE_SELECTOR', 'PLAYER_BAR_BYLINE_SELECTOR', 'splitBylineParts',
    `${ui.slice(start, end)}
     return { getMetadata, distrust: (k) => { _untrustedSessionKey = k }, untrusted: () => _untrustedSessionKey };`)(
    document, navigator, { get: () => null }, (s) => s,
    'TITLE', 'BYLINE', (t) => t.split(' • '))
}

test('待ちきれなかった MediaSession は、変わるまでプレイヤーバーの曲名に置き換える', () => {
  const session = { metadata: { title: 'Old Song', artist: 'Old Artist', album: '', artwork: [] } }
  const bar = { title: 'New Song', byline: 'New Artist • Album • 2026' }
  const m = loadGetMetadata({ session, bar })
  assert.equal(m.getMetadata().title, 'Old Song')
  m.distrust('Old Song///Old Artist')
  assert.deepEqual([m.getMetadata().title, m.getMetadata().artist], ['New Song', 'New Artist'])
  // MediaSession が新しい曲に追いついたら、また MediaSession を使う
  session.metadata = { title: 'New Song', artist: 'New Artist (feat. X)', album: '', artwork: [] }
  assert.equal(m.getMetadata().artist, 'New Artist (feat. X)')
  assert.equal(m.untrusted(), null)
})

test('プレイヤーバーが読めない時は MediaSession のまま', () => {
  const session = { metadata: { title: 'Old Song', artist: 'Old Artist', album: '', artwork: [] } }
  const m = loadGetMetadata({ session, bar: { title: null } })
  m.distrust('Old Song///Old Artist')
  assert.equal(m.getMetadata().title, 'Old Song')
})

test('待ちきれなかった時に置き、tick はその後で曲名を読み直す', () => {
  const wait = ui.slice(ui.indexOf('const shouldWaitForSettledMetadata'), ui.indexOf('let _cachedLayoutEl'))
  assert.match(wait, />= META_SETTLE_MAX_MS\) \{\s*(\/\/.*\s*)*_untrustedSessionKey = `\$\{meta\.title\}\/\/\/\$\{meta\.artist\}`;\s*return false;/)
  assert.match(ui, /if \(shouldWaitForSettledMetadata\(meta, getCurrentVideoId\(\) \|\| ''\)\) return;\s*(\/\/.*\s*)*meta = getMetadata\(\) \|\| meta;/)
})
