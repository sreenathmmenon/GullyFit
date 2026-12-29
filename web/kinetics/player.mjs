import { personal, personalArt } from '../personal.mjs'
const REAL_DEMO_STILL = {
  squat: 'front', chair: 'front', goblet: 'front', boxsquat: 'front',
  rdl: 'hinge', kb: 'hinge', goodmorning: 'hinge',
  calf: 'calfm', march: 'walk', walk: 'walk',
  push: 'dip', wall: 'dip', knees: 'dip', floor: 'dip', pushup: 'dip', wallpush: 'dip', kneepush: 'dip',
  plank: 'hip', bridge: 'hip', crunch: 'hip', deadbug: 'hip', birddog: 'hip', clams: 'hip', heel: 'hip', raise: 'hip',
  stepup: 'lunge', split: 'lunge', revlunge: 'lunge',
  mshoulder: 'ohp', arnold: 'ohp',
}
export const still = (id, phase = 'peak') =>
  personal(id) ? personalArt(personal(id)) : '/demos/' + (REAL_DEMO_STILL[id] || 'front') + '.jpg'
export const oneSide = (id) =>
  personal(id)?.each ?? ['clams', 'raise', 'heel', 'split'].includes(id)

export function modelHTML(id) {
  return `<div class="movement">
 <div class="modelStage"><img src="${still(id)}" alt="Illustrated exercise position"><canvas hidden tabindex="0" aria-label="Rotate model with left and right arrows" role="img"></canvas>
 <span class="phaseName">Movement guide</span><span class="modelKind">3D</span></div>
 <div class="modelActions">
 <button class="ghost" data-act="play" disabled>Play</button><input aria-label="Movement position" type="range" value="0" min="0" max="1000" step="1">
 <select aria-label="Movement speed"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option></select></div>
 <div class="modelView">
 <button data-act="reset">Angle</button><button data-act="front">Front</button><button data-act="side">Side</button><button data-act="top">Above</button>
 </div><small class="modelInfo" role="status">Loading movement…</small>
 <div class="stillChoice" hidden><button class="ghost" data-act="setup">Start position</button><button class="ghost" data-act="peak">Midpoint</button></div>
 </div>`
}

