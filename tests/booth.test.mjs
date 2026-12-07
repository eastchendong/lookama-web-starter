import assert from 'node:assert/strict'
import test from 'node:test'
import { PhotoBooth } from '../src/booth.js'

function session() {
  const photos = []
  const lines = []
  let time = 0
  let finished = 0
  const booth = new PhotoBooth({
    say(line) { lines.push(line) }, finish() { finished++ },
    capture(label) { photos.push(label); return true }
  })
  const frame = { x: .5, y: .45, width: .27, height: .41, roll: 0, scores: {} }
  function play(seconds, changes = {}) {
    for (let i = 0; i < Math.round(seconds * 30); i++) {
      time += 1 / 30
      booth.update(changes ? { ...frame, sampleTime: time, ...changes } : null, time)
    }
  }
  return { booth, photos, lines, play, finished: () => finished }
}

test('preview takes no photos, leaning and straightening starts a hands-free session', () => {
  const { booth, photos, play } = session()
  play(4)
  play(.5, { roll: .24 })
  assert.equal(booth.active, false)
  play(.2)
  assert.equal(booth.active, true)
  assert.equal(photos.length, 0)
})

test('wink and tilt can both trigger the shutter, and each gesture counts once', () => {
  const { booth, photos, play, finished } = session()
  booth.start()
  const wink = { scores: { eyeBlinkLeft: .87, eyeBlinkRight: .08 } }
  play(1)
  play(3.5, wink)
  assert.deepEqual(photos, ['回眨'])
  play(.5, { roll: -.24 })
  play(2.2)
  play(.3, wink)
  assert.deepEqual(photos, ['回眨', '歪头', '回眨'])
  play(2, null)
  assert.equal(finished(), 1)
})

test('a smile can interrupt the first pose and holding it does not retrigger', () => {
  const { booth, photos, play } = session()
  booth.start()
  const smile = { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } }
  play(.7, smile)
  play(3.5, smile)
  assert.deepEqual(photos, ['刚笑出来'])
  play(.6)
  play(.6, smile)
  assert.deepEqual(photos, ['刚笑出来', '刚笑出来'])
})

test('lost tracking, closed eyes and repeated video frames cannot trigger a portrait', () => {
  const { booth, photos, play } = session()
  booth.start()
  play(1.7)
  play(3, null)
  play(1.1)
  play(2, { x: .13 })
  play(4, { scores: { eyeBlinkLeft: .87, eyeBlinkRight: .88 } })
  play(5, { sampleTime: 1 })
  assert.deepEqual(photos, [])
})

test('the booth tries one more invitation and waits without taking a timed portrait', () => {
  const { booth, photos, lines, play, finished } = session()
  booth.start()
  play(25)
  assert.ok(lines.includes('刚刚没看见？再来。'))
  assert.equal(lines.at(-1), '')
  assert.deepEqual(photos, [])
  assert.equal(finished(), 0)
  play(.5, { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } })
  assert.deepEqual(photos, ['刚笑出来'])
})
