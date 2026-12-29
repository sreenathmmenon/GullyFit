/* Universal Accessibility & Senior-Friendly Layer (Ages 16 to 85+):
   - 1-tap Simple & Calm Mode (large WCAG AAA text, 3-tab shell, zero gym jargon)
   - Plain-language Joint & Comfort Guards (deterministic safe movement filtering)
   - 4 Built-in Functional Longevity 3D Routines + 10-Min Post-Meal Walk Timer
   - Giant Zero-Typing "Yes, done / Did fewer / Skip" Guided Runner with spoken cues
   - Post-session Joint Discomfort memory & Senior-Safe Hydration tracker */

import { iso } from './program.mjs'
import { still, modelHTML, mountModel } from './kinetics/player.mjs'
import { t } from './i18n.mjs'
import * as tactile from './tactile.mjs'

export const GUARD_DEFS = [
  { id: 'noFloor', label: 'No floor exercises' },
  { id: 'protectKnees', label: 'Gentle on knees' },
  { id: 'protectShoulders', label: 'Gentle on shoulders' },
  { id: 'nearSupport', label: 'Chair / wall support' },
  { id: 'breatheCues', label: 'Steady breathing cues' },
  { id: 'seniorNutrition', label: 'Muscle-preserving gentle nutrition' },
]

const FLOOR_IDS = new Set(['bridge', 'bird', 'bug', 'clams', 'floor', 'swim', 'raise', 'push', 'knees', 'touch', 'taps'])
const KNEE_HEAVY_IDS = new Set(['lunge', 'split', 'reverse', 'hack', 'leg', 'front'])
const SHOULDER_HEAVY_IDS = new Set(['ohp', 'press', 'zpress', 'dip', 'pull'])

export const LONGEVITY_ROUTINES = [
  {
    id: 'longevity_morning',
    title: 'Morning Joint Unwind',
    minutes: 8,
    gear: 'Chair',
    subtitle: 'Standing & chair · Zero floor',
    lines: [
      ['march', 2, 12],
      ['wall', 2, 8],
      ['seated', 2, 10],
      ['calf', 2, 10],
    ],
  },
  {
    id: 'longevity_stairs',
    title: 'Easy Stairs & Strong Legs',
    minutes: 10,
    gear: 'Chair',
    subtitle: 'Sit-to-stand & ankle strength',
    lines: [
      ['chair', 3, 8],
      ['seated', 2, 10],
      ['calf', 2, 12],
      ['march', 2, 12],
    ],
  },
  {
    id: 'longevity_balance',
    title: 'Steady Balance Practice',
    minutes: 8,
    gear: 'Chair',
    subtitle: 'Fall prevention · Near wall/chair',
    lines: [
      ['march', 2, 10],
      ['heel', 2, 8],
      ['chair', 2, 8],
      ['calf', 2, 10],
    ],
  },
  {
    id: 'longevity_desk',
    title: 'Desk & Back Relief',
    minutes: 10,
    gear: 'Bodyweight',
    subtitle: 'Posture, hips & gentle core',
    lines: [
      ['wall', 2, 10],
      ['chair', 2, 10],
      ['march', 2, 12],
      ['bridge', 2, 10],
    ],
  },
]

export function simpleModeEnabled() {
  try {
    return localStorage.getItem('gfSimpleMode') === '1'
  } catch {
    return false
  }
}

export function setSimpleMode(on) {
  try {
    localStorage.setItem('gfSimpleMode', on ? '1' : '0')
  } catch {}
  if (typeof document !== 'undefined') {
    if (on) document.documentElement.dataset.simple = '1'
    else delete document.documentElement.dataset.simple
  }
}

export function readGuards() {
  try {
    const raw = JSON.parse(localStorage.getItem('gfGuards') || '{}')
    return {
      noFloor: Boolean(raw.noFloor),
      protectKnees: Boolean(raw.protectKnees),
      protectShoulders: Boolean(raw.protectShoulders),
      nearSupport: Boolean(raw.nearSupport),
      breatheCues: raw.breatheCues !== false,
      seniorNutrition: Boolean(raw.seniorNutrition),
    }
  } catch {
    return {
      noFloor: false,
      protectKnees: false,
      protectShoulders: false,
      nearSupport: false,
      breatheCues: true,
      seniorNutrition: false,
    }
  }
}

