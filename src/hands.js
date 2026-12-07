// MediaPipe 输出未镜像的图像坐标。手势位置用脸框归一化，适应不同取景距离。
function atCheek(points, face) {
  const [wrist] = points
  const knuckle = points[9]
  const side = (wrist.x - face.x) / face.width
  const faceTop = face.y - face.height / 2
  if (Math.abs(side) < 0.24 || Math.abs(side) > 1.15 ||
      wrist.y < faceTop + 0.82 * face.height || wrist.y - knuckle.y < 0.07 * face.height) return 0

  const fingertips = [points[8], points[12], points[16]]
  const nearJaw = fingertips.filter(tip => {
    const x = (tip.x - face.x) / face.width * Math.sign(side)
    const y = (tip.y - faceTop) / face.height
    return x > 0.19 && x < 0.83 && y > 0.43 && y < 1.03
  })
  return nearJaw.length >= 2 ? Math.sign(side) : 0
}

export function classifyHandPose(result, face) {
  const cheeks = new Set()
  let peace = false
  for (const [index, points] of result.landmarks.entries()) {
    const victory = result.gestures[index]?.some(gesture =>
      gesture.categoryName === 'Victory' && gesture.score >= 0.55)
    if (victory) {
      const indexTip = points[8]
      const middleTip = points[12]
      const x = Math.abs((indexTip.x + middleTip.x) / 2 - face.x) / face.width
      const y = ((indexTip.y + middleTip.y) / 2 - face.y) / face.height
      peace ||= x >= 0.24 && x <= 1.45 && y >= -0.62 && y <= 0.49
    } else {
      const cheek = atCheek(points, face)
      if (cheek) cheeks.add(cheek)
    }
  }
  if (cheeks.size === 2) return 'flower'
  if (peace) return 'peace'
  return cheeks.size === 1 ? 'cheek' : null
}

// 持续一小会儿才算摆好，及时放下再举起才算一次新动作。
export class HandPoseHold {
  constructor() {
    this.clear()
  }

  clear() {
    this.lastSample = null
    this.candidate = null
    this.held = null
    this.consumed = false
    this.since = 0
  }

  update(sample) {
    if (!sample) {
      this.clear()
      return
    }
    const { pose, sampleTime } = sample
    if (sampleTime === this.lastSample) return
    if (this.lastSample !== null && (sampleTime < this.lastSample || sampleTime - this.lastSample > 0.35)) this.clear()
    this.lastSample = sampleTime
    if (pose !== this.candidate) {
      this.candidate = pose
      this.since = sampleTime
    }
    // 两手先后入位时，稍等一下再把单手托腮当成完成的动作。
    const dwell = pose === 'cheek' ? 0.35 : pose ? 0.22 : 0.16
    if (this.candidate !== this.held && sampleTime - this.since >= dwell) {
      this.held = this.candidate
      this.consumed = false
    }
  }

  take(sampleTime) {
    if (!this.held || this.held !== this.candidate || this.consumed || sampleTime - this.lastSample > 0.24) return null
    this.consumed = true
    return this.held
  }
}
