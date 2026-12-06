import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

// ストアの掲載(名前・短い説明)を言語ごとに出し分ける _locales の点検。
// 欠けた言語は default_locale へ落ちるだけで気づきにくいので、ここで揃えておく。
const root = new URL('../', import.meta.url)
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', root), 'utf8'))
const locales = fs.readdirSync(new URL('_locales/', root))
const read = (loc) => JSON.parse(fs.readFileSync(new URL(`_locales/${loc}/messages.json`, root), 'utf8'))

const referenced = [...JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)].map(m => m[1])

test('default_locale exists and every manifest message is defined in it', () => {
  assert.ok(manifest.default_locale, 'default_locale がない')
  assert.ok(locales.includes(manifest.default_locale), 'default_locale のフォルダがない')
  const base = read(manifest.default_locale)
  for (const key of referenced) assert.ok(base[key]?.message, `${key} が ${manifest.default_locale} にない`)
})

test('every locale defines the same messages within the Chrome Web Store limits', () => {
  const keys = Object.keys(read(manifest.default_locale)).sort()
  for (const loc of locales) {
    const msgs = read(loc)
    assert.deepEqual(Object.keys(msgs).sort(), keys, `${loc} の項目が揃っていない`)
    // 名前は 75 文字、短い説明は 132 文字まで(超えるとストアに上げられない)
    assert.ok([...msgs.extName.message].length <= 75, `${loc} の名前が長すぎる`)
    assert.ok([...msgs.extDescription.message].length <= 132, `${loc} の説明が長すぎる`)
    // 名前は検索で見つけてもらうために変えても、ブランド名は先頭に残す
    assert.ok(msgs.extName.message.startsWith('YTM-Immersion'), `${loc} の名前が YTM-Immersion で始まらない`)
  }
})

test('short_name keeps the bare brand name for tight spaces', () => {
  assert.equal(manifest.short_name, 'YTM-Immersion')
})
