import { modelHTML, mountModel, still } from './kinetics/player.mjs'

// Seconds in the local source films. The full guide preserves the original cuts.
// Pick short runs of the lift to avoid lead-ins, angle changes and putting equipment down.
export const excerpts = {
  abduct: [17.33, 22.08],
  adduct: [9.83, 15.46],
  bbrow: [1.33, 3.83],
  bench: [2.86, 5.33],
  cable: [5.21, 9.33],
  calfm: [1.58, 10.46],
  curl: [3.71, 7.71],
  curlbar: [4.33, 9.83],
  dbench: [4.71, 12.96],
  dead: [10.46, 18.21],
  dip: [4.58, 8.58],
  ez: [1.96, 10.33],
  face: [3.83, 7.83],
  fly: [6.08, 10.08],
  front: [10.08, 18.83],
  hack: [18.33, 21.46],
  ham: [3.83, 7.71],
  hammer: [5.46, 10.08],
  hang: [2.83, 8.96],
  hinge: [8.83, 12.71],
  hip: [5.58, 9.71],
  inc: [3.71, 9.33],
  incline: [15.33, 19.33],
  kick: [1.83, 6.71],
  lat: [11.71, 18.33],
  leg: [1.08, 8.33],
  lunge: [12.46, 16.71],
  machine: [5.21, 10.96],
  ohp: [5.96, 9.96],
  preach: [5.58, 9.58],
  press: [0.08, 3.96],
  pull: [6.83, 15.46],
  pullover: [2.46, 8.96],
  pushdown: [2.58, 5.21],
  reversefly: [1.71, 5.71],
  row: [7.71, 16.46],
  shrug: [2.21, 7.96],
  side: [3.71, 7.58],
  sumo: [4.96, 11.08],
  tri: [11.83, 16.58],
  walk: [10.65, 13.71],
  zpress: [3.21, 7.08],
}

// The lifter's last choice is scoped to this exercise in this workout, in memory.
let session,
  choices = new Map()

export function previewChoice(work, id, first) {
  if (session !== work) {
    session = work
    choices.clear()
  }
  return choices.get(id) ?? (first ? 'auto' : 'closed')
}
export function choosePreview(id, show) {
  choices.set(id, show ? 'open' : 'closed')
}

export function formButton(ic, hasVideo = null) {
  const label = hasVideo === false ? '3D form' : hasVideo === true ? 'Demo' : 'Form'
  return `<button id="fpToggle" type="button" aria-controls="fpBody" aria-expanded="false"
    aria-label="Exercise form">${ic('down')}<span>${label}</span></button>`
}

export function formPanel(id, move, { ic, b, esc }) {
  return `<section id="fpBody" aria-label="Movement preview" hidden>
  <div class="fpGrid">
    <div class="fpDemo">
      <div class="fpStage"></div>
      <div class="fpTools">
        <button type="button" id="fpPlay" aria-label="Play movement">${ic('play')} Play</button>
        <button type="button" id="fpRate" aria-label="Half speed" aria-pressed="false">1×</button>
      </div>
    </div>
    <div class="fpCopy">
      <p id="fpText" lang="en-IN">${esc(move[3])}</p>
      ${id === 'bench' ? '<small>Clip shows a guided bar.</small>' : ''}
      <div class="fpLinks">
        <button type="button" id="fpSpeak">${ic('bars')}<span></span></button>
        ${b('guide:' + id, ic('up'), 'fpFull', 'aria-label="View ' + esc(move[0]) + ' guide" title="Full guide"')}
      </div>
    </div>
  </div>
  <div id="fpNote" role="status"></div>
  </section>`
}

