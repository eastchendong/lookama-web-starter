import { ExpressionGestures } from './expressions.js'
import { HandPoseHold } from './hands.js'
import { clamp, mix, pt } from './math.js'

const sessionSeconds = 60
const opening = { mood: 'wink', line: '欸，看我。你也眨一个？' }
const idleInvitations = [
  { mood: 'tilt', line: '我歪这边。你歪哪边？', direction: -1 },
  { mood: 'peek', line: '等一下。我假装没在看你。', direction: 1 },
  { mood: 'wink', line: '再试试这只？' },
  { mood: 'stare', line: '那就比谁先笑。' }
]
const handInvitations = {
  peace: { handPose: 'peace', mood: 'peek', line: '手放脸旁，比个耶？', direction: 1 },
  cheek: { handPose: 'cheek', mood: 'stare', line: '一只手托住脸颊，假装在等人。' },
  flower: { handPose: 'flower', mood: 'stare', line: '两只手一起捧脸，像朵花那样。' }
}
const reactions = {
  smile: { label: '刚笑出来', replies: [
    { line: '欸，笑了。', next: { mood: 'peek', line: '我看别处。你再笑一次，我假装不知道。', direction: 1 } },
    {
      line: '刚才明明快憋住了。',
      next: { mood: 'stare', line: '换我憋着。你盯住我。' },
      withHands: { ...handInvitations.flower, line: '笑着捧一下脸？我想看你开朵花。' }
    },
    { line: '行，我先认输。', next: { mood: 'peek', line: '等我偷看一眼，你还在笑吗？', direction: -1 } }
  ] },
  wink: { label: '回眨', replies: [
    { line: '你还真接住了。', next: { mood: 'wink', line: '接着，这只。' } },
    {
      line: '我们有暗号了。',
      next: { mood: 'wink', line: '再换一边。' },
      withHands: { ...handInvitations.peace, mood: 'wink', line: '我再换一只。你在脸旁比个耶？' }
    }
  ] },
  tilt: { label: '歪头', replies: [
    { line: '欸，你歪这边啊。', next: { mood: 'tilt', line: '这回我跟你。', direction: 1 } },
    {
      line: '学会了。',
      next: { mood: 'tilt', line: '那换另一边？', direction: -1 },
      withHands: { ...handInvitations.cheek, line: '那换另一边？这回用手托住脸。' }
    }
  ] },
  peace: { label: '脸旁比耶', replies: [
    { line: '这个耶我接住了。', next: { ...handInvitations.cheek, line: '换个样子。一只手托腮，假装在等人。' } }
  ] },
  cheek: { label: '单手托腮', replies: [
    { line: '欸，像在等我先开口。', next: { ...handInvitations.flower, line: '再借我另一只手。两手捧脸，开朵花？' } }
  ] },
  flower: { label: '双手捧脸', replies: [
    { line: '好，花开了。', next: { mood: 'wink', line: '花开了会眨眼吗？我先来。' } }
  ] }
}

function inFrame(face) {
  return face && face.height >= 0.15 && face.height <= 0.87 &&
    face.x > 0.14 && face.x < 0.86 && face.y > 0.15 && face.y < 0.84 &&
    face.y - face.height / 2 > 0
}

