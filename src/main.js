import { Camera } from './camera.js'
import { drawEyes, layout, style, twoEyes } from './eyes.js'
import { Look } from './look.js'
import { pt } from './math.js'

const canvas = document.getElementById('stage')
const ctx = canvas.getContext('2d')
const cameraButton = document.getElementById('camera')
const previewButton = document.getElementById('preview')
const status = document.getElementById('status')

const camera = new Camera()
const look = new Look()
const mouse = { point: null }
let showPreview = false

// ———— 输入 ————

canvas.addEventListener('pointermove', (e) => (mouse.point = pt(e.clientX, e.clientY)))
canvas.addEventListener('pointerleave', () => (mouse.point = null))

cameraButton.addEventListener('click', async () => {
  if (camera.running) {
    camera.stop()
    cameraButton.textContent = '开启摄像头'
    previewButton.hidden = true
    status.textContent = ''
    return
  }
  cameraButton.disabled = true
  status.textContent = '正在启动摄像头…'
  try {
    await camera.start()
    cameraButton.textContent = '关闭摄像头'
    previewButton.hidden = false
    status.textContent = ''
  } catch (error) {
    status.textContent = `摄像头没有启动：${error.message}`
  }
  cameraButton.disabled = false
})

previewButton.addEventListener('click', () => {
  showPreview = !showPreview
  previewButton.textContent = showPreview ? '隐藏画面' : '显示画面'
})

// ———— 看向哪里 ————
// 这里是唯一的“决策”：有人脸就看人脸，没有就看鼠标，都没有就看正前方。
// 工作坊里设计的机制（规则、状态机、分类模型、大模型……）从这里接入：
// 根据 inputs 决定 target，也可以改 style 或 pupilSize 来表达状态。

function decide(inputs) {
  const face = inputs.faces[0]
  if (face) {
    // 画面未镜像：人在画面左边，其实站在屏幕的右边。
    const gain = 1.6
    return pt((0.5 - face.x) * 2 * gain, (face.y - 0.5) * 2 * gain)
  }
  if (inputs.mouse) {
    const dx = inputs.mouse.x - inputs.center.x,
      dy = inputs.mouse.y - inputs.center.y
    const k = 0.95 / Math.max(Math.hypot(dx, dy), 260 * inputs.scale)
    return pt(dx * k, dy * k)
  }
  return pt()
}

// ———— 每帧 ————

function resize() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(innerWidth * dpr)
  canvas.height = Math.round(innerHeight * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}
addEventListener('resize', resize)
resize()

function frame(now) {
  const t = now / 1000
  const w = innerWidth,
    h = innerHeight
  const stage = layout(w, h)

  const inputs = {
    time: t,
    faces: camera.detect(now),
    mouse: mouse.point,
    center: pt(stage.x, stage.y),
    scale: stage.a
  }
  const gaze = look.update(decide(inputs), t)

  ctx.fillStyle = style.background
  ctx.fillRect(0, 0, w, h)
  drawEyes(ctx, twoEyes(stage, gaze.look, gaze.head))
  if (showPreview && camera.running) drawPreview(inputs.faces, w, h)

  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// 右下角的摄像头画面和人脸框，用来检查检测结果。画面镜像显示，方便对照自己。
function drawPreview(faces, w, h) {
  const vw = 200,
    vh = 150,
    x = w - vw - 16,
    y = h - vh - 16
  ctx.save()
  ctx.translate(x + vw, y)
  ctx.scale(-1, 1)
  ctx.drawImage(camera.video, 0, 0, vw, vh)
  ctx.strokeStyle = '#7CFFB2'
  ctx.lineWidth = 2
  for (const f of faces)
    ctx.strokeRect((f.x - f.width / 2) * vw, (f.y - f.height / 2) * vh, f.width * vw, f.height * vh)
  ctx.restore()
}
