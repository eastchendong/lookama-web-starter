import assert from 'node:assert/strict'
import test from 'node:test'
import { PhotoBooth } from '../src/booth.js'
import { invitations } from '../src/invitations.js'

function session() {
  const photos = []
  const lines = []
  const actions = []
  let time = 0
  let finished = 0
  const booth = new PhotoBooth({
    say(line, mood) {
      lines.push(line)
      if (line && mood !== 'idle' && mood !== 'caught') actions.push(booth.invitation?.action)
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
  return { booth, photos, lines, actions, play, start: () => booth.start(time), now: () => time, finished: () => finished }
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
  assert.equal(booth.secondsLeft(4.7), 30)
  assert.equal(photos.length, 0)
})

test('the selected duration applies to the next round, including hands-free starts', () => {
  const { booth, play, start, now, finished } = session()
  booth.setDuration(47)
  play(1, {}, null)
  play(.5, {}, 'peace')
  assert.equal(booth.secondsLeft(now()), 47)
  booth.setDuration(90)
  assert.equal(booth.secondsLeft(now()), 47)
  play(47.5, null)
  assert.equal(finished(), 1)

  booth.reset()
  start()
  assert.equal(booth.secondsLeft(now()), 60)
  booth.setDuration(0)
  booth.reset()
  start()
  assert.equal(booth.secondsLeft(now()), 30)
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

test('the booth rotates invitations throughout the session without taking a timed portrait', () => {
  const { photos, actions, play, start, finished } = session()
  start()
  play(25)
  assert.ok(new Set(actions).size >= 3)
  for (let i = 2; i < actions.length; i++) {
    assert.notEqual(actions[i], actions[i - 1])
    assert.notEqual(actions[i], actions[i - 2])
  }
  assert.deepEqual(photos, [])
  assert.equal(finished(), 0)
  play(.5, smile)
  assert.deepEqual(photos, ['刚笑出来'])
})

test('more than three shots fit in 30 seconds, then time expires even without live video', () => {
  const { booth, photos, lines, play, start, now, finished } = session()
  start()
  for (let shot = 0; shot < 5; shot++) {
    play(1.9)
    play(.6, smile)
  }
  assert.equal(photos.length, 5)
  assert.ok(lines.includes('刚才明明快憋住了。'))
  assert.equal(booth.secondsLeft(now()), 18)
  play(17, null)
  assert.equal(booth.active, true)
  play(1, null)
  assert.equal(booth.active, false)
  assert.equal(finished(), 1)
  assert.equal(booth.secondsLeft(now()), 0)
  play(1, smile)
  assert.equal(photos.length, 5)
  assert.equal(finished(), 1)
})

test('a wink is returned immediately, then a fresh pose is offered', () => {
  const { booth, lines, play, start } = session()
  start()
  play(1)
  const firstSide = booth.lastWinkSide
  play(.25, wink)
  play(1.7)
  assert.equal(booth.lastWinkSide, 1 - firstSide)
  assert.equal(booth.invitation.action, 'browsUp')
  assert.match(lines.at(-1), /眉毛/)
})

test('new expressions are captured with distinct labels', () => {
  const { photos, play, start } = session()
  start()
  for (const scores of [
    { browInnerUp: .73 }, { jawOpen: .72, eyeWideLeft: .55, eyeWideRight: .57 },
    { mouthPucker: .8 }, { browDownLeft: .77, browDownRight: .74 }
  ]) {
    play(1.7)
    play(.6, { scores })
  }
  assert.deepEqual(photos, ['挑眉', '张嘴惊讶', '嘟嘴', '皱眉'])
})

test('a new hand pose triggers a shot and leads to a different hand invitation', () => {
  const { booth, photos, lines, play, start } = session()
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
  assert.ok(lines.includes('好，这张有了。'))
  assert.ok(!booth.invitation.handPose)
})

test('hand invitations appear early even when nobody responds', () => {
  const { booth, photos, play, start } = session()
  start()
  play(4, {}, null)
  assert.equal(booth.invitation.handPose, true)
  assert.deepEqual(photos, [])
})

test('the early hand invitation survives alternating face responses', () => {
  const { booth, lines, play, start, photos } = session()
  start()
  play(.9, {}, null)
  play(.25, wink, null)
  play(3.1, {}, null)
  play(.45, smile, null)
  play(1.8, {}, null)
  assert.deepEqual(photos, ['回眨', '刚笑出来'])
  assert.ok(booth.invitation.handPose)
  assert.equal(lines.at(-1), booth.invitation.line)
})

test('a peace sign in preview can start the session without taking a photo', () => {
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
  for (let i = 0; i < 58; i++) {
    play(.5, {}, null)
    if (!booth.prompt || booth.invitation === last) continue
    last = booth.invitation
    lanes.push(last.handPose ? 'hand' : 'face')
  }
  assert.ok(lanes.length >= 4)
  assert.ok(lanes.includes('hand') && lanes.includes('face'))
  for (let i = 2; i < lanes.length; i++) {
    assert.ok(new Set(lanes.slice(i - 2, i + 1)).size > 1)
  }
})

test('the same completed action is offered only once more and only after fresh ones', () => {
  const { booth, photos, play, start } = session()
  start()
  play(1, {}, null)
  play(.7, {}, 'peace')
  assert.deepEqual(photos, ['脸旁比耶'])

  const peaceAgain = { ...invitations.find(({ action }) => action === 'peace'), line: '再试一次剪刀手。' }
  assert.notEqual(booth.pickInvitation(true, true, peaceAgain).action, 'peace')

  for (const invitation of invitations) {
    booth.completed.add(invitation.action)
    if (invitation.action !== 'peace') booth.reoffered.add(invitation.action)
  }
  const lastOffer = booth.pickInvitation(true, false, peaceAgain)
  // Scheduling a prompt does not spend a repeat. Actually showing the prompt does.
  assert.equal(booth.pickInvitation(true).action, 'peace')
  booth.setInvitation(lastOffer)
  play(1.7, {}, null)
  assert.equal(booth.offers.get('peace'), 1)
  play(.5, null)
  play(8, {}, null)
  assert.equal(booth.offers.get('peace'), 1)
  assert.equal(booth.pickInvitation(true), null)

  booth.reset()
  start()
  assert.equal(booth.completed.size, 0)
  assert.equal(booth.reoffered.size, 0)
})

test('every action shares a single repeat budget across prompt variants', () => {
  for (const invitation of invitations) {
    const { booth, play, start } = session()
    start()
    booth.completed = new Set(invitations.map(({ action }) => action))
    booth.reoffered = new Set(invitations.map(({ action }) => action).filter(action => action !== invitation.action))
    booth.setInvitation({ ...invitation, line: '再来一次。' })
    play(.5, {}, null)
    assert.ok(booth.reoffered.has(invitation.action), invitation.action)
    assert.equal(booth.pickInvitation(true, false, invitation), null, invitation.action)
  }
})

test('a missed flower prompt stays behind fresh prompts and can be shown at most twice', () => {
  const { booth, photos, play, start } = session()
  const flower = invitations.find(({ action }) => action === 'flower')
  start()
  booth.setInvitation(flower)
  play(1, {}, null)
  assert.equal(booth.offers.get('flower'), 1)

  play(.1, null)
  play(.4, {}, null)
  assert.equal(booth.invitation, flower)
  assert.equal(booth.offers.get('flower'), 1)

  play(.4, null)
  play(.4, {}, null)
  assert.notEqual(booth.invitation.action, 'flower')
  assert.notEqual(booth.pickInvitation(true, true, flower).action, 'flower')
  for (const action of ['wink', 'tilt']) {
    booth.setInvitation(invitations.find(invitation => invitation.action === action))
    play(.1, {}, null)
  }
  for (const { action } of invitations) {
    if (action !== 'flower') booth.offers.set(action, 1)
  }
  booth.setInvitation(booth.pickInvitation(true, true, flower))
  play(.4, {}, null)
  assert.equal(booth.offers.get('flower'), 2)
  assert.notEqual(booth.pickInvitation(true, true, flower).action, 'flower')
  booth.setInvitation(flower)
  play(.4, {}, null)
  assert.equal(booth.offers.get('flower'), 2)
  assert.deepEqual(photos, [])
})

test('hands demonstrate the active prompt and echo the user’s hand pose', () => {
  const { booth, play, start, now } = session()
  play(1, {}, null)
  assert.equal(booth.pose(now(), false).handPose, 'peace')
  start()
  booth.setInvitation(invitations.find(invitation => invitation.action === 'heart'))
  play(.5, {}, null)
  assert.equal(booth.pose(now(), false).handPose, 'heart')
  play(.5, {}, 'point')
  assert.equal(booth.pose(now(), false).handPose, 'point')
  play(30, null)
  assert.equal(booth.pose(now(), false).handPose, null)
})
