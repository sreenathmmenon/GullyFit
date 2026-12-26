// Session editor tools. Responses stay attached to their originating screen.
const arrows = { L: '←', R: '→', H: '↑' }
function button(label, action, css = '') {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = css
  b.textContent = label
  b.onclick = action
  return b
}
export const drillTools = `<div class="tools">
<details id="finder"><summary>Find a drill</summary>
<label>What do you want to practise?<input id="goalText" maxlength="180" placeholder="More catches above my head"></label>
<small>Only your search goes to Sarvam. Choose a match to replace all six targets.</small>
<button type="button" id="findDrill" class="dark">Find patterns</button>
<div id="drillResults" role="status"></div></details>
<details id="paper"><summary>Read a drill card</summary>
<label>Six numbered rows · Left, Right or High<input type="file" id="cardPhoto" accept="image/png,image/jpeg"></label>
<small>Use a cropped PNG or JPEG without people or personal information. Only the preview goes to Sarvam when you press Read.</small>
<img id="cardThumb" alt="Check the six rows before sending" hidden>
<button type="button" id="readCard" disabled class="dark">Read card</button>
<div id="cardResults" role="status"></div></details></div>`
export const noteTools = `<details class="noteTools"><summary>Dictate a player note</summary>
<small>Record up to 15 seconds in the selected voice language, or choose a recording under 3.9 MB. Check the words before adding them.</small>
<div class="row"><button type="button" id="makeNote">Record note</button><button type="button" hidden id="cancelNote">Discard</button></div>
<label>Audio file<input id="voiceFile" type="file" accept=".wav,.mp4,.m4a,.webm,.ogg"></label>
<audio id="sampleNote" controls hidden></audio>
<button type="button" class="dark" id="sendNote" disabled>Send to Sarvam</button><div id="noteResult" role="status"></div></details>`
function request(root, btn, dest, fn) {
  const start = btn.textContent
  let run = 0
  btn.onclick = async () => {
    const n = ++run
    btn.disabled = true
    btn.textContent = 'Working…'
    dest.textContent = ''
    try {
      const render = await fn()
      if (n === run && root.isConnected) render()
    } catch (e) {
      if (n === run && root.isConnected) dest.textContent = e.message
    } finally {
      if (n === run) {
        btn.disabled = false
        btn.textContent = start
      }
    }
  }
  return () => {
    run++
    btn.textContent = start
    btn.disabled = false
    dest.replaceChildren()
  }
}
export function mountTools({ api, apply, language, notify, isBusy }) {
  const $ = (id) => document.getElementById(id),
    root = $('finder')
  if (!root) return { close() {}, busy: () => false, discard() {} }
  const row = (targets, label, description) => {
    const el = button(
      '',
      () => {
        if (isBusy()) return notify('Finish recording first.')
        apply(targets.slice())
        root.open = $('paper').open = false
      },
      'drillPick',
    )
    const title = document.createElement('b'),
      d = document.createElement('small'),
      seq = document.createElement('strong')
    title.textContent = label
    d.textContent = description
    seq.textContent = targets.map((k) => arrows[k]).join(' ')
    el.append(title, seq, d)
    return el
  }
  const list = $('drillResults'),
    q = $('goalText')
  const resetSearch = request(root, $('findDrill'), list, async () => {
    if (!q.value.trim()) throw Error('Describe the pattern you want.')
    const { matches } = await api('drills', { text: q.value.trim() })
    return () => list.replaceChildren(...matches.map((x) => row(x.targets, x.title, x.description)))
  })
  q.oninput = resetSearch
  q.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      $('findDrill').click()
    }
  }
  const pic = $('cardPhoto'),
    read = $('readCard'),
    card = $('cardResults'),
    thumb = $('cardThumb')
  let image,
    version = 0
  const clearCard = request(root, read, card, async () => {
    const res = await api('card', image)
    return () => {
      card.textContent = 'Compare each row before replacing your six targets.'
      card.append(row(res.targets, 'Use these six', res.words.join(' · ')))
    }
  })
  pic.onchange = async () => {
    const n = ++version
    clearCard()
    image = null
    thumb.hidden = true
    read.disabled = true
    const file = pic.files[0]
    if (!file) return
    try {
      if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 8000000) throw Error()
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const factor = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.round(bitmap.width * factor)
      canvas.height = Math.round(bitmap.height * factor)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.89))
      if (n !== version || !root.isConnected) return
      if (!blob || blob.size > 3000000) throw Error()
      image = blob
      thumb.src = canvas.toDataURL('image/jpeg', 0.89)
      thumb.hidden = false
      read.disabled = false
    } catch {
      if (n === version) card.textContent = 'Choose a smaller PNG or JPEG under 8 MB.'
    }
  }
  const upload = $('voiceFile'),
    mic = $('makeNote'),
    sample = $('sampleNote'),
    send = $('sendNote'),
    output = $('noteResult'),
    cancel = $('cancelNote')
  let blob,
    rec,
    stream,
    timer,
    url,
    epoch = 0,
    pending = false
  const resetNote = request(root, send, output, async () => {
    const result = await api('dictate?lang=' + encodeURIComponent(language()), blob)
    return () => {
      const title = document.createElement('b')
      title.textContent = result.degraded ? 'Raw transcript · check carefully' : 'Check the note'
      const text = document.createElement('p')
      text.textContent = result.text
      output.append(title, text)
      if (result.transcript !== result.text) {
        const raw = document.createElement('small')
        raw.textContent = 'Heard: ' + result.transcript
        output.append(raw)
      }
      output.append(
        button('Add to notes', () => {
          const field = $('instructions'),
            next = [field.value.trim(), result.text].filter(Boolean).join('\n')
          if (next.length > field.maxLength)
            return notify('The combined note exceeds 360 characters. Shorten it first.')
          field.value = next
          field.dispatchEvent(new Event('input'))
          discard()
          field.focus()
        }),
      )
    }
  })
  function resetMic() {
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    rec = null
    pending = false
    mic.textContent = 'Record note'
    upload.disabled = false
  }
  function discard() {
    epoch++
    if (rec?.state === 'recording') {
      rec.onstop = null
      rec.stop()
    }
    resetMic()
    resetNote()
    send.disabled = true
    blob = null
    sample.pause()
    sample.removeAttribute('src')
    sample.hidden = true
    if (url) URL.revokeObjectURL(url)
    url = null
    cancel.hidden = true
    upload.value = ''
  }
  function preview(file) {
    if (!file || file.size > 3900000 || file.size < 100) return notify('Use an audio note under 3.9 MB.')
    const kind = file.type
      .split(';')[0]
      .replace('audio/x-m4a', 'audio/mp4')
      .replace('audio/x-wav', 'audio/wav')
    if (!['audio/wav', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(kind))
      return notify('Choose a WAV, MP4, Ogg or WebM recording.')
    blob = new Blob([file], { type: kind })
    sample.src = url = URL.createObjectURL(blob)
    sample.hidden = send.disabled = false
    cancel.hidden = false
  }
  upload.onchange = () => {
    const f = upload.files[0]
    discard()
    if (f) preview(f)
  }
  cancel.onclick = discard
  mic.onclick = async () => {
    if (rec?.state === 'recording') {
      rec.stop()
      return
    }
    if (pending || isBusy()) return notify('Finish the current recording first.')
    discard()
    pending = true
    upload.disabled = true
    cancel.hidden = false
    const n = epoch
    try {
      const audio = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (n !== epoch || !root.isConnected || document.hidden) {
        audio.getTracks().forEach((t) => t.stop())
        return
      }
      stream = audio
      rec = new MediaRecorder(stream)
      const pieces = [],
        format = () => rec.mimeType
      rec.ondataavailable = (e) => pieces.push(e.data)
      rec.onstop = () => {
        if (n !== epoch) return
        const file = new Blob(pieces, { type: format() })
        resetMic()
        preview(file)
      }
      rec.onerror = () => {
        if (n === epoch) discard()
      }
      rec.start()
      mic.textContent = 'Stop recording'
      timer = setTimeout(() => {
        if (rec?.state === 'recording') rec.stop()
      }, 15000)
    } catch {
      if (n === epoch) {
        discard()
        notify('Microphone unavailable. Choose an audio file or type your note.')
      }
    }
  }
  const abort = () => {
    if (pending) discard()
  }
  mic.closest('details').ontoggle = (e) => {
    if (!e.target.open) abort()
  }
  return { busy: () => pending, close: discard, discard: abort }
}
export function mountTranslation({ api, note, options, language }) {
  const box = document.getElementById('translateNote')
  if (!box) return
  box.innerHTML = `<summary>Translate this note</summary><div class="row"><label>Written in<select id="fromNote">${options}</select></label><label>Read in<select id="toNote">${options}</select></label></div><small>Only this note goes to Sarvam. Targets, rounds and timings stay unchanged. Check the original before practice.</small><button type="button" class="dark">Translate note</button><p role="status"></p>`
  const [from, to] = box.querySelectorAll('select'),
    out = box.querySelector('p')
  from.value = 'en-IN'
  to.value = language === 'en-IN' ? 'hi-IN' : language
  const reset = request(box, box.querySelector('button'), out, async () => {
    if (!note.value.trim()) throw Error('Enter a player note first.')
    const result = await api('translate', {
      text: note.value.trim(),
      source: from.value,
      target: to.value,
    })
    return () => {
      out.lang = to.value
      out.textContent = result.text
    }
  })
  note.oninput = reset
  from.onchange = to.onchange = reset
}
