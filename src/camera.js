// 摄像头人脸检测：MediaPipe Face Detector，模型和运行库都在 vendor/ 里，不需要联网下载。
// 每帧返回检测到的人脸，坐标已归一化到 0–1（以画面左上角为原点，未镜像）。

import { FaceDetector, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs'

export class Camera {
  video = document.createElement('video')
  detector = null
  faces = [] // [{ x, y, width, height, score }]，x、y 是人脸框中心
  lastTime = -1

  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' },
      audio: false
    })
    this.video.srcObject = stream
    this.video.muted = true
    this.video.playsInline = true
    await this.video.play()
    const vision = await FilesetResolver.forVisionTasks(
      new URL('../vendor/mediapipe/wasm', import.meta.url).href
    )
    this.detector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: new URL(
          '../vendor/mediapipe/models/blaze_face_short_range.tflite',
          import.meta.url
        ).href
      },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.5
    })
  }

  get running() {
    return this.detector !== null
  }

  // 在每一帧调用。视频没有新画面时沿用上一次的结果。
  detect(now = performance.now()) {
    if (!this.detector || this.video.readyState < 2) return this.faces
    const time = this.video.currentTime
    if (time === this.lastTime) return this.faces
    this.lastTime = time
    const w = this.video.videoWidth,
      h = this.video.videoHeight
    const result = this.detector.detectForVideo(this.video, now)
    this.faces = result.detections.map((d) => {
      const b = d.boundingBox
      return {
        x: (b.originX + b.width / 2) / w,
        y: (b.originY + b.height / 2) / h,
        width: b.width / w,
        height: b.height / h,
        score: d.categories[0]?.score ?? 0
      }
    })
    return this.faces
  }

  stop() {
    this.video.srcObject?.getTracks().forEach((track) => track.stop())
    this.detector?.close()
    this.detector = null
    this.faces = []
  }
}
