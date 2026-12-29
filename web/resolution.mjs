/* 66-Day Resolution Contract (WOOP + Implementation Intentions), 1-Tap Minimum Viable Floor Rescue,
   Day 7/14/21/45/66 Milestone Letters, RFC 5545 .ics Calendar Export, and Hybrid Weekly Coach Brief. */

import { t } from './i18n.mjs'
import { iso, plus } from './program.mjs'
import { activeTrainingDays, protectedDays } from './habit-engine.mjs'
import * as tactile from './tactile.mjs'

const OBSTACLE_LABELS = {
  work_late: 'Work runs late',
  tired: 'Too tired or low energy',
  crowded_gym: 'Gym is crowded',
  travel: 'Travel or guests at home',
}

export function resolutionDayNumber(startDay, today = iso(Date.now())) {
  if (!startDay) return 0
  const d0 = Date.parse(startDay + 'T00:00:00Z')
  const d1 = Date.parse(today + 'T00:00:00Z')
  if (!Number.isFinite(d0) || !Number.isFinite(d1) || d1 < d0) return 1
  return Math.floor((d1 - d0) / 86400000) + 1
}

export function milestoneLetter(resolution, workouts = [], timed = [], today = iso(Date.now())) {
  if (!resolution?.active) return null
  const dayNum = resolutionDayNumber(resolution.start_day, today)
  const checkpoints = [66, 45, 21, 14, 7]
  const hit = checkpoints.find((c) => dayNum >= c && dayNum <= c + 2)
  if (!hit) return null
  const active = activeTrainingDays(workouts, timed).filter((d) => d >= resolution.start_day && d <= today).length
  if (!active) return { day: hit, title: `Day ${hit} · Check in`, body: 'No active days logged yet. Pick a manageable first session or adjust your schedule.' }
  if (hit === 14) {
    return {
      day: 14,
      title: 'Day 14 Check-In · Surviving the Week-2 Dip',
      body: `You have ${active} active days since ${resolution.start_day}. Most resolutions quit right here before mirror changes show up. Showing up on hard days is already rewiring your habit.`,
    }
  }
  if (hit === 66) {
    return {
      day: 66,
      title: 'Day 66 · Your training review',
      body: `66 days since starting "${resolution.title}" (${active} active days logged). Which days worked best for you?`,
    }
  }
  return {
    day: hit,
    title: `Day ${hit} Milestone · ${active} active days`,
    body: `Anchor: "${resolution.cue_anchor}". Your Minimum Viable Floor (${resolution.floor_minutes} min) is always one tap away on hectic days.`,
  }
}

