/* Resolution & Behavioral Retention Science Engine:
   - "Never Miss Twice" Automatic Slip-Recovery & Friction Diagnosis (Zero Shame)
   - Executable 2-Minute Micro-Win Movement Snack (Atoms 2-Minute Rule)
   - Living Rhythm Tapestry (66-Day Multi-Pillar Interactive Heatmap + Day Receipt Inspector)
   - Weekly Banyan Growth Rings (12-Week Organic Cross-Section + Week Inspector)
   - On-Device 1080x1080 Solaris-Banyan PNG Proof Card Exporter */

import { iso, plus } from './program.mjs'
import { activeTrainingDays, habitStrength, protectedDays, todayCheckin } from './habit-engine.mjs'
import { resolutionDayNumber } from './resolution.mjs'
import * as tactile from './tactile.mjs'

export const MICRO_WIN_ROUTINE = {
  id: 'custom',
  title: '2-Min Micro-Win',
  gear: 'Chair',
  minutes: 2,
  rest: 30,
  lines: [
    ['chair', 1, 8],
    ['wall', 1, 8],
  ],
}

export const FRICTION_REASONS = [
  { id: 'no_time', label: 'No time', action: '2-min Micro-Win' },
  { id: 'low_energy', label: 'Low energy', action: '10-min gentle flow' },
  { id: 'stiff', label: 'Stiff / sore', action: 'Morning Joint Unwind' },
  { id: 'forgot', label: 'Forgot cue', action: 'Set Check-In Call' },
  { id: 'stale', label: 'Felt stale', action: 'Fresh workout' },
]

export function daysSinceLastActive(workouts = [], timed = [], today = iso(Date.now())) {
  const days = activeTrainingDays(workouts, timed).filter((d) => d <= today)
  if (!days.length) return null
  const last = days[days.length - 1]
  const diff = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(last + 'T00:00:00Z')) / 86400000)
  return { gapDays: Math.max(0, diff), lastDay: last }
}

export function needsSlipRecovery(state, today = iso(Date.now())) {
  try {
    if (localStorage.getItem('gfSlipDismiss:' + today) === '1') return null
  } catch {}
  const cur = todayCheckin(state.checkins || [], today)
  if (cur.rest_day || cur.life_status) return null
  const info = daysSinceLastActive(state.workouts, state.timed_sessions, today)
  if (!info || info.gapDays < 2) return null
  return info
}

export function dismissSlipToday(today = iso(Date.now())) {
  try {
    localStorage.setItem('gfSlipDismiss:' + today, '1')
  } catch {}
}

export function slipRecoveryHTML({ state, esc, today = iso(Date.now()) }) {
  const slip = needsSlipRecovery(state, today)
  if (!slip) return ''
  return `<section class="srCard" id="srCard" aria-label="Never miss twice bounce-back recovery">
    <div class="between">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Never Miss Twice · Zero-Shame Reset</span>
        <h3>${slip.gapDays} days away? Welcome back cleanly.</h3>
      </div>
      <button type="button" class="link" id="srDismiss">Dismiss</button>
    </div>
    <p>Missing a day is normal life. What actually got in the way? Tap one below and GullyFit will adapt today’s plan immediately.</p>
    <div class="srGrid" role="group" aria-label="Friction diagnosis">
      ${FRICTION_REASONS.map(
        (r) => `<button type="button" class="srBtn" data-sr-fix="${r.id}">
          <b>${esc(r.label)}</b>
          <small>→ ${esc(r.action)}</small>
        </button>`,
      ).join('')}
    </div>
  </section>`
}

export function bindSlipRecovery({
  today = iso(Date.now()),
  onMicroWin,
  onLowEnergy,
  onStiff,
  onForgot,
  onStale,
  rerender,
}) {
  const card = document.getElementById('srCard')
  if (!card) return
  const dis = document.getElementById('srDismiss')
  if (dis) {
    dis.onclick = () => {
      dismissSlipToday(today)
      tactile.tick()
      rerender()
    }
  }
  card.onclick = (e) => {
    const btn = e.target.closest('[data-sr-fix]')
    if (!btn) return
    const id = btn.dataset.srFix
    dismissSlipToday(today)
    tactile.confirm()
    if (id === 'no_time') onMicroWin?.()
    else if (id === 'low_energy') onLowEnergy?.()
    else if (id === 'stiff') onStiff?.()
    else if (id === 'forgot') onForgot?.()
    else if (id === 'stale') onStale?.()
  }
}

