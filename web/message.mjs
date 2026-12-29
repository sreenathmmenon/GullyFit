import { readMessage, asPlan } from './message-plan.mjs'
import { hz, clipLimit, decode, wave, peaks, player, capture } from './message-audio.mjs'
import { liftLabel, units } from './lift-languages.mjs'
import { still, oneSide } from './kinetics/player.mjs'

const fmt = (n) => Number(n.toFixed(2)) + 's'
const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's')
function prescription(steps) {
  const groups = []
  for (const { kg, reps } of steps) {
    const last = groups.at(-1)
    if (last && last.kg === kg) last.reps.push(reps)
    else groups.push({ kg, reps: [reps] })
  }
  return groups
    .map(({ kg, reps }) => {
      const same = new Set(reps).size === 1
      const amount = kg === null ? 'Choose kg' : kg === 0 ? 'Bodyweight' : kg + ' kg total'
      return `<div class="msgDose"><b>${same ? reps.length + ' × ' + reps[0] : reps.join(', ') + ' reps'}</b><span>${amount}</span></div>`
    })
    .join('')
}
export function openMessage({ page, ex, weighted, b, ic, esc, api, editPlan, names }) {
  page(
    'library',
    `<div class="msgPage">
 ${b('library', ic('back') + ' Workouts', 'link')}
 <div class="heading"><h1>From a message</h1></div>
 <div class="msgCols"><section class="box msgSource">
 <div class="msgBetween"><h2>Workout instructions</h2><span id="msgLanguage"></span></div>
 <p>Paste a routine or bring in a voice note. Check the targets before you train.</p>
 <div class="msgActions" id="msgActions"><button id="msgMic" class="ghost">${ic('mic')} Record</button>
 <button class="ghost" id="msgChoose">${ic('bars')} Open audio</button>
 <input type="file" id="msgFile" hidden accept="audio/*,.m4a,.opus,.webm"></div>
 <div id="msgCapture" hidden><span role="timer" id="msgClock"></span><button class="ghost" id="msgStop">Stop</button><button id="msgCancel" class="link">Discard</button></div>
 <div id="msgSound" hidden>
 <div class="msgBetween"><b id="msgSelection"></b><button class="link" id="msgClear">Remove audio</button></div>
 <div class="msgTrim"><div class="msgWave" aria-hidden="true" id="msgWave"></div><i id="msgPosition" hidden></i></div>
 <input type="range" id="msgSlide" min="0" step="0.01" aria-label="Move audio selection" hidden>
 <div class="msgRange"><label>Start · sec<input type="number" step=".01" min="0" id="msgFrom"></label><label>End · sec<input type="number" step=".01" min="0" id="msgTo"></label>
 <button class="ghost" id="msgPlay">Preview</button></div>
 <small>Choose up to ${clipLimit} seconds. Only the selected audio goes to Sarvam when you transcribe.</small>
 <div class="msgActions"><button id="msgTranscribe" class="primary">Transcribe</button><button class="ghost" id="msgNext">Next clip</button></div>
 <div id="msgWords"></div></div>
 <div id="msgAudioStatus" role="status"></div>
 <label for="msgText">Message</label>
 <textarea id="msgText" maxlength="2600" rows="5" dir="auto" spellcheck="false"></textarea>
 <div class="msgBetween"><small>Text parsing runs locally</small><button id="msgUndo" class="link" hidden>Undo transcript</button></div>
 <details id="msgHelp"><summary>How to write a routine</summary>
 <p>Put one exercise on each line. Start with its library name. Use total kg unless you specify a pair.</p>
 <ul><li>Bench press 3 × 8 @ 40 kg</li><li>Push-ups 2 sets of 10</li><li>Deadlift 50 kg × 6,6 + 55 kg × 4</li><li>DB bench 2×12.5 kg × 10,8</li></ul>
 <p>To alternate two exercises, prefix their lines with A1 and A2. Add “rest 90 seconds” at the end of the second line.</p>
 <p>Audio stays in this tab until you leave or remove it. Use recordings you have permission to share. Omit personal details.</p></details>
 </section>
 <section class="box msgTargets">
 <div class="msgBetween"><h2>Training targets</h2><small id="msgCount" role="status"></small></div>
 <div id="msgRows"></div>
 <div id="msgFinish" hidden>
 <div class="msgSettings"><label>Workout name<input maxlength="60" id="msgName"></label>
 <label>Default rest · sec<input type="number" min="0" max="300" value="60" id="msgRest"></label></div>
 <p class="msgFoot">Adjust individual sets in the plan. Reps count toward progress only when you log them.</p>
 <button id="msgOpen" class="primary wide">Open workout plan ${ic('next')}</button>
 <div role="alert" id="msgError"></div></div></section></div></div>`,
  )
  const get = (id) => document.getElementById('msg' + id)
  const root = get('Text'),
    language = document.getElementById('language')
  const audio = player()
  let rows = [],
    data = null,
    timings = [],
    offset = 0,
    clipEnd = 0,
    undo = null,
    editingName = false
  let status = 'idle',
    disposed = false,
    playing = null,
    clockTimer = null,
    token = 0
  const attached = () => !disposed && root.isConnected
  function draw() {
    rows = readMessage(root.value, ex, weighted)
    const errors = rows.filter((r) => r.error)
    const total = rows.reduce((n, r) => n + (r.steps?.length || 0), 0)
    get('Count').textContent = errors.length
      ? errors.length + ' to check'
      : total
        ? plural(rows.length, 'exercise') + ' · ' + plural(total, 'set')
        : ''
    get('Rows').innerHTML =
      rows
        .map((r, i) => {
          const correction = `<button class="link" data-fix="${i}" aria-label="Edit instruction ${i + 1}">Edit text</button>`
          if (r.error)
            return `<article class="msgFault"><div class="msgBetween"><b>Check instruction ${i + 1}</b>${correction}</div><q dir="auto">${esc(r.text)}</q><p>${esc(r.error)}</p>${r.suggestion ? `<button type="button" class="ghost wide" data-replace="${i}">Use ${esc(ex[r.suggestion.id][0])} · ${esc(r.suggestion.name)}</button>` : ''}</article>`
          const move = ex[r.id],
            img = move[4] ? '/demos/' + r.id + '.jpg' : still(r.id)
          const rest = r.paired
            ? 'Alternate with next'
            : r.rest == null
              ? 'Default rest'
              : r.rest + 's rest'
          const number = r.tag ? r.tag.toUpperCase() : String(i + 1).padStart(2, '0')
          return `<article class="msgTarget">
       <div class="msgMovement"><img src="${esc(img)}" alt=""><div><small>${number} · ${esc(move[2])}${oneSide(r.id) ? ' · Each side' : ''}</small><h3>${esc(move[0])}</h3></div></div>
       ${prescription(r.steps)}<div class="msgBetween"><small>${rest}</small>${correction}</div></article>`
        })
        .join('') ||
      `<div class="msgBlank">${ic('stack')}<h3>Start with an exercise name</h3><p>Use the name, sets and reps. Add weight and rest if your plan specifies them.</p></div>`
    get('Finish').hidden = !rows.length
    get('Error').textContent = ''
    if (!editingName)
      get('Name').value = rows
        .filter((r) => r.id)
        .slice(0, 2)
        .map((r) => ex[r.id][0])
        .join(' & ')
        .slice(0, 60)
    range()
    get('Undo').textContent = undo?.fix ? 'Undo name change' : 'Undo transcript'
    get('Undo').hidden = !undo || root.value !== undo.after
    get('Open').disabled = !rows.length || !!errors.length || status !== 'idle'
  }
  function languageChange() {
    const lang = language.value
    get('Language').textContent = names[lang]
    root.placeholder = `${liftLabel('bench', lang) || 'Bench press'} 3 × 8 @ 40 ${units[lang]}\n${liftLabel('push', lang) || 'Push-ups'} 2 × 10`
    root.lang = lang
    range()
    if (!data && status !== 'sending')
      get('Transcribe').textContent = 'Transcribe in ' + names[lang]
  }
  root.oninput = () => {
    if (!data && status === 'idle') warn('')
    undo = null
    draw()
  }
  get('Name').oninput = () => {
    editingName = true
  }
  get('Undo').onclick = () => {
    if (undo && root.value === undo.after) root.value = undo.before
    undo = null
    draw()
    root.focus()
  }
  get('Rows').onclick = (e) => {
    const replace = e.target.closest('[data-replace]')
    if (replace) {
      const i = Number(replace.dataset.replace)
      const { start, suggestion } = rows[i]
      const before = root.value
      if (!suggestion || !before.startsWith(suggestion.original, start)) return
      const after =
        before.slice(0, start) + suggestion.name + before.slice(start + suggestion.original.length)
      if (after.length > root.maxLength) {
        warn('Shorten the message first.')
        return
      }
      undo = { before, after, fix: true }
      root.value = after
      draw()
      get('Rows')
        .querySelector('[data-fix="' + i + '"]')
        ?.focus({ preventScroll: true })
      return
    }
    const button = e.target.closest('[data-fix]')
    if (!button) return
    const r = rows[Number(button.dataset.fix)]
    root.focus()
    root.setSelectionRange(r.start, r.end)
    root.scrollIntoView({ block: 'center' })
  }
  get('Open').onclick = () => {
    try {
      const plan = asPlan(rows, get('Name').value, get('Rest').valueAsNumber)
      stop()
      editPlan({ ...plan, fromMessage: true })
    } catch (e) {
      get('Error').textContent = e.message
    }
  }
  function warn(text) {
    if (attached()) get('AudioStatus').textContent = text
  }
  let frame,
    submitted = null
  function stop() {
    cancelAnimationFrame(frame)
    if (attached()) get('Position').hidden = true
    audio.stop()
    if (playing) {
      playing.removeAttribute('aria-pressed')
      playing = null
    }
    if (attached()) get('Play').textContent = 'Preview'
  }
  function play(start, end, button) {
    const paused = playing === button
    stop()
    if (paused) return
    try {
      const current = audio.play(data, start, end, () => {
        if (attached()) stop()
      })
      const paint = () => {
        if (!attached() || !data) return
        const cursor = get('Position')
        cursor.hidden = false
        cursor.style.left = ((current() * hz) / data.length) * 100 + '%'
        frame = requestAnimationFrame(paint)
      }
      paint()
      playing = button
      button.setAttribute('aria-pressed', 'true')
      if (button === get('Play')) button.textContent = 'Stop'
    } catch {
      warn('Playback unavailable. Check audio permissions.')
    }
  }
  const selection = () => {
    const from = get('From').valueAsNumber,
      to = get('To').valueAsNumber
    return {
      from,
      to,
      ok:
        Number.isFinite(from) &&
        Number.isFinite(to) &&
        from >= 0 &&
        to <= data.length / hz + 0.00001 &&
        to - from >= 0.25 - 1e-6 &&
        to - from <= clipLimit + 1e-6,
    }
  }
  function range() {
    if (!data) return
    const { from, to, ok } = selection()
    const length = data.length / hz
    get('Selection').textContent = ok
      ? from === 0 && length - to < 0.01
        ? 'Full clip · ' + fmt(to)
        : fmt(to - from) + ' of ' + fmt(length)
      : 'Check selection'
    const slide = get('Slide')
    slide.hidden = !ok || length - (to - from) < 0.02
    if (ok) {
      slide.max = Math.floor((length - (to - from)) * 100 + 0.000001) / 100
      slide.value = from
      slide.setAttribute('aria-valuetext', fmt(from) + ' to ' + fmt(to))
    }
    slide.disabled = status !== 'idle'
    const repeated =
      ok &&
      submitted &&
      submitted.from === from &&
      submitted.to === to &&
      submitted.lang === language.value &&
      root.value.includes(submitted.text)
    if (status === 'idle')
      get('Transcribe').textContent = repeated
        ? 'Clip added'
        : 'Transcribe in ' + names[language.value]
    get('Transcribe').disabled = !!repeated || !ok || status !== 'idle' || !navigator.onLine
    get('Play').disabled = !ok || status !== 'idle'
    get('Next').hidden = !ok || length - to < 0.25
    const bars = get('Wave').children
    for (const [i, bar] of Array.from(bars).entries()) {
      const t = ((i + 0.5) * length) / bars.length
      bar.classList.toggle('inClip', ok && t >= from && t < to)
    }
  }
  function setRange(from) {
    const length = Math.floor((data.length / hz) * 100) / 100
    get('From').max = length
    get('To').max = length
    get('From').value = from
    get('To').value = Math.min(length, Number((from + clipLimit).toFixed(2)))
    range()
  }
  function busy(mode) {
    status = mode
    if (!attached()) return
    const idle = mode === 'idle'
    get('Actions').hidden = !!data || mode === 'recording'
    get('Capture').hidden = mode !== 'recording'
    get('Sound').hidden = !data
    get('Mic').disabled = get('Choose').disabled = !idle
    get('From').disabled = get('To').disabled = get('Next').disabled = get('Clear').disabled = !idle
    get('Words').inert = !idle
    root.readOnly = !idle
    get('Undo').disabled = !idle
    get('Rows').inert = !idle
    get('Open').disabled = !idle || !rows.length || rows.some((r) => r.error)
    if (idle) languageChange()
    range()
  }
  function fail(message) {
    clearInterval(clockTimer)
    if (!attached()) return
    busy('idle')
    warn(message)
  }
  async function load(file) {
    if (!attached()) return
    const ticket = ++token
    clearInterval(clockTimer)
    busy('decoding')
    warn('Reading audio on this device…')
    try {
      const samples = await decode(file)
      if (ticket !== token || !attached()) return
      data = samples
      get('Wave').innerHTML = peaks(samples)
        .map((n) => `<i style="height:${n}%"></i>`)
        .join('')
      setRange(0)
      busy('idle')
      warn(navigator.onLine ? '' : 'Offline. Preview the audio or type the message.')
    } catch (e) {
      fail(e.message)
    }
  }
  const recorder = capture(load, fail)
  get('Choose').onclick = () => get('File').click()
  get('File').onchange = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file && status === 'idle') void load(file)
  }
  get('Mic').onclick = async () => {
    busy('permission')
    warn('Waiting for microphone access…')
    try {
      await recorder.begin()
      if (!attached()) return
      warn('')
      busy('recording')
      const begun = performance.now()
      const clock = () => {
        if (attached())
          get('Clock').textContent =
            `Recording · ${Math.floor((performance.now() - begun) / 1000)} / ${clipLimit}s`
      }
      clock()
      clockTimer = setInterval(clock, 200)
    } catch (e) {
      fail(e.message)
    }
  }
  get('Cancel').onclick = () => {
    recorder.cancel()
    fail('Recording discarded.')
  }
  get('Stop').onclick = () => recorder.stop()
  get('Clear').onclick = () => {
    stop()
    data = null
    timings = []
    submitted = null
    get('Words').replaceChildren()
    get('Wave').replaceChildren()
    busy('idle')
    warn('Audio removed. Your text is still here.')
  }
  for (const key of ['From', 'To'])
    get(key).oninput = () => {
      stop()
      range()
    }
  get('Slide').oninput = () => {
    stop()
    const { from, to, ok } = selection()
    if (!ok) return
    const value = get('Slide').valueAsNumber
    get('From').value = value
    get('To').value = (value + to - from).toFixed(2)
    range()
  }
  get('Next').onclick = () => {
    stop()
    setRange(selection().to)
  }
  get('Play').onclick = () => {
    const { from, to, ok } = selection()
    if (ok) play(from, to, get('Play'))
  }
  get('Words').onclick = (e) => {
    const target = e.target.closest('[data-word]')
    if (!target) return
    const w = timings[+target.dataset.word]
    play(Math.max(offset, w.start + offset - 0.4), Math.min(clipEnd, w.end + offset + 0.4), target)
  }
  get('Transcribe').onclick = async () => {
    const { from, to, ok } = selection()
    if (!ok || status !== 'idle' || !navigator.onLine) return
    stop()
    busy('sending')
    warn('')
    get('Transcribe').textContent = 'Transcribing…'
    const before = root.value,
      lang = language.value
    try {
      const reply = await api('hear?words=true&lang=' + lang, wave(data, from, to))
      if (!attached()) return
      const after = (before ? before + '\n' : '') + reply.text
      if (after.length > root.maxLength)
        throw Error('Message exceeds 2,600 characters. Use a shorter clip.')
      root.value = after
      undo = { before, after }
      submitted = { from, to, lang, text: reply.text }
      offset = from
      clipEnd = to
      timings = (reply.words || []).filter(
        (w) => w.start >= 0 && w.start < w.end && w.start < to - from,
      )
      get('Words').innerHTML = timings.length
        ? `<small>Tap a word to hear it in context · ${fmt(from)}–${fmt(to)}</small><div>${timings.map((w, i) => `<button data-word="${i}" class="${/\p{Nd}/u.test(w.text) ? 'msgNumber' : ''}">${esc(w.text)}</button>`).join('')}</div>`
        : ''
      warn('Check the transcript, especially numbers and units.')
      draw()
    } catch (e) {
      warn(e.message)
    } finally {
      busy('idle')
    }
  }
  function connection() {
    range()
    if (data) warn(navigator.onLine ? '' : 'Offline. Preview the audio or type the message.')
  }
  function hide() {
    if (!document.hidden) return
    stop()
    if (status === 'recording') recorder.stop()
  }
  language.addEventListener('change', languageChange)
  window.addEventListener('online', connection)
  window.addEventListener('offline', connection)
  document.addEventListener('visibilitychange', hide)
  draw()
  busy('idle')
  return () => {
    disposed = true
    token++
    clearInterval(clockTimer)
    recorder.dispose()
    audio.close()
    data = null
    timings = []
    language.removeEventListener('change', languageChange)
    window.removeEventListener('online', connection)
    window.removeEventListener('offline', connection)
    document.removeEventListener('visibilitychange', hide)
  }
}
