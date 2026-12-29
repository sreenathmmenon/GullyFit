/* Live OLED Watch Mode HUD: concentric SVG rings, Wake Lock, BLE HR telemetry,
   single-thumb weight/rep steppers, strict manual set confirmation, and Document PiP. */

import { secondsLeft } from './rest-clock.mjs'
import { createHeartRateClient, bleSupported } from './ble-hr.mjs'
import * as tactile from './tactile.mjs'

const fmtClock = (s) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')

export function ringOffsets({ doneSets, totalSets, restSeconds, restSpan, hrPct, setRatio }) {
  const outerCirc = 754 // 2 * pi * 120
  const midCirc = 641 // 2 * pi * 102
  const innerCirc = 534 // 2 * pi * 85
  const sessionFrac = totalSets > 0 ? Math.min(1, Math.max(0, doneSets / totalSets)) : 0
  const restFrac = restSpan > 0 ? Math.min(1, Math.max(0, restSeconds / restSpan)) : 0
  const innerFrac = hrPct != null ? Math.min(1, Math.max(0, hrPct / 100)) : Math.min(1, Math.max(0, setRatio || 0))
  return {
    outer: Math.round(outerCirc * (1 - sessionFrac)),
    middle: Math.round(midCirc * (1 - restFrac)),
    inner: Math.round(innerCirc * (1 - innerFrac)),
  }
}

