// 画一对带眼珠的眼睛。几何取自 Lookama 的 engine/two-eyes.ts：
// 两只眼睛贴在一个看不见的球面上，头转动时眼睛随之透视变形，眼珠在眼白里移动。

import { basis, compose, matrix, rad, transformed } from './math.js'

export const style = {
  background: '#0A0A0C',
  eye: '#F2EDFF',
  pupil: '#0A0A0C',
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

export function drawEyes(ctx, eyes, colors = style) {
  for (const e of eyes) {
    const white = new Path2D()
    white.arc(0, 0, 1, 0, 2 * Math.PI)
    const pupil = new Path2D()
    pupil.arc(e.pupil.x, e.pupil.y, e.pupilSize, 0, 2 * Math.PI)
    const whitePath = transformed(white, e.frame)
    ctx.save()
    ctx.clip(whitePath)
    ctx.fillStyle = colors.eye
    ctx.fill(whitePath)
    ctx.fillStyle = colors.pupil
    ctx.fill(transformed(pupil, e.frame))
    ctx.restore()
  }
}
