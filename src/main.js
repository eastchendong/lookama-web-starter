import { Camera } from './camera.js'
import { PhotoBooth } from './booth.js'
import { drawEyes, layout, style, twoEyes } from './eyes.js'
import { HandGuide } from './hand-guide.js'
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
const sessionTime = byId('session-time')
const durationSetting = byId('duration-setting')
const duration = byId('duration')
const review = byId('review')
const studio = byId('studio')
const photos = byId('photos')
const filmstrip = byId('filmstrip')
const shutterFlash = byId('shutter-flash')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const camera = new Camera()
const look = new Look()
const handGuide = new HandGuide()
const booth = new PhotoBooth({ say, capture, finish: showReview })
camera.video.setAttribute('aria-label', '镜像取景')
preview.prepend(camera.video)

let starting = false
let previewWanted = true
let geometry
let bubbleMotion
let flashMotion
const flights = new Set()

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
  sessionTime.hidden = sessionToggle.hidden || !booth.active
  durationSetting.hidden = starting || booth.active
  previewToggle.hidden = !on || reviewing
  preview.hidden = !on || !previewWanted || reviewing
  previewToggle.textContent = previewWanted ? '隐藏画面' : '显示画面'
  previewToggle.setAttribute('aria-expanded', String(!preview.hidden))
  studio.classList.toggle('with-preview', !preview.hidden)
  byId('open-review').hidden = !hasPhotos || reviewing || booth.active || starting
  byId('again').hidden = !reviewing
  byId('clear').hidden = !reviewing
}

function updateTimer(now) {
  const seconds = booth.secondsLeft(now)
  const text = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  if (sessionTime.textContent !== text) sessionTime.textContent = text
}

function updateDuration() {
  booth.setDuration(duration.valueAsNumber)
  const text = booth.duration + ' 秒'
  byId('duration-value').value = text
  duration.setAttribute('aria-valuetext', text)
}

function cancelFlights() {
  for (const flight of flights) flight.cancel()
}

function clearFilmstrip() {
  cancelFlights()
  filmstrip.replaceChildren()
  filmstrip.hidden = true
  studio.classList.remove('with-filmstrip')
}

function startRound(now) {
  booth.start(now, camera.handsReady)
  clearFilmstrip()
  updateTimer(now)
}

function flashShutter() {
  flashMotion?.cancel()
  const quiet = reducedMotion.matches
  shutterFlash.classList.toggle('quiet', quiet)
  flashMotion = shutterFlash.animate(quiet ? [
    { opacity: 0.85 }, { opacity: 0.85, offset: 0.65 }, { opacity: 0 }
  ] : [
    { opacity: 0.06 }, { opacity: 0.5, offset: 0.10 }, { opacity: 0.12, offset: 0.40 }, { opacity: 0 }
  ], { duration: quiet ? 230 : 310, easing: 'ease-out' })
}

function moveIntoFilmstrip(img) {
  const tile = document.createElement('li')
  tile.className = 'film-frame'
  tile.append(img.cloneNode())
  filmstrip.prepend(tile)
  filmstrip.hidden = false
  studio.classList.add('with-filmstrip')
  filmstrip.scrollTop = filmstrip.scrollLeft = 0
  if (reducedMotion.matches) return

  const target = tile.getBoundingClientRect()
  const source = (preview.hidden ? stage : preview).getBoundingClientRect()
  if (!target.width || !source.width) return
  const x = source.left + source.width / 2 - (target.left + target.width / 2)
  const y = source.top + source.height * (preview.hidden ? 0.74 : 0.5) - (target.top + target.height / 2)
  const flyingTile = document.createElement('div')
  flyingTile.className = 'film-frame film-flight'
  flyingTile.setAttribute('aria-hidden', 'true')
  const flyingImage = img.cloneNode()
  flyingImage.loading = 'eager'
  flyingTile.append(flyingImage)
  Object.assign(flyingTile.style, {
    left: target.left + 'px', top: target.top + 'px', width: target.width + 'px', height: target.height + 'px'
  })
  document.body.append(flyingTile)
  tile.classList.add('arriving')

  const flight = flyingTile.animate([
    { transform: 'translate(' + x + 'px,' + y + 'px) rotate(4deg) scale(1.48)', opacity: 0.65 },
    { transform: 'translate(' + x * 0.48 + 'px,' + (y * 0.48 - 16) + 'px) rotate(-3deg) scale(1.15)', offset: 0.52 },
    { transform: 'none', opacity: 1 }
  ], { duration: 560, easing: 'cubic-bezier(.24,.7,.24,1)', fill: 'both' })
  flights.add(flight)
  const finish = () => {
    flyingTile.remove()
    tile.classList.remove('arriving')
    flights.delete(flight)
  }
  flight.finished.then(finish, finish)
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
  img.loading = 'lazy'
  img.src = url
  img.alt = label
  const caption = document.createElement('span')
  caption.textContent = label
  const save = document.createElement('span')
  save.textContent = '保存 ↓'
  caption.append(save)
  link.append(img, caption)
  photos.append(link)
  flashShutter()
  moveIntoFilmstrip(img)
  return true
}

function stopCamera() {
  cancelFlights()
  camera.stop()
  booth.reset()
  say('', 'idle')
  syncControls()
}

function showReview() {
  stopCamera()
  if (!photos.childElementCount) {
    say('这轮还没抓到一张。再玩的话，把镜头打开就好。', 'idle')
    return
  }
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
    if (startSet) {
      startRound(performance.now() / 1000)
    }
  } catch (error) {
    stopCamera()
    say(error.name === 'NotAllowedError' ? '请允许使用摄像头，再试一次。' : '摄像头没连上。检查一下，再试试。', 'error')
  } finally {
    starting = false
    syncControls()
  }
}

cameraToggle.addEventListener('click', () => camera.running ? stopCamera() : startCamera())
duration.addEventListener('input', updateDuration)
previewToggle.addEventListener('click', () => {
  previewWanted = !previewWanted
  syncControls()
})
sessionToggle.addEventListener('click', () => {
  if (booth.active) showReview()
  else startRound(performance.now() / 1000)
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
  clearFilmstrip()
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
    const time = now / 1000
    if (camera.running) {
      const wasActive = booth.active
      const face = camera.detect(now, booth.active)[0]
      booth.update(face, time, camera.handsReady)
      if (!wasActive && booth.active) clearFilmstrip()
      if (wasActive !== booth.active) syncControls()
      if (booth.active) updateTimer(time)
    }
    if (geometry) {
      const pose = booth.pose(time, reducedMotion.matches)
      const gaze = look.update(pose.target, time)
      ctx.clearRect(0, 0, stage.clientWidth, stage.clientHeight)
      ctx.save()
      ctx.translate(geometry.x, geometry.y)
      ctx.rotate(pose.tilt)
      ctx.translate(-geometry.x, -geometry.y)
      drawEyes(ctx, twoEyes(geometry, gaze.look, gaze.head, pose.pupil), style, pose)
      ctx.restore()
      handGuide.draw(ctx, geometry, pose.handPose, time, reducedMotion.matches)
    }
  }
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(stage)
resize()
updateDuration()
startCamera()
requestAnimationFrame(frame)
