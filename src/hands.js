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

const handGestures = {
  Victory: { pose: 'peace', tip: 8 },
  Thumb_Up: { pose: 'thumbsUp', tip: 4 },
  Open_Palm: { pose: 'palm', tip: 9 },
  Pointing_Up: { pose: 'point', tip: 8 }
}

function handHeart([a, b], face) {
  if (!b) return false
  const together = (index, maxX, maxY) => Math.abs(a[index].x - b[index].x) < maxX * face.width &&
    Math.abs(a[index].y - b[index].y) < maxY * face.height
  const centerX = (a[4].x + b[4].x) / 2
  const centerY = (a[4].y + b[4].y) / 2
  const indexY = (a[8].y + b[8].y) / 2
  return together(4, 0.29, 0.18) && together(8, 0.29, 0.18) &&
    centerY - indexY > 0.12 * face.height && centerY - indexY < 0.56 * face.height &&
    Math.abs(centerX - face.x) < 0.52 * face.width && indexY > face.y + 0.14 * face.height &&
    a[0].y > indexY && b[0].y > indexY &&
    (a[0].x - centerX) * (b[0].x - centerX) < 0 && Math.abs(a[0].x - b[0].x) > 0.56 * face.width
}

export function classifyHandPose(result, face) {
  if (handHeart(result.landmarks, face)) return 'heart'
  const cheeks = new Set()
  let best = null
  for (const [index, points] of result.landmarks.entries()) {
    const category = result.gestures[index]?.find(({ categoryName, score }) => handGestures[categoryName] && score >= 0.55)
    const named = category && handGestures[category.categoryName]
    if (!named || named.pose === 'palm') {
      const cheek = atCheek(points, face)
      if (cheek) {
        cheeks.add(cheek)
        continue
      }
    }
    if (named) {
      const tip = points[named.tip]
      const x = Math.abs(tip.x - face.x) / face.width
      const y = (tip.y - face.y) / face.height
      const maxY = named.pose === 'peace' ? 0.49 : 0.92
      if (x >= 0.23 && x <= 1.52 && y >= -0.69 && y <= maxY && (!best || category.score > best.score)) {
        best = { pose: named.pose, score: category.score }
      }
    }
  }
  if (cheeks.size === 2) return 'flower'
  if (best) return best.pose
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
