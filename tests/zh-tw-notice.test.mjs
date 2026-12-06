// 繁体字の表示言語ができたことの知らせ。
//
// 前の版は台湾・香港の Chrome でも簡体字で始まり、設定を保存すると簡体字が残る。
// Chrome の言語が繁体字の人にだけ、Immersion を開いた時に 1 回だけ知らせる。
// 簡体字など他の言語の Chrome には出さない。地域の名前は出さない。

import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const uiSource = read('src/js/module/lyrics-ui.js')
const css = read('src/css/style.css')

const sliceBetween = (src, from, to) => {
  const start = src.indexOf(from)
  const end = src.indexOf(to, start)
  assert.ok(start !== -1 && end !== -1, `切り出しの目印が変わっている: ${from}`)
  return src.slice(start, end)
}
const noticeSource = sliceBetween(uiSource, "const ZH_TW_NOTICE_KEY = 'ytm_zh_tw_notice_shown';", 'const setImmersionOpen = (open) => {')

// 知らせに要るだけの偽の DOM
const makeEl = (tag) => {
  const el = {
    tag, id: '', className: '', textContent: '', lang: '', type: '', attrs: {}, children: [], listeners: {},
    classList: { set: new Set(), add(c) { this.set.add(c) }, remove(c) { this.set.delete(c) }, contains(c) { return this.set.has(c) } },
    setAttribute(k, v) { this.attrs[k] = v },
    append(...c) { this.children.push(...c) },
    appendChild(c) { this.children.push(c) },
    addEventListener(type, fn) { this.listeners[type] = fn },
    remove() { el.removed = true },
  }
  return el
}

const run = async ({ chromeLang, storedUiLang, shown = false, lastRaw = 'lrc' }) => {
  const store = { ytm_ui_lang: storedUiLang, ytm_zh_tw_notice_shown: shown }
  const body = makeEl('body')
  const calls = { refresh: 0, apply: [] }
  const context = vm.createContext({
    DEFAULT_UI_LANG: chromeLang,
    config: { uiLang: storedUiLang || chromeLang },
    settingsSession: null,
    lastRawLyricsText: lastRaw,
    storage: { get: async (k) => store[k] ?? null, set: async (k, v) => { store[k] = v } },
    document: {
      body,
      createElement: makeEl,
      getElementById: (id) => body.children.find((c) => c.id === id && !c.removed) || null,
    },
    requestAnimationFrame: (fn) => fn(),
    setTimeout: (fn) => fn(),
    refreshUiLanguage: () => { calls.refresh += 1 },
    applyLyricsText: async (raw) => { calls.apply.push(raw) },
  })
  vm.runInContext(`${noticeSource}\nthis.show = maybeShowZhTwNotice`, context)
  await context.show()
  await context.show() // 開き直しても 2 回は出ない
  const boxes = body.children.filter((c) => c.id === 'ytm-zh-tw-notice')
  return { boxes, store, calls, context }
}

test('Chrome が繁体字で、表示言語が簡体字・英語・日本語などの人に 1 回だけ出す', async () => {
  for (const lang of ['zh', 'en', 'ja', 'ko']) {
    const { boxes, store } = await run({ chromeLang: 'zh-TW', storedUiLang: lang })
    assert.equal(boxes.length, 1, lang)
    assert.equal(store.ytm_zh_tw_notice_shown, true)
  }
})

test('簡体字・日本語・英語などの Chrome には出さない', async () => {
  for (const chromeLang of ['zh', 'ja', 'en', 'ko']) {
    const { boxes, store } = await run({ chromeLang, storedUiLang: 'zh' })
    assert.equal(boxes.length, 0, chromeLang)
    assert.equal(store.ytm_zh_tw_notice_shown, false)
  }
})

test('もう繁体字の人・保存した言語が無い人(初めての人)・一度出した人には出さない', async () => {
  assert.equal((await run({ chromeLang: 'zh-TW', storedUiLang: 'zh-TW' })).boxes.length, 0)
  assert.equal((await run({ chromeLang: 'zh-TW', storedUiLang: null })).boxes.length, 0)
  assert.equal((await run({ chromeLang: 'zh-TW', storedUiLang: 'zh', shown: true })).boxes.length, 0)
})

test('「切換為繁體中文」で繁体字に切り替えて保存し、描き直す', async () => {
  const { boxes, store, calls, context } = await run({ chromeLang: 'zh-TW', storedUiLang: 'zh' })
  const switchBtn = boxes[0].children.find((c) => c.className === 'ytm-zh-tw-notice-switch')
  await switchBtn.listeners.click({ stopPropagation() {} })
  assert.equal(context.config.uiLang, 'zh-TW')
  assert.equal(store.ytm_ui_lang, 'zh-TW')
  assert.equal(calls.refresh, 1)
  assert.deepEqual(calls.apply, ['lrc'])
  assert.equal(boxes[0].removed, true)
})

test('×で閉じても言語は変えない', async () => {
  const { boxes, store, calls } = await run({ chromeLang: 'zh-TW', storedUiLang: 'en' })
  const closeBtn = boxes[0].children.find((c) => c.className === 'ytm-zh-tw-notice-close')
  closeBtn.listeners.click({ stopPropagation() {} })
  assert.equal(store.ytm_ui_lang, 'en')
  assert.equal(calls.refresh, 0)
})

test('文言は繁体字だけで、地域の名前を出さない', () => {
  const texts = [...noticeSource.matchAll(/(?:textContent = |setAttribute\('aria-label', )'([^']+)'/g)].map((m) => m[1])
  assert.ok(texts.includes('繁體中文介面已推出'))
  for (const s of texts) assert.doesNotMatch(s, /台灣|台湾|臺灣|香港|澳門|中國|中国|Taiwan|Hong Kong/)
})

test('Immersion を開いた時に確かめ、閉じている間は隠す', () => {
  assert.match(uiSource, /const setCustomLayoutClass = \(shown\) => \{[^}]*if \(shown\) maybeShowZhTwNotice\(\);\n\};/)
  assert.match(css, /body:not\(\.ytm-custom-layout\) #ytm-zh-tw-notice \{\s*display: none;/)
})
