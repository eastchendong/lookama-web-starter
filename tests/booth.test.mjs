import assert from 'node:assert/strict'
import test from 'node:test'
import { PhotoBooth } from '../src/booth.js'

function session() {
  const photos = []
  const lines = []
  const moods = []
  let time = 0
  let finished = 0
  const booth = new PhotoBooth({
    say(line, mood) {
      lines.push(line)
      if (line) moods.push(mood)
    },
    finish() { finished++ },
    capture(label) { photos.push(label); return true }
  })
  const frame = { x: .5, y: .45, width: .27, height: .41, roll: 0, scores: {} }
  function play(seconds, changes = {}, handPose) {
    for (let i = 0; i < Math.round(seconds * 30); i++) {
      time += 1 / 30
      const handSample = handPose === undefined ? undefined : { pose: handPose, sampleTime: time }
      booth.update(changes ? { ...frame, sampleTime: time, handSample, ...changes } : null, time, handSample !== undefined)
      assert.ok(Number.isFinite(booth.pose(time, false).tilt))
    }
  }
  return { booth, photos, lines, moods, play, start: () => booth.start(time), now: () => time, finished: () => finished }
}

const wink = { scores: { eyeBlinkLeft: .87, eyeBlinkRight: .08 } }
const smile = { scores: { mouthSmileLeft: .83, mouthSmileRight: .73 } }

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
  const { photos, moods, play, start, finished } = session()
  start()
  play(25)
  assert.ok(new Set(moods).size >= 3)
  for (let i = 2; i < moods.length; i++) {
    assert.notEqual(moods[i], moods[i - 1])
    assert.notEqual(moods[i], moods[i - 2])
  }
  assert.deepEqual(photos, [])
  assert.equal(finished(), 0)
  play(.5, smile)
  assert.deepEqual(photos, ['刚笑出来'])
})

test('more than three shots fit in a minute, then time expires even without live video', () => {
  const { booth, photos, lines, play, start, now, finished } = session()
  start()
  for (let shot = 0; shot < 5; shot++) {
    play(1.9)
    play(.6, smile)
  }
  assert.equal(photos.length, 5)
  assert.ok(lines.includes('刚才明明快憋住了。'))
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

test('the same opening branches into another wink, playful teasing, or mirrored tilt', () => {
  const winking = session()
  winking.start()
  winking.play(1)
  const firstSide = winking.booth.lastWinkSide
  winking.play(.25, wink)
  winking.play(1.7)
  assert.equal(winking.lines.at(-1), '接着，这只。')
  assert.equal(winking.booth.lastWinkSide, 1 - firstSide)
  winking.play(.25, wink)
  winking.play(1.7)
  assert.equal(winking.lines.at(-1), '再换一边。')
  assert.equal(winking.booth.lastWinkSide, firstSide)

  const laughing = session()
  laughing.start()
  laughing.play(1)
  laughing.play(.45, smile)
  laughing.play(1.7)
  assert.equal(laughing.lines.at(-1), '我看别处。你再笑一次，我假装不知道。')
  laughing.play(.45, smile)
  laughing.play(1.7)
  assert.equal(laughing.lines.at(-1), '换我憋着。你盯住我。')

  const tilting = session()
  tilting.start()
  tilting.play(1)
  tilting.play(.4, { roll: .24 })
  tilting.play(1.7)
  assert.equal(tilting.lines.at(-1), '这回我跟你。')
  assert.ok(tilting.booth.angle > 0)
})

test('a new hand pose triggers a shot and leads to a different hand invitation', () => {
  const { photos, lines, play, start } = session()
  start()
  play(1, {}, null)
  play(2, {}, 'peace')
  assert.deepEqual(photos, ['脸旁比耶'])
  assert.ok(lines.includes('换个样子。一只手托腮，假装在等人。'))
  play(.4, { roll: .25 }, null)
  assert.deepEqual(photos, ['脸旁比耶'])
  play(2, {}, 'cheek')
  assert.ok(lines.includes('再借我另一只手。两手捧脸，开朵花？'))
  play(2, {}, 'flower')
  assert.deepEqual(photos, ['脸旁比耶', '单手托腮', '双手捧脸'])
  assert.ok(lines.includes('花开了会眨眼吗？我先来。'))
})

test('hand invitations appear early even when nobody responds', () => {
  const { booth, photos, play, start } = session()
  start()
  play(4, {}, null)
  assert.ok(['peace', 'cheek', 'flower'].includes(booth.invitation.handPose))
  assert.deepEqual(photos, [])
})

test('the early hand invitation survives alternating face responses', () => {
  const { booth, lines, play, start, photos } = session()
  start()
  play(.9, {}, null)
  play(.25, wink, null)
  play(1.5, {}, null)
  play(.45, smile, null)
  play(1.8, {}, null)
  assert.deepEqual(photos, ['回眨', '刚笑出来'])
  assert.ok(booth.invitation.handPose)
  assert.equal(lines.at(-1), booth.invitation.line)
})

test('a peace sign in preview can start the minute without taking a photo', () => {
  const { booth, photos, lines, play } = session()
  play(15)
  assert.equal(lines.at(-1), '')
  play(.5, {}, null)
  assert.match(lines.at(-1), /比个耶/)
  play(2, {}, 'peace')
  assert.equal(booth.active, true)
  assert.deepEqual(photos, [])
})

test('quiet prompts mix both gesture families without a third in a row', () => {
  const { booth, play, start } = session()
  start()
  const lanes = []
  let last
  for (let i = 0; i < 116; i++) {
    play(.5, {}, null)
    if (!booth.prompt || booth.invitation === last) continue
    last = booth.invitation
    lanes.push(last.handPose ? 'hand' : 'face')
  }
  assert.ok(lanes.length >= 8)
  assert.ok(lanes.includes('hand') && lanes.includes('face'))
  for (let i = 2; i < lanes.length; i++) {
    assert.ok(new Set(lanes.slice(i - 2, i + 1)).size > 1)
  }
})

test('repeated facial play can turn into a hand invitation without an idle interval', () => {
  const { booth, lines, play, start } = session()
  start()
  play(1, {}, null)
  play(.25, wink, null)
  play(1.7, {}, null)
  const lastSide = booth.lastWinkSide
  play(.25, wink, null)
  play(1.7, {}, null)
  assert.equal(booth.lastWinkSide, 1 - lastSide)
  assert.equal(lines.at(-1), '我再换一只。你在脸旁比个耶？')
})
