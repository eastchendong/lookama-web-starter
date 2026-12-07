import { style } from './eyes.js'
import { clamp } from './math.js'

// Shapes use wrist-centred coordinates. The opposite hand mirrors the same outline.
const shapes = {
  peace: {
    outline: 'M-12 22Q-18 18-20 9L-24 0Q-28-6-23-9Q-19-12-15-7L-12-3L-19-26Q-21-33-16-35Q-10-38-7-30L-1-13L5-35Q7-41 13-39Q19-38 17-31L12-11Q20-15 23-9Q25-4 23 0Q28 2 25 9L20 19Q17 25 9 27L-4 26Q-9 26-12 22Z',
    creases: 'M12-10Q8-5 12 0Q16 4 23 0M13 5Q15 12 23 9M-12-3Q-6 0-5 9'
  },
  point: {
    outline: 'M-15 22Q-22 16-23 8L-26 1Q-29-5-24-9Q-19-12-15-7L-13-4L-16-33Q-17-40-10-41Q-3-42-2-34L0-12Q6-17 12-11Q19-15 22-8Q28-9 30-1L30 9Q29 23 18 27L-3 29Q-11 28-15 22Z',
    creases: 'M0-12L1-1M12-11L13-1M22-8L23 1M-13-4L-5 2Q0 6-3 11Q-6 15-11 11'
  },
  thumbsUp: {
    outline: 'M-24 16L-24 0Q-24-6-18-7Q-11-8-7-14L-3-27Q-1-36 6-34Q12-33 11-26L10-12Q10-8 15-8L24-8Q31-8 31-2Q31 2 27 5Q32 10 27 14Q29 20 23 24Q19 29 10 29L-9 28Q-19 27-24 16Z',
    creases: 'M15 5L27 5M17 13L27 14M17 21L24 22M-7-14Q-4-7-1-5'
  },
  palm: {
    outline: 'M-13 26Q-22 24-26 15L-33 2Q-36-5-31-8Q-26-11-22-5L-16 2L-21-21Q-22-27-17-29Q-11-30-10-24L-7-13L-8-34Q-8-41-2-41Q4-42 5-35L7-16L9-32Q10-38 16-37Q22-36 21-29L19-12L23-22Q25-28 30-26Q35-24 33-18L28 4Q30 17 22 24Q16 31 5 31L-5 29Z',
    creases: 'M-16 2Q-9 5-7 15M-6-1Q4-6 17-3'
  },
  cup: {
    outline: 'M-22 9L-25-8Q-26-14-21-16Q-15-18-12-12L-9-3L-10-17Q-10-24-4-25Q2-26 4-18L5-12L7-21Q10-28 15-25Q21-23 18-15L17-10L20-14Q25-20 29-16Q33-12 29-6L22 10L24 8Q30 3 34 8Q38 13 31 19L19 30Q13 35 2 33L-12 27Q-20 21-22 9Z',
    creases: 'M-9-3L-6 5M5-12L6 0M17-10L14 0M22 10Q13 15 10 23'
  },
  heart: {
    // Thumb and index fingertips meet at opposite ends of the opening.
    outline: 'M-40 40Q-48 32-51 21C-60 11-61-3-53-16C-45-30-29-35-16-31Q-7-28-1-21Q3-17-1-13Q-4-10-9-14C-17-22-28-24-36-16C-45-8-43 2-37 9Q-23 21-2 30Q3 32 0 37Q-3 42-10 38L-23 33Q-27 43-38 43Z',
    creases: 'M-37 9Q-36 20-27 24M-23 33L-30 29'
  }
}

