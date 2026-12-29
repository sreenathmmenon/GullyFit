import { iso, local, plus } from './program.mjs'
const today = () => iso(Date.now())
const brief = (d) =>
  local(d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}),
  })
export function validDay(day, now = today()) {
  return (
    typeof day === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    day >= now &&
    day <= '2099-12-31' &&
    iso(local(day)) === day
  )
}
export function byDate(rows, now = today()) {
  const dated = rows.filter((w) => w.template && w.planned_for && !w.finished)
  const compare = (a, b) =>
    a.planned_for.localeCompare(b.planned_for) ||
    (a.planned_at || '25:00').localeCompare(b.planned_at || '25:00') ||
    a.created - b.created ||
    a.id.localeCompare(b.id)
  const future = dated.filter((w) => w.planned_for >= now).sort(compare)
  const missed = dated
    .filter((w) => w.planned_for < now)
    .sort(compare)
    .reverse()
  return [...future, ...missed]
}
export function copyPlan(w, day) {
  return {
    id: w.plan,
    title: w.title,
    rest: w.rest,
    bookDate: day,
    bookTime: w.planned_at || '',
    bookMinutes: w.planned_minutes ?? 45,
    lines: w.exercises.map(({ id, sets, target, steps, progression, paired, memo, rest }) => [
      id,
      sets,
      target,
      structuredClone({ steps, progression, paired, memo, rest }),
    ]),
  }
}
export function dateLabel(day, now = today()) {
  return day === now ? 'Today' : day === plus(now) ? 'Tomorrow' : brief(day)
}
export function contextNote(day, rows, id, program, now = today()) {
  if (!validDay(day, now)) return 'Choose today or a future date.'
  const others = rows.filter((w) => w.id !== id && w.planned_for === day).length
  const booked = program?.dates.some((d, i) => d === day && !program.sessions[i])
  return (
    [
      program?.away?.has(day) ? 'During your time away.' : '',
      booked ? 'You also have a program session.' : '',
      others ? others + ' other ' + (others === 1 ? 'workout is' : 'workouts are') + ' planned.' : '',
    ]
      .filter(Boolean)
      .join(' ') || 'This workout has its own date. Your program stays the same.'
  )
}
export function timeFields(plan) {
  if (!plan.bookTime) return {}
  if (
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(plan.bookTime) ||
    !Number.isInteger(plan.bookMinutes) ||
    plan.bookMinutes < 1 ||
    plan.bookMinutes > 360
  )
    throw Error('Pick a start time and a duration from 1 to 360 minutes.')
  return { planned_at: plan.bookTime, planned_minutes: plan.bookMinutes }
}
function slot(day, clock) {
  const [h, m] = clock.split(':').map(Number)
  return Date.parse(day + 'T00:00:00Z') / 60000 + h * 60 + m
}
export function overlap(day, plan, rows) {
  if (!plan.bookTime || !validDay(day, '2000-01-01')) return null
  const start = slot(day, plan.bookTime)
  return (
    rows.find((r) => {
      if (!r.planned_at || r.id === plan.booking?.id) return false
      const other = slot(r.planned_for, r.planned_at)
      return start < other + r.planned_minutes && other < start + plan.bookMinutes
    }) || null
  )
}
// Floating local time is intentional. Never include the workout ID, title, notes or loads.
export function calendarText(w, uid, now = new Date()) {
  if (
    !w.template ||
    !validDay(w.planned_for, '2000-01-01') ||
    !w.planned_at ||
    !/^[a-f0-9-]{36}$/.test(uid)
  )
    throw Error('Choose a dated workout with a start time.')
  timeFields({ bookTime: w.planned_at, bookMinutes: w.planned_minutes })
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GullyFit//Workout//EN',
    'BEGIN:VEVENT',
    'UID:' + uid + '@gullyfit.local',
    'DTSTAMP:' + stamp,
    'DTSTART:' + w.planned_for.replaceAll('-', '') + 'T' + w.planned_at.replace(':', '') + '00',
    'DURATION:PT' + w.planned_minutes + 'M',
    'SUMMARY:Strength training',
    'CLASS:PRIVATE',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
export function exportTime(w) {
  const data = calendarText(w, crypto.randomUUID())
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }))
  link.download = 'Strength-training-' + w.planned_for + '.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
