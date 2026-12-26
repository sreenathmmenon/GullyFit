const $ = (id) => document.getElementById(id)
import { drillTools, noteTools, mountTools, mountTranslation } from './coach.mjs'
let tools
const initialHint = $('call').placeholder
const dirs = { L: 'Left', R: 'Right', H: 'High' }
const arrows = { L: '←', R: '→', H: '↑' }
const empty = () => Array(6).fill('')
let over = empty(),
  history = [],
  changed = [],
  chosen = 0
let cues,
  ready = false,
  state = 'loading',
  revision = 0
let recorder,
  timer,
  activeAudio,
  playId = 0,
  context,
  nextTimer,
  resolveWait
const balls = over.map((_, i) => {
  const b = document.createElement('button')
  b.className = 'ball'
  b.append(document.createElement('small'), document.createElement('b'), document.createElement('span'))
  b.children[0].textContent = '0' + (i + 1)
  b.onclick = () => {
    chosen = i
    draw()
  }
  $('balls').append(b)
  return b
})
const say = (message, error = false) => {
  $('message').textContent = message
  $('message').classList.toggle('error', error)
}
function draw(playing = -1) {
  const idle = state === 'idle',
    recording = state === 'recording'
  const count = over.filter(Boolean).length
  balls.forEach((b, i) => {
    const d = over[i]
    b.disabled = !idle
    b.setAttribute('aria-pressed', String(i === chosen && playing < 0))
    b.setAttribute('aria-label', 'Ball ' + (i + 1) + ', ' + (dirs[d] || 'empty'))
    b.classList.toggle('playing', playing === i)
    b.classList.toggle('changed', playing < 0 && changed.includes(i))
    b.children[1].textContent = arrows[d] || '·'
    b.children[2].textContent = d ? cues[$('to').value][d] : 'Empty'
  })
  $('count').textContent = count + ' / 6'
  $('selected').textContent = 'Ball ' + ((playing >= 0 ? playing : chosen) + 1)
  document.querySelectorAll('[data-target]').forEach((b) => (b.disabled = !idle))
  $('from').disabled = !idle
  $('mic').disabled =
    (!idle && !recording) || !ready || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder
  $('mic').classList.toggle('recording', recording)
  $('mic').lastElementChild.textContent = recording ? 'Stop & send' : 'Record'
  $('discard').hidden = !recording
  $('apply').disabled = !ready || !idle || !$('call').value.trim()
  $('apply').textContent = state === 'thinking' ? 'Reading…' : 'Apply call'
  $('call').disabled = !idle && state !== 'thinking'
  $('clear').disabled = !idle || (!count && !$('call').value)
  $('undo').disabled = !idle || !history.length
  $('to').disabled = $('pace').disabled = !idle
  $('play').disabled = !ready || count !== 6 || (!idle && state !== 'playing')
  $('play').textContent = state === 'playing' ? '■ Stop' : '▶ Play over'
}
function replace(next, undo = false) {
  const previous = over
  changed = next.flatMap((x, i) => (x === previous[i] ? [] : [i]))
  if (!undo && changed.length) {
    history.push(previous)
    if (history.length > 25) history.shift()
  }
  over = next
  const first = over.indexOf('')
  chosen = first < 0 ? (changed[0] ?? chosen) : first
  $('call').placeholder = first < 0 ? 'Change only ball four to high.' : initialHint
  const i = changed[0]
  $('summary').textContent =
    changed.length === 1
      ? 'Ball ' + (i + 1) + ' · ' + (dirs[previous[i]] || 'Empty') + ' → ' + (dirs[over[i]] || 'Empty')
      : changed.length
        ? changed.length + ' balls updated'
        : 'No change'
  $('cue').textContent = first < 0 ? 'Review all six, then play' : 'Complete your over'
  $('step').textContent = ''
  say(
    first < 0
      ? 'Check the highlighted changes. You can undo them or play the over.'
      : 'Select a ball and direction or enter a call.',
  )
  draw()
}
document.querySelectorAll('[data-target]').forEach(
  (b) =>
    (b.onclick = () => {
      const next = over.slice()
      next[chosen] = b.dataset.target
      replace(next)
    }),
)
$('help').onclick = () => $('guide').showModal()
$('close').onclick = () => $('guide').close()
$('undo').onclick = () => {
  if (history.length) replace(history.pop(), true)
}
$('clear').onclick = () => {
  $('call').value = ''
  replace(empty())
  changed = []
  $('summary').textContent = ''
  draw()
}
$('to').onchange = () => {
  $('cue').textContent = 'Playback in ' + cues[$('to').value].name
  $('step').textContent = ''
  draw()
}
$('call').oninput = () => {
  revision++
  draw()
}

async function post(url, body) {
  const headers = { 'X-Gullyfit': '1' }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const r = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(url === '/api/card' ? 100000 : 50000),
  })
  if (!r.ok) {
    const msg = await r.json().catch(() => ({}))
    throw Error(typeof msg.detail === 'string' ? msg.detail : 'Check your input and try again.')
  }
  return r
}
$('apply').onclick = async () => {
  const before = revision
  state = 'thinking'
  say('Checking your call…')
  draw()
  try {
    const res = await post('/api/interpret', JSON.stringify({ spoken: $('call').value, draft: over }))
    const { targets } = await res.json()
    if (before !== revision) return say('You edited your call. Apply the new text when ready.')
    replace(targets)
    $('call').value = ''
  } catch (e) {
    say(e.message, true)
  } finally {
    state = 'idle'
    draw()
  }
}