export function saveGuards(next) {
  try {
    localStorage.setItem('gfGuards', JSON.stringify(next))
  } catch {}
}

export function avoidIdsFromGuards(guards) {
  const out = new Set()
  if (guards?.noFloor) for (const id of FLOOR_IDS) out.add(id)
  if (guards?.protectKnees) for (const id of KNEE_HEAVY_IDS) out.add(id)
  if (guards?.protectShoulders) for (const id of SHOULDER_HEAVY_IDS) out.add(id)
  return out
}

export function adaptLongevityRoutine(routine, guards = readGuards()) {
  const blocked = avoidIdsFromGuards(guards)
  const lines = routine.lines.map(([id, sets, reps]) => {
    if (blocked.has(id)) {
      if (FLOOR_IDS.has(id)) return ['seated', sets, reps]
      if (KNEE_HEAVY_IDS.has(id)) return ['chair', sets, reps]
      if (SHOULDER_HEAVY_IDS.has(id)) return ['wall', sets, reps]
    }
    return [id, sets, reps]
  })
  return { ...routine, lines }
}

export function readHydration(day = iso(Date.now()), profile = '') {
  try {
    const legacy = 'gfHydro:' + day
    const key = profile ? 'gfHydro:' + profile + ':' + day : legacy
    if (profile && localStorage.getItem(legacy) != null && localStorage.getItem(key) == null) {
      localStorage.setItem(key, localStorage.getItem(legacy))
      localStorage.removeItem(legacy)
    }
    return Math.max(0, Math.min(20, Number(localStorage.getItem(key)) || 0))
  } catch {
    return 0
  }
}

export function saveHydration(glasses, day = iso(Date.now()), profile = '') {
  try {
    localStorage.setItem('gfHydro:' + (profile ? profile + ':' : '') + day, String(Math.max(0, Math.min(20, glasses))))
  } catch {}
}

export function readDiscomfortLog() {
  try {
    return JSON.parse(localStorage.getItem('gfDiscomfort') || '{}')
  } catch {
    return {}
  }
}

export function recordDiscomfort(workoutId, level, exerciseIds = []) {
  try {
    const data = readDiscomfortLog()
    data[workoutId] = { level, exerciseIds, stamp: Date.now() }
    localStorage.setItem('gfDiscomfort', JSON.stringify(data))
  } catch {}
}

export function comfortCardHTML({ esc }) {
  const simple = simpleModeEnabled()
  const guards = readGuards()
  const activeCount = GUARD_DEFS.filter((g) => guards[g.id]).length
  return `<section class="cmCard" id="cmCard" aria-label="Gentle and joint-safe routines">
    <div class="cmHead">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Gentle &amp; Joint-Safe</span>
        <h3>${simple ? 'Simple Mode is active' : 'Mobility, balance &amp; chair routines'}</h3>
      </div>
      <small>Short, low-impact sessions for stiff mornings, joint comfort, or active recovery.</small>
    </div>

    <div class="cmRoutines">
      ${LONGEVITY_ROUTINES.map(
        (r) => `<button type="button" class="cmPlan" data-do="startLongevity:${esc(r.id)}">
          <b>${esc(r.title)}</b>
          <small>${r.minutes} min · ${esc(r.subtitle)}</small>
        </button>`,
      ).join('')}
      <button type="button" class="cmPlan walk" data-do="postMealWalk">
        <b>10-Min Post-Meal Walk</b>
        <small>10 min · Gentle walk after lunch or dinner</small>
      </button>
    </div>

    <details class="cmGuardsFold">
      <summary>Joint &amp; comfort preferences (${activeCount} active)</summary>
      <div class="cmGuardRow" id="cmGuards">
        ${GUARD_DEFS.map(
          (g) =>
            `<button type="button" class="cmGuardChip ${guards[g.id] ? 'on' : ''}" data-cm-guard="${esc(g.id)}" aria-pressed="${Boolean(guards[g.id])}">${guards[g.id] ? '✓ ' : '+ '}${esc(g.label)}</button>`,
        ).join('')}
      </div>
    </details>
  </section>`
}

