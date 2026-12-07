import { ExpressionGestures } from './expressions.js'
import { HandPoseHold } from './hands.js'
import { invitations, isHandAction, opening, reactions } from './invitations.js'
import { clamp, mix, pt } from './math.js'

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
  duration = 30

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
    this.invalidSince = null
    this.queuedWink = null
    this.handReply = null
    this.clearPresence()
  }

  clearPresence() {
    this.features.clear()
    this.hands.clear()
    this.neutral = null
    this.presence = 0
    this.handHintAt = null
    this.previewGuide = false
    this.armed = false
    this.tiltHold = 0
    this.winkHold = 0
    this.elapsed = 0
    this.prompt = null
    if (this.invitationShown) this.invitation = null
    this.invitationShown = false
  }

  start(now, handsReady = false, fromHand = false) {
    this.endsAt = now + this.duration
    this.coolUntil = -1
    this.responseAfter = now + 0.28
    this.active = true
    this.handReply = null
    this.recentGames = []
    this.handDueAt = now + 3.5
    this.completed = new Set()
    this.reoffered = new Set()
    this.offers = new Map()
    this.setInvitation(handsReady && !fromHand ? this.pickInvitation(true) : opening)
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

  setDuration(seconds) {
    if (Number.isFinite(seconds)) this.duration = clamp(Math.round(seconds), 30, 60)
  }

  setInvitation(invitation) {
    this.invitation = invitation
    this.elapsed = 0
    this.prompt = null
    this.invitationShown = false
  }

  canOffer(action) {
    return (this.offers.get(action) ?? 0) < 2 && !this.reoffered.has(action)
  }

  pickInvitation(handsReady, preferHands = false, reply = null) {
    const eligible = invitations.filter(({ action, handPose }) => this.canOffer(action) && (!handPose || handsReady))
    const unfinished = eligible.filter(({ action }) => !this.completed.has(action))
    let options = unfinished.length ? unfinished : eligible
    if (!options.length) return null

    // Give poses their first turn before family or follow-up preferences can repeat one.
    const leastOffered = Math.min(...options.map(({ action }) => this.offers.get(action) ?? 0))
    options = options.filter(({ action }) => (this.offers.get(action) ?? 0) === leastOffered)

    const twoHands = this.recentGames.length === 2 && this.recentGames.every(isHandAction)
    const twoFaces = this.recentGames.length === 2 && this.recentGames.every(action => !isHandAction(action))
    const family = twoHands ? false : preferHands || twoFaces ? true : null
    const matching = options.filter(({ handPose }) => Boolean(handPose) === family)
    if (matching.length) options = matching

    const fresh = options.filter(({ action }) => !this.recentGames.includes(action))
    if (fresh.length) options = fresh
    if (reply && options.some(({ action }) => action === reply.action)) return reply
    return options[Math.floor(Math.random() * options.length)]
  }

  winkBack(now) {
    const side = this.lastWinkSide = 1 - this.lastWinkSide
    const currentWinkEnds = this.winkSide === null ? now : this.blinkAt + 0.57
    this.queuedWink = { side, at: Math.max(now + 0.13, currentWinkEnds + 0.05) }
  }

  playPrompt(now) {
    if (this.invitation && !this.invitationShown && !this.canOffer(this.invitation.action)) this.setInvitation(null)
    const invitation = this.invitation
    const prompt = invitation && this.elapsed < 3.5 ? invitation.line : ''
    if (prompt === this.prompt) return
    this.prompt = prompt
    this.mood = invitation?.mood ?? 'idle'
    this.direction = invitation?.direction ?? 0
    this.say(prompt, this.mood)
    if (!prompt) return
    this.invitationShown = true
    const { action } = invitation
    if (this.completed.has(action)) this.reoffered.add(action)
    this.offers.set(action, (this.offers.get(action) ?? 0) + 1)
    this.recentGames = [action, ...this.recentGames].slice(0, 2)
    if (invitation.handPose) this.handDueAt = now + 11
    if (this.mood === 'wink') this.winkBack(now)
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
      this.invalidSince ??= now
      if (now - this.invalidSince >= 0.25) {
        this.clearPresence()
        if (now >= this.coolUntil) {
          this.mood = 'idle'
          this.say('', this.mood)
        }
      }
      return
    }

    this.invalidSince = null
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
    this.hands.update(face.handSample)

    if (!this.active) {
      this.mood = 'idle'
      if (this.presence < 0.65) return
      if (handsReady) this.handHintAt ??= now
      if (this.tiltHold >= 0.25) this.armed = true
      this.previewGuide = handsReady && !this.armed && now - this.handHintAt < 6
      if (handsReady && this.hands.candidate === 'peace' && this.hands.take(sample)) this.start(now, true, true)
      else if (this.armed && tilt < 0.09) this.start(now, handsReady)
      else if (this.armed) this.say('摆正就开拍。', this.mood)
      else if (this.previewGuide) this.say('手放脸旁比个耶，就开拍。', this.mood)
      else if (!handsReady && this.presence < 6) this.say('歪个头再回来，我就开拍。', this.mood)
      else this.say('', this.mood)
      return
    }

    if (this.invitation?.handPose && !handsReady) this.setInvitation(this.pickInvitation(false))
    const handsDue = handsReady && !this.invitation?.handPose && now >= this.handDueAt &&
      invitations.some(({ action, handPose }) => handPose && !this.offers.has(action) && !this.completed.has(action))
    if (now >= this.coolUntil) {
      if (this.prompt === null && !this.invitation) this.setInvitation(this.pickInvitation(handsReady, handsDue))
      else if (handsDue && (this.prompt === null || this.elapsed >= 1.4)) {
        const next = this.pickInvitation(handsReady, true, this.invitation)
        if (next?.handPose) this.setInvitation(next)
      }
      this.elapsed += dt
      this.playPrompt(now)
    }
    if (now < this.responseAfter) return

    let gesture = eyesOpen ? this.hands.take(sample) : null
    const placingHands = this.invitation?.handPose && (this.elapsed < 1.6 ||
      this.hands.candidate && this.hands.candidate !== this.hands.held)
    if (!gesture && !placingHands) {
      if (eyesOpen && Object.hasOwn(reactions, cue)) gesture = cue
      else if (!wasWinking && this.winkHold >= 0.10) gesture = 'wink'
      else if (!this.invitation?.handPose && !wasHoldingTilt && this.tiltHold >= 0.25 && eyesOpen) gesture = 'tilt'
    }
    if (!gesture) {
      if (this.invitation && this.elapsed >= 6.5) this.setInvitation(this.pickInvitation(handsReady))
      return
    }

    const { label, lines, next, withHands } = reactions[gesture]
    if (this.capture(label)) this.completed.add(gesture)
    if (gesture === 'wink') this.winkBack(now)
    this.handReply = isHandAction(gesture) ? { action: gesture, until: now + 0.94 } : null

    this.mood = 'caught'
    this.say(lines[this.replies[gesture] % lines.length], this.mood)
    this.replies[gesture] += 1
    this.responseAfter = now + 0.9
    this.coolUntil = now + 1.3
    this.setInvitation(this.pickInvitation(handsReady, handsDue, handsReady && withHands ? withHands : next))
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
    const targetLid = this.mood === 'caught' || this.mood === 'stern' ? 0.65 : this.mood === 'stare' ? 1.12 : 0.98
    this.lid = mix(this.lid, targetLid, weight)
    this.tint = mix(this.tint, this.mood === 'caught' ? 0.51 : 0, weight)
    if (this.queuedWink && now >= this.queuedWink.at) {
      this.winkSide = this.queuedWink.side
      this.blinkAt = now
      this.nextBlink = now + 3.8
      this.queuedWink = null
    } else if (now >= this.nextBlink && !this.queuedWink) {
      this.winkSide = null
      this.blinkAt = now
      this.nextBlink = now + 3.4 + Math.random() * 2
    }
    const phase = clamp((now - this.blinkAt) / (this.winkSide === null ? 0.29 : 0.57))
    const closure = reducedMotion && this.winkSide === null ? 0 : Math.sin(Math.PI * phase) ** 2
    const lids = [0, 1].map(side =>
      this.lid * (1 - (this.winkSide === null || side === this.winkSide ? closure * 0.97 : 0)))
    const handPose = !this.active ? (this.previewGuide ? 'peace' : null)
      : this.handReply?.until > now ? this.handReply.action
        : this.invitation?.handPose && this.invitationShown ? this.invitation.action : null
    return { target, lids, tilt: reducedMotion ? this.angle * 0.45 : this.angle, pupil: 0.42, blush: this.tint, handPose }
  }
}