function finishRecording(discard) {
  clearTimeout(timer)
  if (!recorder) return
  const r = recorder
  recorder = null
  if (discard) r.onstop = null
  if (r.state !== 'inactive') r.stop()
  r.stream.getTracks().forEach((t) => t.stop())
  state = discard ? 'idle' : 'transcribing'
  say(discard ? 'Recording discarded.' : 'Saaras is transcribing…')
  draw()
}
$('discard').onclick = () => finishRecording(true)
$('mic').onclick = async () => {
  if (recorder) return finishRecording(false)
  if (tools?.busy()) return say('Finish recording your note first.', true)
  if ($('call').value.trim() && !confirm('Replace the current text with the new transcript?')) return
  let stream
  state = 'requesting'
  draw()
  try {
    const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    )
    if (!mimeType) throw Error('Recording unavailable. Type the call instead.')
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (document.hidden) throw Error('Recording cancelled.')
    const r = new MediaRecorder(stream, { mimeType })
    const parts = []
    r.ondataavailable = (e) => parts.push(e.data)
    r.onstop = async () => {
      clearTimeout(timer)
      stream.getTracks().forEach((t) => t.stop())
      recorder = null
      state = 'transcribing'
      draw()
      try {
        const audio = new Blob(parts, { type: mimeType })
        if (audio.size > 3900000) throw Error('Recording too large. Try a shorter one.')
        const result = await post('/api/hear?lang=' + $('from').value, audio)
        const { text } = await result.json()
        if (text.length > 700) throw Error('Try a shorter instruction.')
        $('call').value = text
        say('Review the transcript, then apply your call.')
      } catch (e) {
        say(e.message, true)
      } finally {
        state = 'idle'
        draw()
      }
    }
    r.start()
    recorder = r
    state = 'recording'
    say('Recording. Stop to send, or discard. Auto-sends at 15 seconds.')
    timer = setTimeout(() => finishRecording(false), 15000)
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop())
    state = 'idle'
    say('Could not use the microphone. Check permissions or type the call.', true)
  }
  draw()
}

function stopPlayback() {
  playId++
  clearTimeout(nextTimer)
  resolveWait?.()
  activeAudio?.stop()
  activeAudio = null
  state = 'idle'
  $('cue').textContent = 'Stopped'
  $('step').textContent = ''
  say('Playback stopped.')
  draw()
}
$('play').onclick = async () => {
  if (state === 'playing') return stopPlayback()
  if (tools?.busy()) return say('Finish recording your note first.', true)
  const id = ++playId,
    lang = $('to').value
  state = 'playing'
  $('cue').textContent = 'Preparing cues…'
  $('step').textContent = ''
  say('Loading spoken directions from Bulbul…')
  draw()
  try {
    context ??= new AudioContext()
    await context.resume()
    const sounds = {}
    await Promise.all(
      [...new Set(over)].map(async (d) => {
        const r = await post('/api/cue?lang=' + lang + '&target=' + d, '')
        sounds[d] = await context.decodeAudioData(await r.arrayBuffer())
      }),
    )
    if (id !== playId) return
    say('Listen for each direction. Press Stop at any time.')
    for (const [i, d] of over.entries()) {
      if (id !== playId) return
      $('cue').textContent = arrows[d] + '  ' + cues[lang][d]
      $('step').textContent = i + 1 + ' / 6'
      draw(i)
      activeAudio = context.createBufferSource()
      activeAudio.buffer = sounds[d]
      activeAudio.connect(context.destination)
      activeAudio.start()
      await new Promise((resolve) => {
        resolveWait = resolve
        nextTimer = setTimeout(resolve, Math.max(+$('pace').value, sounds[d].duration * 1000 + 75))
      })
    }
    if (id === playId) {
      $('cue').textContent = 'Over complete'
      say('All six cues played. Change the language or play again.')
    }
  } catch (e) {
    if (id === playId) {
      $('cue').textContent = 'Audio unavailable'
      say(e.message, true)
    }
  } finally {
    if (id === playId) {
      activeAudio = null
      state = 'idle'
      draw()
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  tools?.discard()
  if (recorder) finishRecording(true)
  if (state === 'playing') stopPlayback()
})
async function boot() {
  draw()
  try {
    const data = await (await fetch('/api/config')).json()
    cues = data.cues
    ready = data.ready
    for (const [code, set] of Object.entries(cues)) {
      for (const select of [$('to'), $('from')]) select.add(new Option(set.name, code))
    }
    $('from').value = 'en-IN'
    $('to').value = 'hi-IN'
    if (ready) {
      $('extras').hidden = false
      $('patterns').innerHTML = drillTools
      $('noteEditor').innerHTML = noteTools
      const api = async (path, body) =>
        (await post('/api/' + path, body instanceof Blob ? body : JSON.stringify(body))).json()
      tools = mountTools({
        api,
        language: () => $('from').value,
        notify: (t) => say(t, true),
        isBusy: () => state !== 'idle',
        apply: (targets) => {
          replace(targets)
          $('balls').scrollIntoView({ block: 'center' })
        },
      })
      mountTranslation({
        api,
        note: $('instructions'),
        options: $('from').innerHTML,
        language: $('to').value,
      })
      window.addEventListener('pagehide', () => tools.close())
    }
    if (!ready) {
      $('setup').hidden = false
      $('setup').textContent =
        'Manual entry only. Set SARVAM_API_KEY in the server environment and restart for voice features.'
    }
    state = 'idle'
    say('Tap a ball to set its direction, or start with a call.')
    draw()
  } catch {
    say('Could not connect to the local server. Restart it and reload.', true)
  }
}
boot()