export function openWatchHud({
  pop,
  close,
  esc,
  ic,
  attach,
  getSnapshot,
  deadline,
  adjustRest,
  commitSet,
  openVoice,
  unit = 'kg',
  stepWeight = 2.5,
}) {
  const snap0 = getSnapshot()
  if (!snap0) return

  pop(
    'Watch HUD · OLED',
    `<div class="whRoot" id="whRoot" data-ready="false">
      <div class="whTopBar">
        <span class="whMeta" id="whMeta"></span>
        <button type="button" class="whHrBtn" id="whHr" data-live="false">♥ HR strap</button>
      </div>
      <div class="whDial">
        <svg viewBox="0 0 264 264" aria-hidden="true">
          <circle cx="132" cy="132" r="120" fill="none" stroke="rgba(192,250,86,0.14)" stroke-width="11"/>
          <circle id="whRingOuter" cx="132" cy="132" r="120" fill="none" stroke="#c0fa56" stroke-width="11" stroke-linecap="round" stroke-dasharray="754" stroke-dashoffset="754"/>
          <circle cx="132" cy="132" r="102" fill="none" stroke="rgba(56,189,248,0.14)" stroke-width="10"/>
          <circle id="whRingMid" cx="132" cy="132" r="102" fill="none" stroke="#38bdf8" stroke-width="10" stroke-linecap="round" stroke-dasharray="641" stroke-dashoffset="641"/>
          <circle cx="132" cy="132" r="85" fill="none" stroke="rgba(251,113,133,0.14)" stroke-width="7"/>
          <circle id="whRingInner" cx="132" cy="132" r="85" fill="none" stroke="#fb7185" stroke-width="7" stroke-linecap="round" stroke-dasharray="534" stroke-dashoffset="534"/>
        </svg>
        <div class="whCenter">
          <span class="whPhase" id="whPhase">Ready</span>
          <strong class="whClock" id="whClock" role="timer">00:00</strong>
          <span class="whSub" id="whSub"></span>
        </div>
      </div>
      <div class="whLift">
        <strong id="whMove"></strong>
        <small id="whPrior"></small>
      </div>
      <div class="whSteppers" id="whSteppers">
        <div class="whStep" id="whWeightBox">
          <button type="button" data-wh-w="-1" aria-label="Decrease weight">−</button>
          <div class="whVal"><span id="whWeightVal">0</span><em>${esc(unit)}</em></div>
          <button type="button" data-wh-w="1" aria-label="Increase weight">+</button>
        </div>
        <div class="whStep">
          <button type="button" data-wh-r="-1" aria-label="Decrease reps">−</button>
          <div class="whVal"><span id="whRepsVal">0</span><em>reps</em></div>
          <button type="button" data-wh-r="1" aria-label="Increase reps">+</button>
        </div>
      </div>
      <button type="button" class="whConfirm" id="whConfirm"></button>
      <div class="whRestRow">
        <button type="button" data-wh-rest="-15">−15s</button>
        <button type="button" data-wh-rest="0">Skip</button>
        <button type="button" data-wh-rest="15">+15s</button>
        <button type="button" id="whVoice">${ic('mic')} Voice</button>
      </div>
      <div class="whFooter">
        <span id="whWake">Screen wake active</span>
        ${'documentPictureInPicture' in window ? '<button type="button" id="whFloat">Float mini-watch</button>' : '<span>Manual confirmation only</span>'}
      </div>
      <div class="whNote" id="whNote" role="status"></div>
    </div>`,
  )

  const root = document.getElementById('whRoot')
  const dlg = root.closest('dialog')
  dlg.classList.add('oledDialog')
  const el = (id) => root.querySelector('#' + id)
  const controller = new AbortController()
  const { signal } = controller

  let curWeight = Number(snap0.weight || 0)
  let curReps = Math.max(1, Number(snap0.reps || 8))
  let span = Math.max(30, secondsLeft(deadline(), Date.now()))
  let wasResting = deadline() > Date.now()
  let busy = false
  let wakeLock = null
  let pip = null
  let hrState = null

  const note = (msg) => {
    if (el('whNote')) el('whNote').textContent = msg || ''
  }

  const hrClient = createHeartRateClient({
    onReading: (reading) => {
      hrState = reading
      const btn = el('whHr')
      if (btn) {
        btn.dataset.live = 'true'
        btn.style.color = reading.color
        btn.style.borderColor = reading.color
        btn.textContent = `♥ ${reading.bpm} BPM · Z${reading.zone}`
      }
      paint()
    },
    onStatus: (st) => {
      if (st.message) note(st.message)
      const btn = el('whHr')
      if (btn && st.state !== 'connected') {
        btn.dataset.live = 'false'
        btn.removeAttribute('style')
        btn.textContent = st.state === 'connecting' ? 'Connecting…' : '♥ HR strap'
      }
    },
  })

  el('whHr').onclick = () => {
    tactile.tick()
    if (hrClient.connected()) {
      hrClient.disconnect()
      hrState = null
      paint()
    } else {
      void hrClient.connect()
    }
  }

  async function holdWake() {
    if (!('wakeLock' in navigator) || signal.aborted || document.hidden || wakeLock) return
    try {
      wakeLock = await navigator.wakeLock.request('screen')
      wakeLock.addEventListener('release', () => {
        wakeLock = null
      })
      if (el('whWake')) el('whWake').textContent = 'OLED Wake Lock on'
    } catch {
      if (el('whWake')) el('whWake').textContent = 'OLED Focus Mode'
    }
  }
  void holdWake()
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) void holdWake()
      paint()
    },
    { signal },
  )

  function paint() {
    if (signal.aborted) return
    const snap = getSnapshot()
    if (!snap) return
    const rem = secondsLeft(deadline(), Date.now())
    if (rem > 0) {
      wasResting = true
      if (rem > span) span = rem
    } else if (wasResting) {
      wasResting = false
      tactile.ready()
    }

    const phase = rem > 0 ? 'Resting' : snap.canLog ? 'Ready for set' : 'Exercise done'
    root.dataset.ready = String(rem === 0)
    el('whPhase').textContent = phase
    el('whClock').textContent = rem > 0 ? fmtClock(rem) : fmtClock(snap.elapsed || 0)
    el('whSub').textContent = `${snap.doneSets} of ${snap.totalSets} sets done`
    el('whMeta').textContent = `SET ${snap.setNumber} / ${snap.rowSets} · ${fmtClock(snap.elapsed || 0)}`
    el('whMove').textContent = snap.name
    el('whPrior').textContent = snap.priorText || 'Confirm set manually after finishing reps'
    el('whWeightBox').hidden = !snap.weighted
    el('whWeightVal').textContent = Number(curWeight.toFixed(2))
    el('whRepsVal').textContent = String(curReps)

    const confirmBtn = el('whConfirm')
    confirmBtn.disabled = busy || !snap.canLog
    confirmBtn.textContent = snap.canLog
      ? `Confirm Set ${snap.setNumber} · ${snap.weighted ? Number(curWeight.toFixed(2)) + ' ' + unit + ' × ' : ''}${curReps} reps`
      : 'All planned sets logged'

    const offsets = ringOffsets({
      doneSets: snap.doneSets,
      totalSets: snap.totalSets,
      restSeconds: rem,
      restSpan: span,
      hrPct: hrState ? hrState.pct : null,
      setRatio: snap.rowSets ? snap.rowDone / snap.rowSets : 0,
    })
    el('whRingOuter').setAttribute('stroke-dashoffset', String(offsets.outer))
    el('whRingMid').setAttribute('stroke-dashoffset', String(offsets.middle))
    el('whRingInner').setAttribute('stroke-dashoffset', String(offsets.inner))
    el('whRingInner').setAttribute('stroke', hrState ? hrState.color : '#a78bfa')

    for (const btn of root.querySelectorAll('[data-wh-rest]')) {
      const delta = Number(btn.dataset.whRest)
      btn.disabled = busy || (rem === 0 && delta <= 0)
    }

    if (pip && !pip.closed) {
      const d = pip.document
      if (d.querySelector('strong')) {
        d.querySelector('strong').textContent = rem > 0 ? fmtClock(rem) : fmtClock(snap.elapsed || 0)
        d.querySelector('small').textContent = `${phase} · ${snap.doneSets}/${snap.totalSets} sets`
      }
    }
  }

  for (const btn of root.querySelectorAll('[data-wh-w]')) {
    btn.onclick = () => {
      const dir = Number(btn.dataset.whW)
      curWeight = Math.max(0, Number((curWeight + dir * stepWeight).toFixed(2)))
      tactile.tick()
      paint()
    }
  }
  for (const btn of root.querySelectorAll('[data-wh-r]')) {
    btn.onclick = () => {
      const dir = Number(btn.dataset.whR)
      curReps = Math.max(1, Math.min(500, curReps + dir))
      tactile.tick()
      paint()
    }
  }
  for (const btn of root.querySelectorAll('[data-wh-rest]')) {
    btn.onclick = async () => {
      if (busy) return
      busy = true
      tactile.tick()
      try {
        await adjustRest(Number(btn.dataset.whRest), false)
        span = Math.max(30, secondsLeft(deadline(), Date.now()))
        note('')
      } catch (e) {
        note(e.message)
      } finally {
        busy = false
        paint()
      }
    }
  }
  el('whConfirm').onclick = async () => {
    if (busy) return
    busy = true
    paint()
    try {
      await commitSet({ weight: curWeight, reps: curReps })
      tactile.confirm()
      const nextSnap = getSnapshot()
      if (nextSnap) {
        curWeight = Number(nextSnap.weight ?? curWeight)
        curReps = Math.max(1, Number(nextSnap.reps ?? curReps))
      }
      span = Math.max(30, secondsLeft(deadline(), Date.now()))
      note('Set logged.')
    } catch (e) {
      note(e.message || 'Could not log set.')
    } finally {
      busy = false
      paint()
    }
  }
  el('whVoice').onclick = () => {
    tactile.tick()
    close()
    openVoice?.()
  }

  if (el('whFloat')) {
    el('whFloat').onclick = async () => {
      if (pip && !pip.closed) {
        pip.close()
        return
      }
      try {
        const win = await window.documentPictureInPicture.requestWindow({ width: 290, height: 220 })
        if (signal.aborted) {
          win.close()
          return
        }
        pip = win
        const doc = win.document
        doc.title = 'GullyFit · Watch HUD'
        const css = doc.createElement('link')
        css.rel = 'stylesheet'
        css.href = new URL('/watch-hud.css', location.href).href
        doc.head.append(css)
        doc.body.className = 'whMini'
        doc.body.innerHTML = `<div><small></small><strong>00:00</strong><div class="whMiniBtns"><button data-m="-15">−15s</button><button data-m="0">Skip</button><button data-m="15">+15s</button></div></div>`
        for (const b of doc.querySelectorAll('[data-m]')) {
          b.onclick = () => void adjustRest(Number(b.dataset.m), false)
        }
        const t = win.setInterval(paint, 300)
        win.addEventListener('pagehide', () => {
          win.clearInterval(t)
          if (pip === win) pip = null
        })
        paint()
      } catch {
        note('Floating mini-watch unavailable in this browser.')
      }
    }
  }

  const timer = setInterval(paint, 250)
  paint()
  attach(() => {
    controller.abort()
    clearInterval(timer)
    dlg.classList.remove('oledDialog')
    hrClient.disconnect()
    void wakeLock?.release().catch(() => {})
    pip?.close()
    pip = null
  })
}

export { bleSupported }
