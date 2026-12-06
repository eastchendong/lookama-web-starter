# Lookama Web Starter

一对会看人的眼睛：打开摄像头，眼睛跟着你的脸转；不开摄像头，跟着鼠标转。

这是 [Lookama](https://github.com/yate-ge/Lookama) 的网页精简版，给 Agent 虚拟形象交互的工作坊做起点。只保留了双眼的画法（两只眼睛贴在球面上，转头时有透视变形）和视线的缓动（眼珠快速跳到目标，头部稍慢跟上）。表情、眨眼、情绪、空闲动作和 Lookama 自己的交互机制都去掉了，留给你们自己设计。

在线试用：<https://yate-ge.github.io/lookama-web-starter/>

## 运行

不需要安装依赖，任意静态服务器都可以。摄像头只在 `localhost` 或 HTTPS 下可用，直接双击打开 `index.html` 不行。

```sh
cd lookama-web-starter
python3 -m http.server 8000
```

然后在浏览器打开 <http://localhost:8000>，点左下角「开启摄像头」。开启后可以点「显示画面」检查人脸框。

人脸检测用的 MediaPipe 运行库和模型已经放在 `vendor/` 里，不需要访问 Google 或 CDN。

## 文件

| 文件 | 内容 |
|---|---|
| `src/main.js` | 读取输入、决定看哪里、每帧绘制。**从这里开始改** |
| `src/eyes.js` | 双眼的几何和绘制，颜色和眼珠大小在 `style` 里 |
| `src/look.js` | 视线缓动：眼珠扫视、头部跟随 |
| `src/camera.js` | 摄像头和人脸检测，输出归一化的人脸位置 |
| `src/math.js` | 矩阵和三维朝向的小工具 |

## 从哪里接入你的机制

`src/main.js` 里的 `decide(inputs)` 是唯一的决策：有人脸看人脸，没有就看鼠标。它每帧拿到

```js
inputs = {
  time,    // 秒
  faces,   // [{ x, y, width, height, score }]，0–1，画面未镜像
  mouse,   // 鼠标位置（像素）或 null
  center,  // 眼睛中心（像素）
  scale    // 眼睛的缩放
}
```

返回眼睛要看的方向 `{ x, y }`（向右、向下为正，大致在 -1 到 1 之间）。要表达状态，可以改 `style.eye`、`style.pupil`，或给 `twoEyes()` 传不同的 `pupilSize`。

几种常见的接法，从简单到复杂：

- **规则**：在 `decide()` 里写 if else，比如人脸很大（`face.width > 0.4`，离得近）时看向别处。
- **状态机**：在 `decide()` 外面记一个 `state`（如 `idle`、`noticing`、`engaged`），按输入和停留时间切换，每个状态对应一种看法。
- **更多感知**：MediaPipe 还有 Face Landmarker（头部朝向、视线、表情）、Hand Landmarker、Pose Landmarker，换掉 `camera.js` 里的检测器即可；手机上还可以用 `DeviceOrientationEvent` 读重力感应。
- **意图分类**：用 Teachable Machine 等工具训练一个分类模型，把分类结果作为 `inputs` 的一项。
- **大模型理解**：定时把画面或事件发给多模态大模型，让它判断情境，返回一个状态名再交给状态机。注意不要把 API key 写进前端代码或提交到仓库。

## 许可

代码以 MIT 许可发布，几何与缓动取自 Lookama。`vendor/mediapipe/` 为 Google MediaPipe，按 Apache 2.0 许可分发，见该目录下的 LICENSE。