export function computeJourney66(state, today = iso(Date.now())) {
  const activeSet = new Set(activeTrainingDays(state.workouts, state.timed_sessions))
  const restSet = protectedDays(state.checkins || [])

  // Per-day aggregates for rich multi-pillar Tapestry tiles & Day Receipt Inspector
  const setsByDay = new Map()
  const titleByDay = new Map()
  for (const w of state.workouts || []) {
    if (!w.finished || w.template) continue
    const d = iso(w.updated * 1000)
    const sets = (w.exercises || []).reduce((s, e) => s + (e.logs?.length || 0), 0)
    if (!sets) continue
    setsByDay.set(d, (setsByDay.get(d) || 0) + sets)
    if (!titleByDay.has(d)) titleByDay.set(d, w.title || 'Strength session')
  }
  const timedByDay = new Map()
  for (const t of state.timed_sessions || []) {
    const d = t.activity?.day
    if (!d) continue
    const secs = (t.activity.rounds || []).reduce((s, r) => s + (r.seconds || 0), 0)
    timedByDay.set(d, (timedByDay.get(d) || 0) + secs)
    if (!titleByDay.has(d)) titleByDay.set(d, t.activity.title || 'Timed session')
  }
  const checkinByDay = new Map((state.checkins || []).map((c) => [c.day, c]))
  const proteinByDay = new Map()
  for (const m of state.nutrition_logs || []) {
    if (!m.day) continue
    proteinByDay.set(m.day, Math.round((proteinByDay.get(m.day) || 0) + (m.protein_g || 0)))
  }

  const startDay =
    state.resolution?.start_day ||
    (activeSet.size ? [...activeSet].sort()[0] : today)
  const currentDayNum = Math.min(66, Math.max(1, resolutionDayNumber(startDay, today)))
  const tiles = []
  let activeCount = 0
  let restCount = 0
  let floorCount = 0
  let bounceBacks = 0
  let prevMissed = false

  for (let i = 0; i < 66; i++) {
    const d = plus(startDay, i)
    const sets = setsByDay.get(d) || 0
    const timedSec = timedByDay.get(d) || 0
    const ck = checkinByDay.get(d)
    const habitsCount = Array.isArray(ck?.habits) ? ck.habits.length : 0
    const protein = proteinByDay.get(d) || 0
    let status = 'future'
    let kind = 'future'
    let bounce = false
    let summary = 'Ahead on your 66-day horizon'

    if (d <= today) {
      if (activeSet.has(d)) {
        status = 'active'
        activeCount++
        const isFloor = (sets > 0 && sets <= 4 && timedSec === 0) || (sets === 0 && timedSec > 0 && timedSec <= 660)
        kind = isFloor ? 'floor' : 'full'
        if (isFloor) floorCount++
        if (prevMissed) {
          bounceBacks++
          bounce = true
        }
        prevMissed = false
        summary = titleByDay.get(d) || (isFloor ? 'Floor Rescue / Micro-Win' : 'Confirmed training session')
      } else if (restSet.has(d)) {
        status = 'rest'
        kind = 'rest'
        restCount++
        prevMissed = false
        summary = ck?.life_status
          ? `Protected ${ck.life_status} day (zero decay)`
          : 'Protected recovery rest day'
      } else if (habitsCount > 0) {
        status = d === today ? 'today' : 'open'
        kind = 'habitOnly'
        if (d < today) prevMissed = true
        summary = `Habits-only day (${habitsCount} stones logged)`
      } else {
        status = d === today ? 'today' : 'open'
        kind = d === today ? 'today' : 'open'
        if (d < today) prevMissed = true
        summary = d === today ? 'Today is open. Even a 2-min Micro-Win locks it in.' : 'Open day (no session logged)'
      }
    }
    tiles.push({
      num: i + 1,
      day: d,
      status,
      kind,
      sets,
      timedMin: Math.round(timedSec / 60),
      habitsCount,
      protein,
      readiness: ck?.readiness || '',
      spark: (kind === 'full' || kind === 'floor') && habitsCount >= 2,
      bounce,
      summary,
    })
  }
  const phase =
    currentDayNum <= 14
      ? 'Phase 1 · Days 1 to 14'
      : currentDayNum <= 35
        ? 'Phase 2 · Days 15 to 35'
        : currentDayNum <= 55
          ? 'Phase 3 · Days 36 to 55'
          : 'Phase 4 · Days 56 to 66'
  return { startDay, currentDayNum, tiles, activeCount, restCount, floorCount, bounceBacks, phase }
}

