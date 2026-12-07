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
      assert.ok(Number.isFinite(booth.pose(time, false).tilt))
    }
  }
  return { booth, photos, lines, play, start: () => booth.start(time), now: () => time, finished: () => finished }
}

test('preview takes no photos, leaning and straightening starts a hands-free session', () => {
  const { booth, photos, play } = session()
  play(4)
  play(.5, { roll: .24 })
  assert.equal(booth.active, false)
  play(.2)
  assert.equal(booth.active, true)
  assert.equal(booth.secondsLeft(4.7), 60)
  assert.equal(photos.length, 0)
})

test('wink and tilt can both trigger the shutter, and each gesture counts once', () => {
  const { booth, photos, play, start, finished } = session()
  start()
  const wink = { scores: { eyeBlinkLeft: .87, eyeBlinkRight: .08 } }
  play(1)
  play(3.5, wink)
  assert.deepEqual(photos, ['回眨'])
  play(.5, { roll: -.24 })
  play(2.2)
  play(.3, wink)
  assert.deepEqual(photos, ['回眨', '歪头', '回眨'])
  play(2, null)
  assert.equal(finished(), 0)
  assert.equal(booth.active, true)
})

test('a smile can interrupt the first pose and holding it does not retrigger', () => {
  const { photos, play, start } = session()
  start()
  const smile = { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } }
  play(.7, smile)
  play(3.5, smile)
  assert.deepEqual(photos, ['刚笑出来'])
  play(.6)
  play(.6, smile)
  assert.deepEqual(photos, ['刚笑出来', '刚笑出来'])
})

test('lost tracking, closed eyes and repeated video frames cannot trigger a portrait', () => {
  const { photos, play, start } = session()
  start()
  play(1.7)
  play(3, null)
  play(1.1)
  play(2, { x: .13 })
  play(4, { scores: { eyeBlinkLeft: .87, eyeBlinkRight: .88 } })
  play(5, { sampleTime: 1 })
  assert.deepEqual(photos, [])
})

test('the booth rotates invitations throughout the minute without taking a timed portrait', () => {
  const { photos, lines, play, start, finished } = session()
  start()
  play(25)
  assert.ok(lines.includes('我看旁边。你笑了我可不知道。'))
  assert.ok(lines.includes('换这只眼。刚才那只累了。'))
  assert.deepEqual(photos, [])
  assert.equal(finished(), 0)
  play(.5, { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } })
  assert.deepEqual(photos, ['刚笑出来'])
})

test('more than three shots fit in a minute, then time expires even without live video', () => {
  const { booth, photos, lines, play, start, now, finished } = session()
  const smile = { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } }
  start()
  for (let shot = 0; shot < 5; shot++) {
    play(1.9)
    play(.6, smile)
  }
  assert.equal(photos.length, 5)
  assert.ok(lines.includes('欸，你差一点就憋住了。'))
  assert.equal(booth.secondsLeft(now()), 48)
  play(47, null)
  assert.equal(booth.active, true)
  play(1, null)
  assert.equal(booth.active, false)
  assert.equal(finished(), 1)
  assert.equal(booth.secondsLeft(now()), 0)
  play(1, smile)
  assert.equal(photos.length, 5)
  assert.equal(finished(), 1)
})
