// 只用新视频帧计时。闭眼再睁眼算一次；双眼略有先后仍属于同一次眨眼。
export class ExpressionGestures {
  eventStarted = null
  lastSample = null
  eyesReady = false
  closure = null
  held = null
  candidate = null
  since = 0

  clear() {
    this.eventStarted = null
    this.lastSample = null
    this.eyesReady = false
    this.closure = null
    this.held = null
    this.candidate = null
  }

  eyeEvent(left, right, time) {
    const open = left < 0.30 && right < 0.30
    if (!this.eyesReady) {
      this.eyesReady = open
      return null
    }
    if (!this.closure && Math.max(left, right) >= 0.53) {
      this.closure = { start: time, left: 0, right: 0, both: false }
    }
    const episode = this.closure
    if (!episode) return null
    episode.left = Math.max(episode.left, left)
    episode.right = Math.max(episode.right, right)
    episode.both ||= Math.min(left, right) >= 0.44
    if (!open) return null
    this.closure = null
    const duration = time - episode.start
    if (duration <= 0 || duration > 1.25) return null
    this.eventStarted = episode.start
    if (episode.both) return 'blink'
    if (duration < 0.08 || Math.min(episode.left, episode.right) > 0.38) return null
    return episode.left > episode.right ? 'winkLeft' : 'winkRight'
  }

  update(face) {
    if (!face?.scores || !Number.isFinite(face.sampleTime)) {
      this.clear()
      return null
    }
    const time = face.sampleTime
    if (time === this.lastSample) return null
    if (this.lastSample !== null && (time < this.lastSample || time - this.lastSample > 0.24)) this.clear()
    this.lastSample = time

    const s = face.scores
    const eye = this.eyeEvent(s.eyeBlinkLeft ?? 0, s.eyeBlinkRight ?? 0, time)
    const smile = ((s.mouthSmileLeft ?? 0) + (s.mouthSmileRight ?? 0)) / 2
    const brows = Math.min(s.browDownLeft ?? 0, s.browDownRight ?? 0)
    const outerBrows = Math.min(s.browOuterUpLeft ?? 0, s.browOuterUpRight ?? 0)
    const raised = Math.max(s.browInnerUp ?? 0, outerBrows)
    const jaw = s.jawOpen ?? 0
    const wide = ((s.eyeWideLeft ?? 0) + (s.eyeWideRight ?? 0)) / 2
    const pucker = s.mouthPucker ?? 0
    let cue = null
    if (jaw > (this.held === 'gasp' ? 0.34 : 0.49) && Math.max(raised, wide) > 0.25 && smile < 0.34) cue = 'gasp'
    else if (pucker > (this.held === 'pout' ? 0.38 : 0.59) && jaw < 0.31 && smile < 0.33) cue = 'pout'
    else if (smile > (this.held === 'smile' ? 0.28 : 0.49)) cue = 'smile'
    else if (brows > (this.held === 'furrow' ? 0.31 : 0.56)) cue = 'furrow'
    else if (raised > (this.held === 'browsUp' ? 0.32 : 0.58)) cue = 'browsUp'

    if (cue !== this.candidate) {
      this.candidate = cue
      this.since = time
    }
    // 连闭眼带眉动时，先看完整个眼部动作，再回应持续的表情。
    if (!eye && !this.closure && cue !== this.held && time - this.since >= 0.30) {
      this.eventStarted = this.since
      this.held = cue
      return cue
    }
    return eye
  }
}