/**
 * Computes 12 concentric weekly Banyan Growth Rings (oldest W1 at core -> current W12 outer edge).
 */
export function computeBanyanWeeks(state, goal = 3, today = iso(Date.now())) {
  const activeSet = new Set(activeTrainingDays(state.workouts, state.timed_sessions))
  const restSet = protectedDays(state.checkins || [])
  const setsByDay = new Map()
  for (const w of state.workouts || []) {
    if (!w.finished || w.template) continue
    const d = iso(w.updated * 1000)
    const sets = (w.exercises || []).reduce((s, e) => s + (e.logs?.length || 0), 0)
    if (sets) setsByDay.set(d, (setsByDay.get(d) || 0) + sets)
  }

  const target = Math.max(2, Number(goal) || 3)
  const totalWeeks = 12
  const startOf12 = plus(today, -(totalWeeks * 7 - 1))
  const weeks = []
  for (let w = 0; w < totalWeeks; w++) {
    const wStart = plus(startOf12, w * 7)
    const wEnd = plus(wStart, 6)
    let activeDays = 0
    let protectedCount = 0
    let sets = 0
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const d = plus(wStart, dIdx)
      if (d > today) continue
      if (activeSet.has(d)) activeDays++
      else if (restSet.has(d)) protectedCount++
      sets += setsByDay.get(d) || 0
    }
    const kind =
      activeDays >= target
        ? 'full'
        : activeDays > 0
          ? 'floor'
          : protectedCount > 0
            ? 'rest'
            : w === totalWeeks - 1
              ? 'current'
              : 'open'
    weeks.push({
      weekNum: w + 1,
      start: wStart,
      end: wEnd > today ? today : wEnd,
      activeDays,
      protectedCount,
      sets,
      target,
      kind,
    })
  }
  return weeks
}

function receiptHTML(tile, esc) {
  if (!tile) return ''
  const badges = []
  if (tile.sets) badges.push(`<span class="jmBadge">${tile.sets} sets</span>`)
  if (tile.timedMin) badges.push(`<span class="jmBadge">${tile.timedMin} min</span>`)
  if (tile.habitsCount) badges.push(`<span class="jmBadge">${tile.habitsCount} habits</span>`)
  if (tile.protein) badges.push(`<span class="jmBadge">${tile.protein}g protein</span>`)
  if (tile.readiness) badges.push(`<span class="jmBadge">${esc(tile.readiness)}</span>`)
  if (tile.kind === 'rest') badges.push(`<span class="jmBadge">Decay paused</span>`)
  if (tile.bounce) badges.push(`<span class="jmBadge">Bounce-back</span>`)
  return `<div>
      <strong>Day ${tile.num} of 66 · ${esc(tile.day)}</strong>
      <small>${esc(tile.summary)}</small>
    </div>
    <div class="jmBadges mono">${badges.join('') || '<span class="jmBadge">Tap any day</span>'}</div>`
}

