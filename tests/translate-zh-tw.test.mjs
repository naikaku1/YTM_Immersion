// 繁体字(台湾)に訳す。
//
// 表示言語が繁体字の時の「自動」と、訳す先の「繁體中文」は繁体字に訳す。
// LRCHub の共有翻訳の中国語(CN)は簡体字なので、繁体字には機械翻訳
// (DeepL の ZH-HANT か Chrome 内蔵の zh-Hant)を使い、それができない時と
// 訳し終わるまでの間だけ簡体字の共有翻訳を出す。

import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const uiSource = read('src/js/module/lyrics-ui.js')
const builtinSource = read('src/js/module/builtin-translate.js')

const sliceBetween = (src, from, to) => {
  const start = src.indexOf(from)
  const end = src.indexOf(to, start)
  assert.ok(start !== -1 && end !== -1, `切り出しの目印が変わっている: ${from}`)
  return src.slice(start, end)
}

const translationSource = sliceBetween(uiSource, 'const normalizeTranslationLangKey = (lang) => {', '// ── Chrome 内蔵の翻訳')
const deepLTargetSource = sliceBetween(uiSource, 'const resolveDeepLTargetLang = (lang) => {', 'const parseLRCInternal')

const lrc = (...texts) => texts.map((t, i) => `[00:0${i}.00]${t}`).join('\n')

// applyTranslations を、通信・DeepL・Chrome 内蔵の翻訳を差し替えて動かす
const makeApp = ({ uiLang = 'zh-TW', subLang = 'auto', deepLKey = '', builtin = null, shared = {}, stored = {} } = {}) => {
  const calls = { getTranslation: [], deepl: [], builtinPeek: [], builtinRequest: [] }
  const context = vm.createContext({
    console, String, Object, Array, Set, Map, JSON, Number,
    config: { useTrans: true, useSharedTranslateApi: true, uiLang, mainLang: 'original', subLang, deepLKey },
    lyricsTranslationMap: null,
    storage: { get: async (k) => stored[k] ?? null },
    getMetadata: () => ({ title: 'Song', artist: 'Artist' }),
    normalizeSearchTrackTitle: (t) => t,
    getCurrentVideoId: () => 'vid',
    safeRuntimeSendMessage: async (msg) => {
      calls.getTranslation.push(msg.payload.langs)
      return { success: true, translations: shared }
    },
    translateWithDeepLCached: async (lines, lang) => {
      calls.deepl.push(lang)
      return lines.map((l) => `${lang}:${l.text}`)
    },
    hasBuiltinTranslate: () => !!builtin,
    BuiltinTranslate: {
      peek: (texts, lang) => { calls.builtinPeek.push(lang); return builtin ? builtin(texts, lang) : null },
    },
    requestBuiltinTranslation: (texts, lang) => { calls.builtinRequest.push(lang) },
    syncBuiltinDownloadPrompt: () => {},
    setTranslationEngineBadge: (engines) => { calls.engines = [...engines] },
    parseLRCNoFlag: (s) => String(s).split('\n').map((line) => {
      const m = line.match(/^\[(\d+):(\d+\.\d+)\](.*)$/)
      return { time: Number(m[1]) * 60 + Number(m[2]), text: m[3] }
    }),
    buildAlignedTranslations: (base, byLang) => Object.fromEntries(
      Object.entries(byLang).map(([lang, lines]) => [lang, base.map((_, i) => lines[i]?.text ?? null)]),
    ),
    normalizeStr: (s) => String(s || '').replace(/\s+/g, ''),
    isMixedLang: () => false,
    dedupePrimarySecondary: () => {},
  })
  vm.runInContext(`${translationSource}\nthis.app = { applyTranslations, resolveTranslationLang, toLrchubTranslateLang }`, context)
  return { ...context.app, calls, context }
}

const base = [{ time: 0, text: 'hello' }, { time: 1, text: 'world' }]

test('繁体字の画面の「自動」は繁体字に、簡体字の画面の「自動」は簡体字に訳す', () => {
  assert.equal(makeApp({ uiLang: 'zh-TW' }).resolveTranslationLang('auto'), 'zh-tw')
  assert.equal(makeApp({ uiLang: 'zh' }).resolveTranslationLang('auto'), 'zh')
  assert.equal(makeApp({ uiLang: 'ja' }).resolveTranslationLang('auto'), 'ja')
  // 訳す先の「繁體中文」(data-value="zh-TW")と「简体中文」(zh)
  assert.equal(makeApp().resolveTranslationLang('zh-TW'), 'zh-tw')
  assert.equal(makeApp().resolveTranslationLang('zh'), 'zh')
})