export class PhotoBooth {
  features = new ExpressionGestures()
  hands = new HandPoseHold()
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
    this.responseAfter = -1
    this.lastSample = null
    this.invalidFor = 0
    this.clearPresence()
  }

  clearPresence() {
    this.features.clear()
    this.hands.clear()
    this.neutral = null
    this.presence = 0
    this.handHintAt = null
    this.armed = false
    this.tiltHold = 0
    this.winkHold = 0
    this.elapsed = 0
    this.prompt = null
  }

  start(now, handsReady = false, fromHand = false) {
    this.endsAt = now + sessionSeconds
    this.coolUntil = -1
    this.responseAfter = now + 0.28
    this.active = true
    this.recentGames = []
    this.handDueAt = now + 3.5
    this.invitation = handsReady && !fromHand ? this.pickInvitation(true) : opening
    this.lastWinkSide = 1
    this.replies = Object.fromEntries(Object.keys(reactions).map(gesture => [gesture, 0]))
    this.elapsed = 0
    this.prompt = null
    this.mood = 'idle'
    this.say('', this.mood)
  }

  secondsLeft(now) {
    return this.active ? Math.max(0, Math.ceil(this.endsAt - now)) : 0
  }

  setInvitation(invitation) {
    this.invitation = invitation
    this.elapsed = 0
    this.prompt = null
  }

  lastTwoAreHands() {
    return this.recentGames.length === 2 && this.recentGames.every(key => Object.hasOwn(handInvitations, key))
  }

  pickInvitation(handsReady, preferHands = false) {
    const handOptions = Object.values(handInvitations).filter(invitation => !this.recentGames.includes(invitation.handPose))
    const faceOptions = idleInvitations.filter(invitation => !this.recentGames.includes(invitation.mood))
    const twoFaces = this.recentGames.length === 2 && this.recentGames.every(key => !Object.hasOwn(handInvitations, key))
    const options = !handsReady || this.lastTwoAreHands() ? faceOptions
      : preferHands || twoFaces ? handOptions : [...faceOptions, ...handOptions]
    return options[Math.floor(Math.random() * options.length)]
  }

  playPrompt(now) {
    const invitation = this.invitation
    const prompt = this.elapsed < 3.5 ? invitation.line : ''
    if (prompt === this.prompt) return
    this.prompt = prompt
    this.mood = invitation.mood
    this.direction = invitation.direction ?? 0
    this.say(prompt, this.mood)
    if (!prompt) return
    this.recentGames = [invitation.handPose ?? this.mood, ...this.recentGames].slice(0, 2)
    if (invitation.handPose) this.handDueAt = now + 11
    if (this.mood === 'wink') {
      this.winkSide = this.lastWinkSide = 1 - this.lastWinkSide
      this.blinkAt = now + 0.13
      this.nextBlink = now + 3.8
    }
  }

  update(face, now, handsReady = false) {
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
    const headTilt = face.roll - this.neutral
    const tilt = Math.abs(headTilt)
    const left = face.scores.eyeBlinkLeft ?? 0
    const right = face.scores.eyeBlinkRight ?? 0
    const eyesOpen = Math.max(left, right) < 0.43
    const oneClosed = Math.max(left, right) > 0.60 && Math.min(left, right) < 0.25
    const wasHoldingTilt = this.tiltHold >= 0.25
    const wasWinking = this.winkHold >= 0.10
    this.tiltHold = tilt > 0.18 ? this.tiltHold + dt : 0
    this.winkHold = oneClosed ? this.winkHold + dt : 0
    const cue = this.features.update(face)
    this.hands.update(face.handSample)

    if (!this.active) {
      this.mood = 'idle'
      if (this.presence < 0.65) return
      if (handsReady) this.handHintAt ??= now
      if (this.tiltHold >= 0.25) this.armed = true
      if (handsReady && this.hands.candidate === 'peace' && this.hands.take(sample)) this.start(now, true, true)
      else if (this.armed && tilt < 0.09) this.start(now, handsReady)
      else if (this.armed) this.say('摆正就开拍。', this.mood)
      else if (handsReady && now - this.handHintAt < 6) this.say('玩一分钟？手放脸旁比个耶，就开拍。', this.mood)
      else if (!handsReady && this.presence < 6) this.say('玩一分钟？歪个头再回来，我会抓拍。', this.mood)
      else this.say('', this.mood)
      return
    }

    const handsDue = handsReady && !this.invitation.handPose && now >= this.handDueAt
    if (now >= this.coolUntil) {
      if (handsDue && (this.prompt === null || this.elapsed >= 1.4)) this.setInvitation(this.pickInvitation(true, true))
      this.elapsed += dt
      this.playPrompt(now)
    }
    if (now < this.responseAfter) return

    let gesture = eyesOpen ? this.hands.take(sample) : null
    const placingHands = this.invitation.handPose && (this.elapsed < 1.6 ||
      this.hands.candidate && this.hands.candidate !== this.hands.held)
    if (!gesture && !placingHands) {
      if (cue === 'smile' && eyesOpen) gesture = 'smile'
      else if (!wasWinking && this.winkHold >= 0.10) gesture = 'wink'
      else if (!this.invitation.handPose && !wasHoldingTilt && this.tiltHold >= 0.25 && eyesOpen) gesture = 'tilt'
    }
    if (!gesture) {
      if (this.elapsed >= 6.5) this.setInvitation(this.pickInvitation(handsReady))
      return
    }

    const { label, replies } = reactions[gesture]
    const reply = replies[this.replies[gesture] % replies.length]
    let next = handsReady && reply.withHands ? reply.withHands : reply.next
    // 定期把手势带进来，即使对方一直在接脸部动作。
    if (handsDue && !next.handPose) next = this.pickInvitation(true, true)
    else if (next.handPose && this.lastTwoAreHands()) next = this.pickInvitation(false)
    else if (gesture === 'tilt' && next.mood === 'tilt') next = { ...next, direction: Math.sign(headTilt) * next.direction }
    this.capture(label)

    this.mood = 'caught'
    this.say(reply.line, this.mood)
    this.replies[gesture] += 1
    this.responseAfter = now + 0.9
    this.coolUntil = now + 1.3
    this.setInvitation(next)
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