export function buildResolutionICS(resolution) {
  const title = (resolution.title || 'GullyFit Session').replace(/[\r\n,;]/g, ' ')
  const anchor = (resolution.cue_anchor || 'Scheduled session').replace(/[\r\n,;]/g, ' ')
  const day = resolution.start_day || iso(Date.now())
  const start = day.replace(/-/g, '')
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(resolution.reminder_time) ? resolution.reminder_time.replace(':', '') : '0730'
  const codes = ['SU','MO','TU','WE','TH','FR','SA']
  const count = Math.min(6, Math.max(2, Number(resolution.target_days_per_week) || 3))
  const first = new Date(day + 'T12:00:00').getDay()
  const days = Array.from({length: count}, (_, i) => codes[(first + Math.floor(7 * i / count)) % 7])
  const end = plus(day, 65).replace(/-/g, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GullyFit//Resolution Anchor//EN',
    'BEGIN:VEVENT',
    `UID:gullyfit-res-${start}@local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0,15)}Z`,
    `DTSTART:${start}T${time}00`,
    'DURATION:PT30M',
    `RRULE:FREQ=WEEKLY;UNTIL=${end}T235959;BYDAY=${days.join(',')}`,
    `SUMMARY:GullyFit · ${title}`,
    `DESCRIPTION:Habit cue: ${anchor}. Busy day? Run your ${resolution.floor_minutes || 10}-minute Floor Rescue in GullyFit.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

export function buildGoogleCalendarURL(resolution) {
  const title = resolution.title || 'GullyFit Session'
  const anchor = resolution.cue_anchor || 'Scheduled session'
  const day = (resolution.start_day || iso(Date.now())).replace(/-/g, '')
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/.test(resolution.reminder_time)
    ? resolution.reminder_time.replace(':', '')
    : '0730'
  const startH = Number(hhmm.slice(0, 2))
  const startM = Number(hhmm.slice(2, 4))
  const endTot = Math.min(23 * 60 + 59, startH * 60 + startM + 30)
  const endHHMM =
    String(Math.floor(endTot / 60)).padStart(2, '0') + String(endTot % 60).padStart(2, '0')
  const codes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
  const count = Math.min(6, Math.max(2, Number(resolution.target_days_per_week) || 3))
  const first = new Date((resolution.start_day || iso(Date.now())) + 'T12:00:00').getDay()
  const days = Array.from({ length: count }, (_, i) => codes[(first + Math.floor((7 * i) / count)) % 7])
  const endDay = plus(resolution.start_day || iso(Date.now()), 65).replace(/-/g, '')
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `GullyFit · ${title}`,
    dates: `${day}T${hhmm}00/${day}T${endHHMM}00`,
    recur: `RRULE:FREQ=WEEKLY;UNTIL=${endDay}T235959Z;BYDAY=${days.join(',')}`,
    details: `Habit cue: ${anchor}. Busy day? Run your ${resolution.floor_minutes || 10}-minute Floor Rescue or 2-min Micro-Win in GullyFit.`,
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function miniMatrix66HTML(state, today) {
  const activeSet = new Set(activeTrainingDays(state.workouts, state.timed_sessions))
  const restSet = protectedDays(state.checkins || [])
  const checkinMap = new Map((state.checkins || []).map((c) => [c.day, c]))
  const setsByDay = new Map()
  for (const w of state.workouts || []) {
    if (!w.finished || w.template) continue
    const d = iso(w.updated * 1000)
    const sets = (w.exercises || []).reduce((s, e) => s + (e.logs?.length || 0), 0)
    if (sets) setsByDay.set(d, (setsByDay.get(d) || 0) + sets)
  }
  const startDay = state.resolution?.start_day || (activeSet.size ? [...activeSet].sort()[0] : today)
  const dayNum = Math.min(66, Math.max(1, resolutionDayNumber(startDay, today)))
  const dots = []
  let activeCount = 0
  for (let i = 0; i < 66; i++) {
    const d = plus(startDay, i)
    let cls = ''
    if (d <= today) {
      const ck = checkinMap.get(d)
      const sets = setsByDay.get(d) || 0
      if (activeSet.has(d)) {
        cls = sets > 0 && sets <= 4 ? 'floor' : 'active'
        activeCount++
      } else if (restSet.has(d)) {
        cls = 'rest'
      } else if (Array.isArray(ck?.habits) && ck.habits.length > 0) {
        cls = 'habitOnly'
      } else if (d === today) {
        cls = 'today'
      }
    }
    dots.push(`<span class="rsMiniDot ${cls}" title="Day ${i + 1} (${d})"></span>`)
  }
  return `<div class="rsMiniMatrix rsMiniClickable" role="button" tabindex="0" data-do="progress" aria-label="Open full 66-day Living Rhythm Tapestry and Banyan Growth Rings">
    <div class="rsMiniHead"><span>Day ${dayNum} of 66 · ${activeCount} logged</span><span>Living Rhythm &rarr;</span></div>
    <div class="rsMiniGrid">${dots.join('')}</div>
    <div class="rsMiniLegend">
      <span><i style="background:var(--domain-kinetic)"></i>Full</span>
      <span><i style="background:var(--domain-fuel)"></i>Floor</span>
      <span><i style="background:var(--domain-recovery)"></i>Rest</span>
      <span><i style="background:var(--domain-signal)"></i>Today</span>
    </div>
  </div>`
}

export function resolutionTodayHTML({ state, lang = "en-IN", esc, ic, signedIn = false, simple = false, today = iso(Date.now()) }) {
  const res = state.resolution
  const loggedCount = activeTrainingDays(state.workouts, state.timed_sessions).length
  const matrix = miniMatrix66HTML(state, today)
  if (!res?.active) {
    return `<section class="rsCard" aria-label="66-day goal setup">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-voice)">${lang === 'en-IN' ? '66-Day Goal' : esc(t(lang, 'goalTitle'))}</span>
        <h3>${lang === 'en-IN' ? 'Choose a weekly rhythm' : esc(t(lang, 'dailyRhythm'))}</h3>
      </div>
      <small>Set a weekly target, a daily cue, and a 10-minute fallback for busy days.</small>
      ${
        loggedCount === 0
          ? `<div class="rsHorizon" aria-label="66-day habit horizon">
              <div class="rsPhase active"><span>PHASE 1 · DAYS 1 TO 14</span><b>Spark</b><small>Build the cue · Day 1 active</small></div>
              <div class="rsPhase"><span>PHASE 2 · DAYS 15 TO 35</span><b>Rhythm</b><small>Protected rest · Zero streak guilt</small></div>
              <div class="rsPhase"><span>PHASE 3 · DAYS 36 TO 66</span><b>Identity</b><small>Automaticity · Proof Card ready</small></div>
            </div>`
          : matrix
      }
      <div class="actions">
        <button type="button" class="ghost" data-do="microWin">2-min Micro-Win</button>
        <button type="button" class="primary" data-do="openResolution">${esc(t(lang, 'setup'))}</button>
      </div>
    </section>`
  }
  const dayNum = resolutionDayNumber(res.start_day, today)
  const letter = milestoneLetter(res, state.workouts, state.timed_sessions, today)
  return `<section class="rsCard" aria-label="Active 66-day resolution">
    <div class="between">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Resolution · Day ${dayNum} of 66</span>
        <h3>${esc(res.title)}</h3>
        <small>Cue: ${esc(res.cue_anchor)} · Target ${res.target_days_per_week} days/wk${res.temptation_bundle ? ' · Reward: ' + esc(res.temptation_bundle) : ''}</small>
      </div>
      <div class="actions">
        ${!signedIn && !simple ? '<button type="button" class="link" data-do="openAccount">Sync</button>' : ''}
        <button type="button" class="link" data-do="callAlerts">${esc(t(lang, 'calls'))}</button>
        <button type="button" class="link" data-do="openResolution">${esc(t(lang, 'edit'))}</button>
      </div>
    </div>
    ${matrix}
    ${
      letter
        ? `<div class="rsMilestone" role="status">
            <strong>${esc(letter.title)}</strong>
            <small>${esc(letter.body)}</small>
          </div>`
        : ''
    }
    <div class="rsRescue">
      <div>
        <b>If ${esc((OBSTACLE_LABELS[res.obstacle] || 'today is hectic').toLowerCase())}…</b>
        <small>Keep your identity unbroken with a ${res.floor_minutes}-min Floor Rescue or a 2-min Micro-Win.</small>
      </div>
      <div class="actions">
        <button type="button" class="ghost" data-do="microWin">2-min Micro-Win</button>
        <button type="button" class="primary" data-do="floorRescue">${res.floor_minutes}-min Rescue ${ic('next')}</button>
      </div>
    </div>
  </section>`
}

export function openResolutionDialog({ state, lang = "en-IN", pop, close, api, esc, notice, rerender, today = iso(Date.now()) }) {
  const cur = state.resolution || {
    title: 'Build steady strength for 66 days',
    start_day: today,
    target_days_per_week: 3,
    cue_anchor: 'Right after morning coffee',
    obstacle: 'work_late',
    floor_minutes: 10,
    active: true,
  }
  pop(
    'Your 66-Day Goal',
    `<form id="rsForm" class="rsForm">
      <small>Set a simple daily cue and a short fallback for busy days so you keep going.</small>
      <label>Your 66-day goal
        <input type="text" id="rsTitle" maxlength="80" required value="${esc(cur.title)}">
      </label>
      <label>Daily cue (after which routine?)
        <input type="text" id="rsCue" maxlength="80" required value="${esc(cur.cue_anchor)}">
      </label>
      <label>Target days per week
        <select id="rsDays">
          ${[2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${cur.target_days_per_week === n ? 'selected' : ''}>${n} days / week</option>`).join('')}
        </select>
      </label>
      <label>Reminder time (local)<input type="time" id="rsTime" value="${esc(cur.reminder_time || '07:30')}"></label>
      <small>Reminders are spread across each week starting on your first day, through day 66.</small>
      <label>What usually breaks your week? (Obstacle)
        <select id="rsObs">
          ${Object.entries(OBSTACLE_LABELS)
            .map(([k, v]) => `<option value="${k}" ${cur.obstacle === k ? 'selected' : ''}>${v}</option>`)
            .join('')}
        </select>
      </label>
      <label>Short fallback session length
        <select id="rsFloor">
          ${[7, 10, 15].map((m) => `<option value="${m}" ${cur.floor_minutes === m ? 'selected' : ''}>${m} minutes (counts 100% on busy days)</option>`).join('')}
        </select>
      </label>
      <label>Session reward (optional, e.g. music or chai after)
        <input type="text" id="rsBundle" maxlength="100" placeholder="e.g. Favorite podcast, masala chai, or cricket highlights" value="${esc(cur.temptation_bundle || '')}">
      </label>
      <div class="actions" style="margin-top:6px;flex-wrap:wrap;">
        <button type="submit" class="primary">${esc(t(lang, 'save'))}</button>
        <button type="button" class="ghost" id="rsGcal">Add to Google Calendar</button>
        <button type="button" class="ghost" id="rsIcs">Download .ics</button>
      </div>
    </form>`,
  )
  document.getElementById('rsForm').onsubmit = async (e) => {
    e.preventDefault()
    const payload = {
      title: document.getElementById('rsTitle').value.trim(),
      start_day: cur.start_day || today,
      target_days_per_week: Number(document.getElementById('rsDays').value),
      cue_anchor: document.getElementById('rsCue').value.trim(),
      obstacle: document.getElementById('rsObs').value,
      timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      reminder_time: document.getElementById('rsTime').value || '07:30',
      floor_minutes: Number(document.getElementById('rsFloor').value),
      temptation_bundle: (document.getElementById('rsBundle')?.value || '').trim(),
      active: true,
    }
    try {
      state.resolution = await api('resolutions', payload, 'PUT')
      tactile.confirm()
      close()
      rerender()
      notice('66-day Resolution Contract saved')
    } catch (err) {
      notice(err.message || 'Could not save resolution.')
    }
  }
  document.getElementById('rsGcal').onclick = () => {
    const url = buildGoogleCalendarURL({
      target_days_per_week: Number(document.getElementById('rsDays').value),
      title: document.getElementById('rsTitle').value.trim(),
      cue_anchor: document.getElementById('rsCue').value.trim(),
      start_day: cur.start_day || today,
      reminder_time: document.getElementById('rsTime').value || '07:30',
      floor_minutes: Number(document.getElementById('rsFloor').value),
    })
    window.open(url, '_blank', 'noopener,noreferrer')
    tactile.tick()
    notice('Opened Google Calendar anchor (no extra permissions needed)')
  }
  document.getElementById('rsIcs').onclick = () => {
    const ics = buildResolutionICS({
      target_days_per_week: Number(document.getElementById('rsDays').value),
      title: document.getElementById('rsTitle').value.trim(),
      cue_anchor: document.getElementById('rsCue').value.trim(),
      start_day: cur.start_day || today,
      reminder_time: document.getElementById('rsTime').value || '07:30',
      floor_minutes: Number(document.getElementById('rsFloor').value),
    })
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'gullyfit-resolution.ics'
    a.click()
    URL.revokeObjectURL(a.href)
    tactile.tick()
    notice('Calendar anchor downloaded (.ics)')
  }
}

export function weeklyBriefHTML({ brief, esc, langName }) {
  if (!brief) return ''
  return `<section class="rsCard" id="gfWeeklyBrief" aria-label="Weekly training summary">
    <div class="between">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Weekly Summary</span>
        <h3>${brief.training_days ?? brief.sessions} active days · ${brief.sessions} lifting sessions · ${brief.total_sets} confirmed sets</h3>
        <small>${esc(brief.window)} · Based on your logged sets</small>
      </div>
      <button type="button" class="ghost" id="rsSpeakBrief">Hear in ${esc(langName)}</button>
    </div>
    <ul class="rsBriefList">
      ${(brief.insights || []).map((line) => `<li>${esc(line)}</li>`).join('')}
    </ul>
    <div class="rsRec"><b>Next-week suggestion:</b> ${esc(brief.recommendation || '')}</div>
  </section>`
}

export function bindWeeklyBrief({ brief, lang, api, notice }) {
  const btn = document.getElementById('rsSpeakBrief')
  if (!btn || !brief?.spoken_summary) return
  let audioEl = null
  let audioUrl = null
  btn.onclick = async () => {
    btn.disabled = true
    try {
      const resp = await fetch('/api/training/speak', {
        method: 'POST',
        headers: { 'X-Gullyfit': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: brief.spoken_summary.slice(0, 220), lang }),
      })
      if (!resp.ok) throw new Error('offline')
      const blob = await resp.blob()
      if (audioEl) audioEl.pause()
      if (audioUrl) URL.revokeObjectURL(audioUrl)
      audioUrl = URL.createObjectURL(blob)
      audioEl = new Audio(audioUrl)
      audioEl.onended = () => {
        if (audioUrl) URL.revokeObjectURL(audioUrl)
        audioUrl = null
      }
      await audioEl.play()
    } catch {
      notice('Offline brief: ' + brief.spoken_summary)
    } finally {
      if (btn.isConnected) btn.disabled = false
    }
  }
}
