import { yearView } from './training-year.mjs'
import { bookingCard, byDate } from './appointments.mjs'
import { sports, highlights, summary, clock, distanceKind } from './timed-data.mjs'
import { still } from './kinetics/player.mjs'
import { iso, local, plus } from './program.mjs'
const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const today = () => iso(Date.now())
const titleOf = (d, options) => local(d).toLocaleDateString('en-GB', options)
const full = (d) => titleOf(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const finishTime = (t) =>
  new Date(t * 1000).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
const valid = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && iso(local(d)) === d
const logs = (w) => w.exercises.flatMap((e) => e.logs)
const count = (n, s) => n + ' ' + s + (n === 1 ? '' : 's')
const first = '2000-01-02'
export function monthDays(chosen) {
  if (!valid(chosen)) throw Error('Choose a real calendar date.')
  const start = chosen.slice(0, 8) + '01'
  const from = plus(start, -((local(start).getDay() + 6) % 7))
  const last = local(start)
  last.setMonth(last.getMonth() + 1, 0)
  const length = Math.ceil((((local(start).getDay() + 6) % 7) + last.getDate()) / 7) * 7
  return Array.from({ length }, (_, i) => plus(from, i))
}
export function monthShift(chosen, step) {
  const d = local(chosen),
    n = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + step + 1, 0)
  d.setDate(Math.min(n, d.getDate()))
  return iso(d)
}
export function dayMap(workouts, queue, timed = [], bookings = []) {
  const days = new Map()
  function at(d) {
    if (!days.has(d)) days.set(d, { done: [], active: [], slots: [], timed: [] })
    return days.get(d)
  }
  for (const w of workouts) {
    if (w.template) continue
    at(iso((w.finished ? w.updated : w.created) * 1000))[w.finished ? 'done' : 'active'].push(w)
  }
  for (const row of timed) at(row.activity.day).timed.push(row)
  for (const w of bookings) {
    if (!w.template || !w.planned_for || w.finished) continue
    const day = at(w.planned_for)
    ;(day.bookings ??= []).push(w)
  }
  queue?.dates.forEach((d, i) => {
    if (!queue.sessions[i]) at(d).slots.push(i)
  })
  for (const d of queue?.away || []) at(d).away = true
  return days
}
export function weekDays(chosen) {
  if (!valid(chosen)) throw Error('Choose a real calendar date.')
  const monday = plus(chosen, -((local(chosen).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => plus(monday, i))
}

// Strength and timer durations can overlap. Count each date once, and keep units by activity.
export function trainingTotals(days, dates) {
  const result = { trained: 0, lifts: 0, sets: 0, reps: 0, timed: 0, seconds: 0, activities: [] }
  const groups = new Map()
  for (const date of new Set(dates)) {
    const x = days.get(date)
    if (!x || !(x.done.length || x.timed.length)) continue
    result.trained++
    result.lifts += x.done.length
    for (const w of x.done)
      for (const set of logs(w)) {
        result.sets++
        result.reps += set.reps
      }
    for (const { activity: a } of x.timed) {
      const m = summary(a.rounds)
      if (!groups.has(a.kind))
        groups.set(a.kind, {
          kind: a.kind,
          seconds: 0,
          meters: 0,
          rounds: 0,
          missing: false,
          days: [],
        })
      const group = groups.get(a.kind)
      if (group.days.at(-1) !== date) group.days.push(date)
      group.seconds += m.seconds
      group.meters += m.meters
      group.rounds += a.rounds.length
      if (distanceKind(a.kind) && (m.partial || !m.meters)) group.missing = true
      result.timed++
      result.seconds += m.seconds
    }
  }
  result.activities = Array.from(groups.values()).sort(
    (a, b) => b.seconds - a.seconds || a.kind.localeCompare(b.kind),
  )
  return result
}

export function timedTotals(total, selected) {
  if (!total.timed) return ''
  return `<section class="calTimed"><div><h3>Timed sessions · ${total.timed}</h3><b>${clock(total.seconds)}</b></div>${total.activities
    .map((g) => {
      const distance = g.meters >= 1000 ? g.meters / 1000 + ' km' : g.meters + ' m'
      const latest = g.days.at(-1)
      const next = g.days.find((d) => d > selected) || g.days[0]
      const target = g.days.includes(selected) ? next : latest
      const info = g.meters ? distance + (g.missing ? ' measured' : '') : count(g.rounds, 'round')
      return `<button type="button" ${selected ? `data-date="${target}"` : `data-do="calendar:${latest}"`} aria-label="${sports[g.kind]}, ${info}, ${clock(g.seconds)}. Open ${full(target)}"><span>${sports[g.kind]}<small>${count(g.days.length, 'day')} · ${info}</small></span><b>${clock(g.seconds)}</b><span aria-hidden="true">›</span></button>`
    })
    .join('')}</section>`
}
const status = (x) =>
  [
    x?.done.length && count(x.done.length, 'strength workout'),
    x?.timed.length && count(x.timed.length, 'timed session'),
    x?.active.length && 'in progress',
    (x?.slots.length || x?.bookings?.length) && 'planned',
    x?.away && 'away',
  ]
    .filter(Boolean)
    .join(', ')
const flags = (x) =>
  [
    x?.done.length && 'done',
    x?.timed.length && 'hasTimed',
    x?.active.length && 'activeLog',
    (x?.slots.length || x?.bookings?.length) && 'booked',
    x?.away && 'dayAway',
  ]
    .filter(Boolean)
    .join(' ')
export function weekStrip(days, workouts, queue, ic, timed = [], bookings = []) {
  const index = dayMap(workouts, queue, timed, bookings)
  return days
    .map((date, i) => {
      const d = iso(date),
        x = index.get(d)
      return `<button type="button" data-do="calendar:${d}" class="${flags(x)} ${d === today() ? 'now' : ''}" aria-label="Open ${full(d)} ${status(x)}"><small>${names[i][0]}</small><span>${x?.done.length ? ic('tick') : date.getDate()}</span></button>`
    })
    .join('')
}
export function recordedPeriod(date, endTime, minutes, clock = Date.now()) {
  const end = new Date(date + 'T' + endTime + ':00')
  if (
    !valid(date) ||
    date < first ||
    !/^\d\d:\d\d$/.test(endTime) ||
    iso(end) !== date ||
    finishTime(end.getTime() / 1000) !== endTime ||
    end.getTime() > clock
  )
    throw Error('Choose a valid finish time in the past.')
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    throw Error('Enter the duration in minutes, from 1 to 1,440.')
  const updated = end.getTime() / 1000,
    created = updated - minutes * 60
  if (created < 946684800) throw Error('Choose a later date.')
  return { created, updated }
}
export function recordedWorkout({ title, effort, note, moves, minutes }, weighted, id) {
  if (!moves.length || moves.length > 20) throw Error('Add at least one exercise, up to 20.')
  if (!title.trim() || title.trim().length > 60) throw Error('Give the workout a title.')
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw Error('Enter a duration.')
  const exercises = moves.map(({ id, sets }) => {
    if (!sets.length || sets.length > 15) throw Error('Use 1 to 15 sets per exercise.')
    const logs = sets.map(({ kg, reps, rir }) => {
      if (!Number.isInteger(reps) || reps < 1 || reps > 500)
        throw Error('Enter the reps you completed for each set.')
      if (
        !Number.isFinite(kg) ||
        kg < 0 ||
        kg > 1500 ||
        Math.round(kg * 100) / 100 !== kg ||
        (weighted(id) && !kg)
      )
        throw Error('Check total kg on every set. Use 0 for bodyweight only.')
      if (rir != null && (!Number.isInteger(rir) || rir < 0 || rir > 5))
        throw Error('Reps in reserve must be 0 to 5 or blank.')
      return { reps, kg, rir: rir ?? null, source: 'manual' }
    })
    return { id, sets: logs.length, target: logs[0].reps, logs }
  })
  return {
    id,
    plan: 'recorded',
    title: title.trim(),
    seconds: minutes * 60,
    rest: 60,
    finished: true,
    version: 0,
    note: note.trim(),
    effort,
    exercises,
  }
}
export function alreadyLogged(w, period, history) {
  const signature = (x) =>
    JSON.stringify(
      x.exercises.filter((e) => e.logs.length).map((e) => [e.id, e.logs.map((s) => [s.kg, s.reps])]),
    )
  return history.some(
    (x) =>
      x.finished &&
      Math.floor(x.updated / 60) === Math.floor(period.updated / 60) &&
      signature(x) === signature(w),
  )
}
export function calendar({
  date,
  goal = 3,
  state,
  ex,
  page,
  b,
  ic,
  esc,
  studio,
  save,
  recap,
  weighted,
  notice,
  pop,
}) {
  const q = studio.schedule(),
    days = dayMap(state.workouts, q, state.timed_sessions, state.bookings)
  let weekly = date?.startsWith('week-') ?? false
  let annual = date?.startsWith('year-') ?? false
  let type = 'all'
  const opened = weekly || annual ? date.slice(5) : date
  const min = '1970-01-01',
    max = '2099-12-31'
  let selected = valid(opened) && opened >= min && opened <= max ? opened : today()
  page(
    'progress',
    b('today', ic('back') + ' Today', 'link') +
      `<div class="heading"><h1>Calendar</h1>${b('progress', 'Progress ' + ic('next'), 'link')}</div><div class="monthView"><section class="monthGrid"></section><section class="dateDetail" aria-live="polite"></section></div>`,
  )
  const grid = document.querySelector('.monthGrid'),
    detail = document.querySelector('.dateDetail')
  function draw() {
    const mode = annual ? 2 : Number(weekly)
    const tabs = `<div class="calPeriod" role="group" aria-label="Calendar range">${['Month', 'Week', 'Year'].map((label, i) => `<button type="button" data-period="${i}" aria-pressed="${mode === i}">${label}</button>`).join('')}</div>`
    grid.parentElement.classList.toggle('ryOpen', annual)
    detail.hidden = annual
    if (annual) {
      detail.innerHTML = ''
      grid.innerHTML =
        tabs +
        yearView({
          days,
          year: +selected.slice(0, 4),
          type,
          today: today(),
          target: goal,
          b,
          ic,
          program: !!state.program,
        })
      return
    }
    const month = selected.slice(0, 7)
    const dates = weekly ? weekDays(selected) : monthDays(selected)
    const inside = dates.filter((d) => (weekly || d.startsWith(month)) && d >= min && d <= max)
    const total = trainingTotals(days, inside)
    const unit = weekly ? 'week' : 'month'
    const range = weekly
      ? titleOf(inside[0], {
          day: 'numeric',
          month: 'short',
          ...(inside[0].slice(0, 4) !== inside.at(-1).slice(0, 4) ? { year: 'numeric' } : {}),
        }) +
        ' – ' +
        titleOf(inside.at(-1), { day: 'numeric', month: 'short', year: 'numeric' })
      : titleOf(selected, { month: 'long', year: 'numeric' })
    grid.innerHTML =
      tabs +
      `
    <div class="monthHeader"><button type="button" data-shift="-1" aria-label="Previous ${unit}" ${inside[0] === min ? 'disabled' : ''}>${ic('back')}</button>
 <h2>${range}</h2>
 <button type="button" data-shift="1" aria-label="Next ${unit}" ${inside.at(-1) === max ? 'disabled' : ''}>${ic('next')}</button></div>
 <div class="monthDates">${names.map((n) => '<small>' + n + '</small>').join('')}${dates
   .map((d) => {
     const x = days.get(d)
     return `<button type="button" data-date="${d}" class="${flags(x)} ${weekly || d.startsWith(month) ? '' : 'outside'}" aria-pressed="${d === selected}" ${d === today() ? 'aria-current="date"' : ''} aria-label="${full(d)} ${status(x)}" ${d < min || d > max ? 'disabled' : ''}><span>${+d.slice(-2)}</span><i>${x?.timed.length ? '<em></em>' : ''}</i></button>`
   })
   .join('')}</div>
 <div class="monthLegend"><span>Strength</span><span>In progress</span><span>Planned</span>${dates.some((d) => days.get(d)?.timed.length) ? '<span class="calTimedKey">Timed</span>' : ''}${q?.away?.size ? '<span class="awayKey">Away</span>' : ''}</div>
 <div class="monthTotals">${[
   [total.trained, total.trained === 1 ? 'Active day' : 'Active days'],
   [total.lifts, 'Strength'],
   [total.sets, total.sets === 1 ? 'Set' : 'Sets'],
   [total.reps, total.reps === 1 ? 'Rep' : 'Reps'],
 ]
   .map(([n, name]) => ' <div><strong>' + n + '</strong><small>' + name + '</small></div>')
   .join('')}</div>
 ${timedTotals(total, selected)}<div class="monthJump"><input aria-label="Jump to date" type="date" value="${selected}" min="${min}" max="${max}"><button type="button" class="link" data-date="${today()}">Today</button></div>`
    const x = days.get(selected) ?? { active: [], done: [], slots: [], timed: [] }
    const route = (weekly ? 'week-' : '') + selected
    const timed = x.timed
      .map(({ id, activity: a }) => {
        const m = summary(a.rounds)
        return `<article class="calSession"><small>${sports[a.kind]} · ${clock(m.seconds)}</small><h3>${esc(a.name)}</h3><p>${highlights(a).join(' · ') || count(a.rounds.length, 'round')}</p>
      ${b('timed:' + route + '~' + id, 'View rounds ' + ic('next'), 'link')}</article>`
      })
      .join('')
    const records =
      timed +
      [...x.active, ...x.done]
        .map((w) => {
          const sets = logs(w)
          return `<article><small>${w.finished ? 'Completed · ' + finishTime(w.updated) : 'In progress'} · ${count(sets.length, 'set')} · ${count(
            sets.reduce((n, s) => n + s.reps, 0),
            'rep',
          )}</small>
 <h3>${esc(w.title)}</h3><p>${w.exercises
   .filter((e) => e.logs.length)
   .map((e) => esc(ex[e.id][0]))
   .join(' · ')}</p>
 ${b((w.finished ? 'summary:' : 'resume:') + w.id, (w.finished ? 'View workout' : 'Resume') + ic('next'), 'link')}</article>`
        })
        .join('')
    const planned =
      byDate(x.bookings ?? [])
        .map((w) => bookingCard(w, { b, ic, esc, ex }, true))
        .join('') +
      x.slots
        .map((slot) => {
          const p = studio.planned(slot)
          return `<article><small>Session ${slot + 1} · ~${p.minutes} min${p.place ? ' · ' + esc(p.place) : ''}</small><h3>${esc(p.title)}</h3>
 <p>${p.lines.map(([id]) => esc(ex[id][0])).join(' · ')}</p>${slot === q.done ? b('dayPlan', 'Review session ' + ic('next'), 'link') + b('reschedule', 'Move day', 'link') : b('later:' + slot, 'Preview ' + ic('next'), 'link') + (q.draft ? '' : b('reschedule:' + slot, 'Move day', 'link'))}</article>`
        })
        .join('')
    detail.innerHTML = `<div class="kicker">${titleOf(selected, { weekday: 'long' })}</div><h2>${titleOf(selected, { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
 ${x.away ? '<p class="schAway">Time away · No program sessions planned.</p>' : ''}
 ${q && !q.draft && !q.finished && selected >= today() && selected <= q.dates.at(-1) ? b('awayDates:' + selected, x.away ? 'Manage time away' : 'Plan time away', 'link') : ''}
 ${records + planned || (x.away ? '' : '<p>' + (selected > today() ? 'No workout scheduled for this date.' : 'No workout logged on this date.') + '</p>')}
 ${selected <= today() && selected >= first ? '<button type="button" class="ghost wide" data-record>' + ic('plus') + ' Log a past workout</button>' + b('journal:' + selected, ic('mic') + ' Voice or shorthand', 'link wide') : ''}
 ${selected <= today() ? b('timed:' + route, ic('clock') + ' Log timed activity', 'ghost wide calAdd') : ''}
 ${selected >= today() ? b('bookDay:' + selected, ic('plus') + ' Schedule workout', 'ghost wide apAdd') : ''}
 ${selected > today() && !planned && !records ? b('program', q ? 'View program' : 'Build my program', 'ghost wide') : ''}`
  }
  grid.onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    if (btn.dataset.do) return
    if (btn.dataset.ryDay || btn.dataset.ryWeek) {
      selected = btn.dataset.ryDay || btn.dataset.ryWeek
      if (selected < min) selected = min
      annual = false
      weekly = !!btn.dataset.ryWeek
      draw()
      grid.querySelector('.monthDates [aria-pressed=true]')?.focus({ preventScroll: true })
      grid.scrollIntoView({ block: 'start' })
      return
    }
    if (btn.dataset.ryStep) {
      const y = +selected.slice(0, 4) + Number(btn.dataset.ryStep)
      selected = y === +today().slice(0, 4) ? today() : y + '-01-01'
      draw()
      const control = grid.querySelector('[data-ry-step="' + btn.dataset.ryStep + '"]')
      const focus = control?.disabled ? grid.querySelector('#ryType') : control
      focus?.focus({ preventScroll: true })
      return
    }
    if (btn.dataset.period != null) {
      annual = btn.dataset.period === '2'
      weekly = btn.dataset.period === '1'
    } else if (btn.dataset.shift) {
      const move = weekly
        ? plus(selected, 7 * Number(btn.dataset.shift))
        : monthShift(selected, Number(btn.dataset.shift))
      selected = move < min ? min : move > max ? max : move
    } else selected = btn.dataset.date
    const drill = btn.closest('.calTimed')
    draw()
    if (drill) {
      detail.tabIndex = -1
      detail.focus({ preventScroll: true })
      detail.scrollIntoView({ block: 'nearest' })
      return
    }
    const focus =
      btn.dataset.period != null
        ? '[data-period="' + btn.dataset.period + '"]'
        : btn.dataset.shift
          ? '[data-shift="' + btn.dataset.shift + '"]'
          : '.monthDates [aria-pressed=true]'
    grid.querySelector(focus)?.focus({ preventScroll: true })
  }
  grid.onchange = (e) => {
    if (e.target.id === 'ryJump') {
      selected = e.target.value === today().slice(0, 4) ? today() : e.target.value + '-01-01'
      draw()
      grid.querySelector('#ryJump').focus({ preventScroll: true })
      return
    }
    if (e.target.id === 'ryType') {
      type = e.target.value
      draw()
      grid.querySelector('#ryType').focus({ preventScroll: true })
      return
    }
    if (e.target.validity.valid && valid(e.target.value)) {
      selected = e.target.value
      draw()
    }
  }
  grid.addEventListener('weekly-goal', (event) => {
    if (state.program) return
    goal = event.detail
    if (annual) {
      draw()
      grid.querySelector('.ryGoal [data-do="prefs"]')?.focus({ preventScroll: true })
    }
  })
  detail.onclick = (e) => {
    if (e.target.closest('[data-record]'))
      record(selected, { state, ex, esc, pop, save, recap, weighted, notice })
  }
  draw()
}

export function record(date, { state, ex, esc, pop, save, recap, weighted }, draft = null) {
  const choices = Object.entries(ex).sort((a, b) => a[1][0].localeCompare(b[1][0]))
  const id = crypto.randomUUID()
  const options = choices
    .map(([id, m]) => '<option value="' + id + '">' + esc(m[0]) + ' · ' + esc(m[2]) + '</option>')
    .join('')
  const image = (key) => (ex[key][4] ? '/demos/' + key + '.jpg' : still(key))
  const manual = !draft?.moves.length
  pop(
    draft?.moves.length ? 'Check your workout' : 'Log a past workout',
    `<form id="pastForm"><div class="pastEntry">
 ${
   draft
     ? `<div class="jrEdit">${draft.back ? '<button type="button" class="link" data-back>← Edit input</button>' : ''}<span>History only · Program unchanged</span></div>
 <div class="pastPair jrMeta"><label>Workout date<input type="date" name="date" required min="${first}" max="${today()}" value="${date}"></label>`
     : '<p>' +
       full(date) +
       ' · This entry adds to your history and leaves your program schedule unchanged.</p>'
 }
 <label>Workout name<input name="title" maxlength="60" required></label>
 ${draft ? '</div>' : ''}
 <div class="pastPair"><label>Finished at<input name="end" type="time" required></label><label>Minutes<input name="duration" placeholder="Required" type="number" inputmode="numeric" min="1" max="1440" required></label></div>
 ${draft?.original ? '<section class="jrReference"><small>Your input · only for reference</small><blockquote dir="auto">' + esc(draft.original) + '</blockquote></section>' : ''}
 <div class="pastMoves"></div>
 ${manual ? '' : '<details class="jrExtra"><summary>Add exercise, effort or notes</summary>'}
 <label>Exercise<select name="move"><option value="">Choose an exercise</option>${options}</select></label>
 <button type="button" class="ghost wide" data-add>Add exercise</button>
 <small>Use total external kg or 0 for bodyweight. RIR is the number of reps left in reserve, if known.</small>
 <label>Effort<select name="effort"><option value="">Optional</option><option>Light</option><option>Steady</option><option>Hard</option></select></label>
 <label>Note<textarea name="note" maxlength="600"></textarea></label>
 ${manual ? '' : '</details>'}
 <button class="primary wide" type="submit">Review workout</button></div>
 <div class="pastReview" hidden></div></form>`,
  )
  const form = document.getElementById('pastForm')
  const find = (s) => form.querySelector(s)
  const entry = find('.pastEntry'),
    review = find('.pastReview'),
    blocks = find('.pastMoves'),
    err = document.getElementById('err')
  function problem(message) {
    err.textContent = message
    err.scrollIntoView({ block: 'nearest' })
  }
  function addRow(block, copy = false, value = null) {
    const rows = block.querySelectorAll('.pastSet')
    if (rows.length >= 15) return problem('Use up to 15 sets per exercise.')
    const row = document.createElement('div')
    row.className = 'pastSet'
    row.innerHTML = `<b>${rows.length + 1}</b>
 <input aria-label="Reps" type="number" inputmode="numeric" min="1" max="500" required>
 <input aria-label="Total kg" type="number" inputmode="decimal" min="${weighted(block.dataset.move) ? '0.01' : '0'}" max="1500" step=".01" required>
 <input aria-label="RIR" type="number" inputmode="numeric" min="0" max="5">
 <button type="button" data-remove aria-label="Remove set">×</button>`
    const inputs = row.querySelectorAll('input')
    if (!weighted(block.dataset.move)) inputs[1].value = '0'
    if (copy && rows.length) {
      const prior = rows[rows.length - 1].querySelectorAll('input')
      inputs.forEach((el, i) => (el.value = prior[i].value))
    }
    block.querySelector('.pastRows').append(row)
    if (value) {
      inputs[0].value = value.reps
      inputs[1].value = value.kg
    } else inputs[0].focus()
  }
  function data() {
    const field = (k) => form.elements.namedItem(k)
    const minutes = field('duration').valueAsNumber
    const loggedDate = draft ? field('date').value : date
    const period = recordedPeriod(loggedDate, field('end').value, minutes)
    const moves = [...blocks.children].map((block) => ({
      id: block.dataset.move,
      sets: [...block.querySelectorAll('.pastSet')].map((row) => {
        const [reps, kg, rir] = row.querySelectorAll('input')
        return {
          reps: reps.valueAsNumber,
          kg: kg.valueAsNumber,
          rir: rir.value === '' ? null : rir.valueAsNumber,
        }
      }),
    }))
    const workout = recordedWorkout(
      {
        moves,
        minutes,
        title: field('title').value,
        effort: field('effort').value,
        note: field('note').value,
      },
      weighted,
      id,
    )
    if (alreadyLogged(workout, period, state.workouts))
      throw Error(
        'These sets already appear in a workout ending at the same time. Check the calendar before saving.',
      )
    return { workout, period, loggedDate }
  }
  let pending,
    saving = false
  form.onsubmit = (e) => {
    e.preventDefault()
    if (saving || entry.hidden) return
    err.textContent = ''
    try {
      pending = data()
      const { workout: w, period } = pending,
        sets = logs(w)
      const totalKg = Math.round(sets.reduce((sum, s) => sum + s.kg * s.reps, 0) * 100) / 100
      const prior = state.workouts
        .filter((x) => x.finished && !x.template && iso(x.updated * 1000) < pending.loggedDate)
        .sort((x, y) => y.updated - x.updated)
      function lift(e) {
        const rows = e.logs
          .map(
            (s) =>
              '<div>' +
              s.reps +
              ' × ' +
              (s.kg ? s.kg + ' kg' : 'BW') +
              (s.rir == null ? '' : ' · ' + s.rir + ' in reserve') +
              '</div>',
          )
          .join('')
        const comparisons = []
        for (const kg of new Set(e.logs.map((s) => s.kg))) {
          const best = (logs) => Math.max(...logs.filter((s) => s.kg === kg).map((s) => s.reps))
          const last = prior.find((x) =>
            x.exercises.some((y) => y.id === e.id && y.logs.some((s) => s.kg === kg)),
          )
          if (!last) continue
          const matchDate = iso(last.updated * 1000)
          const before = best(
            prior
              .filter((x) => iso(x.updated * 1000) === matchDate)
              .flatMap((x) => x.exercises.filter((y) => y.id === e.id).flatMap((y) => y.logs)),
          )
          const now = best(e.logs)
          const diff = now - before
          comparisons.push(
            '<small class="jrTrend">' +
              (kg ? kg + ' kg' : 'Bodyweight') +
              ' · Best ' +
              now +
              ' vs ' +
              before +
              ' on ' +
              titleOf(matchDate, { day: 'numeric', month: 'short', year: 'numeric' }) +
              '<b>' +
              (diff > 0 ? '+' : '') +
              diff +
              ' ' +
              (Math.abs(diff) === 1 ? 'rep' : 'reps') +
              '</b></small>',
          )
        }
        return (
          '<article><div class="jrLine"><img alt="" src="' +
          image(e.id) +
          '"><b>' +
          esc(ex[e.id][0]) +
          '</b></div>' +
          rows +
          comparisons.join('') +
          '</article>'
        )
      }
      review.innerHTML = `<p>${full(pending.loggedDate)} · ${finishTime(period.updated)}</p><h3>${esc(w.title)}</h3>
 <small>${w.seconds / 60} min · ${count(sets.length, 'set')} · ${count(
   sets.reduce((n, s) => n + s.reps, 0),
   'rep',
 )} ${esc(w.effort)}</small>
 ${totalKg ? '<div class="jrLoad">' + totalKg.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' kg <small>Load × reps</small></div>' : ''}
 ${w.exercises.map(lift).join('')}
 ${w.note ? '<p>' + esc(w.note) + '</p>' : ''}
 <p>Check your sets before saving. You can correct them later from the workout summary.</p>
 <button type="button" class="primary wide" data-confirm>Save to history</button>
 <button type="button" class="ghost wide" data-edit>Edit entry</button>`
      entry.hidden = true
      review.hidden = false
      form.closest('dialog').scrollTop = 0
      find('[data-edit]').focus({ preventScroll: true })
    } catch (e) {
      problem(e.message)
    }
  }
  function addMove(k, move = null) {
    const article = document.createElement('article')
    article.dataset.move = k
    article.innerHTML = `<h3>${esc(ex[k][0])}</h3><div class="pastLabels"><span>Set</span><span>Reps</span><span>Kg</span><span>RIR</span></div><div class="pastRows"></div><div class="actions"><button type="button" class="link" data-new>+ Set</button><button type="button" class="link" data-copy>Copy last set</button></div>`
    blocks.append(article)
    if (draft) {
      const heading = article.querySelector('h3')
      heading.innerHTML =
        '<img alt=""><select aria-label="Exercise ' +
        blocks.children.length +
        '">' +
        options +
        '</select>'
      const select = heading.querySelector('select')
      select.value = k
      const info = document.createElement('small')
      heading.after(info)
      if (move) {
        const quote = document.createElement('blockquote')
        quote.textContent = move.quote
        heading.after(quote)
      }
      function refresh() {
        const key = select.value
        article.dataset.move = key
        heading.querySelector('img').src = image(key)
        info.textContent = ex[key][2] + ' · ' + (weighted(key) ? 'Total kg' : '0 kg for bodyweight')
        article.querySelectorAll('[aria-label="Total kg"]').forEach((input) => {
          input.min = weighted(key) ? '0.01' : '0'
          if (weighted(key) && input.valueAsNumber === 0) input.value = ''
        })
      }
      refresh()
      select.onchange = refresh
    }
    if (move) for (const set of move.sets) addRow(article, false, set)
    else addRow(article)
  }
  if (draft) {
    const field = (k) => form.elements.namedItem(k)
    field('end').value = finishTime(Date.now() / 1000)
    field('title').value = draft.title || ''
    draft.moves.forEach((move) => addMove(move.id, move))
    if (draft.back) {
      let changed = false
      form.addEventListener('input', () => (changed = true))
      form.addEventListener('click', (e) => {
        if (e.target.closest('[data-remove],[data-copy],[data-new],[data-add]')) changed = true
      })
      find('[data-back]').onclick = () => {
        if (
          !saving &&
          (!changed || confirm('Discard edits on this screen and return to the original input?'))
        )
          draft.back()
      }
    }
  }
  form.onclick = async (e) => {
    const btn = e.target.closest('button')
    if (!btn || saving) return
    err.textContent = ''
    const block = btn.closest('[data-move]')
    if (btn.hasAttribute('data-add')) {
      const pick = form.elements.namedItem('move'),
        k = pick.value
      if (!k) return problem('Choose an exercise to add.')
      if (blocks.children.length >= 20) return problem('Use up to 20 exercises.')
      addMove(k)
      pick.value = ''
    } else if (btn.hasAttribute('data-remove')) {
      btn.closest('.pastSet').remove()
      const rows = block.querySelectorAll('.pastSet')
      if (!rows.length) block.remove()
      else rows.forEach((row, i) => (row.querySelector('b').textContent = i + 1))
    } else if (btn.hasAttribute('data-new') || btn.hasAttribute('data-copy')) {
      addRow(block, btn.hasAttribute('data-copy'))
    } else if (btn.hasAttribute('data-edit')) {
      review.hidden = true
      entry.hidden = false
      form.closest('dialog').scrollTop = 0
    } else if (btn.hasAttribute('data-confirm')) {
      saving = true
      const dialog = form.closest('dialog')
      const cancel = dialog.oncancel
      dialog.oncancel = (e) => e.preventDefault()
      const buttons = [...dialog.querySelectorAll('button')]
      buttons.forEach((b) => (b.disabled = true))
      try {
        const saved = await save(pending.workout, pending.period)
        if (form.isConnected) recap(saved)
      } catch (error) {
        problem(error.message)
      } finally {
        saving = false
        dialog.oncancel = cancel
        buttons.forEach((b) => (b.disabled = false))
      }
    }
  }
}
