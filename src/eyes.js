// 画一对带眼珠的眼睛。几何取自 Lookama 的 engine/two-eyes.ts：
// 两只眼睛贴在一个看不见的球面上，头转动时眼睛随之透视变形，眼珠在眼白里移动。

import { basis, compose, matrix, rad } from './math.js'

export const style = {
  eye: '#F6F6F2',
  pupil: '#141D28',
  glint: '#33A0D1',
  blush: '#C52B30',
  pupilSize: 0.42 // 眼珠半径，相对眼白半径
}

// 舞台布局：眼睛居中，按画布大小缩放。zoom 放大缩小整体。
export function layout(width, height, zoom = 1) {
  const scale = Math.min(width / 460, height / 260) * zoom
  return matrix(width / 2, height / 2, scale)
}

// look：眼珠方向，长度不超过 1。head：头部朝向，x、y 各在 -1 到 1 之间。
// 返回两只眼睛的变换矩阵和眼珠位置，供 drawEyes() 绘制，也可以拿来自己画。
export function twoEyes(stage, look, head, pupilSize = style.pupilSize) {
  const yaw = head.x * 6.4
  const turn = basis(yaw, -head.y * 5.2, yaw * 0.28)
  const split = 16 * rad // 两只眼睛在球面上相隔的角度的一半
  const radius = 0.65 / Math.sin(split)
  return [-1, 1].map((side) => {
    const c = Math.cos(split),
      s = Math.sin(split) * side
    const at = turn.turn(s, 0, c),
      right = turn.turn(c, 0, -s)
    const frame = compose(
      stage,
      matrix(
        96 * at[0] * radius,
        96 * at[1] * radius,
        (48 * right[0]) / c,
        (48 * right[1]) / c,
        48 * turn.d[0],
        48 * turn.d[1]
      )
    )
    return { frame, pupil: { x: 0.48 * look.x, y: 0.4 * look.y }, pupilSize }
  })
}

export function drawEyes(ctx, eyes, colors = style, { lids = [], blush = 0 } = {}) {
  for (const [index, eye] of eyes.entries()) {
    const { a, b, c, d, x, y } = eye.frame
    ctx.save()
    ctx.transform(a, b, c, d, x, y)

    // 眼睑遮住眼球。眨眼时，瞳孔保持圆形。
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, 2 * Math.PI)
    ctx.clip()
    const opening = lids[index] ?? 1
    const top = 0.08 - 1.22 * opening
    const bottom = 0.08 + 1.08 * opening
    ctx.beginPath()
    ctx.moveTo(-1.05, top)
    ctx.quadraticCurveTo(0, top - 0.17, 1.05, top)
    ctx.lineTo(1.05, bottom)
    ctx.quadraticCurveTo(0, bottom - 0.17, -1.05, bottom)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle = colors.eye
    ctx.fillRect(-1, -1, 2, 2)
    ctx.fillStyle = colors.pupil
    ctx.beginPath()
    ctx.arc(eye.pupil.x, eye.pupil.y, eye.pupilSize, 0, 2 * Math.PI)
    ctx.fill()
    if (colors.glint) {
      ctx.fillStyle = colors.glint
      ctx.beginPath()
      ctx.arc(eye.pupil.x - eye.pupilSize * 0.28, eye.pupil.y - eye.pupilSize * 0.34, eye.pupilSize * 0.19, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.restore()

    if (blush > 0.01 && colors.blush) {
      ctx.translate(index ? 0.28 : -0.28, 1.08)
      ctx.scale(0.62, 0.24)
      const tint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      tint.addColorStop(0, colors.blush)
      tint.addColorStop(1, 'transparent')
      ctx.fillStyle = tint
      ctx.globalAlpha *= blush * 0.76
      ctx.fillRect(-1, -1, 2, 2)
    }
    ctx.restore()
  }
}
