import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyHandPose, HandPoseHold } from '../src/hands.js'

const face = { x: .5, y: .45, width: .25, height: .4 }

function hand(side, yOffset = 0) {
  const points = Array.from({ length: 21 }, () => ({ x: .5 + side * .1, y: .58 + yOffset }))
  points[0].y = .70 + yOffset
  for (const tip of [8, 12, 16]) points[tip].y = .48 + yOffset
  return points
}

test('face-relative position distinguishes face framing from hands elsewhere', () => {
  const left = hand(-1)
  const right = hand(1)
  const victory = [{ categoryName: 'Victory', score: .9 }]
  assert.equal(classifyHandPose({ landmarks: [left], gestures: [victory] }, face), 'peace')
  assert.equal(classifyHandPose({ landmarks: [left], gestures: [[]] }, face), 'cheek')
  assert.equal(classifyHandPose({ landmarks: [right, left], gestures: [[], []] }, face), 'flower')
  assert.equal(classifyHandPose({ landmarks: [left, left], gestures: [[], []] }, face), 'cheek')
  assert.equal(classifyHandPose({ landmarks: [hand(-1, .32)], gestures: [[]] }, face), null)
  assert.equal(classifyHandPose({ landmarks: [hand(-1, .32)], gestures: [victory] }, face), null)
})

test('only fresh stable poses trigger, once per hold', () => {
  const tracker = new HandPoseHold()
  const put = (sampleTime, pose = 'peace') => tracker.update({ pose, sampleTime })
  put(0.1)
  put(0.2)
  put(0.2)
  assert.equal(tracker.take(0.4), null)
  put(0.35)
  assert.equal(tracker.take(0.36), 'peace')
  assert.equal(tracker.take(0.37), null)
  put(0.48, null)
  put(0.69, null)
  put(0.8)
  put(1.03)
  assert.equal(tracker.take(1.4), null)
  put(1.2)
  assert.equal(tracker.take(1.22), 'peace')
})

test('the gesture model can add thumbs up, raised palm, and pointing beside the face', () => {
  const near = hand(-1, -.17)
  const far = hand(-1, -.5)
  const alternatives = [
    ['Thumb_Up', 'thumbsUp'], ['Open_Palm', 'palm'], ['Pointing_Up', 'point']
  ]
  for (const [categoryName, pose] of alternatives) {
    const gestures = [[{ categoryName, score: .85 }]]
    assert.equal(classifyHandPose({ landmarks: [near], gestures }, face), pose)
    assert.equal(classifyHandPose({ landmarks: [far], gestures }, face), null)
  }
})

test('a hand heart needs both index tips and both thumbs lined up beneath the face', () => {
  const left = hand(-1)
  const right = hand(1)
  left[4] = { x: .49, y: .71 }
  right[4] = { x: .51, y: .72 }
  left[8] = { x: .49, y: .57 }
  right[8] = { x: .51, y: .57 }
  const result = { landmarks: [left, right], gestures: [[], []] }
  assert.equal(classifyHandPose(result, face), 'heart')
  right[8].x = .7
  assert.notEqual(classifyHandPose(result, face), 'heart')
})