export function journeyMapHTML({ state, goal, esc, today = iso(Date.now()) }) {
  const j = computeJourney66(state, today)
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const target = goal || state.resolution?.target_days_per_week || 3
  const score = habitStrength(trainDays, {
    today,
    targetPerWeek: target,
    restDays: protectedDays(state.checkins || []),
  })
  const title = state.resolution?.active ? state.resolution.title : 'Living Rhythm Tapestry'
  const selTile = j.tiles[Math.max(0, j.currentDayNum - 1)]
  const weeks = computeBanyanWeeks(state, target, today)
  const curWk = weeks[weeks.length - 1]

  const cx = 120
  const cy = 120
  const banyanRings = [
    `<circle cx="${cx}" cy="${cy}" r="11" fill="var(--domain-kinetic)" opacity="0.9"/>`,
    ...weeks.map((wk, i) => {
      const r = 20 + i * 8
      const isCur = i === weeks.length - 1
      const color =
        wk.kind === 'full'
          ? 'var(--domain-kinetic)'
          : wk.kind === 'floor'
            ? 'var(--domain-fuel)'
            : wk.kind === 'rest'
              ? 'var(--domain-recovery)'
              : wk.kind === 'current'
                ? 'var(--domain-signal)'
                : 'var(--hairline-strong)'
      const sw = wk.kind === 'full' ? (isCur ? 6 : 4.6) : wk.kind === 'open' ? 1.5 : isCur ? 5 : 3.4
      const dash = wk.kind === 'open' ? 'stroke-dasharray="3 5"' : wk.kind === 'rest' ? 'stroke-dasharray="9 4"' : ''
      return `<circle class="byRing ${isCur ? 'sel' : ''}" data-by-wk="${i}" cx="${cx}" cy="${cy}" r="${r}" stroke="${color}" stroke-width="${sw}" ${dash} opacity="${isCur ? 1 : wk.kind === 'open' ? 0.5 : 0.82}"/>`
    }),
  ].join('')

  return `<div class="gfTrackingDuo">
    <section class="srCard jmCard" id="jmCard" aria-label="66-day living rhythm tapestry">
      <div class="between">
        <div>
          <span class="gfTickHead" style="--tick-color:var(--domain-voice)">66-Day Journey · ${esc(j.phase)}</span>
          <h3>${esc(title)}</h3>
          <small>Day ${j.currentDayNum} of 66 · ${j.activeCount} active · ${j.restCount} protected · ${score}% consistency</small>
        </div>
        <button type="button" class="ghost" id="jmProofBtn">Share Proof Card</button>
      </div>
      <div class="jmGrid" id="jmGrid" role="group" aria-label="66-day interactive tapestry">
        ${j.tiles
          .map(
            (t) =>
              `<button type="button" class="jmDot ${t.status} kind-${t.kind} ${t.bounce ? 'bounce' : ''} ${t.num === j.currentDayNum ? 'sel' : ''}" data-jm-day="${t.num - 1}" title="Day ${t.num} (${t.day}): ${esc(t.summary)}" aria-label="Day ${t.num}: ${esc(t.summary)}">${t.spark ? '<i class="jmSpark"></i>' : ''}</button>`,
          )
          .join('')}
      </div>
      <div class="jmLegend">
        <span><i class="jmSw full"></i>Full session</span>
        <span><i class="jmSw floor"></i>Floor / Micro-Win</span>
        <span><i class="jmSw rest"></i>Protected rest</span>
        <span><i class="jmSw habitOnly"></i>Habits-only</span>
        <span><i class="jmSw today"></i>Today</span>
      </div>
      <div class="jmReceipt" id="jmReceipt">${receiptHTML(selTile, esc)}</div>
    </section>

    <section class="srCard byCard" id="byCard" aria-label="12-week Banyan growth rings">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-fuel)">12-Week Rhythm</span>
        <h3>Banyan Growth Rings</h3>
        <small>Each week adds a permanent ring. Past progress never resets to zero. Tap any ring.</small>
      </div>
      <div class="byStage">
        <svg viewBox="0 0 240 240" class="bySvg" id="bySvg" role="img" aria-label="12-week concentric growth rings">${banyanRings}</svg>
      </div>
      <div class="byInspector" id="byInspector">
        <strong>Week ${curWk.weekNum} (${esc(curWk.start)} to ${esc(curWk.end)})</strong>
        <small class="mono">${curWk.activeDays} / ${curWk.target} active days · ${curWk.sets} confirmed sets${curWk.protectedCount ? ` · ${curWk.protectedCount} protected` : ''}</small>
      </div>
    </section>
  </div>`
}

const PROOF_THEMES = {
  light: {
    bg: '#F7F4ED',
    card: '#FFFDF9',
    border: 'rgba(23,33,27,0.12)',
    accent: '#184231',
    ink: '#17211B',
    muted: '#495A51',
    ringOpen: 'rgba(23,33,27,0.16)',
    ringColors: { full: '#184231', floor: '#D97706', rest: '#1B5C8A', current: '#C24520' },
    tiles: {
      full: ['#184231', '#FFFDF9'],
      floor: ['#D97706', '#FFFDF9'],
      rest: ['#1B5C8A', '#FFFDF9'],
      habitOnly: ['#C24520', '#FFFDF9'],
      today: ['#17211B', '#FFFDF9'],
      open: ['#E4DAC8', '#5C6D64'],
      future: ['#EFE7D9', '#73837A'],
    },
  },
  dark: {
    bg: '#0B0E14',
    card: '#131924',
    border: 'rgba(184,255,60,0.2)',
    accent: '#B8FF3C',
    ink: '#F4F7FB',
    muted: '#9BA7B8',
    ringOpen: 'rgba(244,247,251,0.16)',
    ringColors: { full: '#B8FF3C', floor: '#F5B942', rest: '#38BDF8', current: '#FF7847' },
    tiles: {
      full: ['#B8FF3C', '#0B0E14'],
      floor: ['#F5B942', '#0B0E14'],
      rest: ['#38BDF8', '#0B0E14'],
      habitOnly: ['#FF7847', '#0B0E14'],
      today: ['#F4F7FB', '#0B0E14'],
      open: ['#1D2534', '#7E8B9E'],
      future: ['#141A26', '#566378'],
    },
  },
}

