import { Camera } from './camera.js'
import { PhotoBooth } from './booth.js'
import { drawEyes, layout, style, twoEyes } from './eyes.js'
import { Look } from './look.js'

const byId = id => document.getElementById(id)
const stage = byId('stage')
const ctx = stage.getContext('2d')
const speech = byId('speech')
const line = byId('line')
const preview = byId('preview')
const cameraToggle = byId('camera-toggle')
const previewToggle = byId('preview-toggle')
const sessionToggle = byId('session-toggle')
const review = byId('review')
const studio = byId('studio')
const photos = byId('photos')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const camera = new Camera()
const look = new Look()
const booth = new PhotoBooth({ say, capture, finish: showReview })
camera.video.setAttribute('aria-label', '镜像取景')
preview.prepend(camera.video)

let starting = false
let previewWanted = true
let geometry
let bubbleMotion

function say(text, mood) {
  if (text === line.textContent && speech.dataset.scene === mood) return
  line.textContent = text
  speech.dataset.scene = mood
  speech.classList.toggle('silent', !text)
  bubbleMotion?.cancel()
  if (text && !reducedMotion.matches) {
    bubbleMotion = line.animate([
      { opacity: 0.4, transform: 'translateY(4px) scale(.98)' },
      { opacity: 1, transform: 'none' }
    ], { duration: 260, easing: 'ease-out' })
  }
}

function syncControls() {
  const on = camera.running
  const reviewing = !review.hidden
  const hasPhotos = photos.childElementCount > 0
  cameraToggle.hidden = reviewing
  cameraToggle.disabled = starting
  cameraToggle.dataset.on = String(on)
  cameraToggle.textContent = starting ? '正在开启…' : on ? '关闭摄像头' : '开启摄像头'
  cameraToggle.classList.toggle('primary', !on)
  sessionToggle.hidden = !on || reviewing
  sessionToggle.textContent = booth.active ? '结束拍摄' : '开始拍摄'
  sessionToggle.classList.toggle('primary', !booth.active)
  previewToggle.hidden = !on || reviewing
  preview.hidden = !on || !previewWanted || reviewing
  previewToggle.textContent = previewWanted ? '隐藏画面' : '显示画面'
  previewToggle.setAttribute('aria-expanded', String(!preview.hidden))
  studio.classList.toggle('with-preview', !preview.hidden)
  byId('open-review').hidden = !hasPhotos || reviewing || booth.active || starting
  byId('again').hidden = !reviewing
  byId('clear').hidden = !reviewing
}

function capture(label) {
  const url = camera.snapshot()
  if (!url) return false
  const number = String(photos.childElementCount + 1).padStart(2, '0')
  const link = document.createElement('a')
  link.href = url
  link.download = 'lookama-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + number + '.jpg'
  link.setAttribute('aria-label', '保存第 ' + number + ' 张，' + label)
  const img = new Image()
  img.src = url
  img.alt = label
  const caption = document.createElement('span')
  caption.textContent = label
  const save = document.createElement('span')
  save.textContent = '保存 ↓'
  caption.append(save)
  link.append(img, caption)
  photos.append(link)
  if (!reducedMotion.matches) {
    preview.animate([{ filter: 'brightness(1.45)' }, { filter: 'none' }], { duration: 280 })
  }
  return true
}

function stopCamera() {
  camera.stop()
  booth.reset()
  say('', 'idle')
  syncControls()
}

function showReview() {
  stopCamera()
  if (!photos.childElementCount) return
  studio.hidden = true
  review.hidden = false
  syncControls()
  byId('review-title').focus()
}

async function startCamera(startSet = false) {
  if (starting || camera.running) return
  starting = true
  say('', 'idle')
  syncControls()
  try {
    await camera.start()
    const track = camera.video.srcObject.getVideoTracks()[0]
    if (track.readyState === 'ended') throw new Error('Camera ended during startup')
    track.addEventListener('ended', () => {
      if (camera.video.srcObject?.getVideoTracks()[0] !== track) return
      if (photos.childElementCount) showReview()
      else stopCamera()
    }, { once: true })
    const ratio = camera.video.videoWidth / camera.video.videoHeight
    preview.style.setProperty('--max-preview-width', (21 * ratio) + 'svh')
    if (startSet) booth.start()
  } catch (error) {
    stopCamera()
    say(error.name === 'NotAllowedError' ? '请允许使用摄像头，再试一次。' : '摄像头没连上。检查一下，再试试。', 'error')
  } finally {
    starting = false
    syncControls()
  }
}

cameraToggle.addEventListener('click', () => camera.running ? stopCamera() : startCamera())
previewToggle.addEventListener('click', () => {
  previewWanted = !previewWanted
  syncControls()
})
sessionToggle.addEventListener('click', () => {
  if (booth.active) showReview()
  else booth.start()
  syncControls()
})
byId('open-review').addEventListener('click', showReview)
byId('again').addEventListener('click', () => {
  review.hidden = true
  studio.hidden = false
  startCamera(true)
})
byId('clear').addEventListener('click', () => {
  if (!window.confirm('清空本页的候选照片？已经下载的照片会保留。')) return
  photos.replaceChildren()
  review.hidden = true
  studio.hidden = false
  syncControls()
  cameraToggle.focus()
})

function resize() {
  if (!stage.clientWidth || !stage.clientHeight) return
  const dpr = window.devicePixelRatio || 1
  stage.width = Math.round(stage.clientWidth * dpr)
  stage.height = Math.round(stage.clientHeight * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  geometry = layout(stage.clientWidth, stage.clientHeight, 0.94)
  geometry.y = stage.clientHeight * 0.54
  speech.style.bottom = stage.clientHeight - geometry.y + 52 * geometry.a + 16 + 'px'
}

function frame(now) {
  if (review.hidden && !document.hidden) {
    if (camera.running) {
      const wasActive = booth.active
      booth.update(camera.detect(now)[0], now / 1000)
      if (wasActive !== booth.active) syncControls()
    }
    if (geometry) {
      const pose = booth.pose(now / 1000, reducedMotion.matches)
      const gaze = look.update(pose.target, now / 1000)
      ctx.clearRect(0, 0, stage.clientWidth, stage.clientHeight)
      ctx.save()
      ctx.translate(geometry.x, geometry.y)
      ctx.rotate(pose.tilt)
      ctx.translate(-geometry.x, -geometry.y)
      drawEyes(ctx, twoEyes(geometry, gaze.look, gaze.head, pose.pupil), style, pose)
      ctx.restore()
    }
  }
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(stage)
resize()
startCamera()
requestAnimationFrame(frame)