const cuffOutline = 'M-13 21Q-1 25 13 22L12 34Q12 38 8 38L-10 37Q-14 37-14 33Z'
const cuffLine = 'M-9 30L8 31'
const demonstrations = {
  peace: [{ shape: 'peace', x: -130, y: 18, turn: -0.26 }],
  point: [{ shape: 'point', x: 129, y: 20, turn: 0.14, mirror: true }],
  thumbsUp: [{ shape: 'thumbsUp', x: -128, y: 29, turn: -0.13 }],
  palm: [{ shape: 'palm', x: 130, y: 17, turn: 0.14, mirror: true, wave: true }],
  cheek: [{ shape: 'cup', x: -86, y: 53, turn: -0.65 }],
  flower: [
    { shape: 'cup', x: -86, y: 62, turn: -0.55 },
    { shape: 'cup', x: 86, y: 62, turn: 0.55, mirror: true }
  ],
  heart: [
    { shape: 'heart', x: 0, y: 77, turn: 0 },
    { shape: 'heart', x: 0, y: 77, turn: 0, mirror: true }
  ]
}

const settle = t => 1 - (1 - clamp(t)) ** 3
const blend = t => {
  const amount = clamp(t)
  return amount * amount * (3 - 2 * amount)
}

function drawGroup(ctx, pose, progress, age, alpha, still, paths) {
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const hand of demonstrations[pose]) {
    const { outline, creases } = paths[hand.shape]
    const direction = hand.mirror ? 1 : -1
    const wave = hand.wave && !still ? 0.22 * Math.sin(age * 13) * Math.exp(-Math.max(0, age - 0.55) * 2.7) : 0
    const arrive = (1 - progress) * direction * 14
    const lift = (1 - progress) * 23
    ctx.save()
    ctx.translate(hand.x + arrive, hand.y + lift)
    ctx.rotate(hand.turn + wave + (1 - progress) * direction * 0.18)
    const scale = 0.81 + progress * 0.19
    ctx.scale(hand.mirror ? -scale : scale, scale)
    ctx.fillStyle = '#1b2733'
    ctx.strokeStyle = style.glint
    ctx.lineWidth = 1.45
    if (hand.shape !== 'heart') {
      ctx.fill(paths.cuff)
      ctx.stroke(paths.cuff)
      ctx.stroke(paths.cuffLine)
    }
    ctx.fillStyle = style.eye
    ctx.strokeStyle = '#22262c'
    ctx.lineWidth = 1.7
    ctx.fill(outline)
    ctx.stroke(outline)
    ctx.strokeStyle = '#b1ada5'
    ctx.lineWidth = 1.7
    ctx.stroke(creases)
    ctx.restore()
  }
  ctx.restore()
}

// Staging follows Lookama's practice of separating an entrance from the held pose.
export class HandGuide {
  pose = null
  since = 0
  exit = null
  paths = null

  draw(ctx, stage, pose, now, still = false) {
    if (pose !== this.pose) {
      this.exit = this.pose && !still
        ? { pose: this.pose, at: now, progress: settle((now - this.since) / 0.39), age: now - this.since }
        : null
      this.pose = pose
      this.since = now + (this.exit ? 0.11 : 0)
    }

    if (this.exit && (still || now - this.exit.at >= 0.2)) this.exit = null
    if (!this.pose && !this.exit) return
    if (!this.paths) {
      this.paths = Object.fromEntries(Object.entries(shapes).map(([name, { outline, creases }]) => [
        name, { outline: new Path2D(outline), creases: new Path2D(creases) }
      ]))
      this.paths.cuff = new Path2D(cuffOutline)
      this.paths.cuffLine = new Path2D(cuffLine)
    }

    ctx.save()
    ctx.translate(stage.x, stage.y)
    ctx.scale(stage.a, stage.a)
    if (this.exit) {
      const leaving = 1 - blend((now - this.exit.at) / 0.2)
      drawGroup(ctx, this.exit.pose, this.exit.progress * leaving, this.exit.age, leaving, false, this.paths)
    }
    const age = now - this.since
    if (this.pose && (age >= 0 || still)) {
      const progress = still ? 1 : settle(age / 0.39)
      drawGroup(ctx, this.pose, progress, age, still ? 1 : blend(age / 0.18), still, this.paths)
    }
    ctx.restore()
  }
}