function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(',')
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png'
  const bin = atob(parts[1])
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function drawBanyanEmblem(ctx, weeks, pal, bx, by, coreR, baseR, stepR, scale = 1) {
  ctx.beginPath()
  ctx.arc(bx, by, coreR, 0, Math.PI * 2)
  ctx.fillStyle = pal.accent
  ctx.fill()
  weeks.forEach((wk, i) => {
    const r = baseR + i * stepR
    ctx.beginPath()
    ctx.arc(bx, by, r, 0, Math.PI * 2)
    ctx.strokeStyle = pal.ringColors[wk.kind] || pal.ringOpen
    ctx.lineWidth = (wk.kind === 'full' ? 3.2 : wk.kind === 'open' ? 1.2 : 2.4) * scale
    ctx.setLineDash(wk.kind === 'open' ? [3 * scale, 4 * scale] : wk.kind === 'rest' ? [6 * scale, 3 * scale] : [])
    ctx.stroke()
  })
  ctx.setLineDash([])
}

function drawTapestryGrid(ctx, tiles, pal, startX, startY, cell, gapX, gapY, radius) {
  const cols = 11
  tiles.forEach((tile, idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const cx = startX + col * (cell + gapX)
    const cy = startY + row * (cell + gapY)
    const [fill, textColor] = pal.tiles[tile.kind] || pal.tiles.future
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(cx, cy, cell, cell, radius)
    ctx.fill()
    ctx.fillStyle = textColor
    ctx.font = '600 20px monospace'
    const label = String(tile.num)
    ctx.fillText(label, cx + (tile.num < 10 ? cell * 0.41 : cell * 0.31), cy + cell * 0.59)
  })
}

function drawTapestryLegend(ctx, pal, x, y) {
  const items = [
    ['full', 'Full session'],
    ['floor', 'Micro-win'],
    ['rest', 'Protected rest'],
    ['today', 'Today'],
  ]
  let curX = x
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif'
  for (const [kind, label] of items) {
    const [fill] = pal.tiles[kind]
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(curX, y - 16, 18, 18, 5)
    ctx.fill()
    ctx.fillStyle = pal.muted
    ctx.fillText(label, curX + 26, y)
    curX += ctx.measureText(label).width + 58
  }
}

function triggerPngDownload(dataUrl, filename) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  a.click()
}

/**
 * Generates an editorial offline PNG Proof Card via Canvas (real verified stats only).
 * Supports format ('square' 1080x1080 or 'story' 1080x1920) and theme ('light' or 'dark').
 * Downloads automatically unless download: false is passed, and returns { blob, dataUrl, filename, caption, canvas }.
 */
