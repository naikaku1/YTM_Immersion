// YTM の右の欄を「歌詞」や「関連」のタブにしていると、曲が進んでも Up Next が
// 前の曲のままだった。
//
// キュー(次の曲のタブ)はタブを切り替えると丸ごと display:none の中に入る。
// 行が見えているかを offsetParent で見ていたので全行が「見えない」になり、
// 行が 0 件のまま描き直しを見送り続けていた(実機で再現: 歌詞タブにして曲送り
// すると、YTM の selected は次の曲へ移るのに Up Next は前の曲を再生中のまま)。
// 隠れているかは行からキューまでの間だけで決める。組の片方として隠された行
// (曲版と MV 版)は今までどおり除く。

import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const queueSource = fs.readFileSync(new URL('../src/js/module/queue-manager.js', import.meta.url), 'utf8')

// ── 小さな偽の DOM(親子と display だけ) ──
class El {
  constructor(tag, { display = 'block', hidden = false, cls = '' } = {}) {
    this.tagName = tag.toUpperCase(); this.display = display; this.hidden = hidden; this.className = cls
    this.children = []; this.parentElement = null; this.attrs = {}; this.textContent = ''; this.dataset = {}
  }
  append(...cs) { for (const c of cs) { c.parentElement = this; this.children.push(c) } return this }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null }
  hasAttribute(k) { return k in this.attrs }
  all() { return this.children.flatMap(c => [c, ...c.all()]) }
  querySelector(sel) {
    const all = this.all()
    if (sel === '.queue-item.current') return all.find(n => /\bqueue-item\b/.test(n.className) && /\bcurrent\b/.test(n.className)) || null
    if (!sel.startsWith('.')) return null
    const cls = sel.slice(1).split(' ')[0]
    return all.find(n => String(n.className).split(/\s+/).includes(cls)) || null
  }
  addEventListener() { }
  getBoundingClientRect() { return { top: 0 } }
  set innerHTML(v) { if (v === '') this.children = []; this._html = v }
  get innerHTML() { return this._html || '' }
  // 祖先のどこかが display:none なら null(ブラウザと同じ)
  get offsetParent() {
    for (let e = this; e; e = e.parentElement) if (e.hidden || e.display === 'none') return null
    return {}
  }
}

const queueRow = (id, title, { selected = false, display = 'flex' } = {}) => {
  const row = new El('ytmusic-player-queue-item', { display })
  row.attrs['data-ytmi-video-id'] = id
  if (selected) row.attrs.selected = ''
  const t = new El('div', { cls: 'song-title' }); t.textContent = title
  const b = new El('div', { cls: 'byline' }); b.textContent = 'Artist'
  row.append(t, b)
  return row
}

// tabHidden: 右の欄が別のタブ(キューの外側が display:none)
const build = ({ tabHidden, currentIdx, rows: extra = [] }) => {
  const titles = ['A', 'B', 'C', 'D']
  const rows = titles.map((t, i) => queueRow(`v${i}`, t, { selected: i === currentIdx }))
  const contents = new El('div').append(...rows, ...extra)
  const queue = new El('ytmusic-player-queue').append(contents)
  const tabPage = new El('div', { display: tabHidden ? 'none' : 'block' }).append(queue)
  new El('ytmusic-tab-renderer').append(tabPage)
  return [...rows, ...extra]
}

const sync = (items, QMstate) => {
  const container = new El('div', { cls: 'queue-list-content' })
  container.scrollTop = 0
  const panel = new El('div')
  panel.classList = { contains: () => true }
  panel.querySelector = (s) => (s === '.queue-list-content' ? container : null)
  const ctx = vm.createContext({
    document: { querySelectorAll: () => items, querySelector: () => null, dispatchEvent() { } },
    window: {}, location: { href: 'https://music.youtube.com/watch?v=x', origin: 'https://music.youtube.com' },
    ui: { queuePanel: panel }, config: {}, createEl: (tag, id, cls) => new El(tag, { cls }),
    escapeHtml: (s) => String(s), parseBylineArtist: (s) => s,
    getComputedStyle: (el) => ({ display: el.display }),
    URL, Map, Set, Array, String, setTimeout, CustomEvent: class { constructor(type) { this.type = type } },
    chrome: { runtime: { sendMessage() { } } }, storage: { get: async () => null }, YTMLog: { log() { } }, trimMapToLimit() { },
  })
  vm.runInContext(`${queueSource}\nthis.QM = QueueManager;`, ctx)
  const QM = ctx.QM
  Object.assign(QM, QMstate || {})
  QM.startObserver = () => { }
  QM.observer = {}
  QM._prefetchLyrics = () => { }
  QM.syncQueue()
  const current = container.children.find(r => /\bcurrent\b/.test(r.className))
  return { QM, rows: container.children.length, current: current && current._html }
}

const currentTitle = (r) => {
  // 行の innerHTML に曲名が入る。再生中の行の曲名を取り出す
  const m = /class="queue-title">([^<]*)</.exec(r.current || '')
  return m ? m[1] : null
}

test('右の欄が別のタブでキューが隠れていても、曲送りで再生中の行が移る', () => {
  // 先に「A が再生中」で描いてある
  const first = sync(build({ tabHidden: false, currentIdx: 0 }))
  assert.equal(currentTitle(first), 'A')
  // タブを切り替えた後に B へ進んだ
  const next = sync(build({ tabHidden: true, currentIdx: 1 }), { _renderedSignature: first.QM._renderedSignature })
  assert.equal(currentTitle(next), 'B')
  assert.equal(next.rows, 4, '再生済みの A と、これからの B・C・D')
})

test('組の片方としてキューの中で隠された行は、今までどおり描かない', () => {
  const hiddenMv = queueRow('mv', 'A (MV)', { display: 'none' })
  const r = sync(build({ tabHidden: true, currentIdx: 0, rows: [hiddenMv] }))
  assert.equal(r.rows, 4)
})

test('キューが見えている時は今までどおり', () => {
  const r = sync(build({ tabHidden: false, currentIdx: 2 }))
  assert.equal(currentTitle(r), 'C')
  assert.equal(r.rows, 4)
})
