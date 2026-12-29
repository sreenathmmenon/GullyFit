import { personal, personalMedia } from './personal.mjs'
import { mountModel, modelHTML, oneSide } from './kinetics/player.mjs'
// The clock describes planned intervals only. Elapsed time never writes a workout.
export class Pace {
  constructor(reps, seconds, delay) {
    if (
      !Number.isInteger(reps) ||
      reps < 1 ||
      reps > 500 ||
      !Number.isFinite(seconds) ||
      seconds < 1.5 ||
      seconds > 12 ||
      !Number.isInteger(delay) ||
      delay < 0 ||
      delay > 30
    )
      throw Error('Check the target, pace and start delay.')
    this.reps = reps
    this.beat = seconds * 1000
    this.delay = delay * 1000
    this.total = this.delay + this.beat * reps
    this.elapsed = 0
    this.at = null
  }
  resume(now) {
    if (this.at == null && this.elapsed < this.total) this.at = now
  }
  pause(now) {
    this.tick(now)
    this.at = null
  }
  tick(now) {
    if (this.at !== null && now >= this.at) {
      this.elapsed = Math.min(this.total, this.elapsed + now - this.at)
      this.at = now
    }
    const t = this.elapsed - this.delay
    if (t < 0) {
      const left = Math.ceil(-t / 1000)
      return {
        kind: 'prepare',
        left,
        position: (t + left * 1000) / 1000,
        key: 'in' + left,
        spoken: left <= 3 ? left : null,
      }
    }
    if (this.elapsed >= this.total) {
      this.at = null
      return { kind: 'review', position: 1, key: 'review' }
    }
    const i = Math.floor(t / this.beat)
    const left = this.reps - i
    return {
      kind: 'work',
      ordinal: i + 1,
      left,
      position: (t % this.beat) / this.beat,
      key: 'rep' + i,
      spoken: left <= 5 ? left : null,
    }
  }
}

// A recovered clock is always stopped. Never infer completed reps from elapsed time.
export function recoverPace(draft, workout, slot, now) {
  const exercise = workout?.exercises?.[slot]
  if (
    !draft ||
    !exercise ||
    workout.finished ||
    exercise.logs.length >= exercise.sets ||
    draft.workout !== workout.id ||
    draft.version !== workout.version ||
    draft.slot !== slot ||
    draft.move !== exercise.id ||
    draft.completed !== exercise.logs.length ||
    !Number.isFinite(draft.at) ||
    draft.at > now ||
    now - draft.at > 12 * 3600000 ||
    !['paused', 'review'].includes(draft.phase) ||
    !['off', 'tones', 'tone', 'voice'].includes(draft.sound) ||
    typeof draft.follow !== 'boolean' ||
    typeof draft.open !== 'boolean'
  )
    return null
  let clock
  try {
    clock = new Pace(draft.target, draft.interval, draft.lead)
  } catch {
    return null
  }
  if (!Number.isFinite(draft.elapsed) || draft.elapsed < 0 || draft.elapsed > clock.total)
    return null
  clock.elapsed = draft.elapsed
  if (draft.phase === 'review') {
    if (
      ![draft.kg, draft.reps].every(
        (v) => typeof v === 'string' && v.length <= 32 && (v === '' || Number.isFinite(+v)),
      ) ||
      typeof draft.rir !== 'string' ||
      !/^([0-5])?$/.test(draft.rir) ||
      typeof draft.edited !== 'boolean'
    )
      return null
  } else if (clock.elapsed >= clock.total) return null
  return { clock, draft }
}