export function exportProofCardPNG({
  state,
  goal,
  today = iso(Date.now()),
  format = 'square',
  theme = 'light',
  download = true,
}) {
  const mode = format === 'story' ? 'story' : 'square'
  const paletteKey = theme === 'dark' ? 'dark' : 'light'
  const pal = PROOF_THEMES[paletteKey]
  const j = computeJourney66(state, today)
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const target = goal || state.resolution?.target_days_per_week || 3
  const score = habitStrength(trainDays, {
    today,
    targetPerWeek: target,
    restDays: protectedDays(state.checkins || []),
  })
  const totalSets = (state.workouts || [])
    .filter((w) => w.finished && !w.template)
    .reduce((sum, w) => sum + (w.exercises || []).reduce((s, e) => s + (e.logs?.length || 0), 0), 0)
  const title = state.resolution?.active ? state.resolution.title : '66-Day Strength & Rhythm'
  const weeks = computeBanyanWeeks(state, target, today)

  const width = 1080
  const height = mode === 'story' ? 1920 : 1080
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, width, height)

  if (mode === 'square') {
    ctx.fillStyle = pal.accent
    ctx.fillRect(64, 72, 8, 92)

    ctx.fillStyle = pal.muted
    ctx.font = '600 24px monospace'
    ctx.fillText('GULLYFIT · VERIFIED 66-DAY PROOF CARD', 96, 106)

    ctx.fillStyle = pal.ink
    ctx.font = '700 50px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(title.slice(0, 42), 96, 166, 760)

    drawBanyanEmblem(ctx, weeks, pal, 946, 128, 7, 13, 5.2, 1)

    const stats = [
      ['DAY', `${j.currentDayNum} / 66`],
      ['CONSISTENCY', `${score}%`],
      ['ACTIVE DAYS', String(j.activeCount)],
      ['CONFIRMED SETS', String(totalSets)],
    ]
    stats.forEach(([lbl, val], idx) => {
      const x = 64 + idx * 244
      ctx.fillStyle = pal.card
      ctx.beginPath()
      ctx.roundRect(x, 224, 224, 134, 18)
      ctx.fill()
      ctx.strokeStyle = pal.border
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = pal.muted
      ctx.font = '600 18px monospace'
      ctx.fillText(lbl, x + 22, 266)
      ctx.fillStyle = idx === 1 ? pal.accent : pal.ink
      ctx.font = '700 44px -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillText(val, x + 22, 330)
    })

    drawTapestryGrid(ctx, j.tiles, pal, 82, 408, 76, 8, 10, 16)
    drawTapestryLegend(ctx, pal, 82, 956)

    ctx.fillStyle = pal.muted
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(`Phase: ${j.phase} · Bounce-backs: ${j.bounceBacks} · ${today}`, 64, 1018)
  } else {
    // 1080x1920 vertical Story layout with top/bottom safe zones for WhatsApp Status & Instagram Stories
    ctx.fillStyle = pal.accent
    ctx.fillRect(72, 150, 10, 106)

    ctx.fillStyle = pal.muted
    ctx.font = '600 24px monospace'
    ctx.fillText('GULLYFIT · VERIFIED 66-DAY PROOF CARD', 108, 188)

    ctx.fillStyle = pal.ink
    ctx.font = '700 56px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(title.slice(0, 26), 108, 254)

    // Left hero metric card: Consistency
    ctx.fillStyle = pal.card
    ctx.beginPath()
    ctx.roundRect(72, 326, 456, 304, 24)
    ctx.fill()
    ctx.strokeStyle = pal.border
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = pal.muted
    ctx.font = '600 22px monospace'
    ctx.fillText('CONSISTENCY', 108, 384)
    ctx.fillStyle = pal.accent
    ctx.font = '700 108px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(`${score}%`, 108, 508)
    ctx.fillStyle = pal.ink
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(`Day ${j.currentDayNum} of 66`, 108, 566)
    ctx.fillStyle = pal.muted
    ctx.font = '500 20px monospace'
    ctx.fillText(j.phase, 108, 602)

    // Right hero card: 12-Week Banyan Growth Rings
    ctx.fillStyle = pal.card
    ctx.beginPath()
    ctx.roundRect(552, 326, 456, 304, 24)
    ctx.fill()
    ctx.strokeStyle = pal.border
    ctx.lineWidth = 2
    ctx.stroke()

    drawBanyanEmblem(ctx, weeks, pal, 780, 464, 10, 18, 7.6, 1.35)
    ctx.fillStyle = pal.muted
    ctx.font = '600 19px monospace'
    ctx.fillText('12-WEEK BANYAN RINGS', 648, 604)

    // 3 Stat strip
    const storyStats = [
      ['ACTIVE DAYS', String(j.activeCount)],
      ['CONFIRMED SETS', String(totalSets)],
      ['BOUNCE-BACKS', String(j.bounceBacks)],
    ]
    storyStats.forEach(([lbl, val], idx) => {
      const x = 72 + idx * 320
      ctx.fillStyle = pal.card
      ctx.beginPath()
      ctx.roundRect(x, 662, 296, 146, 20)
      ctx.fill()
      ctx.strokeStyle = pal.border
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = pal.muted
      ctx.font = '600 19px monospace'
      ctx.fillText(lbl, x + 26, 708)
      ctx.fillStyle = pal.ink
      ctx.font = '700 50px -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillText(val, x + 26, 776)
    })

    // 66-Day Tapestry panel
    ctx.fillStyle = pal.card
    ctx.beginPath()
    ctx.roundRect(64, 850, 952, 664, 26)
    ctx.fill()
    ctx.strokeStyle = pal.border
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = pal.muted
    ctx.font = '600 20px monospace'
    ctx.fillText('66-DAY LIVING RHYTHM TAPESTRY', 96, 902)

    drawTapestryGrid(ctx, j.tiles, pal, 92, 932, 74, 8, 10, 16)
    drawTapestryLegend(ctx, pal, 96, 1478)

    // Footer inside safe zone
    ctx.strokeStyle = pal.border
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(72, 1582)
    ctx.lineTo(1008, 1582)
    ctx.stroke()

    ctx.fillStyle = pal.ink
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText('Real sets, steady rhythm, zero streak guilt.', 72, 1640)

    ctx.fillStyle = pal.muted
    ctx.font = '500 22px monospace'
    ctx.fillText(`${j.phase} · ${j.restCount} protected rest · ${today}`, 72, 1690)

    ctx.fillStyle = pal.accent
    ctx.font = '700 24px monospace'
    ctx.fillText('GULLYFIT', 882, 1690)
  }

  const dataUrl = canvas.toDataURL('image/png')
  const blob = dataUrlToBlob(dataUrl)
  const filename = `gullyfit-66day-proof-${mode}-${paletteKey}-${today}.png`
  const caption = `Day ${j.currentDayNum} of 66 on GullyFit: ${score}% consistency, ${j.activeCount} active days, ${totalSets} confirmed sets. Real progress without streak guilt. #GullyFit`

  if (download !== false) {
    triggerPngDownload(dataUrl, filename)
  }
  return { blob, dataUrl, filename, caption, canvas }
}

