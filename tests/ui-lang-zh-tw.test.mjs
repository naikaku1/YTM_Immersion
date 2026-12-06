import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// 繁体字(台湾)の表示言語 'zh-TW'。台湾の利用者が多いので、簡体字とは別に持つ。
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const namespaceSource = read('src/js/module/namespace.js')
const optionsSource = read('src/js/options.js')

const texts = (() => {
  const a = namespaceSource.indexOf('const LOCAL_FALLBACK_TEXTS = {')
  const b = namespaceSource.indexOf('const t = (key) => {', a)
  return new Function(namespaceSource.slice(a, b).replace('const LOCAL_FALLBACK_TEXTS = ', 'return ').replace(/;\s*$/, ''))()
})()

const loadT = (uiLang, table = null) => {
  const start = namespaceSource.indexOf('const LOCAL_FALLBACK_TEXTS = {')
  const tStart = namespaceSource.indexOf('const t = (key) => {', start)
  const end = namespaceSource.indexOf('return key;\n  };', tStart)
  const context = vm.createContext({ config: { uiLang } })
  vm.runInContext(`${namespaceSource.slice(start, end)}return key;\n  };\nthis.t = t; this.T = LOCAL_FALLBACK_TEXTS;`, context)
  if (table) table(context.T)
  return context.t
}

// ブラウザの言語から既定の表示言語を決める部分だけを取り出して動かす
const defaultLangFor = (source, startMarker, endMarker, browserLang) => {
  const a = source.indexOf(startMarker)
  const b = source.indexOf(endMarker, a)
  assert.ok(a !== -1 && b !== -1)
  return new Function('code', source.slice(a, b) + endMarker.replace(/\s+$/, ''))(browserLang)
}

test('繁体字は簡体字と同じ項目を全部持ち、{n} などの差し込みも同じ', () => {
  const zh = texts.zh, tw = texts['zh-TW']
  assert.ok(tw, 'zh-TW の文言がない')
  assert.deepEqual(Object.keys(tw).sort(), Object.keys(zh).sort())
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join()
  for (const key of Object.keys(zh)) {
    assert.equal(holes(tw[key]), holes(zh[key]), `${key} の差し込みが違う`)
    assert.equal((tw[key].match(/\n/g) || []).length, (zh[key].match(/\n/g) || []).length, `${key} の改行が違う`)
  }
})

test('繁体字の文言に簡体字だけの字が混ざっていない', () => {
  // よく出る簡体字の一部。繁体字では別の字形になる物だけ
  const simplified = /[设来时后关开显这说语词请获务连测试认确让动进发选择网络录码级页与为从将无见应该资讯体读写历记删储键频视线换调节数据缓览启败实现单击权转结证总热艺纪错误长载档响应汇对间轴号辑处]/
  for (const [key, value] of Object.entries(texts['zh-TW'])) {
    assert.doesNotMatch(value, simplified, `${key}: ${value}`)
  }
})

test('繁体字に無い項目は、日本語より先に簡体字で出す', () => {
  const t = loadT('zh-TW', (T) => { delete T['zh-TW'].settings_title })
  assert.equal(t('settings_title'), texts.zh.settings_title)
  assert.equal(loadT('zh-TW')('settings_title'), '設定')
  // ほかの言語の落ち方は変えない
  assert.equal(loadT('fr')('settings_title'), texts.ja.settings_title)
})

test('台湾・香港・澳門・zh-Hant の Chrome は繁体字、それ以外の中国語は簡体字で始まる', () => {
  const marker = ["if (code.startsWith('ko')) return 'ko';", "return 'en';"]
  for (const [source, label] of [[namespaceSource, 'namespace.js'], [optionsSource, 'options.js']]) {
    const body = (lang) => {
      const a = source.indexOf(marker[0])
      const b = source.indexOf(label === 'options.js' ? "if (code.startsWith('en')) return 'en';" : marker[1], a)
      return new Function('code', `${source.slice(a, b)} return 'other';`)(lang)
    }
    for (const lang of ['zh-tw', 'zh-hk', 'zh-mo', 'zh-hant-tw']) assert.equal(body(lang), 'zh-TW', `${label}: ${lang}`)
    for (const lang of ['zh-cn', 'zh', 'zh-sg', 'zh-hans']) assert.equal(body(lang), 'zh', `${label}: ${lang}`)
  }
})

test('言語の一覧には「繁體中文」と出る', () => {
  assert.match(namespaceSource, /if \(code === 'zh-TW'\) return '繁體中文';/)
})

test('許可ページ(options.js)にも繁体字がある', () => {
  assert.match(optionsSource, /^ {2}'zh-TW': \{$/m)
})

test('表示言語は全部ボタンで並べ、中国語を etc... に隠さない', () => {
  const max = Number(namespaceSource.match(/const MAX_DIRECT = (\d+);/)?.[1])
  assert.ok(max >= Object.keys(texts).length, `MAX_DIRECT=${max} < ${Object.keys(texts).length} 言語`)
})