test('共有翻訳には CN(簡体字)を頼む。繁体字の共有翻訳は無いので', () => {
  const app = makeApp()
  assert.equal(app.toLrchubTranslateLang('zh-tw'), 'CN')
  assert.equal(app.toLrchubTranslateLang('zh'), 'CN')
})

test('DeepL は繁体字に ZH-HANT、簡体字に ZH を渡す', () => {
  const ctx = vm.createContext({ String })
  vm.runInContext(`${deepLTargetSource}\nthis.fn = resolveDeepLTargetLang`, ctx)
  assert.equal(ctx.fn('zh-tw'), 'ZH-HANT')
  assert.equal(ctx.fn('zh'), 'ZH')
  assert.equal(ctx.fn('ja'), 'JA')
})

test('Chrome 内蔵の翻訳は zh-tw を繁体字(zh-Hant)として訳す', () => {
  assert.match(builtinSource, /if \(\/\^zh\[-_\]\(hant\|tw\|hk\)\/i\.test\(c\)\) return 'zh-Hant';/)
})

test('DeepL のキーがあれば、簡体字の共有翻訳があっても DeepL で繁体字に訳す', async () => {
  const app = makeApp({ deepLKey: 'k', shared: { CN: lrc('你好', '世界') } })
  const out = await app.applyTranslations(base, 'url')
  assert.deepEqual(app.calls.deepl, ['zh-tw'])
  assert.deepEqual(out.map((l) => l.translation), ['zh-tw:hello', 'zh-tw:world'])
  assert.deepEqual(app.calls.engines, ['deepl'])
})

test('Chrome 内蔵の翻訳が訳し終わっていれば繁体字を出す', async () => {
  const app = makeApp({
    shared: { CN: lrc('你好', '世界') },
    builtin: () => ({ lines: ['哈囉', '世界'], missing: [], stale: false }),
  })
  const out = await app.applyTranslations(base, 'url')
  assert.deepEqual(app.calls.builtinPeek, ['zh-tw'])
  assert.deepEqual(out.map((l) => l.translation), ['哈囉', '世界'])
  assert.deepEqual(app.calls.engines, ['builtin'])
})

test('訳し終わるまでは簡体字の共有翻訳を出し、訳を頼んでおく', async () => {
  const app = makeApp({ shared: { CN: lrc('你好', '世界') }, builtin: () => null })
  const out = await app.applyTranslations(base, 'url')
  assert.deepEqual(app.calls.builtinRequest, ['zh-tw'])
  assert.deepEqual(out.map((l) => l.translation), ['你好', '世界'])
  assert.deepEqual(app.calls.engines, ['shared'])
})

test('機械翻訳が使えなければ簡体字の共有翻訳を出す', async () => {
  const app = makeApp({ shared: { CN: lrc('你好', '世界') } })
  const out = await app.applyTranslations(base, 'url')
  assert.deepEqual(out.map((l) => l.translation), ['你好', '世界'])
})

test('簡体字の共有翻訳を持っていれば、繁体字のために取り直さない', async () => {
  const app = makeApp({ deepLKey: 'k' })
  app.context.lyricsTranslationMap = { zh: lrc('你好', '世界') }
  await app.applyTranslations(base, 'url')
  assert.deepEqual(app.calls.getTranslation, [])
})

test('簡体字に訳す時は、これまでどおり共有翻訳をそのまま使う', async () => {
  const app = makeApp({ uiLang: 'zh', deepLKey: 'k', shared: { CN: lrc('你好', '世界') } })
  const out = await app.applyTranslations(base, 'url')
  assert.deepEqual(app.calls.deepl, [])
  assert.deepEqual(out.map((l) => l.translation), ['你好', '世界'])
})

test('訳す先の選択肢に「简体中文」と「繁體中文」が並ぶ', () => {
  assert.match(uiSource, /<button class="ytm-lang-pill" data-value="zh">简体中文<\/button>\s*<button class="ytm-lang-pill" data-value="zh-TW">繁體中文<\/button>/)
})
