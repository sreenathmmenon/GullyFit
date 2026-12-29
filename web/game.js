import { mediaHelp } from './media-access.mjs'
import { frame, neutral, reach, Detector, ending, Hold, frameHint } from './engine.mjs'

export function play({ kind, s, r, api, btn, ico, h, lang, cues, notify, done, leave }) {
  const $ = (k) => document.getElementById(k),
    root = $('pitch'),
    c = cues[lang]
  const camera = ['match', 'practice'].includes(kind),
    guided = kind === 'guided'
  const max = s.rounds * 6,
    ms = s.pace + (kind === 'practice' ? 1000 : 0)
  const icons = { L: '←', R: '→', H: '↑' },
    pos = { L: [0.18, 0.46], R: [0.82, 0.46], H: [0.5, 0.19] }
  let worker,
    stream,
    video,
    model = false,
    alive = true,
    phase = 'intro',
    audio,
    cal = {},
    zones = {},
    radius = 0.087,
    life = 0,
    raf,
    stamp,
    armedAt,
    det,
    holding,
    restUntil,
    expected = false
  let pendingEvent = null
  let playSound = !guided && localStorage.gfMuted !== '1',
    clips = {},
    playing,
    voiceVersion = 0,
    turn = 0
  const index = () => r?.events.length ?? 0,
    key = () => s.targets[index() % 6],
    hits = () => r?.events.filter((e) => e.result === 'caught').length ?? 0
  const runID = r?.id ?? crypto.randomUUID()
  const pending = 'gfPending-' + runID
  const hold = new Hold()
  let frameCallback = null
  const setup = (step = 0) => {
    if (!camera) return
    root.classList.toggle('settingUp', step < 4)
    $('setup').hidden = step >= 4
    $('setup').innerHTML = ['Centre', c.L, c.R, c.H]
      .map(
        (text, i) =>
          '<span class="' +
          (i < step ? 'checked' : i === step ? 'current' : '') +
          '"><b>' +
          (i < step ? '✓' : i + 1) +
          '</b>' +
          h(text) +
          '</span>',
      )
      .join('')
    hold.clear()
    meter()
  }
  const meter = () => {
    $('holdFill').style.width = Math.round(hold.progress * 100) + '%'
    $('holdTrack').hidden = !hold.progress
  }
  const cleanAudio = () => {
    voiceVersion++
    try {
      playing?.stop()
    } catch {}
  }
  const stopCamera = () => {
    life++
    cancelAnimationFrame(raf)
    if (frameCallback !== null) video.cancelVideoFrameCallback?.(frameCallback)
    frameCallback = null
    hold.clear()
    if ($('holdTrack')) meter()
    if ($('wrists')) $('wrists').hidden = true
    if ($('signal')) $('signal').hidden = true
    worker?.terminate()
    worker = null
    model = false
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    if (video) {
      video.onresize = null
      video.srcObject = null
    }
    expected = false
  }
  const stop = () => {
    alive = false
    turn++
    stopCamera()
    cleanAudio()
    audio?.close()
    root.removeEventListener('click', action)
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('orientationchange', rotate)
    screen.orientation?.removeEventListener?.('change', rotate)
  }
  const readyAudio = (only = null) => {
    if (!playSound || !window.AudioContext) return
    audio ??= new AudioContext()
    audio.resume().catch(() => {})
    for (const k of new Set(only || [...s.targets, 'ready', 'caught', 'missed', 'last', 'done']))
      if (!clips[k]) {
        clips[k] = fetch('/api/audio?lang=' + lang + '&key=' + k)
          .then(async (res) => {
            if (!res.ok) throw Error()
            return audio.decodeAudioData(await res.arrayBuffer())
          })
          .catch(() => {
            if (alive && $('soundstate')) $('soundstate').textContent = 'Voice unavailable · captions on'
            return null
          })
      }
  }
  const say = async (k) => {
    cleanAudio()
    const ver = voiceVersion
    if (!playSound || !audio) return
    const clip = await clips[k]
    if (!clip || !alive || ver !== voiceVersion || !playSound) return
    playing = audio.createBufferSource()
    playing.buffer = clip
    playing.connect(audio.destination)
    playing.start()
  }
  const speakBtn = () => btn('sound', playSound ? 'Voice on' : 'Muted')
  function interfaceUI() {
    root.innerHTML =
      '<div class="pitchHeader"><div><div class="eyebrow">' +
      h(s.title) +
      ' · ' +
      kind +
      '</div><h2 id="progress"></h2></div><div class="row">' +
      (!guided ? speakBtn() : '') +
      btn('pausegame', ico('pause') + ' Pause') +
      btn('leave', camera && !r ? 'Exit' : 'Save & exit') +
      '</div></div>' +
      '<div class="arena"><div class="field" id="field"><svg id="framing" viewBox="0 0 360 360" aria-hidden="true"><g stroke="#b7e6cd" fill="none" stroke-linecap="round" stroke-width="2"><path d="M29 55V29H55M305 29H331V55M29 305V331H55M305 331H331V305"/><circle cx="180" cy="105" r="32"/><path d="M165 141Q135 145 123 160L80 215L42 167M195 141Q225 145 237 160L280 215L318 167M141 169L150 233L143 283M219 169L210 233L217 283M150 233Q180 246 210 233" stroke-width="5"/></g><g stroke="#caff50" fill="#caff5026" stroke-width="2"><circle cx="42" cy="167" r="20"/><circle cx="318" cy="167" r="20"/><circle cx="180" cy="42" r="18"/></g><g fill="#caff50"><circle cx="42" cy="167" r="6"/><circle cx="318" cy="167" r="6"/><circle cx="180" cy="42" r="6"/></g></svg><video id="mirror" playsinline muted></video><div id="pointer"></div><div id="wrists"><i></i><i></i></div><div id="signal" hidden></div><div id="hintbar"></div><div id="holdTrack" hidden><i id="holdFill"></i></div><div id="timer"></div></div><div class="panel side"><div id="setup" hidden></div><div id="score"></div><div class="stepdots" id="dots"></div><div id="message"></div><small id="soundstate">' +
      (guided ? 'Fictional rehearsal · Self-report only' : h(c.name) + ' · Captions on') +
      '</small></div></div>'
    video = $('mirror')
    $('wrists').hidden = true
    $('framing').style.display = camera ? 'block' : 'none'
    setup(0)
    update()
  }
  function update() {
    const i = index()
    $('progress').textContent =
      i === max
        ? 'Session complete'
        : (s.rounds > 1 ? 'Round ' + (Math.floor(i / 6) + 1) + ' · ' : '') +
          (s.mode === 'play' ? 'Ball ' : 'Step ') +
          ((i % 6) + 1) +
          ' / 6'
    $('score').innerHTML =
      '<strong>' +
      (camera ? hits() : i) +
      '</strong> ' +
      (camera ? 'caught' : 'reviewed') +
      (s.mode === 'play' && kind === 'match' ? ' · ' + s.win + ' to win' : '')
    $('dots').innerHTML = Array.from(
      { length: max },
      (_, n) =>
        '<i class="' +
        (r?.events[n]?.result || '') +
        '">' +
        (r?.events[n]
          ? r?.events[n].result === 'missed' || r?.events[n].result === 'skipped'
            ? '×'
            : '✓'
          : n + 1) +
        '</i>',
    ).join('')
  }
  function prompt(title, info = '', buttons = '') {
    root.querySelector('[data-act="pausegame"]').hidden = [
      'intro',
      'paused',
      'complete',
      'retry',
      'saving',
    ].includes(phase)
    $('hintbar').textContent = phase === 'intro' && camera ? 'Keep both wrists in view' : title
    $('message').innerHTML = '<h2>' + h(title) + '</h2><p>' + h(info) + '</p>' + buttons
  }
  function target(k, point, rad = radius) {
    const el = $('pointer')
    el.className = k ? 'target' : ''
    el.replaceChildren()
    if (!k) {
      el.textContent = ''
      return
    }
    el.style.left = point.x * 100 + '%'
    el.style.top = point.y * 100 + '%'
    el.style.width = rad * 200 + '%'
    el.textContent = icons[k] || '✓'
    if (phase === 'active' && s.mode === 'play') {
      const ball = document.createElement('span')
      ball.className = 'delivery'
      el.append(ball)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const size = $('field').clientWidth
        const x = (0.5 - point.x) * size,
          y = (0.03 - point.y) * size
        ball.animate(
          [
            { transform: 'translate(' + x + 'px,' + y + 'px) scale(.3)' },
            {
              transform: 'translate(' + x * 0.55 + 'px,' + (y * 0.4 - 25) + 'px) scale(.7) rotate(110deg)',
              offset: 0.42,
            },
            { transform: 'rotate(300deg)' },
          ],
          { duration: Math.min(ms * 0.26, 770), easing: 'ease-out' },
        )
      }
    }
  }
  function pause(why = 'Paused') {
    if (!alive || ['saving', 'retry', 'exit', 'complete'].includes(phase)) return
    phase = 'paused'
    if (camera) $('framing').style.display = 'block'
    turn++
    stopCamera()
    cleanAudio()
    target(null)
    $('timer').style.width = 0
    $('wrists').hidden = true
    prompt(
      c.pause,
      why + (r ? '. Saved ' + index() + ' of ' + max + '.' : '. Nothing has been scored.'),
      btn('go', camera ? 'Resume & calibrate' : 'Resume', 'dark wide'),
    )
  }
  const rotate = () => {
    if (!camera || !stream || !alive) return
    if (phase === 'saving') {
      stopCamera()
      cleanAudio()
    } else pause('Screen rotated. Recalibrate to continue')
  }
  const visibility = () => {
    if (document.hidden) {
      if (phase === 'saving' || phase === 'complete') {
        stopCamera()
        cleanAudio()
      } else pause('You left the screen')
    }
  }
  function later(fn, delay) {
    const token = ++turn
    setTimeout(() => {
      if (alive && token === turn) fn()
    }, delay)
  }
  function prep() {
    if (document.hidden || (camera && !stream)) return pause('Resume when ready')
    if (index() === max) return finish()
    target(null)
    $('timer').style.width = 0
    holding = 0
    hold.clear()
    if (!camera) {
      phase = 'manual'
      const k = key()
      target(k, { x: pos[k][0], y: pos[k][1] }, 0.135)
      prompt(
        c[k],
        guided ? s.instructions : 'Unscored preview. Move at your own pace, then advance the cue.',
        btn('tap', guided ? 'Mark self-reported' : 'Next target', 'lime wide') +
          btn('skip', 'Skip step', 'wide'),
      )
      if (!guided) say(k)
      return
    }
    phase = 'reset'
    const last = index() === 5 && hits() === s.win - 1 && s.mode === 'play' && kind === 'match'
    armedAt = performance.now() + (last ? 2200 : 500)
    prompt(c.reset, last ? c.last : 'Return both hands below your shoulders and hold steady.')
    if (last) {
      readyAudio(['decider', 'close'])
      say('last')
    } else if (s.mode === 'play' && kind === 'match' && index() === 5 && hits() >= s.win) {
      readyAudio(['won'])
    }
  }
  function finish() {
    phase = 'complete'
    stopCamera()
    cleanAudio()
    target(null)
    const key = ending(s, r)
    if (key !== 'done') readyAudio([key])
    prompt(
      c[key],
      camera ? hits() + ' / ' + max + ' targets caught' : 'Review the saved results.',
      btn('see', 'Review results', 'lime wide'),
    )
    say(key)
  }
  async function save(ev, i = index()) {
    if (!alive || phase === 'saving') return
    phase = 'saving'
    cleanAudio()
    target(null)
    $('timer').style.width = 0
    const packet = { i, ev }
    const clearPending = () => {
      pendingEvent = null
      try {
        if (localStorage.getItem(pending) === JSON.stringify(packet)) localStorage.removeItem(pending)
      } catch {}
    }
    pendingEvent = packet
    try {
      localStorage.setItem(pending, JSON.stringify(packet))
    } catch {}
    prompt('Saving…', 'Keeping this attempt on your device.')
    try {
      r = await api('runs/' + r.id + '/' + i, ev, 'PUT')
      clearPending()
    } catch (e) {
      stopCamera()
      if (e.status === 409) {
        // Another tab may already have saved this ball. Preserve the first accepted result.
        let latest
        try {
          latest = await api('runs/' + r.id)
        } catch {}
        if (!alive) return
        if (latest) {
          r = latest
          clearPending()
          update()
          if (r.ended) return finish()
          phase = 'between'
          return pause('This round changed in another tab. Restored saved results')
        }
      }
      phase = 'retry'
      prompt(
        'Result pending',
        e.message + ' Retry to sync this ball before continuing.',
        btn('retry', 'Retry save', 'dark wide'),
      )
      return
    }
    if (!alive) return
    update()
    if (r.ended) return finish()
    phase = 'between'
    if (document.hidden || (camera && !stream)) return pause('Ready to resume')
    if (index() % 6 === 0 && s.rest > 0) {
      phase = 'rest'
      restUntil = Date.now() + s.rest * 1000
      const tick = () => {
        const left = Math.ceil((restUntil - Date.now()) / 1000)
        if (left <= 0) return prep()
        prompt(
          'Rest · ' + left + 's',
          'Your next round starts after the break.',
          btn('skiprest', 'Ready now', 'wide'),
        )
        later(tick, 300)
      }
      tick()
      return
    }
    if (camera) {
      prompt(c[ev.result])
      say(ev.result)
      later(prep, 1050)
    } else prep()
  }
  async function calibrated() {
    phase = 'between'
    target(null)
    setup(4)
    prompt(c.ready, 'Your reach is calibrated. Return to centre.')
    const id = life
    if (!r) {
      try {
        const started = await api('runs', { session: s.id, kind, run: runID })
        if (!alive || id !== life) return
        r = started
        root.querySelector('[data-act="leave"]').textContent = 'Save & exit'
      } catch (e) {
        if (alive && id === life) pause(e.message)
        return
      }
    }
    say('ready')
    let remaining = 3
    function countdown() {
      if (!remaining) {
        prep()
        return
      }
      $('hintbar').textContent = c.ready + ' · ' + remaining--
      later(countdown, 750)
    }
    countdown()
  }
  function onFrame(f, t, hint) {
    if (!alive || ['paused', 'saving', 'retry', 'complete', 'intro'].includes(phase)) return
    $('signal').hidden = false
    const label = f ? 'Tracking' : 'Adjust position'
    if ($('signal').textContent !== label) $('signal').textContent = label
    $('signal').classList.toggle('weak', !f)
    $('wrists').hidden = !f
    if (f)
      f.hands.forEach((p, i) => {
        const el = $('wrists').children[i]
        el.style.left = p.x * 100 + '%'
        el.style.top = p.y * 100 + '%'
      })
    if (phase === 'active') {
      if (t <= det.start) return
      const res = det.step(f, t)
      $('timer').style.width = Math.max(0, 100 - (100 * (t - det.start)) / ms) + '%'
      if (res === 'lost') return pause('Tracking lost. This ball will be replayed')
      if (res)
        save({
          result: res,
          elapsed: Math.max(0, Math.round(t - det.start)),
          trace: det.trace,
          zone: [det.target.x, det.target.y],
        })
      return
    }
    if (!f) {
      holding = 0
      hold.clear()
      meter()
      if (phase === 'centre' || phase === 'reset' || phase.startsWith('cal')) $('hintbar').textContent = hint
      return
    }
    if (phase === 'centre') {
      const issue =
        f.x < 0.32 || f.x > 0.68
          ? 'Move to the middle'
          : f.span < 0.08
            ? 'Come a little closer'
            : f.span > 0.54 || f.y < 0.22
              ? 'Step back to make room for your reach'
              : ''
      $('hintbar').textContent = issue || 'Hold still'
      const centre = hold.read(issue ? null : f, t, 420)
      meter()
      if (centre) {
        cal = { ...centre, span: f.span }
        zones = {}
        calibrate('L')
      }
    } else if (phase.startsWith('cal')) {
      const k = phase.at(-1),
        hand = reach(f, cal, k)
      const visibleTarget = hand && hand.x > 0.05 && hand.x < 0.95 && hand.y > 0.05 && hand.y < 0.88
      $('hintbar').textContent = hand
        ? visibleTarget
          ? 'Hold · ' + c[k]
          : 'Move your hand a little inward'
        : c[k]
      const point = hold.read(visibleTarget ? hand : null, t, 240, f.hands.indexOf(hand))
      meter()
      if (point) {
        zones[k] = point
        if (k === 'H') calibrated()
        else calibrate(k === 'L' ? 'R' : 'H')
      }
    } else if (phase === 'reset') {
      $('hintbar').textContent = c.reset
      if (
        !neutral(f, cal) ||
        f.hands.some((hand) => Math.hypot(hand.x - zones[key()].x, hand.y - zones[key()].y) <= radius * 1.13)
      ) {
        holding = 0
        return
      }
      if (!holding || t - holding.last > 260) holding = { start: t }
      holding.last = t
      if (t - holding.start >= 250 && t >= armedAt) {
        const k = key(),
          p = zones[k]
        phase = 'active'
        target(k, p)
        prompt(c[k], 'Move a hand into the ring.')
        say(k)
        // Start the player's window when the target is drawn, after pose inference.
        const shown = performance.now()
        det = new Detector(p, radius, 1, ms, shown)
        det.step(f, shown) // The verified neutral frame arms even an immediate catch.
      }
    }
  }
  function calibrate(k) {
    holding = 0
    setup({ L: 1, R: 2, H: 3 }[k])
    phase = 'cal' + k
    target(k, { x: pos[k][0], y: pos[k][1] })
    prompt(c[k], 'Reach comfortably in this direction and hold for a moment. Your reach sets the target.')
    say(k)
  }
  async function cameraOn() {
    stopCamera()
    const id = life
    phase = 'loading'
    setup(0)
    prompt('Starting camera', 'Loading the on-device movement model…')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error()
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      if (id !== life) {
        cam.getTracks().forEach((t) => t.stop())
        return
      }
      stream = cam
      video.srcObject = cam
      await video.play()
      if (id !== life) return
      $('framing').style.display = 'none'
      const onLoss = () => {
        if (alive && id === life) {
          if (phase === 'saving') stopCamera()
          else pause('Camera interrupted')
        }
      }
      cam.getVideoTracks()[0]?.addEventListener('ended', onLoss, { once: true })
      const ratio = video.videoWidth / video.videoHeight
      video.onresize = () => {
        if (life === id && Math.abs(video.videoWidth / video.videoHeight - ratio) > 0.02) rotate()
      }
      worker = new Worker('/worker.js')
      const failed = () => {
        if (alive && id === life)
          pause('Motion model unavailable. Try another browser or choose a walkthrough')
      }
      worker.onerror = failed
      worker.onmessage = ({ data }) => {
        if (id !== life) return
        if (data === 'error') return failed()
        if (data === 'ready') {
          stamp = performance.now()
          model = true
          holding = 0
          phase = 'centre'
          prompt(
            'Stand in the centre',
            'Keep your face, shoulders and both wrists in view. Only one person in frame.',
          )
        } else {
          expected = false
          if (performance.now() - data.time > 350) {
            if (phase === 'active') return pause('Tracking lost. This ball will be replayed')
            hold.clear()
            holding = 0
            $('hintbar').textContent = 'Camera delayed · close other apps'
            return
          }
          const f = frame(data.poses, ratio, 1)
          onFrame(f, data.time, f ? '' : frameHint(data.poses, ratio))
        }
      }
      worker.postMessage('init')
      stamp = performance.now()
      // Advance only on presented camera frames, independent of the display refresh rate.
      const supportsFrames = typeof video.requestVideoFrameCallback === 'function'
      let lastFrame = -1
      async function sample(t, frameId) {
        if (
          !alive ||
          id !== life ||
          !model ||
          expected ||
          video.readyState < 2 ||
          frameId <= lastFrame ||
          t - stamp < 28
        )
          return
        lastFrame = frameId
        expected = true
        stamp = t
        try {
          const img = await createImageBitmap(video)
          if (id !== life) {
            img.close()
            return
          }
          worker.postMessage({ img, time: t }, [img])
        } catch {
          failed()
        }
      }
      function decoded(t, metadata) {
        if (!alive || id !== life) return
        frameCallback = video.requestVideoFrameCallback(decoded)
        sample(t, metadata.presentedFrames)
      }
      if (supportsFrames) frameCallback = video.requestVideoFrameCallback(decoded)
      function monitor(t) {
        if (!alive || id !== life) return
        const timeout = !model ? 50000 : phase === 'active' ? 400 : 4000
        if (t - stamp > timeout) {
          if (phase === 'saving') return stopCamera()
          return pause(
            phase === 'active' ? 'Tracking lost. This ball will be replayed' : 'Camera interrupted',
          )
        }
        raf = requestAnimationFrame(monitor)
        if (!supportsFrames)
          sample(t, video.getVideoPlaybackQuality?.().totalVideoFrames || video.currentTime)
      }
      raf = requestAnimationFrame(monitor)
    } catch (error) {
      if (id !== life) return
      stopCamera()
      phase = 'paused'
      $('framing').style.display = 'block'
      prompt(
        'Camera unavailable',
        mediaHelp(error, 'Camera') + ' Or try the unscored walkthrough.',
        btn('go', 'Retry camera', 'dark wide') + btn('leave', 'Back to session', 'wide'),
      )
    }
  }
  async function action(e) {
    const b = e.target.closest('button')
    if (!b) return
    const act = b.dataset.act
    try {
      if (act === 'leave' && phase !== 'saving') {
        stop()
        return await leave()
      }
      if (act === 'sound') {
        playSound = !playSound
        localStorage.gfMuted = playSound ? '0' : '1'
        b.textContent = playSound ? 'Voice on' : 'Muted'
        if (playSound) readyAudio()
        else cleanAudio()
      }
      if (act === 'pausegame' && !['intro', 'paused'].includes(phase)) pause()
      if (act === 'go') {
        readyAudio()
        if (camera) cameraOn()
        else prep()
      }
      if (act === 'skiprest') {
        turn++
        prep()
      }
      if ((act === 'tap' || act === 'skip') && phase === 'manual')
        await save({ result: act === 'skip' ? 'skipped' : guided ? 'self' : 'tap', elapsed: 0 })
      if (act === 'see') {
        stop()
        await done(r)
      }
      if (act === 'retry') {
        const p = pendingEvent || JSON.parse(localStorage.getItem(pending))
        await save(p.ev, p.i)
      }
    } catch (e) {
      notify(e.message)
    }
  }
  root.addEventListener('click', action)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('orientationchange', rotate)
  screen.orientation?.addEventListener?.('change', rotate)
  interfaceUI()
  const stored = localStorage.getItem(pending)
  if (stored) {
    const p = JSON.parse(stored)
    save(p.ev, p.i)
  } else
    prompt(
      camera ? 'Make room to move' : guided ? 'Read before starting' : 'Walkthrough',
      camera
        ? 'Step back until both wrists fit. Reach only as far as comfortable. Video stays in your browser.'
        : guided
          ? s.instructions
          : 'Tap through the directions. This route does not earn catches or active days.',
      btn('go', camera ? 'Enable camera' : guided ? 'Start review' : 'Begin', 'lime wide'),
    )
  return stop
}