export function bindComfortCard({ rerender, notice }) {
  const box = document.getElementById('cmGuards')
  if (!box) return
  box.onclick = (e) => {
    const btn = e.target.closest('[data-cm-guard]')
    if (!btn) return
    const key = btn.dataset.cmGuard
    const next = readGuards()
    next[key] = !next[key]
    saveGuards(next)
    tactile.tick()
    rerender()
    notice('Joint & comfort guard updated')
  }
}

/**
 * Giant Zero-Typing Guided Runner for Simple Mode & Functional Longevity Routines.
 * Uses 3 unmistakable human choices (Yes, done / Did fewer / Skip today) + spoken cues.
 */
export function openSimpleRunner({
  pop,
  close,
  esc,
  ex,
  lang,
  langName,
  secondName,
  canTranslate = false,
  api,
  notice,
  attach,
  getSnapshot,
  logReps,
  skipRow,
  finishNow,
}) {
  const guards = readGuards()
  let busy = false
  let viewer = null
  let audioEl = null
  let audioUrl = null
  let cueSeq = 0

  const disposeViewer = () => {
    viewer?.dispose()
    viewer = null
  }
  const stopAudio = () => {
    if (audioEl) {
      audioEl.pause()
      audioEl = null
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
      audioUrl = null
    }
  }

  function draw() {
    disposeViewer()
    stopAudio()
    const snap = getSnapshot()
    if (!snap || snap.allDone) {
      close()
      return
    }
    const move = ex[snap.id]
    const is3d = Boolean(move && !move[4] && !move.personal)
    const pic = move?.[4] ? '/demos/' + snap.id + '.jpg' : still(snap.id)
    const target = Math.max(1, snap.reps || 8)
    const fewer = Math.max(1, Math.round(target * 0.6))
    const cue = move?.[3] || 'Move slowly with steady control.'
    const breathNote = guards.breatheCues ? t(lang, 'breathCue') : t(lang, 'steadyCue')
    const supportNote = guards.nearSupport ? ' ' + t(lang, 'supportCue') : ''
    const repsLbl = t(lang, 'repsUnit')

    pop(
      `${t(lang, 'stepLabel')} ${snap.stepIndex + 1} ${t(lang, 'ofLabel')} ${snap.stepTotal} · ${t(lang, 'simpleGuide')}`,
      `<div id="cmRunner">
        <div class="cmRunHero">
          ${is3d ? `<div class="cm3dStage" id="cm3dStage">${modelHTML(snap.id)}</div>` : `<img src="${pic}" alt="" onerror="this.hidden=true">`}
          <span class="mono" lang="${esc(lang)}">${esc(t(lang, 'setLabel'))} ${snap.setNumber} ${esc(t(lang, 'ofLabel'))} ${snap.rowSets}</span>
          <h3>${esc(move?.[0] || snap.id)}</h3>
          ${secondName ? secondName(snap.id) : ''}
          <p id="cmCue" style="margin:0;font-size:15.5px;" lang="${esc(lang)}">${esc(cue)}</p>
          <div class="cmBreath" lang="${esc(lang)}">${esc(breathNote + supportNote)}</div>
          <div class="actions">
            <button type="button" class="ghost" id="cmSpeak" lang="${esc(lang)}">${esc(t(lang, 'hearAloud'))} (${esc(langName)})</button>
            <button type="button" class="ghost" data-do="guide:${esc(snap.id)}" lang="${esc(lang)}">${esc(t(lang, 'view3d'))}</button>
          </div>
        </div>
        <button type="button" class="cmBigYes" id="cmDone" lang="${esc(lang)}">${esc(t(lang, 'yesDone'))} · ${target} ${esc(repsLbl)}</button>
        <div class="cmSubBtns">
          <button type="button" id="cmFewer" lang="${esc(lang)}">${esc(t(lang, 'didFewer'))} (${fewer})</button>
          <button type="button" id="cmSkip" lang="${esc(lang)}">${esc(t(lang, 'skipToday'))}</button>
        </div>
        <button type="button" class="link" id="cmFinishEarly" lang="${esc(lang)}">${esc(t(lang, 'finishNow'))}</button>
      </div>`,
    )

    if (is3d) {
      const stage = document.getElementById('cm3dStage')
      if (stage) viewer = mountModel(stage, snap.id, { auto: true })
    }
    attach?.(() => {
      busy = false
      disposeViewer()
      stopAudio()
    })

    // Fetch translated movement cue asynchronously when non-English, online, and Sarvam is ready
    const seq = ++cueSeq
    if (lang && lang !== 'en-IN' && navigator.onLine && canTranslate) {
      api('training/guide', { move: snap.id, lang })
        .then((res) => {
          if (seq !== cueSeq) return
          const cueEl = document.getElementById('cmCue')
          if (cueEl && res?.text) cueEl.textContent = res.text
        })
        .catch(() => {})
    }

    document.getElementById('cmSpeak').onclick = async () => {
      const btn = document.getElementById('cmSpeak')
      btn.disabled = true
      const cueText = document.getElementById('cmCue')?.textContent || cue
      const text = `${move?.[0] || ''}. ${cueText} ${target} ${repsLbl}. ${breathNote}`
      try {
        const resp = await fetch('/api/training/speak', {
          method: 'POST',
          headers: { 'X-Gullyfit': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.slice(0, 220), lang }),
        })
        if (!resp.ok) throw new Error('offline')
        const blob = await resp.blob()
        stopAudio()
        audioUrl = URL.createObjectURL(blob)
        audioEl = new Audio(audioUrl)
        audioEl.onended = () => stopAudio()
        await audioEl.play()
      } catch {
        notice(cueText)
      } finally {
        if (btn.isConnected) btn.disabled = false
      }
    }

    const runAction = async (fn) => {
      if (busy) return
      busy = true
      try {
        await fn()
        const after = getSnapshot()
        if (!after || after.allDone) {
          disposeViewer()
          stopAudio()
          tactile.stamp()
          close()
          finishNow()
        } else {
          draw()
        }
      } catch (e) {
        notice(e.message || 'Could not save step.')
      } finally {
        busy = false
      }
    }

    document.getElementById('cmDone').onclick = () =>
      void runAction(async () => {
        await logReps(target)
        tactile.confirm()
      })
    document.getElementById('cmFewer').onclick = () =>
      void runAction(async () => {
        await logReps(fewer)
        tactile.confirm()
      })
    document.getElementById('cmSkip').onclick = () =>
      void runAction(async () => {
        await skipRow()
        tactile.tick()
      })
    document.getElementById('cmFinishEarly').onclick = () => {
      disposeViewer()
      stopAudio()
      close()
      finishNow()
    }
  }

  draw()
}