export function bindPreview({
  id,
  move,
  mode,
  ic,
  names,
  language,
  savedCue,
  listen,
  silence,
  dialog,
}) {
  const root = document.getElementById('fpBody')
  const toggle = document.getElementById('fpToggle')
  const get = (q) => root.querySelector(q)
  const stage = get('.fpStage'),
    play = get('#fpPlay'),
    rate = get('#fpRate')
  const cue = get('#fpText'),
    speak = get('#fpSpeak'),
    info = get('#fpNote')
  const ctl = new AbortController(),
    signal = ctl.signal
  const on = (el, event, cb) => el.addEventListener(event, cb, { signal })
  const clip = !!move[4]
  const photo = clip ? '/demos/' + id + '.jpg' : still(id)
  let model,
    video,
    slow = false,
    playing = false,
    failed = false,
    pending = false
  let turn = 0,
    phase = 'peak',
    observer
  const live = () => !signal.aborted && !root.hidden && root.isConnected
  const canPlay = () => live() && !document.hidden && !dialog.open
  const label = () => {
    play.innerHTML = playing ? '<span aria-hidden="true">Ⅱ</span> Pause' : ic('play') + ' Play'
    play.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' movement')
    play.disabled = pending
    rate.setAttribute('aria-pressed', String(slow))
    rate.textContent = slow ? '½×' : '1×'
  }
  const stop = () => {
    model?.stop()
    video?.pause()
    playing = false
    if (!failed) label()
  }
  const release = () => {
    stop()
    model?.dispose()
    model = null
    if (video) {
      video.onerror = video.ontimeupdate = video.onpause = null
      video.removeAttribute('src')
      video.load()
      video = null
    }
    stage.replaceChildren()
    pending = false
    failed = false
    rate.hidden = false
    label()
  }
  function poster() {
    const img = new Image()
    img.alt = clip ? move[0] + ' demonstration' : move[0] + ' movement position'
    img.src = photo
    stage.replaceChildren(img)
  }
  function unavailable() {
    if (!live()) return
    failed = true
    playing = pending = false
    rate.hidden = true
    if (clip) {
      poster()
      info.textContent = 'Video unavailable. Open the full guide to retry.'
      play.disabled = true
      play.textContent = 'Still'
      play.setAttribute('aria-label', 'Video unavailable')
    } else {
      phase = 'peak'
      play.disabled = false
      play.textContent = 'Show start'
      play.setAttribute('aria-label', 'Show start position')
      info.textContent = '3D unavailable. Compare the two positions.'
    }
  }
  function adjust() {
    if (video) video.playbackRate = slow ? 0.5 : 1
    if (model) get('.modelActions select').value = slow ? '.5' : '1'
    label()
  }
  rate.onclick = () => {
    slow = !slow
    adjust()
  }
  play.onclick = async () => {
    if (failed && !clip) {
      phase = phase === 'peak' ? 'setup' : 'peak'
      get('[data-act="' + phase + '"]').click()
      play.textContent = phase === 'peak' ? 'Show start' : 'Show midpoint'
      play.setAttribute('aria-label', play.textContent)
      return
    }
    if (pending || !canPlay() || failed) return
    if (playing) return stop()
    if (clip) {
      if (!video) {
        const el = document.createElement('video')
        video = el
        el.loop = el.muted = el.playsInline = true
        el.poster = photo
        el.setAttribute('aria-label', move[0] + ' demonstration')
        el.onerror = () => {
          if (video === el) unavailable()
        }
        el.onpause = () => {
          if (video === el && !failed && el.paused) {
            playing = false
            label()
          }
        }
        const [start, end] = excerpts[id]
        el.src = '/demos/' + id + '.mp4'
        el.currentTime = start
        el.ontimeupdate = () => {
          if (!el.seeking && !el.paused && (el.currentTime >= end || el.currentTime < start - 0.08))
            el.currentTime = start
        }
        stage.replaceChildren(el)
      }
      const active = video
      playing = true
      adjust()
      try {
        await active.play()
        if (video === active && (!playing || !canPlay())) stop()
      } catch (e) {
        if (video === active && playing && e.name !== 'AbortError') unavailable()
      }
      return
    }
    if (model) {
      playing = true
      adjust()
      get('[data-act="play"]').click()
      return
    }
    pending = playing = true
    label()
    stage.innerHTML = modelHTML(id)
    const member = get('.movement')
    model = mountModel(member, id, {
      onReady() {
        pending = false
        if (!canPlay() || !playing) return stop()
        adjust()
        get('[data-act="play"]').click()
      },
      onLoss: unavailable,
    })
  }
  // Loading the panel must never request translation or speech from a service.
  async function readLocal() {
    const current = ++turn,
      code = language()
    cue.textContent = move[3]
    cue.lang = 'en-IN'
    info.replaceChildren()
    speak.disabled = false
    speak.querySelector('span').textContent =
      code === 'en-IN' ? 'Hear cue' : 'Hear in ' + names[code]
    if (!live() || code === 'en-IN') return
    const text = await savedCue(id, code).catch(() => '')
    if (text && current === turn && live()) {
      cue.lang = code
      cue.textContent = text
      if (
        mode === 'auto' &&
        !choices.has(id) &&
        !window.scrollY &&
        document.querySelector('.commitRow [data-do="log"]')?.getBoundingClientRect().bottom >
          innerHeight - 12
      )
        display(false)
    }
  }
  speak.onclick = async () => {
    if (!canPlay()) return
    const current = ++turn
    speak.disabled = true
    try {
      await listen(id, info, () => canPlay() && current === turn)
    } catch (e) {
      if (current === turn && live()) info.textContent = e.message
    } finally {
      if (current === turn && live()) speak.disabled = false
    }
  }
  function display(show) {
    root.hidden = !show
    toggle.setAttribute('aria-expanded', String(show))
    if (!show) {
      ++turn
      if (info.querySelector('audio')) silence()
      info.replaceChildren()
      release()
      return
    }
    poster()
    label()
    readLocal()
  }
  toggle.onclick = () => {
    choosePreview(id, root.hidden)
    display(root.hidden)
  }
  on(document.getElementById('language'), 'change', readLocal)
  on(document, 'visibilitychange', () => {
    if (document.hidden) stop()
  })
  on(window, 'pagehide', stop)
  observer = new MutationObserver(() => {
    if (dialog.open) stop()
  })
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'] })
  const screen = new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting) stop()
  })
  screen.observe(stage)
  if (mode !== 'closed') {
    display(true)
    const log = document.querySelector('.commitRow [data-do="log"]')
    if (mode === 'auto' && log && log.getBoundingClientRect().bottom > innerHeight - 24)
      display(false)
  }
  return () => {
    ++turn
    ctl.abort()
    screen.disconnect()
    observer.disconnect()
    release()
  }
}
