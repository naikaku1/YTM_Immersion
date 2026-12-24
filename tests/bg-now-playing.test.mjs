import assert from 'node:assert/strict'
import test from 'node:test'
import { createNowPlayingRelay } from '../src/js/module/bg-now-playing.js'

test('再生中も一時停止中も送信元アプリを YTM-I として送る', async () => {
  const requests = []
  const relay = createNowPlayingRelay({
    loadSettings: async () => ({ enabled: true, recoveryToken: 'test' }),
    fetchImpl: async (_url, request) => {
      requests.push(request)
      return new Response('{}')
    },
  })
  const sender = { tab: { id: 1 } }
  const track = { id: 'video123456', title: '曲名', artist: '歌手', album: '' }
  const playback = { track, position_ms: 1000, duration_ms: 200000 }

  await relay.update({ ...playback, is_playing: true }, sender)
  await relay.update({ ...playback, is_playing: false, source_app: 'other' }, sender)

  assert.deepEqual(requests.map(req => req.method), ['POST', 'POST'])
  assert.deepEqual(requests.map(req => JSON.parse(req.body)), [
    { source_app: 'YTM-I', ...playback, is_playing: true },
    { source_app: 'YTM-I', ...playback, is_playing: false },
  ])
})
