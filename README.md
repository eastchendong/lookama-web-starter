# 目光照相馆 · Lookama

一对会眨眼、歪头、跟你玩憋笑的眼睛。在一分钟里，你每次接招，它都有机会抓拍。结束后可以挑喜欢的照片下载。

- [在线试玩](https://eastchendong.github.io/lookama-web-starter/)

## 本地试玩

在本仓库目录运行，然后打开 <http://localhost:8000/> 并允许摄像头访问。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

对着镜头歪一下头再摆正，或点「开始拍摄」。眼睛先眨一只眼，接下来跟着你的反应走。你回眨，它就换一只眼。你笑了，它会偷瞄或跟你比谁先笑。你歪头，它会跟着歪，也会邀请你换边。几秒没人接招时，眼睛会尝试换个玩法，比如请你把手放到脸旁比耶、用一只手托住脸颊，或把两只手放在脸颊两边做一朵花。拍摄期间可以随时做这些手势。把脸、手腕和手指留在镜头里，动作稍停一下就会抓拍。

可以随时隐藏镜像预览或关闭摄像头。一分钟到就结束拍摄并进入选片，也可以主动提前结束。点击照片即可保存 JPEG。「再拍一组」会保留前一组。视频分析和照片生成都在浏览器本地完成。候选照片暂存在当前页面里，刷新或关闭页面后会消失。

## 课堂可以验证什么

镜头旁的角色先做个表情，能不能让独自拍照的人更愿意抬眼、接招，最后挑到一张想留的照片？可以让同学体验普通倒计时和表情触发抓拍两种拍法，交替安排先后顺序，给每种拍法相同的张数，再让本人选片并说说原因。这是有待试玩验证的设计假设。

- Lee 与 Lee 的 Cheese Cam 在相机上显示表情图标，研究被拍者的面部动作会怎样回应。我们的歪头示范借用了这个思路。[CHI EA 2009](https://doi.org/10.1145/1520340.1520654)
- Adamson 等人的机器人摄影师实验中，幽默互动引出了更多自发微笑，参与者对照片质量的评价仍有分歧。这也是本项目保留实时取景和本人选片的原因。[HRI 2020 论文](https://interactive-machines.gitlab.io/assets/papers/adamson-HRI20.pdf)

## 从哪里改

- `src/booth.js` 管理互动回合、抓拍条件和眼睛的表演。
- `src/expressions.js` 从连续视频帧识别眨眼、微笑和眉部动作。
- `src/hands.js` 用手部关键点和脸框判断手放在哪里，并确认动作已经摆稳。
- `src/camera.js` 在浏览器运行 MediaPipe Face Landmarker 和 Gesture Recognizer，从原始视频帧生成 JPEG。
- `src/main.js` 连接摄像头、画布、气泡和本地选片页。`src/eyes.js` 和 `src/look.js` 负责眼睛绘制与视线缓动。

手部姿势参考了公开整理里的单手托腮和脸旁比耶。[PopDaily 收录的小红书素材](https://popdaily.com/my/article/195674) · [脸旁手势示例](https://k.sina.cn/article_7453035901_1bc3c4d7d00100shcx.html)

基于 [Lookama 工作坊原版](https://github.com/yate-ge/lookama-web-starter)。代码使用 MIT 许可。浏览器从 `vendor/mediapipe/` 加载运行库、[人脸模型](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)和[手势模型](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task)。许可信息见该目录。
