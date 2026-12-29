let model
onmessage = async ({ data }) => {
  try {
    if (data === 'init') {
      const { PoseLandmarker, FilesetResolver } = await import('./vision/vision_bundle.mjs')
      const wasm = await FilesetResolver.forVisionTasks('/vision/wasm')
      model = await PoseLandmarker.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: '/assets/pose.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 2,
        minPoseDetectionConfidence: 0.48,
        minTrackingConfidence: 0.48,
      })
      postMessage('ready')
    } else {
      const poses = model.detectForVideo(data.img, data.time).landmarks
      postMessage({ poses, time: data.time })
    }
  } catch (e) {
    console.error(e.message)
    postMessage('error')
  } finally {
    data?.img?.close()
  }
}