export function reviewedSet(kg, reps, rir, weighted) {
  if (
    kg === '' ||
    !Number.isFinite(+kg) ||
    +kg < 0 ||
    +kg > 1500 ||
    Math.abs(Math.round(+kg * 100) - +kg * 100) > 1e-7 ||
    (weighted && +kg === 0)
  )
    throw Error('Check the total weight in kg.')
  if (!Number.isInteger(+reps) || +reps < 1 || +reps > 500)
    throw Error('Enter the reps you actually finished.')
  if (rir !== '' && (!Number.isInteger(+rir) || +rir < 0 || +rir > 5))
    throw Error('Check your reps in reserve.')
  return { reps: +reps, kg: +kg, rir: rir === '' ? null : +rir, source: 'manual' }
}
const mmss = (seconds) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
const option = (values, pick, unit = '') =>
  values
    .map(
      (v) =>
        '<option value="' +
        v +
        '" ' +
        (v === pick ? 'selected' : '') +
        '>' +
        v +
        unit +
        '</option>',
    )
    .join('')

// Resume Web Audio on the initiating click. A failed download falls back to tones.
export function speaker(lang, warning) {
  let ctx,
    pack,
    loading,
    source,
    closed = false
  function stop() {
    if (source) {
      try {
        source.stop()
      } catch {}
      source = null
    }
  }
  async function prime(sound) {
    if (sound === 'off' || closed) return
    try {
      ctx ??= new AudioContext()
      if (ctx.state !== 'running') await ctx.resume()
      if (sound !== 'voice' || pack || closed) return
      const url = '/audio/pace/' + lang
      loading ??= Promise.all([
        fetch(url + '.json').then((r) => r.json()),
        fetch(url + '.wav')
          .then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b)),
      ])
      const [words, audio] = await loading
      if (!closed) pack = { words, audio }
    } catch {
      loading = null
      if (!closed)
        warning(
          ctx?.state === 'running'
            ? 'Spoken counts unavailable. Using tones.'
            : 'Sound unavailable. Use the visual timer.',
        )
    }
  }
  function play(sound, number, end = false) {
    if (closed || !ctx || sound === 'off' || ctx.state !== 'running') return
    stop()
    const gain = ctx.createGain()
    gain.connect(ctx.destination)
    const now = ctx.currentTime
    if (number && pack && sound === 'voice') {
      const c = pack.words[number - 1]
      source = ctx.createBufferSource()
      source.buffer = pack.audio
      source.connect(gain)
      gain.gain.value = 0.82
      source.start(now, c.start / c.rate, c.frames / c.rate)
    } else {
      source = ctx.createOscillator()
      source.frequency.value = end ? 880 : 550
      source.connect(gain)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.exponentialRampToValueAtTime(0.13, now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, now + (end ? 0.4 : 0.15))
      source.start(now)
      source.stop(now + 0.45)
    }
  }
  return {
    prime,
    play,
    stop,
    close: () => {
      closed = true
      stop()
      ctx?.close().catch(() => {})
    },
  }
}