function openProofCardStudio({ state, goal, notice, esc, today }) {
  let dlg = document.getElementById('pcStudioDialog')
  if (!dlg) {
    dlg = document.createElement('dialog')
    dlg.id = 'pcStudioDialog'
    dlg.className = 'pcDialog'
    dlg.setAttribute('aria-label', 'Proof Card Studio')
    document.body.appendChild(dlg)
  }

  let format = 'square'
  let theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  let current = null

  dlg.innerHTML = `<div class="pcStudio">
    <div class="between">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">On-Device PNG Studio</span>
        <h2>Share Proof Card</h2>
      </div>
      <button type="button" class="ghost" id="pcClose">Close</button>
    </div>
    <div class="pcControls">
      <div class="pcSeg" role="group" aria-label="Card format">
        <button type="button" data-pc-fmt="square" aria-pressed="true" class="on">Square (1080×1080)</button>
        <button type="button" data-pc-fmt="story" aria-pressed="false">Story (1080×1920)</button>
      </div>
      <div class="pcSeg" role="group" aria-label="Card theme">
        <button type="button" data-pc-theme="light" aria-pressed="${theme === 'light'}" class="${theme === 'light' ? 'on' : ''}">Cream</button>
        <button type="button" data-pc-theme="dark" aria-pressed="${theme === 'dark'}" class="${theme === 'dark' ? 'on' : ''}">Dark</button>
      </div>
    </div>
    <div class="pcPreviewWrap">
      <img id="pcPreviewImg" alt="66-Day Proof Card preview" />
    </div>
    <small id="pcCaption" class="pcCaption"></small>
    <div class="actions pcActions">
      <button type="button" class="primary" id="pcDownload">Download PNG</button>
      <button type="button" class="ghost" id="pcCopyCap">Copy Caption</button>
      <button type="button" class="ghost" id="pcShare">Share</button>
    </div>
  </div>`

  const img = dlg.querySelector('#pcPreviewImg')
  const capEl = dlg.querySelector('#pcCaption')

  const refresh = () => {
    current = exportProofCardPNG({ state, goal, today, format, theme, download: false })
    if (current && img) img.src = current.dataUrl
    if (current && capEl) capEl.textContent = current.caption
    dlg.querySelectorAll('[data-pc-fmt]').forEach((b) => {
      const active = b.dataset.pcFmt === format
      b.classList.toggle('on', active)
      b.setAttribute('aria-pressed', String(active))
    })
    dlg.querySelectorAll('[data-pc-theme]').forEach((b) => {
      const active = b.dataset.pcTheme === theme
      b.classList.toggle('on', active)
      b.setAttribute('aria-pressed', String(active))
    })
  }

  dlg.onclick = (e) => {
    if (e.target === dlg) {
      dlg.close()
      return
    }
    const fmtBtn = e.target.closest('[data-pc-fmt]')
    if (fmtBtn) {
      format = fmtBtn.dataset.pcFmt
      tactile.tick()
      refresh()
      return
    }
    const thBtn = e.target.closest('[data-pc-theme]')
    if (thBtn) {
      theme = thBtn.dataset.pcTheme
      tactile.tick()
      refresh()
    }
  }

  dlg.querySelector('#pcClose').onclick = () => dlg.close()

  dlg.querySelector('#pcDownload').onclick = () => {
    if (!current) return
    triggerPngDownload(current.dataUrl, current.filename)
    tactile.stamp()
    notice?.('66-Day Proof Card downloaded (PNG)')
  }

  dlg.querySelector('#pcCopyCap').onclick = async () => {
    if (!current) return
    try {
      await navigator.clipboard.writeText(current.caption)
      tactile.confirm()
      notice?.('Proof Card caption copied')
    } catch {
      notice?.(current.caption)
    }
  }

  dlg.querySelector('#pcShare').onclick = async () => {
    if (!current) return
    const file =
      typeof File !== 'undefined'
        ? new File([current.blob], current.filename, { type: 'image/png' })
        : null
    if (navigator.share) {
      try {
        if (file && navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'GullyFit 66-Day Proof Card',
            text: current.caption,
          })
          tactile.stamp()
          return
        }
        await navigator.share({
          title: 'GullyFit 66-Day Proof Card',
          text: current.caption,
        })
        tactile.confirm()
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    triggerPngDownload(current.dataUrl, current.filename)
    try {
      await navigator.clipboard.writeText(current.caption)
      tactile.stamp()
      notice?.('PNG downloaded and caption copied')
    } catch {
      tactile.stamp()
      notice?.('66-Day Proof Card downloaded (PNG)')
    }
  }

  refresh()
  if (typeof dlg.showModal === 'function') {
    if (!dlg.open) dlg.showModal()
  } else {
    dlg.setAttribute('open', '')
  }
}

