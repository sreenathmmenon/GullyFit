import { audioFormat, mediaHelp } from './media-access.mjs'
// Resample once and write a fresh mono PCM clip. No source filename or tag data is sent.
export const hz = 16000
export const clipLimit = 24
export function wave(samples, start, end) {
  const a = Math.round(start * hz),
    b = Math.min(Math.round(end * hz), samples.length)
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < 0 ||
    b - a < hz / 4 ||
    b - a > hz * clipLimit
  )
    throw Error('Choose 0.25 to ' + clipLimit + ' seconds.')
  const size = (b - a) * 2
  const bytes = new ArrayBuffer(44 + size),
    d = new DataView(bytes)
  const text = (index, str) => {
    for (let i = 0; i < str.length; i++) d.setUint8(index + i, str.charCodeAt(i))
  }
  text(0, 'RIFF')
  d.setUint32(4, size + 36, true)
  text(8, 'WAVEfmt ')
  d.setUint32(16, 16, true)
  d.setUint16(20, 1, true)
  d.setUint16(22, 1, true)
  d.setUint32(24, hz, true)
  d.setUint32(28, hz * 2, true)
  d.setUint16(32, 2, true)
  d.setUint16(34, 16, true)
  text(36, 'data')
  d.setUint32(40, size, true)
  for (let i = a; i < b; i++)
    d.setInt16(44 + (i - a) * 2, Math.round(Math.min(1, Math.max(-1, samples[i])) * 32767), true)
  return new Blob([bytes], { type: 'audio/wav' })
}

export async function decode(file) {
  if (!file.size || file.size > 8_000_000) throw Error('Choose audio under 8 MB.')
  const ctx = new OfflineAudioContext(1, 1, hz)
  const buf = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('Cannot read this file. Try WAV or M4A audio.')
  })
  if (buf.duration < 0.25 || buf.duration > 120)
    throw Error('Choose an audio note between a quarter second and two minutes.')
  const data = new Float32Array(buf.length)
  for (let channel = 0; channel < buf.numberOfChannels; channel++) {
    const row = buf.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] += row[i] / buf.numberOfChannels
  }
  return data
}
export function peaks(samples, count = 100) {
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * samples.length) / count),
      end = Math.floor(((i + 1) * samples.length) / count)
    let maximum = 0
    for (let j = start; j < end; j++) maximum = Math.max(maximum, Math.abs(samples[j]))
    return Math.max(3, Math.min(100, Math.sqrt(maximum) * 100))
  })
}
export function player() {
  let context, source
  const stop = () => {
    if (!source) return
    source.onended = null
    source.stop()
    source.disconnect()
    source = null
  }
  return {
    stop,
    close() {
      stop()
      if (context) void context.close()
      context = null
    },
    play(data, start, end, done) {
      stop()
      context ??= new AudioContext()
      if (context.state === 'suspended') void context.resume()
      const buf = context.createBuffer(1, data.length, hz)
      buf.copyToChannel(data, 0)
      source = context.createBufferSource()
      source.buffer = buf
      source.connect(context.destination)
      source.onended = () => {
        source.disconnect()
        source = null
        done()
      }
      const began = context.currentTime
      source.start(0, start, end - start)
      return () => (context ? Math.min(end, start + context.currentTime - began) : end)
    },
  }
}
export function capture(onData, onError) {
  let active,
    stream,
    timer,
    disposed = false
  const release = () => {
    clearTimeout(timer)
    if (stream) stream.getTracks().forEach((t) => t.stop())
    stream = null
  }
  function cancel() {
    if (active) {
      active.onstop = null
      active.onerror = null
      if (active.state !== 'inactive') active.stop()
      active = null
    }
    release()
  }
  return {
    async begin() {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error('No microphone available here. Choose a file or paste the message.')
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (disposed || document.hidden) {
          release()
          throw Error('Open the page to record.')
        }
        const chunks = []
        const mime = audioFormat()
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
        active = recorder
        recorder.ondataavailable = (e) => chunks.push(e.data)
        recorder.onerror = () => {
          cancel()
          onError('Recording stopped unexpectedly.')
        }
        recorder.onstop = () => {
          release()
          active = null
          if (!disposed) onData(new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' }))
        }
        recorder.start()
        timer = setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop()
        }, clipLimit * 1000)
      } catch (e) {
        cancel()
        throw Error(
          mediaHelp(e) + ' Choose a file or paste the message.',
        )
      }
    },
    stop() {
      if (active?.state === 'recording') active.stop()
    },
    cancel,
    dispose() {
      disposed = true
      cancel()
    },
  }
}