export function guided({
  comparisons,
  pop,
  ic,
  esc,
  attach,
  ex,
  lang,
  language,
  move,
  ordinal,
  sets,
  goal,
  kg,
  reserve,
  weighted,
  deadline,
  updateRest,
  commit,
  next,
  listen,
  silence,
  restVoice,
  loadPrefs,
  savePrefs,
  recovery,
  remember,
}) {
  const [name, group, equipment, cue, film] = ex[move]
  const prefs = loadPrefs()
  const delay = prefs.delay ?? 5
  const audio = prefs.sound ?? 'voice'
  const seconds =
    Number.isFinite(prefs.seconds) && prefs.seconds >= 1.5 && prefs.seconds <= 12
      ? prefs.seconds
      : 3
  const options = [
    ...new Set([
      1.5,
      2,
      2.5,
      3,
      3.5,
      4,
      5,
      6,
      8,
      10,
      12,
      seconds,
      recovery?.draft.interval ?? seconds,
    ]),
  ].sort((a, b) => a - b)
  pop(
    'Guided set',
    `<div id="guided">
 <div class="paceTitle"><div><small>${esc(group)} · ${esc(equipment)}</small><h2>${esc(name)}</h2></div><b>Set ${ordinal} / ${sets}</b></div>
 <section class="paceLayout"><div class="paceMedia">${film ? '<video muted playsinline controls loop preload="metadata" poster="/demos/' + move + '.jpg" src="/demos/' + move + '.mp4" aria-label="Exercise demonstration"></video><div class="between"><small>Demonstration · independent of timer</small><a href="/credits.html#' + move + '" target="_blank" rel="noopener">Credit</a></div>' : personal(move) ? personalMedia(personal(move)) : modelHTML(move)}
 <p>${esc(cue)}</p><button id="speakMove" class="ghost wide">${ic('bars')} Hear cue · ${esc(language)}</button><div id="guidedSpeech"></div>
 </div>
 <div class="paceFace">
 <div id="pacePhase" role="status"></div>
 <div id="paceMeter"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92"/><circle id="paceArc" pathLength="100" cx="100" cy="100" r="92"/></svg>
 <div><b id="paceNumber"></b><small id="paceLabel"></small></div></div>
 <div id="paceDetail"></div><div class="paceHistory">${comparisons.map((t) => '<small>' + esc(t) + '</small>').join('')}</div><div id="paceControls"></div>
 <div id="paceMessage" role="status"></div>
 </div></section><small class="paceFooter">Up next · ${esc(next)}</small></div>`,
  )
  const root = document.getElementById('guided'),
    dlg = root.closest('dialog'),
    get = (id) => root.querySelector('#' + id)
  const video = root.querySelector('video'),
    controls = get('paceControls'),
    phase = get('pacePhase'),
    number = get('paceNumber'),
    label = get('paceLabel'),
    detail = get('paceDetail'),
    message = get('paceMessage')
  let follow = !film && !matchMedia('(prefers-reduced-motion: reduce)').matches,
    ready3d = false
  const perSide = oneSide(move)
  if (personal(move)) get('speakMove').hidden = true
  const diagram =
    film || personal(move)
      ? null
      : mountModel(root.querySelector('.movement'), move, {
          onReady: () => {
            ready3d = true
            if (get('modelOption')) get('modelOption').hidden = false
          },
          onLoss: () => {
            ready3d = false
            root.classList.remove('withModel')
            if (get('modelOption')) get('modelOption').hidden = true
          },
        })
  const scope = new AbortController(),
    signal = scope.signal
  const say = (s) => {
    if (!signal.aborted) message.textContent = s
  }
  let soundProblem = ''
  const output = speaker(lang, (s) => {
    soundProblem = s
    say(s)
  })
  let locked = false,
    mode,
    clock,
    raf,
    lastKey,
    wake,
    wakeVersion = 0,
    restJob,
    sound = audio,
    target = goal,
    interval = seconds,
    lead = delay
  function setBusy(value) {
    locked = value
    const x = dlg.querySelector('[data-do="close"]')
    x.disabled = value
    for (const button of controls.querySelectorAll('button,input,select')) button.disabled = value
    dlg.setAttribute('aria-busy', String(value))
  }
  function release() {
    wakeVersion++
    wake?.release().catch(() => {})
    wake = null
  }
  async function keepAwake() {
    if (!navigator.wakeLock || document.hidden) return
    const v = ++wakeVersion
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (signal.aborted || v !== wakeVersion) await lock.release()
      else wake = lock
    } catch {
      /* Screen lock is optional. A hidden page pauses the pace. */
    }
  }
  function resetMedia() {
    diagram?.stop()
    silence()
    const speech = get('guidedSpeech')
    if (speech?.childNodes.length) speech.replaceWith(speech.cloneNode(false))
    video?.pause()
    cancelAnimationFrame(raf)
    clearInterval(restJob)
    output.stop()
    release()
  }
  let edited = false
  function checkpoint(open = true) {
    if (!clock || !['live', 'paused', 'review'].includes(mode)) return
    const review = mode === 'review'
    if (!open && review && !edited) return remember(null)
    remember({
      open,
      phase: review ? 'review' : 'paused',
      elapsed: clock.elapsed,
      target,
      interval,
      lead,
      sound,
      follow,
      ...(review
        ? {
            edited,
            kg: get('actualKg').value,
            reps: get('actualReps').value,
            rir: get('actualRir').value,
          }
        : {}),
    })
  }
  attach((leaving) => {
    if (mode === 'live') clock.pause(performance.now())
    checkpoint(leaving === true)
    scope.abort()
    diagram?.dispose()
    resetMedia()
    output.close()
    dlg.removeAttribute('aria-busy')
    video?.removeAttribute('src')
    video?.load()
  })
  dlg.addEventListener(
    'cancel',
    (e) => {
      if (locked) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { capture: true, signal },
  )
  const setMode = (key, title) => {
    mode = key
    root.dataset.state = key
    root.querySelector('.paceRestore')?.remove()
    const track = (key === 'live' || key === 'paused') && ready3d && follow
    root.classList.toggle('withModel', track)
    if (!track) diagram?.sync(null)
    phase.textContent = title
    message.textContent = ''
    controls.replaceChildren()
    dlg.scrollTop = 0
    phase.tabIndex = -1
    phase.focus({ preventScroll: true })
  }
  const meter = (value, sub, amount) => {
    number.textContent = value
    number.classList.toggle('wideTime', String(value).length >= 4)
    label.textContent = sub
    get('paceArc').style.strokeDashoffset = String(100 - 100 * Math.max(0, Math.min(1, amount)))
  }
  const button = (text, cb, cls = 'primary') => {
    const b = document.createElement('button')
    b.className = cls
    b.textContent = text
    b.onclick = () => {
      if (!locked && !signal.aborted) cb()
    }
    controls.append(b)
    return b
  }
  const hint = (text) => {
    const p = document.createElement('small')
    p.textContent = text
    controls.append(p)
  }
  get('speakMove').onclick = async () => {
    const el = get('speakMove')
    el.disabled = true
    try {
      await listen(move, get('guidedSpeech'))
    } catch (e) {
      say(e.message)
    } finally {
      el.disabled = false
    }
  }
  function setup() {
    if (clock) remember(null)
    clock = null
    edited = false
    resetMedia()
    setMode('setup', 'Target')
    meter(target, 'reps', 1)
    controls.innerHTML = `<div class="paceInputs">
    <label>Rep target<input type="number" min="1" max="500" id="paceTarget" inputmode="numeric" value="${target}"></label>
    <label>Per rep<select id="paceSeconds">${option(options, interval, ' s')}</select></label>
    <label>Get ready<select id="paceDelay">${option([0, 3, 5, 10, 15, 20, 30], lead, ' s')}</select></label>
   </div><label>Sound<select id="paceSound"><option value="voice">Spoken countdown · ${esc(language)}</option><option value="tones">Tones</option><option value="off">Silent</option></select></label>`
    if (diagram) {
      controls.insertAdjacentHTML(
        'beforeend',
        '<label id="modelOption" ' +
          (ready3d ? '' : 'hidden') +
          '><input type="checkbox" id="modelFollow" ' +
          (follow ? 'checked' : '') +
          '>Show movement at my pace</label>',
      )
      get('modelFollow').onchange = (e) => {
        follow = e.target.checked
      }
    }
    get('paceSound').value = sound
    const sync = () => {
      const n = get('paceTarget')
      interval = +get('paceSeconds').value
      lead = +get('paceDelay').value
      sound = get('paceSound').value
      const good = n.value !== '' && n.validity.valid
      if (good) target = +n.value
      meter(good ? target : '–', 'reps', 1)
      detail.textContent = good
        ? mmss(Math.ceil(target * interval)) +
          ' work' +
          (kg !== '' && +kg > 0 ? ' · ' + kg + ' kg' : '')
        : 'Choose 1–500 reps'
      get('beatHelp').textContent =
        (perSide ? 'Time one side at a time. Confirm after both. ' : '') +
        (sound === 'voice'
          ? 'Follow the tones. Hear the final five reps in ' + language + '.'
          : 'Follow each interval at your own pace.')
    }
    for (const elem of controls.querySelectorAll('input,select')) elem.oninput = sync
    button('Start timer', async () => {
      sync()
      if (!get('paceTarget').value || !get('paceTarget').reportValidity()) return
      setBusy(true)
      resetMedia()
      try {
        clock = new Pace(target, interval, lead)
        savePrefs({ seconds: interval, delay: lead, sound })
        soundProblem = ''
        const build = output.prime(sound)
        say('Preparing timer…')
        await Promise.race([build, new Promise((resolve) => setTimeout(resolve, 2400))])
        if (signal.aborted) return
        if (document.hidden) {
          say('Timer did not start. Tap start when ready.')
          return
        }
        lastKey = ''
        run()
      } catch (e) {
        say(e.message)
      } finally {
        if (!signal.aborted) setBusy(false)
      }
    })
    const help = document.createElement('small')
    help.id = 'beatHelp'
    controls.append(help)
    sync()
  }
  function drawBeat(state) {
    const ready = state.kind === 'prepare'
    phase.textContent = ready ? 'Get ready' : 'Rep ' + state.ordinal + ' of ' + target
    meter(state.left, ready ? 'seconds' : 'reps left', state.position)
    detail.textContent = ready
      ? target + ' reps · ' + interval + ' s each'
      : interval + ' s per rep' + (+kg > 0 ? ' · ' + kg + ' kg' : '')
  }
  function run() {
    resetMedia()
    setMode('live', 'Get ready')
    say(soundProblem)
    void keepAwake()
    void output.prime(sound)
    clock.resume(performance.now())
    let prevFrame = performance.now()
    const first = clock.tick(prevFrame)
    if (first.kind !== 'review') drawBeat(first)
    button('Pause', () => pause(false), 'ghost')
    button('End set', () => review(false))
    const frame = (now) => {
      if (signal.aborted || mode !== 'live') return
      if (document.hidden || now - prevFrame > 1800) {
        clock.at = null
        pause(true)
        return
      }
      prevFrame = now
      const state = clock.tick(now)
      if (state.kind === 'review') {
        review(true)
        return
      }
      if (state.key !== lastKey) {
        lastKey = state.key
        output.play(sound, state.spoken)
        drawBeat(state)
        checkpoint()
      }
      if (root.classList.contains('withModel'))
        diagram.sync(state.kind === 'prepare' ? 0 : state.position)
      get('paceArc').style.strokeDashoffset = String(100 - 100 * state.position)
      raf = requestAnimationFrame(frame)
    }
    frame(performance.now())
  }
  function pausedScreen(interrupted) {
    resetMedia()
    const state = clock.tick(performance.now())
    if (state.kind === 'review') return review(true)
    setMode('paused', 'Paused')
    drawBeat(state)
    phase.textContent = 'Paused · ' + phase.textContent
    lastKey = state.key
    checkpoint()
    button('Resume timer', run)
    button('End set', () => review(false), 'ghost')
    button('Restart timer', setup, 'link')
    if (interrupted) say('Timer paused while the screen was hidden.')
  }
  function pause(interrupted) {
    if (mode !== 'live') return
    clock.pause(performance.now())
    pausedScreen(interrupted)
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        video?.pause()
        output.stop()
        pause(true)
      }
    },
    { signal },
  )
  function review(done, restored = null) {
    clock.pause(performance.now())
    resetMedia()
    if (done && !restored) output.play(sound, null, true)
    setMode('review', done ? 'Timer finished' : 'Stopped early')
    meter('–', 'reps done', 0)
    detail.textContent = perSide
      ? 'How many reps did you finish on each side?'
      : 'How many reps did you finish?'
    controls.innerHTML = `<div class="paceInputs">
     <label>Total kg<input id="actualKg" type="number" min="${weighted ? 0.01 : 0}" max="1500" step=".01" inputmode="decimal" value="${esc(kg)}"></label>
     <label>Reps done<input id="actualReps" type="number" min="1" max="500" inputmode="numeric" placeholder="–"></label>
     <label>RIR<select id="actualRir"><option value="">Skip</option>${option([0, 1, 2, 3, 4, 5], -1)}</select></label>
   </div>`
    get('actualRir').value = reserve
    const updateCount = () => {
      const n = get('actualReps')
      meter(
        n.validity.valid && n.value ? n.value : '–',
        'reps done',
        n.validity.valid ? +n.value / target : 0,
      )
    }
    if (restored) {
      get('actualKg').value = restored.kg
      get('actualReps').value = restored.reps
      get('actualRir').value = restored.rir
      edited = restored.edited
      updateCount()
    }
    const change = () => {
      edited = true
      say('')
      updateCount()
      checkpoint()
    }
    for (const field of controls.querySelectorAll('input,select'))
      field.addEventListener('input', change)
    checkpoint()
    button(
      'I did all ' + target,
      () => {
        get('actualReps').value = target
        change()
      },
      'ghost',
    )
    button('Log set', async () => {
      try {
        const set = reviewedSet(
          get('actualKg').value,
          get('actualReps').value,
          get('actualRir').value,
          weighted,
        )
        setBusy(true)
        await commit(set)
      } catch (e) {
        if (!signal.aborted) {
          setBusy(false)
          say(e.message)
        }
      }
    })
    button(perSide ? 'Time the other side' : 'Restart without logging', setup, 'link')
    hint('RIR is how many reps you had left. Leave it blank if unsure.')
  }
  function resting() {
    setMode('rest', 'Rest')
    void keepAwake()
    void output.prime(sound)
    const base = Math.ceil((deadline() - Date.now()) / 1000)
    let extra = 0
    const paint = () => {
      if (signal.aborted || mode !== 'rest' || locked) return
      const left = Math.ceil((deadline() - Date.now()) / 1000)
      if (left <= 0) {
        setup()
        if (deadline() > 0 && !document.hidden && left >= -4) {
          if (sound === 'voice') restVoice()
          if (sound === 'tones') output.play(sound, null, true)
        }
        return
      }
      meter(mmss(left), 'remaining', left / Math.max(1, base + extra))
      detail.textContent =
        'Next · ' + target + ' reps' + (kg !== '' && +kg > 0 ? ' at ' + kg + ' kg' : '')
    }
    async function adjust(change) {
      setBusy(true)
      try {
        const before = deadline()
        await updateRest(change)
        extra += (deadline() - before) / 1000
      } catch (e) {
        say(e.message)
      } finally {
        if (!signal.aborted) {
          setBusy(false)
          paint()
        }
      }
    }
    button('−15s', () => adjust(-15), 'ghost')
    button('+15s', () => adjust(15), 'ghost')
    button('Skip rest', () => adjust(0))
    restJob = setInterval(paint, 200)
    paint()
  }
  if (recovery && deadline() <= Date.now()) {
    const { draft } = recovery
    clock = recovery.clock
    target = draft.target
    interval = draft.interval
    lead = draft.lead
    sound = draft.sound
    follow = follow && draft.follow
    if (draft.phase === 'review') review(clock.elapsed >= clock.total, draft)
    else pausedScreen(false)
    const status = document.createElement('small')
    status.className = 'paceRestore'
    status.setAttribute('role', 'status')
    status.textContent = 'Restored · Set not logged'
    phase.after(status)
  } else if (deadline() > Date.now()) resting()
  else setup()
}
