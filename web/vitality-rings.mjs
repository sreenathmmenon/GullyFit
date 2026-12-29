/* The GullyFit Daily Seal (66-Tick Chronograph):
   Replaces generic boxed rings with one original interlocking daily emblem:
   - Outer 66-tick automaticity bezel
   - Live Habit Force % core
   - 4 interlocking arcs (Move, Habits, Recover/Rest Shield, opt-in Indian Fuel)
     or 3 calm arcs when Fuel is disabled or Simple Mode is active */

import { nutritionTargets } from './energy-engine.mjs'
import { iso, plus } from './program.mjs'
import {
  habitStrength,
  activeTrainingDays,
  protectedDays,
  todayCheckin,
  DEFAULT_HABITS,
} from './habit-engine.mjs'
import { resolutionDayNumber } from './resolution.mjs'

export function fuelEnabled() {
  try {
    return localStorage.getItem('gfFuelEnabled') === '1'
  } catch {
    return false
  }
}

export function setFuelEnabled(on) {
  try {
    localStorage.setItem('gfFuelEnabled', on ? '1' : '0')
  } catch {}
}

function polar(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0)
  const [x1, y1] = polar(cx, cy, r, a1)
  const large = a1 - a0 > 180 ? 1 : 0
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
}

function dailySealSvg({ pillars, trainSet, restSet, startDay, today, dayNum, forcePct, todayPct }) {
  const cx = 100
  const cy = 100
  let ticks = ''
  for (let i = 0; i < 66; i++) {
    const d = plus(startDay, i)
    const deg = (i / 66) * 360
    const cls =
      d === today
        ? 'dsTick today'
        : d < today && trainSet.has(d)
          ? 'dsTick done'
          : d < today && restSet.has(d)
            ? 'dsTick rest'
            : 'dsTick'
    const rIn = i % 11 === 0 || d === today ? 91 : 93.5
    const [x0, y0] = polar(cx, cy, rIn, deg)
    const [x1, y1] = polar(cx, cy, 97, deg)
    ticks += `<line class="${cls}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`
  }

  // Concentric luminous multi-arc rings (2026 Kinetic Horizon dial)
  const radii = pillars.length === 4 ? [81, 69, 57, 45] : [80, 66, 52]
  let arcs = ''
  pillars.forEach((p, idx) => {
    const r = radii[idx] || 46
    const circ = 2 * Math.PI * r
    const pct = Math.max(0, Math.min(100, Number(p.pct) || 0))
    const visPct = pct > 0 ? Math.max(8, pct) : 0
    const offset = circ * (1 - visPct / 100)
    arcs += `<circle class="khRingTrack" cx="${cx}" cy="${cy}" r="${r}"/>`
    if (visPct > 0) {
      arcs += `<circle class="khRingFill" cx="${cx}" cy="${cy}" r="${r}" stroke="${p.color}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`
    }
  })

  return `<svg class="dsSealSvg khDialSvg" viewBox="0 0 200 200" aria-hidden="true">
    <circle class="dsCore" cx="${cx}" cy="${cy}" r="36"/>
    ${ticks}
    ${arcs}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" class="dsCoreNum">${todayPct}%</text>
    <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="dsCoreLbl">DAY ${dayNum}/66</text>
  </svg>`
}

