import { ExpressionGestures } from './expressions.js'
import { clamp, mix, pt } from './math.js'

const setSize = 3
const rounds = [
  { mood: 'wink', first: '欸，看我。你也眨一个？', second: '刚刚没看见？再来。' },
  { mood: 'tilt', first: '我歪这边。你歪哪边？', second: '换边？这回我跟你。' },
  { mood: 'wink', first: '谁先笑谁输。', second: '等等，刚才那下眨眼不算。' }
]
const reactions = {
  smile: { label: '刚笑出来', line: '还是笑了嘛。刚好拍到。' },
  wink: { label: '回眨', line: '你还真眨回来了。拍到了。' },
  tilt: { label: '歪头', line: '欸，刚好拍到你歪头了。' }
}

function inFrame(face) {
  return face && face.height >= 0.15 && face.height <= 0.87 &&
    face.x > 0.14 && face.x < 0.86 && face.y > 0.15 && face.y < 0.84 &&
    face.y - face.height / 2 > 0
}

export class PhotoBooth {
  features = new ExpressionGestures()
  lastFrame = null
  angle = 0
  lid = 1
  tint = 0
  blinkAt = -10
  nextBlink = 3
  winkSide = null

  constructor({ say, capture, finish }) {
    Object.assign(this, { say, capture, finish })
    this.reset()
  }

  reset() {
    this.active = false
    this.count = 0
    this.face = null
    this.mood = 'idle'
    this.coolUntil = -1
    this.lastSample = null
    this.invalidFor = 0
    this.clearPresence()
  }

  clearPresence() {
    this.features.clear()
    this.neutral = null
    this.presence = 0
    this.armed = false
    this.tiltHold = 0
    this.winkHold = 0
    this.elapsed = 0
    this.prompt = null
  }

  start() {
    this.count = 0
    this.coolUntil = -1
    this.active = true
    this.elapsed = 0
    this.prompt = null
    this.mood = 'idle'
    this.say('', this.mood)
  }

  playPrompt(now) {
    const round = rounds[this.count]
    const encore = this.elapsed >= 6.5
    const prompt = this.elapsed >= 10.5 ? '' : encore ? round.second : round.first
    if (prompt === this.prompt) return
    this.prompt = prompt
    this.mood = prompt ? round.mood : 'idle'
    this.say(prompt, this.mood)
    if (this.mood === 'wink') {
      this.winkSide = encore ? 1 : 0
      this.blinkAt = now + 0.13
      this.nextBlink = now + 3.8
    } else if (this.mood === 'tilt') this.tiltDirection = encore ? 1 : -1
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
    const sample = face?.sampleTime
    const delta = sample == null || this.lastSample == null ? 0 : sample - this.lastSample
    if (delta < 0 || delta > 0.35) this.clearPresence()
    this.lastSample = sample ?? null
    const dt = clamp(delta, 0, 0.2)
    if (!inFrame(face)) {
      this.invalidFor += dt
      if (!face || this.invalidFor >= 0.25) {
        this.clearPresence()
        if (now >= this.coolUntil) {
          this.mood = 'idle'
          this.say('', this.mood)
        }
      }
      return
    }

    this.invalidFor = 0
    this.presence += dt
    this.neutral ??= face.roll
    const tilt = Math.abs(face.roll - this.neutral)
    const left = face.scores.eyeBlinkLeft ?? 0
    const right = face.scores.eyeBlinkRight ?? 0
    const eyesOpen = Math.max(left, right) < 0.43
    const oneClosed = Math.max(left, right) > 0.60 && Math.min(left, right) < 0.25
    const wasHoldingTilt = this.tiltHold >= 0.25
    const wasWinking = this.winkHold >= 0.10
    this.tiltHold = tilt > 0.18 ? this.tiltHold + dt : 0
    this.winkHold = oneClosed ? this.winkHold + dt : 0
    const cue = this.features.update(face)

    if (!this.active) {
      this.mood = 'idle'
      if (this.presence < 0.65) return
      if (this.tiltHold >= 0.25) this.armed = true
      if (this.armed && tilt < 0.09) this.start()
      else this.say(this.armed ? '摆正就开拍。' : this.presence < 6 ? '玩一轮？歪个头再回来，我会抓拍。' : '', this.mood)
      return
    }

    if (now < this.coolUntil) return
    this.elapsed += dt
    this.playPrompt(now)
    if (this.elapsed < 0.28) return

    let reaction
    if (cue === 'smile' && eyesOpen) reaction = reactions.smile
    else if (!wasWinking && this.winkHold >= 0.10) reaction = reactions.wink
    else if (!wasHoldingTilt && this.tiltHold >= 0.25 && eyesOpen) reaction = reactions.tilt
    if (!reaction || !this.capture(reaction.label)) return

    this.count += 1
    this.mood = 'caught'
    this.say(reaction.line, this.mood)
    this.coolUntil = now + 1.4
    this.elapsed = 0
    this.prompt = null
  }

  pose(now, reducedMotion) {
    const dt = clamp(now - (this.lastFrame ?? now), 0, 0.12)
    this.lastFrame = now
    const weight = 1 - Math.exp(-dt / 0.24)
    const face = this.face
    const target = face ? pt((0.5 - face.x) * 3, (face.y - 0.5) * 2.8) : pt(0.12, 0.02)
    const tilt = this.mood === 'tilt' ? 0.23 * this.tiltDirection : clamp(face?.roll ?? 0, -0.5, 0.5) * 0.19
    this.angle = mix(this.angle, tilt, weight)
    this.lid = mix(this.lid, this.mood === 'caught' ? 0.65 : 0.98, weight)
    this.tint = mix(this.tint, this.mood === 'caught' ? 0.51 : 0, weight)
    if (now >= this.nextBlink) {
      this.winkSide = null
      this.blinkAt = now
      this.nextBlink = now + 3.4 + Math.random() * 2
    }
    const phase = clamp((now - this.blinkAt) / (this.winkSide === null ? 0.29 : 0.57))
    const closure = reducedMotion && this.winkSide === null ? 0 : Math.sin(Math.PI * phase) ** 2
    const lids = [0, 1].map(side =>
      this.lid * (1 - (this.winkSide === null || side === this.winkSide ? closure * 0.97 : 0)))
    return { target, lids, tilt: reducedMotion ? this.angle * 0.45 : this.angle, pupil: 0.42, blush: this.tint }
  }
}
