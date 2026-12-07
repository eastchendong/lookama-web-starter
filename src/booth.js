import { ExpressionGestures } from './expressions.js'
import { clamp, mix, pt } from './math.js'

const sessionSeconds = 60
const invitations = [
  { mood: 'wink', line: '欸，看我。你也眨一个？', side: 0 },
  { mood: 'tilt', line: '我歪这边。你歪哪边？', direction: -1 },
  { mood: 'peek', line: '我看旁边。你笑了我可不知道。', direction: 1 },
  { mood: 'wink', line: '换这只眼。刚才那只累了。', side: 1 },
  { mood: 'tilt', line: '来，这次看谁先歪。', direction: 1 },
  { mood: 'stare', line: '三、二……算了，早就想笑了。' }
]
const reactions = {
  smile: { label: '刚笑出来', lines: ['刚笑的那一下，我拍到了。', '欸，你差一点就憋住了。', '我就当你是在笑我的笑话。'] },
  wink: { label: '回眨', lines: ['你还真眨回来了。拍到了。', '这下接得真快。', '好，有暗号了。'] },
  tilt: { label: '歪头', lines: ['欸，刚好拍到你歪头了。', '这一歪倒是挺上镜。', '你这下比我歪得还自然。'] }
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
    this.endsAt = 0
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

  start(now) {
    this.endsAt = now + sessionSeconds
    this.coolUntil = -1
    this.active = true
    this.invitation = 0
    this.replies = { smile: 0, wink: 0, tilt: 0 }
    this.elapsed = 0
    this.prompt = null
    this.mood = 'idle'
    this.say('', this.mood)
  }

  secondsLeft(now) {
    return this.active ? Math.max(0, Math.ceil(this.endsAt - now)) : 0
  }

  advanceInvitation() {
    this.invitation = (this.invitation + 1) % invitations.length
    this.elapsed = 0
    this.prompt = null
  }

  playPrompt(now) {
    const invitation = invitations[this.invitation]
    const prompt = this.elapsed < 3.5 ? invitation.line : ''
    if (prompt === this.prompt) return
    this.prompt = prompt
    this.mood = invitation.mood
    this.direction = invitation.direction ?? 0
    this.say(prompt, this.mood)
    if (!prompt) return
    if (this.mood === 'wink') {
      this.winkSide = invitation.side
      this.blinkAt = now + 0.13
      this.nextBlink = now + 3.8
    }
  }

  update(face, now) {
    this.face = face
    if (this.active && now >= this.endsAt) {
      this.active = false
      this.finish()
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
      if (this.armed && tilt < 0.09) this.start(now)
      else this.say(this.armed ? '摆正就开拍。' : this.presence < 6 ? '玩一分钟？歪个头再回来，我会抓拍。' : '', this.mood)
      return
    }

    if (now < this.coolUntil) return
    this.elapsed += dt
    this.playPrompt(now)
    if (this.elapsed < 0.28) return

    let gesture
    if (cue === 'smile' && eyesOpen) gesture = 'smile'
    else if (!wasWinking && this.winkHold >= 0.10) gesture = 'wink'
    else if (!wasHoldingTilt && this.tiltHold >= 0.25 && eyesOpen) gesture = 'tilt'
    if (!gesture) {
      if (this.elapsed >= 6.5) this.advanceInvitation()
      return
    }

    const { label, lines } = reactions[gesture]
    if (!this.capture(label)) return

    this.mood = 'caught'
    this.say(lines[this.replies[gesture] % lines.length], this.mood)
    this.replies[gesture] += 1
    this.coolUntil = now + 1.4
    this.advanceInvitation()
  }

  pose(now, reducedMotion) {
    const dt = clamp(now - (this.lastFrame ?? now), 0, 0.12)
    this.lastFrame = now
    const weight = 1 - Math.exp(-dt / 0.24)
    const face = this.face
    const glancing = this.mood === 'peek' && !reducedMotion && this.elapsed < 1.5
    const target = glancing ? pt(0.70 * this.direction, 0.05)
      : face ? pt((0.5 - face.x) * 3, (face.y - 0.5) * 2.8) : pt(0.12, 0.02)
    const tilt = this.mood === 'tilt' ? 0.23 * this.direction : clamp(face?.roll ?? 0, -0.5, 0.5) * 0.19
    this.angle = mix(this.angle, tilt, weight)
    this.lid = mix(this.lid, this.mood === 'caught' ? 0.65 : this.mood === 'stare' ? 1.12 : 0.98, weight)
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
