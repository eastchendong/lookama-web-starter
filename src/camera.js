// 摄像头脸部和手部识别使用 vendor/ 中的 MediaPipe 模型。
// 每帧返回检测到的人脸，坐标已归一化到 0–1（以画面左上角为原点，未镜像）。

import { FaceLandmarker, FilesetResolver, GestureRecognizer } from '../vendor/mediapipe/vision_bundle.mjs'
import { classifyHandPose } from './hands.js'

export class Camera {
  video = document.createElement('video')
  detector = null
  handDetector = null
  handSample = null
  faces = [] // 归一化的脸框、头部倾角，以及当前视频帧的表情分数
  lastTime = -1

  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
      audio: false
    })
    this.video.srcObject = stream
    this.video.muted = true
    this.video.playsInline = true
    await this.video.play()
    const handModel = fetch(new URL('../vendor/mediapipe/models/gesture_recognizer.task', import.meta.url))
      .then(async response => {
        if (!response.ok) throw new Error('Hand model download failed: ' + response.status)
        return new Uint8Array(await response.arrayBuffer())
      })
      .catch(error => {
        console.warn('Hand tracking could not start.', error)
        return null
      })
    const vision = await FilesetResolver.forVisionTasks(
      new URL('../vendor/mediapipe/wasm', import.meta.url).href
    )
    this.detector = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: new URL(
          '../vendor/mediapipe/models/face_landmarker.task',
          import.meta.url
        ).href
      },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true
    })
    void this.loadHands(vision, stream, handModel)
  }

  async loadHands(vision, stream, model) {
    try {
      const modelAssetBuffer = await model
      if (!modelAssetBuffer || this.video.srcObject !== stream) return
      const detector = await GestureRecognizer.createFromOptions(vision, {
        baseOptions: { modelAssetBuffer },
        runningMode: 'VIDEO',
        numHands: 2
      })
      if (this.video.srcObject === stream) this.handDetector = detector
      else detector.close()
    } catch (error) {
      console.warn('Hand tracking could not start.', error)
    }
  }

  get handsReady() {
    return this.handDetector !== null
  }

  get running() {
    return this.detector !== null
  }

  // 在每一帧调用。视频没有新画面时沿用上一次的结果。
  detect(now = performance.now(), shooting = false) {
    if (!this.detector || this.video.readyState < 2) return this.faces
    const time = this.video.currentTime
    if (time === this.lastTime) return this.faces
    this.lastTime = time
    const w = this.video.videoWidth,
      h = this.video.videoHeight
    const result = this.detector.detectForVideo(this.video, now)
    this.faces = result.faceLandmarks.map((points, index) => {
      let left = 1, right = 0, top = 1, bottom = 0
      for (const point of points) {
        left = Math.min(left, point.x)
        right = Math.max(right, point.x)
        top = Math.min(top, point.y)
        bottom = Math.max(bottom, point.y)
      }
      const scores = Object.fromEntries(
        (result.faceBlendshapes[index]?.categories ?? []).map(c => [c.categoryName, c.score])
      )
      const rightEye = points[33], leftEye = points[263]
      return {
        x: (left + right) / 2, y: (top + bottom) / 2,
        width: right - left, height: bottom - top,
        roll: -Math.atan2((leftEye.y - rightEye.y) * h, (leftEye.x - rightEye.x) * w),
        sampleTime: time,
        scores
      }
    })
    const face = this.faces[0]
    if (face && this.handDetector) {
      // 手势保持比眨眼长，降低手部推理频率，留出绘制和人脸识别的时间。
      if (!this.handSample || time - this.handSample.sampleTime >= (shooting ? 0.075 : 0.16)) {
        try {
          const result = this.handDetector.recognizeForVideo(this.video, now)
          this.handSample = { pose: classifyHandPose(result, face), sampleTime: time }
        } catch (error) {
          this.handDetector.close()
          this.handDetector = null
          this.handSample = null
          console.warn('Hand tracking stopped.', error)
        }
      }
      face.handSample = this.handSample
    } else this.handSample = null
    return this.faces
  }

  snapshot() {
    if (!this.running || this.video.readyState < 2 || !this.video.videoWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = this.video.videoWidth
    canvas.height = this.video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(this.video, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.92)
  }

  stop() {
    this.video.srcObject?.getTracks().forEach((track) => track.stop())
    this.video.srcObject = null
    this.detector?.close()
    this.detector = null
    this.handDetector?.close()
    this.handDetector = null
    this.handSample = null
    this.faces = []
    this.lastTime = -1
  }
}