export function bindJourneyMap({ state, goal, notice, esc = (s) => String(s ?? ''), today = iso(Date.now()) }) {
  const btn = document.getElementById('jmProofBtn')
  if (btn) {
    btn.onclick = () => {
      tactile.tick()
      openProofCardStudio({ state, goal, notice, esc, today })
    }
  }

  const grid = document.getElementById('jmGrid')
  const receipt = document.getElementById('jmReceipt')
  if (grid && receipt) {
    const j = computeJourney66(state, today)
    grid.onclick = (e) => {
      const cell = e.target.closest('[data-jm-day]')
      if (!cell) return
      const idx = Number(cell.dataset.jmDay)
      const tile = j.tiles[idx]
      if (!tile) return
      grid.querySelectorAll('.jmDot.sel').forEach((x) => x.classList.remove('sel'))
      cell.classList.add('sel')
      receipt.innerHTML = receiptHTML(tile, esc)
      tactile.tick()
    }
  }

  const bySvg = document.getElementById('bySvg')
  const byInsp = document.getElementById('byInspector')
  if (bySvg && byInsp) {
    const target = goal || state.resolution?.target_days_per_week || 3
    const weeks = computeBanyanWeeks(state, target, today)
    bySvg.onclick = (e) => {
      const ring = e.target.closest('[data-by-wk]')
      if (!ring) return
      const idx = Number(ring.dataset.byWk)
      const wk = weeks[idx]
      if (!wk) return
      bySvg.querySelectorAll('.byRing.sel').forEach((x) => x.classList.remove('sel'))
      ring.classList.add('sel')
      byInsp.innerHTML = `<strong>Week ${wk.weekNum} (${esc(wk.start)} to ${esc(wk.end)})</strong><small class="mono">${wk.activeDays} / ${wk.target} active days · ${wk.sets} confirmed sets${wk.protectedCount ? ` · ${wk.protectedCount} protected` : ''}</small>`
      tactile.tick()
    }
  }
}
