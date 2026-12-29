import { iso, local, plus } from './program.mjs'
import { sports, summary, clock } from './timed-data.mjs'

const monday = (d) => plus(d, -((local(d).getDay() + 6) % 7))
const number = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const short = (d) => local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const stamp = (d) => short(d) + ' ' + d.slice(0, 4)
const accepted = (row, type) => type === 'all' || type === 'timed' || row.activity.kind === type
const startOf = (year, i) => year + '-' + String(i + 1).padStart(2, '0') + '-01'

// A day can carry both sources, but contributes at most one date to a week.
// Completed activity is independent of scheduled days, drafts and warm-up sets.
export function activeDates(days, today, type = 'all') {
  const active = new Map()
  for (const [date, d] of days) {
    if (date > today) continue
    const done =
      type === 'all' || type === 'strength'
        ? d.done.filter((w) => w.exercises.some((e) => e.logs.length))
        : []
    const timed = d.timed.filter((t) => t.activity.rounds.length && accepted(t, type))
    if (!done.length && !timed.length) continue
    const sets = done.reduce((n, w) => n + w.exercises.reduce((s, e) => s + e.logs.length, 0), 0)
    active.set(date, {
      lifts: done.length,
      sets,
      timed: timed.length,
      seconds: timed.reduce((s, t) => s + summary(t.activity.rounds).seconds, 0),
      kind: done.length ? (timed.length ? 'both' : 'strength') : 'timed',
    })
  }
  return active
}
export function streaks(active, today) {
  const keys = [...new Set([...active.keys()].filter((d) => d <= today).map(monday))].sort()
  const current = monday(today)
  let best = null,
    run = null
  for (const date of keys) {
    run =
      run && plus(run.to, 7) === date
        ? { from: run.from, to: date, count: run.count + 1 }
        : { from: date, to: date, count: 1 }
    if (!best || run.count >= best.count) best = run
  }
  const currentOpen = run?.to === plus(current, -7)
  return { current: run?.to === current || currentOpen ? run : null, currentOpen, best }
}
export function weeklyGoal(days, today, goal) {
  // Re-evaluate the current target over full calendar weeks only. There is no
  // historical preference log, so do not imply that this was the old target.
  const dates = activeDates(days, today, 'strength')
  const first = [...dates.keys()].sort()[0]
  const now = monday(today)
  const weeks = []
  for (let i = -8; i <= 0; i++) {
    const from = plus(now, i * 7)
    if (i && (!first || plus(from, 6) < first)) continue
    const week = { from, count: 0, plan: [], away: 0, dates: [] }
    for (let j = 0; j < 7; j++) {
      const d = plus(from, j),
        item = days.get(d)
      if (dates.has(d)) {
        week.count++
        week.dates.push(d)
      } else if (d >= today && (item?.bookings?.length || item?.slots.length)) week.plan.push(d)
      if (item?.away) week.away++
    }
    weeks.push(week)
  }
  const current = weeks.pop()
  return { goal, previous: weeks, current, met: weeks.filter((w) => w.count >= goal).length }
}
export function yearData(active, year, today) {
  const months = monthNames.map((name, i) => ({
    name,
    start: startOf(year, i),
    dates: [],
    lifts: 0,
    timed: 0,
    sets: 0,
    seconds: 0,
  }))
  const result = {
    months,
    days: 0,
    liftDays: 0,
    timedDays: 0,
    both: 0,
    lifts: 0,
    timed: 0,
    sets: 0,
    seconds: 0,
    weeks: 0,
  }
  const weeks = new Set()
  for (const [d, a] of active) {
    if (d > today || +d.slice(0, 4) !== year) continue
    const m = months[+d.slice(5, 7) - 1]
    m.dates.push(d)
    weeks.add(monday(d))
    result.days++
    if (a.lifts) result.liftDays++
    if (a.timed) result.timedDays++
    if (a.lifts && a.timed) result.both++
    for (const k of ['lifts', 'timed', 'sets', 'seconds']) {
      result[k] += a[k]
      m[k] += a[k]
    }
  }
  result.weeks = weeks.size
  for (const m of months) {
    m.dates.sort()
    const length = new Date(year, +m.start.slice(5, 7), 0, 12).getDate()
    m.offset = (local(m.start).getDay() + 6) % 7
    m.cells = Array.from({ length }, (_, j) => {
      const d = m.start.slice(0, 8) + String(j + 1).padStart(2, '0')
      return { d, kind: d > today ? 'future' : active.get(d)?.kind || '' }
    })
    m.open = m.dates.at(-1) || (m.start.slice(0, 7) === today.slice(0, 7) ? today : m.start)
  }
  return result
}
const period = (i, today) => stamp(i.from) + ' – ' + stamp([plus(i.to, 6), today].sort()[0])
const pretty = (count) => count.toLocaleString('en-IN')
function picture(m, today, days) {
  const count = m.dates.length
  const planned = m.cells.some(({ d }) => {
    const x = days.get(d)
    return d >= today && (x?.bookings?.length || x?.slots.length)
  })
  const open =
    planned && !count
      ? m.cells.find(({ d }) => {
          const x = days.get(d)
          return d >= today && (x?.bookings?.length || x?.slots.length)
        }).d
      : m.open
  const future = m.start > today
  return `<button type="button" class="ryMonth${future ? ' ryLater' : ''}" data-ry-day="${open}" aria-label="${m.name}, ${number(count, 'active day')}${planned ? ', planned training' : ''}. Open month">
 <span>${m.name.slice(0, 3)}<b>${future ? '–' : count}</b></span><span class="ryCells" aria-hidden="true">${m.cells
   .map(({ d, kind }, j) => {
     const p = days.get(d)
     const plan = d >= today && !p?.done.length && (p?.bookings?.length || p?.slots.length)
     return `<i class="${kind}${d === today ? ' ryToday' : ''}${plan ? ' ryPlan' : ''}" ${j ? '' : 'style="grid-column:' + (m.offset + 1) + '"'}></i>`
   })
   .join('')}</span></button>`
}
function goalView(days, today, target, b, ic, program) {
  const { goal, previous, current, met } = weeklyGoal(days, today, target)
  const left = Math.max(0, goal - current.count)
  const label = !left
    ? 'Weekly goal reached'
    : current.plan.length
      ? 'Planned · ' + current.plan.map(short).join(', ')
      : 'No more lifting days scheduled'
  const cells = [...previous, current]
    .map((w) => {
      const date = w.dates.at(-1) || w.from
      const detail =
        number(w.count, 'lift day') + (w.away ? ', ' + number(w.away, 'day') + ' away' : '')
      return `<button type="button" class="ryBar${w === current ? ' now' : ''}${w.count >= goal ? ' met' : ''}" data-ry-week="${w === current ? today : date}" aria-label="Week of ${stamp(w.from)}, ${detail}">
 <b>${w.count}</b><span><i style="height:${(100 * w.count) / 7}%"></i></span><small>${w === current ? 'Now' : short(w.from).replace(' ', '<br>')}</small></button>`
    })
    .join('')
  return `<section class="ryGoal"><div class="ryHeading"><h3>Weekly strength goal</h3>${b(program ? 'program' : 'prefs', ic(program ? 'calendar' : 'pencil') + (program ? ' Program' : ' Edit goal'), 'link')}</div>
 <div class="ryCount"><strong>${current.count} <em>/ ${goal}</em></strong><span>Lift days this week<small>${label}</small></span></div>
 ${previous.length ? `<p>${met} of ${number(previous.length, 'past week')} reached ${number(goal, 'lift day')}. This uses your current goal.</p><div class="ryBars" style="--target:${(80 * goal) / 7}px">${cells}</div>` : '<p>Completed weeks will appear here after your first week of lifting.</p>'}
 <button class="ghost wide" type="button" data-ry-week="${today}">View this week ${ic('next')}</button>
 </section>`
}
export function yearView({ days, year, type, today, target, b, ic, program }) {
  const active = activeDates(days, today, type)
  const data = yearData(active, year, today)
  const streak = streaks(active, today)
  const currentYear = +today.slice(0, 4)
  const kinds = new Set()
  let start = currentYear,
    end = currentYear
  for (const [day, d] of days) {
    if (d.done.length || d.timed.length || d.bookings?.length || d.slots.length) {
      start = Math.min(start, +day.slice(0, 4))
      end = Math.max(end, +day.slice(0, 4))
    }
    for (const r of d.timed) kinds.add(r.activity.kind)
  }
  start = Math.max(1970, Math.min(start, year))
  end = Math.min(2099, Math.max(end, year))
  const years = Array.from({ length: end - start + 1 }, (_, i) => end - i)
  const opts = { all: 'All training', strength: 'Strength', timed: 'Timed activities' }
  for (const k of Object.keys(sports)) if (kinds.has(k)) opts[k] = sports[k]
  const months = data.months.map((m) => picture(m, today, days)).join('')
  const activeCount = streak.current?.count || 0
  const best = streak.best?.count || 0
  const stats = [
    [data.days, 'Active days'],
    [data.weeks, 'Active weeks'],
  ]
  if (type === 'all' || type === 'strength') stats.push([data.sets, 'Strength sets'])
  if (type !== 'strength') stats.push([data.timed, 'Timed sessions'])
  const past = year < currentYear
  const activity = data.days
    ? [
        data.lifts ? number(data.liftDays, 'lift day') : '',
        data.timed ? number(data.timedDays, 'timed day') : '',
        data.both ? data.both + ' with both' : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : year > currentYear
      ? 'Planned days count only after you log them.'
      : 'No matching sessions logged in ' + year + '.'
  return `<div id="ryYear">
 <div class="ryControls"><div><button type="button" data-ry-step="-1" aria-label="Previous year" ${year <= Math.max(1970, start) ? 'disabled' : ''}>${ic('back')}</button>
 <select id="ryJump" aria-label="Training year">${years.map((y) => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select><button type="button" data-ry-step="1" aria-label="Next year" ${year >= Math.min(2099, end) ? 'disabled' : ''}>${ic('next')}</button></div>
 <select id="ryType" aria-label="Training type">${Object.entries(opts)
   .map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${v}</option>`)
   .join('')}</select></div>
 <div class="ryLayout"><div class="ryMain">
 <div class="ryStats" aria-live="polite">${stats.map(([n, label]) => `<div><strong>${pretty(n)}</strong><small>${label}</small></div>`).join('')}</div>
 <div class="rySummary">${activity}</div>
 <div class="ryMonths">${months}</div>
 <div class="ryKey">${type === 'all' || type === 'strength' ? '<span><i class="strength"></i>Strength</span>' : ''}${type !== 'strength' ? '<span><i class="timed"></i>Timed</span>' : ''}${type === 'all' ? '<span><i class="both"></i>Both</span>' : ''}${!past && [...days].some(([d, x]) => d >= today && d.startsWith(String(year)) && (x.slots.length || x.bookings?.length)) ? '<span><i class="ryPlan"></i>Planned lifts</span>' : ''}</div>
 <small>Each month shows active days. Weeks start on Monday. Select a month to open its calendar.</small>
 ${data.timed ? `<p>${clock(data.seconds)} across ${number(data.timed, 'timed session')}.</p>` : ''}</div>
 <aside><section class="ryStreak"><div class="ryHeading"><h3>Weekly streak</h3><small>${opts[type]} · All years</small></div>
 <div class="ryRuns"><div><strong>${activeCount}</strong><small>Current</small></div><div><strong>${best}</strong><small>Longest</small></div></div>
 <p>${streak.currentOpen ? 'Your streak runs through last week. This week is still open.' : streak.current ? 'One active day keeps a week in the streak.' : streak.best ? 'Your last streak ended. Your next active week starts a new one.' : 'Log a session to start a weekly streak.'}</p>
 ${streak.best ? `<button type="button" class="ryRecord" data-ry-week="${streak.best.from}"><small>Longest · ${number(best, 'week')}</small><span>${period(streak.best, today)} ${ic('next')}</span></button>` : ''}</section>
 ${goalView(days, today, target, b, ic, program)}</aside></div></div>`
}
