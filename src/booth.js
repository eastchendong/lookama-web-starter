import { ExpressionGestures } from './expressions.js'
import { clamp, mix, pt } from './math.js'

export const setSize = 3
const directions = [
  '先看着我，肩膀松下来。第一张这样就好。',
  '耳朵往一边肩膀靠一点。像我这样。',
  '来比谁先笑。我保证两只眼睛都不眨。'
]

function framing(face) {
  if (!face) return '站到镜头前，让我看看你。'
  if (face.height > 0.8 || face.width > 0.67) return '退一小步，给肩膀留点位置。'
  if (face.height < 0.19) return '往镜头走近一点。'
  if (face.x < 0.23 || face.x > 0.77 || face.y < 0.22 || face.y > 0.74 ||
      face.y - face.height / 2 < 0.015) return '往画面中间挪一点，让整张脸入镜。'
  return null
}

export class PhotoBooth {
  features = new ExpressionGestures()
  active = false
  count = 0
  face = null
  mood = 'idle'
  lastFrame = null
  angle = 0
  lid = 1
  tint = 0
  blinkAt = -10
  nextBlink = 3
  wink = false

  constructor({ say, capture, finish, feature }) {
    Object.assign(this, { say, capture, finish, feature })
    this.reset()
  }

  reset() {
    this.active = false
    this.count = 0
    this.face = null
    this.mood = 'idle'
    this.coolUntil = -1
    this.lastSample = null
    this.resetTracking()
  }

  resetTracking() {
    this.features.clear()
    this.elapsed = 0
    this.poseHold = 0
    this.still = 0
    this.anchor = null
    this.neutral = null
    this.armHold = 0
    this.armed = false
    this.demonstrated = false
    this.invalidFor = 0
  }

  start() {
    this.resetTracking()
    this.count = 0
    this.coolUntil = -1
    this.active = true
    this.mood = 'guide'
    this.say(directions[0], this.mood)
  }

  update(face, now) {
    this.face = face
    if (this.active && this.count === setSize) {
      if (now >= this.coolUntil) {
        this.active = false
        this.finish()
      }
      return
    }
    if (face && face.sampleTime === this.lastSample) return
    const t = face?.sampleTime
    const delta = t == null || this.lastSample == null ? 0 : t - this.lastSample
    if (delta < 0 || delta > 0.35) this.resetTracking()
    this.lastSample = t ?? null
    const dt = clamp(delta, 0, 0.2)
    const hint = framing(face)
    if (hint) {
      this.invalidFor += dt
      if (!face || this.invalidFor >= 0.25) {
        this.resetTracking()
        this.mood = 'frame'
        this.say(hint, this.mood)
      }
      return
    }
    this.invalidFor = 0
    this.neutral ??= face.roll
    const tilt = Math.abs(face.roll - this.neutral)
    const cue = this.features.update(face)
    if (cue) this.feature(cue)

    if (!this.active) {
      this.mood = 'idle'
      this.armHold = tilt > 0.19 ? this.armHold + dt : 0
      if (this.armHold >= 0.25) this.armed = true
      this.say(this.armed ? '好，头摆正就开拍。' : '想拍三张？头往旁边歪一下，再摆正。', this.mood)
      if (this.armed && tilt < 0.09) this.start()
      return
    }

    if (now < this.coolUntil) return
    this.elapsed += dt
    const moved = !this.anchor || Math.hypot(face.x - this.anchor.x, face.y - this.anchor.y) > 0.032 ||
      Math.abs(face.roll - this.anchor.roll) > 0.085 || Math.abs(face.width - this.anchor.width) > 0.035
    if (moved) {
      this.anchor = face
      this.still = 0
    } else this.still += dt

    const left = face.scores.eyeBlinkLeft ?? 0
    const right = face.scores.eyeBlinkRight ?? 0
    const open = Math.max(left, right) < 0.43
    const wink = Math.max(left, right) > 0.6 && Math.min(left, right) < 0.25
    const posing = this.count === 1 ? tilt > 0.15 && open : this.count === 2 && wink
    this.poseHold = posing ? this.poseHold + dt : 0
    const fallback = this.elapsed >= 6
    this.mood = fallback ? 'guide' : ['guide', 'tilt', 'wink'][this.count]
    this.say(fallback ? '也可以看着镜头，停一拍，我来拍。' : directions[this.count], this.mood)
    if (this.mood === 'wink' && !this.demonstrated && this.elapsed > 0.85) {
      this.blinkAt = now
      this.nextBlink = now + 3.8
      this.wink = true
      this.demonstrated = true
    }

    let shot = null
    if (cue === 'smile' && open) shot = '笑起来的瞬间'
    else if (this.count === 1 && this.poseHold >= 0.30) shot = '歪头'
    else if (this.count === 2 && this.poseHold >= 0.10) shot = '眨一只眼'
    else if (open && this.still >= 1 && (this.count === 0 && this.elapsed >= 2 || this.elapsed >= 8)) shot = '看向镜头'
    if (!shot || !this.capture(shot)) return
    this.count += 1
    this.mood = 'caught'
    this.say(shot === '笑起来的瞬间' ? '刚才笑的那一下，拍到了。' : '拍到了。', this.mood)
    this.coolUntil = now + 1.3
    this.elapsed = this.poseHold = this.still = 0
    this.anchor = null
    this.demonstrated = false
  }

  pose(now, reducedMotion) {
    const dt = clamp(now - (this.lastFrame ?? now), 0, 0.12)
    this.lastFrame = now
    const weight = 1 - Math.exp(-dt / 0.24)
    const face = this.face
    const target = face ? pt((0.5 - face.x) * 3, (face.y - 0.5) * 2.8) : pt(0.12, 0.02)
    this.angle = mix(this.angle, this.mood === 'tilt' ? -0.20 : clamp(face?.roll ?? 0, -0.5, 0.5) * 0.19, weight)
    this.lid = mix(this.lid, this.mood === 'caught' ? 0.64 : 0.99, weight)
    this.tint = mix(this.tint, this.mood === 'caught' ? 0.43 : 0, weight)
    if (now >= this.nextBlink) {
      this.wink = false
      this.blinkAt = now
      this.nextBlink = now + 3.4 + Math.random() * 2
    }
    const phase = clamp((now - this.blinkAt) / (this.wink ? 0.57 : 0.29))
    const closure = reducedMotion && !this.wink ? 0 : Math.sin(Math.PI * phase) ** 2
    return {
      target, lids: [this.lid * (1 - closure * 0.97), this.wink ? this.lid : this.lid * (1 - closure * 0.97)],
      tilt: reducedMotion ? this.angle * 0.45 : this.angle, pupil: 0.42, blush: this.tint
    }
  }
}