export function vitalityRingsHTML({ state, goal, esc, simple = false, today = iso(Date.now()) }) {
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const trainSet = new Set(trainDays)
  const restDays = protectedDays(state.checkins || [])
  const strength = habitStrength(trainDays, { today, targetPerWeek: goal || 3, restDays })
  const startDay = state.resolution?.start_day || (trainDays.length ? trainDays[0] : today)
  const dayNum = Math.min(66, Math.max(1, resolutionDayNumber(startDay, today)))

  // Pillar 1: Move & Strength (full workout = 100%, short floor/micro-win = 65%, prior momentum otherwise)
  const todayWorkouts = (state.workouts || []).filter(
    (w) => w.finished && !w.template && iso(w.updated * 1000) === today && w.exercises?.some((e) => e.logs?.length),
  )
  const todayTimed = (state.timed_sessions || []).filter((t) => t.activity?.day === today)
  const todaySets = todayWorkouts.reduce(
    (s, w) => s + (w.exercises || []).reduce((k, e) => k + (e.logs?.length || 0), 0),
    0,
  )
  const trainedToday = trainSet.has(today)
  const isFloorOnly = trainedToday && todaySets > 0 && todaySets <= 4 && !todayTimed.length
  const movePct = !trainedToday ? 0 : isFloorOnly ? 70 : 100
  const moveLabel = !trainedToday
    ? trainDays.length === 0
      ? '0 / 1 done'
      : `${strength}% rhythm`
    : isFloorOnly
      ? 'Floor saved'
      : todaySets
        ? `${todaySets} sets`
        : 'Done'

  // Pillar 2: Daily Habits
  const cur = todayCheckin(state.checkins || [], today)
  const habitDefs = state.habit_defs?.length ? state.habit_defs : DEFAULT_HABITS
  const habitTotal = Math.max(1, habitDefs.length)
  const habitsDone = Array.isArray(cur.habits) ? cur.habits.length : 0
  const habitPct = Math.min(100, Math.round((habitsDone / habitTotal) * 100))
  const habitLabel = `${habitsDone} / ${habitTotal} habits`

  // Pillar 3: Recover & Shield
  const bio = (state.biometrics || []).find((b) => b.day === today)
  const sleepH = bio?.sleep_minutes ? (bio.sleep_minutes / 60).toFixed(1) + 'h' : ''
  const recoverPct =
    cur.life_status || cur.rest_day
      ? 100
      : cur.readiness === 'fresh'
        ? 95
        : cur.readiness === 'steady'
          ? 85
          : cur.readiness === 'tired'
            ? 60
            : cur.readiness === 'sore'
              ? 55
              : bio?.sleep_minutes
                ? Math.min(100, Math.round((bio.sleep_minutes / 450) * 100))
                : 0
  const recoverLabel = cur.life_status
    ? cur.life_status[0].toUpperCase() + cur.life_status.slice(1)
    : cur.rest_day
      ? 'Protected rest'
      : cur.readiness
        ? cur.readiness[0].toUpperCase() + cur.readiness.slice(1)
        : sleepH || 'Check in'

  // Pillar 4: Opt-in Indian Fuel
  const showFuel = fuelEnabled() && !simple
  const todayMeals = (state.nutrition_logs || []).filter((m) => m.day === today)
  const protein = Math.round(todayMeals.reduce((s, m) => s + (m.protein_g || 0), 0))
  const targetP = nutritionTargets(state, today)?.protein_g
  const fuelPct = !showFuel
    ? 0
    : targetP
      ? Math.min(100, Math.round((protein / Math.max(1, targetP)) * 100))
      : protein > 0
        ? Math.min(100, Math.round((protein / 75) * 100))
        : 0

  const pillars = showFuel
    ? [
        { id: 'move', pct: movePct, color: 'var(--domain-kinetic)', a0: -40, a1: 40 },
        { id: 'habits', pct: habitPct, color: 'var(--domain-signal)', a0: 50, a1: 130 },
        { id: 'recover', pct: recoverPct, color: 'var(--domain-recovery)', a0: 140, a1: 220 },
        { id: 'fuel', pct: fuelPct, color: 'var(--domain-fuel)', a0: 230, a1: 310 },
      ]
    : [
        { id: 'move', pct: movePct, color: 'var(--domain-kinetic)', a0: -54, a1: 54 },
        { id: 'habits', pct: habitPct, color: 'var(--domain-signal)', a0: 66, a1: 174 },
        { id: 'recover', pct: recoverPct, color: 'var(--domain-recovery)', a0: 186, a1: 294 },
      ]

  const todayPct = Math.round(pillars.reduce((s, p) => s + p.pct, 0) / pillars.length)
  const sealed = (movePct >= 65 || cur.rest_day || !!cur.life_status) && recoverPct >= 55 && habitPct >= 40
  const svg = dailySealSvg({
    pillars,
    trainSet,
    restSet: restDays,
    startDay,
    today,
    dayNum,
    forcePct: strength,
    todayPct,
  })

  const fuelButton = showFuel
    ? `<button type="button" class="dsPillar khMetric ${fuelPct >= 70 ? 'done' : ''}" data-do="fuel" style="--p-c:var(--domain-fuel)" aria-label="Open Indian Fuel nutrition log">
        <div class="khMetTop"><span class="dsDot"></span><small>Fuel${targetP ? ' · ' + targetP + 'g' : ''}</small><strong>${protein}g</strong></div>
        <div class="khMetBar"><i style="width:${fuelPct}%"></i></div>
      </button>`
    : !simple
      ? `<button type="button" class="dsPillar khMetric dsOptIn" data-do="enableFuel" style="--p-c:var(--domain-fuel)" aria-label="Enable Indian Food and Protein tracking">
          <div class="khMetTop"><span class="dsDot"></span><small>Indian food</small><strong>+ Fuel</strong></div>
          <div class="khMetBar"><i style="width:0%"></i></div>
        </button>`
      : ''

  return `<section class="vrStrip dsSealCard khCard ${sealed ? 'is-sealed' : ''}" aria-label="Daily Kinetic Pulse" data-day="${esc(today)}">
    <time datetime="${esc(today)}" class="vrDate">${esc(today)}</time>
    <button type="button" class="dsDialBtn khDialBtn" data-do="progress" aria-label="Kinetic Pulse: Day ${dayNum}, ${strength}% consistency, ${todayPct}% today">
      ${svg}
    </button>
    <div class="dsRight">
      <div class="dsHead">
        <span class="dsTag">${sealed ? `Day ${dayNum} Sealed` : `Kinetic Pulse · Day ${dayNum}`}</span>
        <span class="dsForce mono">${strength}% rhythm</span>
      </div>
      <div class="dsGrid khGrid ${!showFuel && simple ? 'tri' : ''}">
        <button type="button" class="dsPillar khMetric ${movePct >= 65 ? 'done' : ''}" data-do="${trainedToday ? 'progress' : 'focusWorkout'}" style="--p-c:var(--domain-kinetic)" aria-label="Move and training rhythm">
          <div class="khMetTop"><span class="dsDot"></span><small>Move</small><strong>${esc(moveLabel)}</strong></div>
          <div class="khMetBar"><i style="width:${movePct}%"></i></div>
        </button>
        <button type="button" class="dsPillar khMetric ${habitPct >= 60 ? 'done' : ''}" data-do="focusRhythm" style="--p-c:var(--domain-signal)" aria-label="Daily habit stones">
          <div class="khMetTop"><span class="dsDot"></span><small>Habits</small><strong>${esc(habitLabel)}</strong></div>
          <div class="khMetBar"><i style="width:${habitPct}%"></i></div>
        </button>
        <button type="button" class="dsPillar khMetric ${recoverPct >= 80 ? 'done' : ''}" data-do="focusRhythm" style="--p-c:var(--domain-recovery)" aria-label="Daily recovery and rest shield">
          <div class="khMetTop"><span class="dsDot"></span><small>Recover</small><strong>${esc(recoverLabel)}</strong></div>
          <div class="khMetBar"><i style="width:${recoverPct}%"></i></div>
        </button>
        ${fuelButton}
      </div>
    </div>
  </section>`
}