export function setTargets(row) {
  const group = []
  for (let i = 0; i < row.sets; i++) {
    const kg = row.steps?.[i]?.kg,
      reps = row.steps?.[i]?.reps ?? row.target
    const label =
      kg == null
        ? reps + (reps === 1 ? ' rep' : ' reps')
        : kg === 0
          ? 'BW × ' + reps
          : kg + ' kg × ' + reps
    const latest = group.at(-1)
    if (latest?.label === label) latest.n++
    else group.push({ n: 1, label })
  }
  return group.map((g) => (g.n > 1 ? g.n + ' sets · ' + g.label : g.label)).join(' / ')
}
export function planDate(plan, b, ic, esc) {
  const prior = plan.booking?.day
  const chosen = plan.bookDate ?? prior ?? plus(today())
  const date = validDay(chosen) ? chosen : today()
  return `<details class="apDate" ${prior || plan.bookDate ? 'open' : ''}>
 <summary>${ic('calendar')}${prior ? 'Scheduled · ' + brief(prior) : 'Schedule this workout'}<span>${ic('down')}</span></summary>
 <div><div class="apPresets">${[0, 1, 7].map((n, i) => `<button type="button" data-offset="${n}">${['Today', 'Tomorrow', 'In a week'][i]}</button>`).join('')}</div>
 <label>Workout date<input id="apDay" type="date" min="${today()}" max="2099-12-31" required value="${esc(date)}"></label>
 <div class="apTime"><label>Start · optional<input id="apClock" type="time" value="${esc(plan.bookTime || '')}"></label><label>Minutes<input type="number" inputmode="numeric" min="1" max="360" id="apMinutes" value="${Number(plan.bookMinutes ?? 45)}"></label></div>
 <p role="status" id="apHint"></p>
 ${b('bookSave', prior ? 'Save changes' : 'Add to calendar', 'primary wide')}
 ${prior ? b('bookRemove', 'Move to saved routines', 'link wide') : ''}
 </div></details>`
}
export function bindDate(plan, rows, program) {
  const input = document.getElementById('apDay')
  if (!input) return
  const box = input.closest('details')
  const clock = box.querySelector('#apClock')
  const minutes = box.querySelector('#apMinutes')
  const presets = box.querySelectorAll('[data-offset]')
  function check() {
    const day = input.value
    plan.bookTime = clock.value
    plan.bookMinutes = minutes.valueAsNumber
    minutes.disabled = !clock.value
    for (const p of presets)
      p.setAttribute('aria-pressed', String(day === plus(today(), +p.dataset.offset)))
    const text = document.getElementById('apHint')
    text.textContent = contextNote(day, rows, plan.booking?.id, program)
    const clash = overlap(day, plan, rows)
    if (clash)
      text.textContent = 'Overlaps ' + clash.title + ' at ' + clash.planned_at + '. ' + text.textContent
    text.classList.toggle('apClash', !!clash)
    if (
      clock.value &&
      (!Number.isInteger(plan.bookMinutes) || plan.bookMinutes < 1 || plan.bookMinutes > 360)
    )
      text.textContent = 'Enter 1 to 360 minutes.'
    box.querySelector('[data-do=bookSave]').disabled =
      !validDay(day) ||
      clock.validity.badInput ||
      (!!clock.value && (!minutes.value || !minutes.validity.valid))
    if (box.open) plan.bookDate = day
  }
  for (const p of presets)
    p.onclick = () => {
      input.value = plus(today(), +p.dataset.offset)
      check()
    }
  input.oninput = clock.oninput = minutes.oninput = check
  box.ontoggle = () => {
    if (box.open) check()
    else delete plan.bookDate
  }
  check()
}
const counts = (w) => w.exercises.reduce((sum, e) => sum + e.sets, 0)
export function bookingCard(w, { b, ic, esc, ex }, compact = false) {
  const d = w.planned_for
  const total = counts(w)
  const date = local(d)
  const line = (e) =>
    '<div><b>' + esc(ex[e.id][0]) + '</b><span>' + esc(setTargets(e)) + '</span></div>'
  const lines =
    w.exercises.slice(0, 3).map(line).join('') +
    (w.exercises.length > 3
      ? '<details><summary>Show ' +
        (w.exercises.length - 3) +
        ' more</summary>' +
        w.exercises.slice(3).map(line).join('') +
        '</details>'
      : '')
  return `<div class="apCard ${compact ? 'apCompact' : ''}"><div class="apMeta">
 <time datetime="${d}"><small>${date.toLocaleDateString('en-GB', { month: 'short' })}</small><strong>${date.getDate()}</strong></time>
 <div><small>${d < today() ? 'Still on your calendar' : d === today() ? 'Planned for today' : dateLabel(d)} · ${total} ${total === 1 ? 'set' : 'sets'}</small>
 <h3>${esc(w.title)}</h3></div></div>
 <div class="apLines">${w.planned_at ? '<div class="apWhen">' + ic('clock') + w.planned_at + ' · ' + w.planned_minutes + ' min</div>' : ''}${lines}
 ${compact && w.planned_at ? '<details class="apFile"><summary>Calendar file</summary><small>Downloads one local-time event called Strength training. No workout details. Later changes need a new import.</small>' + b('bookExport:' + w.id, 'Download .ics', 'link') + '</details>' : ''}</div>
 ${d === today() ? b('bookFit:' + w.id, ic('clock') + ' Fit my time', 'link remTime') : ''}
 <div class="apActions">${b('bookReview:' + w.id, ic('pencil') + ' Edit or move', 'ghost')}
 ${b('bookOpen:' + w.id, ic('play') + (d === today() ? ' Start workout' : ' Train now'), d === today() ? 'primary' : 'ghost')}</div></div>`
}
export function agenda(rows, tools, live) {
  if (!rows?.length) return ''
  const { b, ic, esc } = tools
  const sorted = byDate(rows)
  const first = sorted[0],
    d = first.planned_for
  const main = !live && d === today()
  const extra = sorted.length - (main ? 1 : 0)
  const overdue = sorted.filter((w) => w.planned_for < today()).length
  return `<section class="apAgenda" aria-label="Scheduled workouts">
 ${main ? bookingCard(first, tools) : ''}
 ${extra ? b('bookList', ic('calendar') + '<span><b>' + esc(main ? extra + ' more on your calendar' : first.title) + '</b><small>' + (main ? 'Scheduled workouts' : dateLabel(d)) + (overdue ? ' · ' + overdue + ' past due' : '') + '</small></span>' + ic('next'), 'apStrip') : ''}
 </section>`
}
export function pickForDay(day, templates, plans, { b, esc, ic, pop }, edit) {
  if (!validDay(day)) throw Error('Choose today or a future date.')
  const choices = [
    ...templates.map((w) => copyPlan(w, day)),
    ...plans.map((p) => ({ ...p, bookDate: day })),
  ]
  pop(
    'Plan for ' + brief(day),
    `<section class="apChoose">${b('bookNew:' + day, ic('plus') + ' Build a workout', 'primary wide')}
 <label>Find a workout<input type="search" placeholder="Search by title" id="apSearch" autocomplete="off"></label>
 <div id="apResults"></div></section>`,
  )
  const find = document.getElementById('apSearch'),
    list = document.getElementById('apResults')
  function render() {
    let label = ''
    const parts = []
    choices.forEach((p, i) => {
      if (!p.title.toLocaleLowerCase().includes(find.value.trim().toLocaleLowerCase())) return
      const group = i < templates.length ? 'My routines' : 'Workout library'
      if (group !== label) {
        label = group
        parts.push('<h3>' + label + '</h3>')
      }
      const sets = p.lines.reduce((v, l) => v + l[1], 0)
      parts.push(
        `<button type="button" data-choice="${i}"><span>${esc(p.title)}<small>${p.lines.length} ${p.lines.length === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}</small></span>${ic('next')}</button>`,
      )
    })
    list.innerHTML = parts.join('') || '<p>No matches. Try another title or build a workout.</p>'
  }
  find.oninput = render
  list.onclick = (e) => {
    const row = e.target.closest('[data-choice]')
    if (row) edit(choices[+row.dataset.choice])
  }
  render()
}
export function plannedLabel(w) {
  if (!w.planned_for || !w.finished) return ''
  const day = iso(w.updated * 1000)
  const planned = counts(w)
  const logged = w.exercises.reduce((n, e) => n + e.logs.length, 0)
  if (day === w.planned_for && logged > 0 && logged < planned)
    return 'Trained on planned day · ' + logged + ' of ' + planned + ' sets'
  return day === w.planned_for
    ? 'Completed as scheduled'
    : 'Planned for ' + brief(w.planned_for) + ' · Finished ' + brief(day)
}