// The 3D engine is loaded only for a requested demonstration. A blocked GPU
// or a lost context leaves the two local stills usable.
export function mountModel(root, id, { auto = false, onReady = () => {}, onLoss = () => {} } = {}) {
  const find = (k) => root.querySelector(k),
    canvas = find('canvas'),
    stage = find('.modelStage'),
    img = find('img')
  const ctrl = new AbortController(),
    signal = ctrl.signal
  const act = (n) => find('[data-act="' + n + '"]')
  const play = act('play'),
    speed = find('select'),
    bar = find('input'),
    info = find('.modelInfo')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let scene,
    definition,
    yaw,
    pitch,
    raf,
    last,
    drag,
    progress = 0,
    playing = false,
    driven = false,
    failed = false,
    drawn = 0
  const on = (el, event, cb) => el.addEventListener(event, cb, { signal })
  const stop = () => {
    playing = false
    cancelAnimationFrame(raf)
    play.textContent = 'Play'
  }
  const describe = () => {
    const half = definition[3] ? (progress * 2) % 1 : progress
    const index = half < 0.12 || half > 0.88 ? 1 : 2
    find('.phaseName').textContent =
      definition[index] + (definition[3] ? ' · ' + (progress < 0.5 ? '1 / 2' : '2 / 2') : '')
  }
  const fallback = () => {
    if (signal.aborted || failed) return
    failed = true
    stop()
    scene?.dispose()
    scene = null
    canvas.hidden = true
    img.hidden = false
    find('.modelActions').hidden = true
    find('.modelView').hidden = true
    find('.modelKind').textContent = 'Still'
    find('.stillChoice').hidden = false
    info.textContent = 'Interactive view unavailable. Compare both positions below.'
    const pick = (k) => {
      img.src = still(id, k)
      find('.phaseName').textContent = k === 'setup' ? 'Start position' : 'Midpoint'
      for (const t of ['setup', 'peak']) act(t).setAttribute('aria-pressed', String(t === k))
    }
    for (const k of ['setup', 'peak']) act(k).onclick = () => pick(k)
    pick('peak')
    onLoss()
  }
  const paint = () => {
    if (!scene || signal.aborted) return
    try {
      scene.render(progress)
      bar.value = Math.round(progress * 1000)
      describe()
    } catch {
      fallback()
    }
  }
  const tick = (time) => {
    if (!playing || signal.aborted || !scene) return
    if (document.hidden || !stage.getClientRects().length) {
      stop()
      return
    }
    if (time - last > 30) {
      progress =
        (progress + ((time - last) * Number(speed.value)) / (definition[3] ? 7200 : 3600)) % 1
      last = time
      paint()
    }
    if (playing) raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (playing || driven || !scene || document.hidden) return
    playing = true
    play.textContent = 'Pause'
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  const focus = (a, h, btn) => {
    if (!scene) return
    yaw = a
    pitch = h
    scene.view(a, h)
    for (const b of root.querySelectorAll('.modelView button'))
      b.setAttribute('aria-pressed', String(b === btn))
    paint()
  }
  const measure = () => {
    if (!scene || signal.aborted) return
    const r = canvas.getBoundingClientRect()
    if (!r.width || !r.height) return
    const scale = Math.min(devicePixelRatio || 1, 2, 960 / r.width)
    scene.resize(Math.round(r.width * scale), Math.round(r.height * scale))
    paint()
  }
  const ro = new ResizeObserver(measure)
  const pressed = (e) => {
    if (!scene || !e.isPrimary) return
    drag = [e.clientX, e.clientY, yaw, pitch]
    canvas.setPointerCapture(e.pointerId)
  }
  const rotate = (e) => {
    if (!drag || !e.isPrimary) return
    const [x, y, a, h] = drag
    focus(a + (e.clientX - x) * 0.68, Math.min(82, Math.max(0, h + (e.clientY - y) * 0.35)))
  }
  const ready = async () => {
    try {
      const [{ makeScene }, { guides }] = await Promise.all([
        import('./scene.mjs'),
        import('./poses.mjs'),
      ])
      if (signal.aborted || !root.isConnected) return
      definition = guides[id]
      scene = makeScene(canvas, id)
      if (!scene || !definition) return fallback()
      const base = definition[0],
        elevation =
          id === 'taps'
            ? 54
            : id === 'touch'
              ? -7
              : ['clams', 'raise'].includes(id)
                ? 17
                : [
                      'swim',
                      'bird',
                      'push',
                      'knees',
                      'bug',
                      'bridge',
                      'floor',
                    ].includes(id)
                  ? 22
                  : 7
      on(canvas, 'webglcontextlost', fallback)
      on(canvas, 'pointerdown', pressed)
      on(canvas, 'pointermove', rotate)
      on(canvas, 'lostpointercapture', () => (drag = null))
      on(canvas, 'keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          focus(yaw + (e.key === 'ArrowRight' ? 15 : -15), pitch)
        }
      })
      on(document, 'visibilitychange', () => {
        if (document.hidden) stop()
      })
      on(play, 'click', () => (playing ? stop() : start()))
      on(bar, 'input', () => {
        stop()
        progress = bar.valueAsNumber / 1000
        paint()
      })
      for (const [key, a, h] of [
        ['reset', base, elevation],
        ['front', 0, 6],
        ['side', 85, 6],
        ['top', 0, 76],
      ]) {
        on(act(key), 'click', () => focus(a, h, act(key)))
      }
      play.disabled = false
      img.hidden = true
      canvas.hidden = false
      info.textContent =
        'Drag to rotate · Illustrative motion' +
        (definition[3] ? ' · Both sides make one rep' : oneSide(id) ? ' · Repeat on each side' : '')
      progress = reduced || !auto ? (definition[3] ? 0.25 : 0.5) : 0
      measure()
      focus(base, elevation, act('reset'))
      if (failed) return
      ro.observe(stage)
      if (auto && !reduced) start()
      onReady()
    } catch {
      fallback()
    }
  }
  void ready()
  return {
    stop,
    dispose() {
      ctrl.abort()
      stop()
      ro.disconnect()
      scene?.dispose()
      scene = null
    },
    sync(position) {
      if (!scene || signal.aborted) return
      if (position == null) {
        driven = false
        return
      }
      if (!driven) {
        stop()
        driven = true
        measure()
      }
      const now = performance.now()
      if (now - drawn > 32 || (position === 0 && progress !== 0)) {
        progress = position
        drawn = now
        paint()
      }
    },
  }
}
