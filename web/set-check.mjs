import { decode, wave, hz } from './message-audio.mjs'
import { audioFormat, mediaHelp } from './media-access.mjs'

export function bindCheck(board, lang, online) {
  if (!board) return
  const panel = document.createElement('details')
  panel.className = 'setQuestion'
  panel.innerHTML = `<summary>Ask about your last set</summary>
    <p>Say what you finished in one short sentence, like “I did eight out of ten reps.”</p>
    <small>Only Send voice note shares this clip and language with Sarvam Voice Agents. Check the numbers yourself. Your log won’t change.</small>
    <div class="actions"><button class="ghost" type="button">Record</button>
    <button class="link" type="button">Choose audio</button></div>
    <input type="file" accept="audio/*" hidden>
    <audio controls hidden aria-label="Voice note preview"></audio>
    <div class="actions" hidden><button class="primary" type="button">Send voice note</button>
    <button class="link" type="button">Discard</button></div>
    <p role="status"></p><p hidden></p><audio controls hidden aria-label="Coach reply"></audio>`
  board.querySelector('gf-set-guide').after(panel)
  const [record, choose, send, discard] = panel.querySelectorAll('button')
  const [preview, answer] = panel.querySelectorAll('audio')
  const [, status, reply] = panel.querySelectorAll('p')
  const file = panel.querySelector('input')
  let note, recorder, stream, timer, revision = 0
  const live = id => id === revision && panel.isConnected && panel.open
  const release = () => {
    clearTimeout(timer)
    stream?.getTracks().forEach(t => t.stop())
    stream = null
    recorder = null
    record.textContent = 'Record'
  }
  const clear = () => {
    revision++
    release()
    for (const audio of [preview, answer]) {
      audio.pause()
      if (audio.src) URL.revokeObjectURL(audio.src)
      audio.removeAttribute('src')
      audio.hidden = true
    }
    note = null
    file.value = status.textContent = reply.textContent = ''
    reply.hidden = send.parentElement.hidden = true
    record.disabled = choose.disabled = send.disabled = discard.disabled = false
  }
  const ready = async (blob, id) => {
    if (!live(id)) return
    record.disabled = choose.disabled = true
    status.textContent = 'Checking audio…'
    try {
      const samples = await decode(blob)
      if (!live(id)) return
      if (samples.length > hz * 10 || samples.length < hz / 2)
        throw Error('Choose a note between half a second and ten seconds.')
      note = wave(samples, 0, samples.length / hz)
      preview.src = URL.createObjectURL(note)
      preview.hidden = send.parentElement.hidden = false
      status.textContent = 'Listen before sending.'
    } catch (error) {
      if (live(id)) status.textContent = error.message
    } finally {
      if (live(id)) record.disabled = choose.disabled = false
    }
  }
  choose.onclick = () => file.click()
  file.onchange = () => {
    const clip = file.files[0]
    if (!clip) return
    clear()
    void ready(clip, revision)
  }
  discard.onclick = clear
  record.onclick = async () => {
    if (recorder?.state === 'recording') {
      recorder.stop()
      return
    }
    clear()
    const id = revision
    try {
      const type = audioFormat()
      if (!type || !navigator.mediaDevices?.getUserMedia) throw Error()
      record.disabled = choose.disabled = true
      const source = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!live(id) || document.hidden) {
        source.getTracks().forEach(t => t.stop())
        return
      }
      stream = source
      recorder = new MediaRecorder(source, { mimeType: type })
      const chunks = []
      recorder.ondataavailable = e => chunks.push(e.data)
      recorder.onstop = () => {
        if (!live(id)) return
        release()
        void ready(new Blob(chunks, { type }), id)
      }
      recorder.start()
      record.disabled = false
      record.textContent = 'Stop'
      status.textContent = 'Recording up to 9 seconds…'
      timer = setTimeout(() => {
        if (recorder?.state === 'recording') recorder.stop()
      }, 9000)
    } catch (e) {
      if (live(id)) {
        clear()
        status.textContent = mediaHelp(e) + ' You can also choose audio.'
      }
    }
  }
  send.onclick = async () => {
    if (!note || send.disabled) return
    if (!navigator.onLine) {
      status.textContent = 'Reconnect to send. You can still use the offline guide.'
      return
    }
    const id = revision
    preview.pause()
    record.disabled = choose.disabled = send.disabled = discard.disabled = true
    status.textContent = 'Checking your set. The spoken reply can take up to 40 seconds…'
    try {
      const result = await online('coach/set-check?lang=' + encodeURIComponent(lang), note)
      if (!live(id)) return
      clear()
      status.textContent = 'Heard “' + result.heard + '”'
      reply.textContent = result.reply
      reply.lang = lang === 'od-IN' ? 'or-IN' : lang
      reply.hidden = false
      if (result.audio) {
        const bytes = Uint8Array.from(atob(result.audio), c => c.charCodeAt(0))
        answer.src = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
        answer.hidden = false
      }
    } catch (e) {
      if (live(id)) {
        status.textContent = e.message
        record.disabled = choose.disabled = send.disabled = discard.disabled = false
      }
    }
  }
  panel.ontoggle = () => { if (!panel.open) clear() }
  const dialog = panel.closest('dialog')
  const hide = () => { if (document.hidden) clear() }
  document.addEventListener('visibilitychange', hide)
  dialog?.addEventListener('close', () => {
    document.removeEventListener('visibilitychange', hide)
    clear()
  }, { once: true })
}