/**
 * 1-Tap Post-Meal Gentle Walk Timer (5 / 10 / 15 minutes).
 * Saves directly as a verified timed walk activity so it builds Habit Strength cleanly.
 */
export function openPostMealWalk({ state, pop, close, api, notice, reload, attach }) {
  let totalSec = 600
  let leftSec = 600
  let running = false
  let elapsed = 0
  let savedMs = 0
  let started = 0
  let saving = false
  function tick() {
    const ms = savedMs + (running ? performance.now() - started : 0)
    elapsed = Math.min(totalSec, Math.floor(ms / 1000))
    leftSec = totalSec - elapsed
    if (!leftSec && running) {
      clearInterval(timer)
      running = false
      savedMs = totalSec * 1000
      tactile.ready()
    }
    render()
  }
  let timer = null

  const fmt = (s) =>
    String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')

  function render() {
    const clock = document.getElementById('cmWalkClock')
    const toggle = document.getElementById('cmWalkGo')
    if (clock) clock.textContent = fmt(leftSec)
    const save = document.getElementById('cmWalkSave')
    if (save) {
      save.disabled = saving || !elapsed
      save.textContent = elapsed ? 'Done · Save ' + fmt(elapsed) : 'Start timer to log walk'
    }
    if (toggle) toggle.disabled = saving || !leftSec
    document.getElementById('cmWalkManual').disabled = saving || running
    if (toggle) toggle.textContent = running ? 'Pause walk' : elapsed > 0 ? 'Resume walk' : 'Start gentle walk'
  }

  async function saveWalk(manual = false) {
    if (saving) return
    if (running) {
      savedMs += performance.now() - started
      running = false
      clearInterval(timer)
    }
    tick()
    const mins = Number(document.getElementById('cmWalkMinutes').value)
    if (manual && (!Number.isInteger(mins) || mins < 1 || mins > 1440)) return notice('Enter minutes walked, from 1 to 1440.')
    if (manual && !confirm('Log ' + mins + ' minutes instead of the timer?')) return
    const secs = manual ? mins * 60 : elapsed
    if (!secs) return
    saving = true
    render()
    const today = iso(Date.now())
    try {
      await api(
        'training/timed',
        {
          id: crypto.randomUUID().replace(/-/g, ''),
          revision: crypto.randomUUID().replace(/-/g, ''),
          base: null,
          profile: state.profile,
          activity: {
            kind: 'walk',
            name: 'Post-meal gentle walk',
            day: today,
            rounds: [{ seconds: secs, meters: null, kg: null }],
            note: manual ? 'Manually entered duration' : 'Timed post-meal walk',
          },
        },
        'PUT',
      )
      tactile.stamp()
      close()
      await reload()
      notice(`Logged ${fmt(secs)} post-meal walk`)
    } catch (e) {
      saving = false
      if (document.getElementById('cmWalk')) render()
      notice(e.message || 'Could not save walk.')
    }
  }

  pop(
    'Post-Meal Gentle Walk',
    `<div id="cmWalk">
      <span class="mono">Gentle movement after a meal</span>
      <div class="cmWalkClock" id="cmWalkClock">10:00</div>
      <div class="cmWalkDurs">
        <button type="button" class="ghost" data-wd="300">5 min</button>
        <button type="button" class="ghost" data-wd="600">10 min</button>
        <button type="button" class="ghost" data-wd="900">15 min</button>
      </div>
      <small>Walk comfortably indoors or outside at an easy talking pace.</small>
      <button type="button" class="primary wide" id="cmWalkGo">Start gentle walk</button>
      <button type="button" class="ghost wide" id="cmWalkSave">Done · Save walk to my rhythm</button>
      <details><summary>Already walked?</summary>
      <label>Minutes walked<input type="number" id="cmWalkMinutes" min="1" max="1440"></label>
      <button type="button" class="ghost" id="cmWalkManual">Log minutes manually</button></details>
    </div>`,
  )

  for (const btn of document.querySelectorAll('[data-wd]')) {
    btn.onclick = () => {
      if (running || saving || (elapsed && !confirm('Reset the recorded time?'))) return
      savedMs = 0
      totalSec = Number(btn.dataset.wd)
      leftSec = totalSec
      elapsed = 0
      tactile.tick()
      render()
    }
  }
  document.getElementById('cmWalkGo').onclick = () => {
    tactile.tick()
    if (running) {
      savedMs += performance.now() - started
      clearInterval(timer)
    } else {
      started = performance.now()
      timer = setInterval(tick, 250)
    }
    running = !running
    tick()
  }
  render()
  document.getElementById('cmWalkManual').onclick = () => void saveWalk(true)
  document.getElementById('cmWalkSave').onclick = () => void saveWalk()
  attach(() => {
    clearInterval(timer)
  })
}
