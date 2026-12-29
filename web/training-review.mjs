import {
  sports,
  highlights,
  activityRate,
  clock as activeClock,
  distanceKind,
  loadKind,
  summary,
} from './timed-data.mjs'
import { suffix } from './set-types.mjs'
import { iso, local, plus } from './program.mjs'

// Arithmetic is in calendar days, independent of the length of a local day.
const dayIndex = (d) => Date.parse(d + 'T00:00:00Z') / 86400000
const span = (a, b) => dayIndex(b) - dayIndex(a) + 1
const valid = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  d >= '1990-01-01' &&
  Number.isFinite(dayIndex(d)) &&
  iso(local(d)) === d
export function windows(mode, today = iso(Date.now()), range = {}) {
  const week = mode === 'week'
  let end = today,
    start,
    priorEnd
  if (week) {
    start = plus(today, -((local(today).getDay() + 6) % 7))
    priorEnd = plus(end, -7)
  } else if (mode === '28' || mode === '84') {
    start = plus(end, 1 - Number(mode))
    priorEnd = plus(start, -1)
  } else if (mode === 'custom') {
    ;({ start, end, priorEnd } = range)
  } else throw Error('Choose a period.')
  if (![start, end, priorEnd].every(valid) || start > end || end > today)
    throw Error('Choose a valid start and end date through today.')
  const days = span(start, end)
  if (days > 366) throw Error('Choose up to 366 days.')
  if (priorEnd >= start) throw Error('The earlier period must end before the current one starts.')
  const priorStart = plus(priorEnd, 1 - days)
  if (!valid(priorStart)) throw Error('The earlier period must begin in 1990 or later.')
  return { mode, days, start, end, priorStart, priorEnd }
}
function stats(rows) {
  const days = new Set()
  let sets = 0,
    reps = 0,
    hundredths = 0,
    seconds = 0,
    timed = 0
  for (const { date, w, logs } of rows) {
    days.add(date)
    if (w.seconds > 0) {
      seconds += w.seconds
      timed++
    }
    for (const s of logs) {
      sets++
      reps += s.reps
      hundredths += Math.round(s.kg * 100) * s.reps
    }
  }
  return {
    days: days.size,
    workouts: rows.length,
    sets,
    reps,
    load: hundredths / 100,
    seconds,
    timed,
  }
}
function segment(rows, start, end) {
  const entries = rows.filter((r) => r.date >= start && r.date <= end)
  return { start, end, rows: entries, ...stats(entries) }
}
export function trainingReview(history, period) {
  const { start, end, priorStart, priorEnd, days } = period
  const rows = []
  for (const w of history) {
    if (!w.finished || w.template) continue
    const date = iso(w.updated * 1000)
    if (date < priorStart || date > end || (date > priorEnd && date < start)) continue
    const logs = w.exercises.flatMap((e) => e.logs)
    if (logs.length) rows.push({ date, w, logs })
  }
  rows.sort((a, b) => b.w.updated - a.w.updated || a.w.id.localeCompare(b.w.id))
  const current = segment(rows, start, end),
    previous = segment(rows, priorStart, priorEnd)
  const size = days <= 7 ? 1 : days <= 84 ? 7 : Math.ceil(days / 12)
  const bars = []
  for (let offset = 0; offset < days; offset += size) {
    const slice = (s) =>
      segment(s.rows, plus(s.start, offset), plus(s.start, Math.min(days, offset + size) - 1))
    bars.push([slice(previous), slice(current)])
  }
  // Each set keeps its workout and original position, including repeated exercise blocks.
  const lifts = new Map()
  for (const [i, group] of [previous, current].entries()) {
    for (const { date, w } of group.rows) {
      const positions = new Map()
      for (const [block, e] of w.exercises.entries()) {
        if (!e.logs.length) continue
        if (!lifts.has(e.id)) lifts.set(e.id, { id: e.id, sides: [[], []] })
        const target = lifts.get(e.id).sides[i]
        const offset = positions.get(e.id) ?? 0
        positions.set(e.id, offset + e.logs.length)
        e.logs.forEach((set, j) =>
          target.push({
            ...set,
            w,
            date,
            block: block + 1,
            number: j + 1,
            position: offset + j + 1,
          }),
        )
      }
    }
  }
  return { period, current, previous, bars, lifts: [...lifts.values()] }
}

// Prefer the condition repeated across the most distinct workouts in BOTH
// periods. Neither the direction nor the size of the result affects selection.
export function matchLift(lift, mode = 'kg', sameEffort = false, samePosition = false) {
  const choices = new Map()
  const metric = mode === 'kg' ? 'reps' : 'kg'
  for (const [side, logs] of lift.sides.entries())
    for (const row of logs) {
      if ((sameEffort && row.rir == null) || (mode === 'reps' && row.kg === 0)) continue
      const key =
        row[mode] +
        suffix(row) +
        '@' +
        (sameEffort ? row.rir : '') +
        (samePosition ? '#' + row.position : '')
      if (!choices.has(key))
        choices.set(key, {
          key,
          value: row[mode],
          ...(row.kind ? { kind: row.kind } : {}),
          position: samePosition ? row.position : null,
          rir: sameEffort ? row.rir : null,
          rows: [[], []],
        })
      choices.get(key).rows[side].push(row)
    }
  return [...choices.values()]
    .filter((c) => c.rows.every((rows) => rows.length))
    .map((c) => {
      const counts = c.rows.map((rows) => new Set(rows.map((r) => r.w.id)).size)
      const best = c.rows.map((rows) => rows.reduce((a, b) => (b[metric] > a[metric] ? b : a)))
      return { ...c, metric, counts, best, delta: +(best[1][metric] - best[0][metric]).toFixed(2) }
    })
    .sort(
      (a, b) =>
        Math.min(...b.counts) - Math.min(...a.counts) ||
        b.counts[0] + b.counts[1] - a.counts[0] - a.counts[1] ||
        b.rows[1][0].w.updated - a.rows[1][0].w.updated ||
        b.value - a.value ||
        a.rir - b.rir ||
        a.position - b.position,
    )
}

function workoutGroups(rows) {
  const groups = new Map()
  for (const s of rows) {
    if (!groups.has(s.w)) groups.set(s.w, [])
    groups.get(s.w).push(s)
  }
  return groups
}
// A workout contributes once even when it has many matching sets.
export function typical(choice) {
  return choice.rows.map((rows) => {
    const sessions = [...workoutGroups(rows)].map(([, logs]) =>
      logs.reduce((a, b) => (b[choice.metric] > a[choice.metric] ? b : a)),
    )
    const ordered = sessions.map((s) => s[choice.metric]).sort((a, b) => a - b)
    const mid = Math.floor(ordered.length / 2)
    const median = ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2
    return { sessions, median: +median.toFixed(3) }
  })
}
function typicalView(choice, esc, ic) {
  const panels = typical(choice)
  if (panels.some((p) => p.sessions.length < 2))
    return '<small>Log this match in at least two sessions per period to compare typical results.</small>'
  const unit = choice.metric === 'kg' ? ' kg' : ' reps'
  const limit = Math.max(...choice.best.map((s) => s[choice.metric]))
  return `<details class="trMedian"><summary>Median per session <strong>${panels[0].median} → ${panels[1].median}${unit}</strong></summary>
 <small>Each session contributes its best matching set. The median is the middle value, or the average of the middle two.</small>
 ${panels
   .map(
     (
       { sessions },
       i,
     ) => `<b class="${i ? 'trCurrent' : 'trPrevious'}">${i ? 'Current' : 'Earlier'}</b>
 ${sessions.map((s) => `<button data-origin="${esc(s.w.id)}" title="${esc(s.w.title)}" aria-label="${stamp(s.date, true)} · ${esc(s.w.title)} · ${setLabel(s)}"><span>${stamp(s.date)}</span><i><i style="width:${(s[choice.metric] * 100) / limit}%;background:${i ? 'var(--lime)' : '#b3a2ff'}"></i></i>${result(choice, s)}${ic('next')}</button>`).join('')}`,
   )
   .join('')}</details>`
}
const metrics = {
  sets: 'Sets',
  days: 'Days',
  workouts: 'Workouts',
  reps: 'Reps',
  load: 'Load × reps',
  seconds: 'Time',
}
const fmt = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const qty = (n, label) => fmt(n) + ' ' + label + (n === 1 ? '' : 's')
const clock = (n) =>
  n >= 3600
    ? Math.floor(n / 3600) + 'h ' + Math.floor((n % 3600) / 60) + 'm'
    : n >= 60
      ? Math.floor(n / 60) + 'm' + (n % 60 ? ' ' + (n % 60) + 's' : '')
      : n + 's'
const amount = (n, m) =>
  m === 'seconds' ? clock(n) : fmt(n) + (m === 'load' || m === 'kg' ? ' kg' : '')
const delta = (n, m) => (n > 0 ? '+' : n < 0 ? '−' : '') + amount(Math.abs(n), m)
const value = (g, m) => (m === 'seconds' && !g.timed && g.workouts ? 'n/a' : amount(g[m], m))
const stamp = (d, year = false) =>
  local(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
  })
const periodLabel = (g, year = false) =>
  (g.start === g.end ? '' : stamp(g.start, g.start.slice(0, 4) !== g.end.slice(0, 4)) + ' to ') +
  stamp(g.end, year)
const choiceLabel = (x, mode) =>
  (mode === 'kg' ? (x.value === 0 ? 'Bodyweight' : fmt(x.value) + ' kg') : qty(x.value, 'rep')) +
  (x.rir != null ? ' · ' + x.rir + ' RIR' : '') +
  (x.position ? ' · Set ' + x.position : '') +
  suffix(x)
const result = (c, s) => amount(s[c.metric], c.metric) + (c.metric === 'reps' ? ' reps' : '')
const setLabel = (s) =>
  (s.kg ? fmt(s.kg) + ' kg × ' : '') +
  qty(s.reps, 'rep') +
  (s.rir == null ? '' : ' · ' + s.rir + ' RIR') +
  suffix(s)
const pair = (a, b) => `<span class="trPrevious">${a}</span><span class="trCurrent">${b}</span>`
const textDelta = (c) =>
  c.delta === 0
    ? 'Same'
    : delta(c.delta, c.metric) +
      (c.metric === 'reps' ? (Math.abs(c.delta) === 1 ? ' rep' : ' reps') : '')
export function progressIntro({ draft, photo, esc, ic, b }) {
  return `<section class="trIntro">
 <div style="background-image:linear-gradient(90deg,#090b0ef5 0%,#090b0ecc 42%,#090b0e36),url(${photo(6)})">
 <span class="kicker">${draft ? 'In progress' : 'Training log'}</span>
 <h2>${draft ? 'Finish your workout' : 'Your first benchmark'}</h2>
 <p>${draft ? esc(draft.title) + ' · Your saved sets are waiting.' : 'Log your first session. Repeat a lift to see what changed at the same weight or rep count.'}</p>
 ${draft ? b('resume:' + draft.id, ic('play') + ' Resume workout', 'primary') : b('freestyle', ic('play') + ' Train freely', 'primary')}
 </div>
 <aside><h3>Already training?</h3>
 ${b('journal', ic('mic') + '<span>Log a workout<small>Speak or type completed sets</small></span>' + ic('next'), 'trPath')}
 ${b('importHistory', ic('stack') + '<span>Import CSV<small>Bring past sessions into your log</small></span>' + ic('next'), 'trPath')}
 ${b('library', ic('dumb') + '<span>Pick a workout<small>Browse routines and saved plans</small></span>' + ic('next'), 'trPath')}
 </aside></section>`
}

// Pool elapsed seconds and measured metres before rounding pace. Missing legs must
// never turn a partial distance into an apparent speed change.
export function sportPeriod(records, kind, start, end) {
  const sessions = records
    .filter(({ activity: a }) => a.kind === kind && a.day >= start && a.day <= end)
    .sort((a, b) => b.activity.day.localeCompare(a.activity.day))
  const rounds = sessions.flatMap((r) => r.activity.rounds)
  const missing = distanceKind(kind) && rounds.some((r) => r.meters == null)
  let seconds = 0,
    meters = 0,
    longest = 0,
    peak = 0
  for (const r of rounds) {
    seconds += r.seconds
    meters += r.meters ?? 0
    longest = Math.max(longest, r.seconds)
    peak = Math.max(peak, r.kg ?? 0)
  }
  const rate = activityRate(kind, { seconds, meters, partial: missing })
  const speed = rate?.label ?? null
  return {
    sessions,
    days: new Set(sessions.map((r) => r.activity.day)).size,
    seconds,
    meters,
    missing,
    speed,
    rate,
    rounds: rounds.length,
    longest,
    peak,
  }
}

function compareSport(records, kind, period, esc, ic, expanded) {
  const current = sportPeriod(records, kind, period.start, period.end)
  const earlier = sportPeriod(records, kind, period.priorStart, period.priorEnd)
  const both = [earlier, current]
  const pace = kind === 'cycle' ? 'Avg speed' : 'Avg pace'
  const partial = both.some((x) => x.missing)
  let difference = ''
  if (current.rate && earlier.rate) {
    const differenceInRate =
      kind === 'cycle'
        ? current.rate.value - earlier.rate.value
        : earlier.rate.value - current.rate.value
    const by =
      kind === 'cycle'
        ? Math.abs(differenceInRate).toFixed(1) + ' km/h'
        : Math.abs(differenceInRate) + ' s/' + current.rate.unit
    difference =
      differenceInRate === 0
        ? kind === 'cycle'
          ? 'Same average speed'
          : 'Same average pace'
        : by + (differenceInRate > 0 ? ' faster' : ' slower') + ' on average'
  }
  const rows = [
    ['Active time', (x) => activeClock(x.seconds)],
    ['Days', (x) => x.days],
    ['Sessions', (x) => x.sessions.length],
    ['Rounds', (x) => x.rounds],
  ]
  if (distanceKind(kind))
    rows.push([
      'Distance',
      (x) =>
        x.meters
          ? (x.meters >= 1000 ? x.meters / 1000 + ' km' : x.meters + ' m') + (x.missing ? '*' : '')
          : '—',
    ])
  if (['run', 'walk', 'cycle', 'row', 'swim'].includes(kind))
    rows.push([pace, (x) => x.speed || '—'])
  if (loadKind(kind)) {
    rows.push(['Longest round', (x) => activeClock(x.longest)])
    if (both.some((x) => x.peak)) rows.push(['Top load', (x) => (x.peak ? x.peak + ' kg' : '—')])
  }
  const maximum = Math.max(1, ...both.map((x) => x.seconds))
  const lines = both
    .map(
      (x, i) =>
        `<div class="mxBar"><span>${i ? 'Current' : 'Earlier'} · ${periodLabel(i ? period : { start: period.priorStart, end: period.priorEnd }, true)}</span><b>${x.sessions.length ? activeClock(x.seconds) : 'No sessions'}</b><div><i style="width:${(x.seconds / maximum) * 100}%"></i></div></div>`,
    )
    .join('')
  const stats = rows
    .map(
      ([label, read]) =>
        `<tr><th scope="row">${label}</th>${both.map((x) => `<td>${x.sessions.length ? read(x) : '—'}</td>`).join('')}</tr>`,
    )
    .join('')
  const list = (x, label) =>
    x.sessions.length
      ? `<h4>${label} · ${x.sessions.length}</h4>${x.sessions
          .slice(0, expanded.get(label) ?? 24)
          .map(
            ({ id, activity: a }) =>
              `<button class="mxLog" data-do="timed:review-${a.day}~${id}"><span><small>${stamp(a.day, true)}</small>${esc(a.name)}<small>${highlights(a).join(' · ') || qty(a.rounds.length, 'round')}</small></span><b>${activeClock(summary(a.rounds).seconds)}</b>${ic('next')}</button>`,
          )
          .join(
            '',
          )}${x.sessions.length > (expanded.get(label) ?? 24) ? `<button class="link" data-older="${label}">Show ${Math.min(24, x.sessions.length - (expanded.get(label) ?? 24))} more</button>` : ''}`
      : ''
  return `<section>${difference ? `<h3 class="mxChange">${difference}</h3>` : ''}${lines}<table><thead><tr><th scope="col">${sports[kind]}</th><th scope="col">Earlier</th><th scope="col">Current</th></tr></thead><tbody>${stats}</tbody></table>
 ${partial ? '<p>* Only measured distance is included. An incomplete period has no average speed or pace.</p>' : ''}
 </section><section><h3>Sessions</h3>${list(current, 'Current') || '<p>No sessions in this period.</p>'}${list(earlier, 'Earlier')}</section>`
}

export function mountReview({
  node,
  history,
  timedSessions = [],
  ex,
  goals,
  goal,
  weekTarget,
  open,
  ic,
  esc,
  pop,
  close,
  ui,
}) {
  const $ = (id) => document.getElementById(id)
  const today = iso(Date.now())
  const datesTrained = [
    ...new Set(
      history
        .filter((w) => w.finished && !w.template && w.exercises.some((e) => e.logs.length))
        .map((w) => iso(w.updated * 1000)),
    ),
  ]
    .filter((d) => d <= today)
    .sort()
    .reverse()
  const [lastDay, beforeLast] = datesTrained
  const preset = (mode, range) => windows(mode, today, range)
  const kinds = [
    ...new Set(
      [...timedSessions]
        .sort((a, b) => b.activity.day.localeCompare(a.activity.day))
        .map((r) => r.activity.kind),
    ),
  ]
  if (!kinds.includes(ui.sport)) ui.sport = kinds[0]
  if (!history.length) ui.showTimed = true
  else if (!kinds.length) ui.showTimed = false
  let report, selected
  ui.period ??= preset('28')
  if (ui.period.mode !== 'custom') ui.period = preset(ui.period.mode)
  ui.mode ??= 'kg'
  ui.metric ??= 'sets'
  ui.effort ??= false
  const button = (id, label, cls = 'ghost') => `<button id="${id}" class="${cls}">${label}</button>`
  function dates() {
    const { start, end, priorEnd } = report.period
    pop(
      'Compare dates',
      `<form id="trDateForm">
  <p>Pick up to 366 days, then choose when the earlier period ends. Both periods cover the same number of days.</p>
  <label>Start<input type="date" required id="trStart" min="1990-01-01" max="${today}" value="${start}"></label>
  <label>End<input type="date" required id="trEnd" min="1990-01-01" max="${today}" value="${end}"></label>
  <label>Earlier period ends<input type="date" required id="trEarlier" min="1990-01-01" max="${today}" value="${priorEnd}"></label>
  <small id="trPreview" aria-live="polite"></small>
  <button class="primary wide" type="submit">Compare periods</button></form>`,
    )
    function preview() {
      try {
        const period = preset('custom', {
          start: $('trStart').value,
          end: $('trEnd').value,
          priorEnd: $('trEarlier').value,
        })
        $('trPreview').textContent =
          qty(period.days, 'day') +
          ' each · Earlier ' +
          stamp(period.priorStart, true) +
          ' to ' +
          stamp(period.priorEnd, true)
        $('err').textContent = ''
        return period
      } catch (e) {
        $('err').textContent = e.message
        $('trPreview').textContent = ''
      }
    }
    $('trStart').onchange = () => {
      if (valid($('trStart').value)) $('trEarlier').value = plus($('trStart').value, -1)
      preview()
    }
    $('trDateForm').oninput = preview
    $('trDateForm').onsubmit = (e) => {
      e.preventDefault()
      const period = preview()
      if (period) {
        close()
        change(period)
      }
    }
    preview()
  }
  function listSources(from) {
    for (const button of document.querySelectorAll('dialog [data-origin]'))
      button.onclick = () =>
        open(button.dataset.origin, {
          ...from,
          filter: $('trSearch').value,
          scroll: window.scrollY,
          expanded: [...document.querySelectorAll('#trDetails details')].map((d) => d.open),
          dialogScroll: $('modal').scrollTop,
          listScroll: $('trResults').scrollTop,
        })
  }
  function inspect(groups) {
    const m = ui.metric
    pop(
      'Training log',
      `<div class="trLog">${[...groups]
        .reverse()
        .map(
          (
            g,
            i,
          ) => `<section><div class="${i ? 'trPrevious' : 'trCurrent'}">${periodLabel(g, true)}</div>
  <h3>${qty(g.workouts, 'workout')} · ${m === 'seconds' || m === 'load' ? value(g, m) : m === 'days' ? qty(g.days, 'training day') : m === 'reps' ? qty(g.reps, 'rep') : qty(g.sets, 'set')}</h3>
  ${g.rows.map(({ date, w, logs }) => `<button data-origin="${esc(w.id)}"><span>${esc(w.title)}<small>${stamp(date)} · ${qty(logs.length, 'set')} · ${m === 'seconds' ? value(stats([{ date, w, logs }]), m) : m === 'reps' ? qty(stats([{ date, w, logs }]).reps, 'rep') : value(stats([{ date, w, logs }]), 'load')}</small></span>${ic('next')}</button>`).join('')}</section>`,
        )
        .join('')}</div>`,
    )
    listSources({ bin: groups[0] === report.previous ? 'all' : report.bars.indexOf(groups) })
  }
  function graph() {
    const { current: c, previous: p, bars, period } = report,
      m = ui.metric
    const peak = Math.max(1, ...bars.flat().map((g) => g[m]))
    const partial = m === 'seconds' && (c.timed < c.workouts || p.timed < p.workouts)
    const compare = c.workouts && p.workouts && !partial
    const labels = bars.length <= 7
    const showNumbers = labels && peak < 100 && !['seconds', 'load'].includes(m)
    $('trPlot').innerHTML =
      `<div class="trTotal"><div><small>${metrics[m]}${partial ? ' · recorded only' : ''}</small><strong>${value(c, m)}</strong></div>
  <span>${compare ? `<b>${delta(c[m] - p[m], m)}</b> vs earlier` : !c.workouts ? 'No sessions here' : partial ? 'Some times missing' : 'No earlier sessions'}</span></div>
  <div class="trLegend">${pair(periodLabel(p, period.mode === 'custom'), periodLabel(c, period.mode === 'custom'))}</div>
  <div class="trBars${showNumbers ? ' trNumbers' : ''}" style="--bins:${bars.length}">
  ${bars
    .map((groups, i) => {
      const current = groups[1]
      const name = groups
        .map((g) => periodLabel(g, true) + ' · ' + value(g, m))
        .join(' compared with ')
      return `<button data-bin="${i}" title="${name}" aria-label="${metrics[m]} · ${name}">
   <span>${groups.map((g) => `<i style="height:${g[m] ? Math.max(3, (100 * g[m]) / peak) : 0}%">${showNumbers && g[m] ? `<b>${g[m]}</b>` : ''}</i>`).join('')}</span>
   <small>${period.mode === 'week' ? local(current.start).toLocaleDateString('en-GB', { weekday: 'short' }) : labels ? stamp(current.start) : i + 1}</small></button>`
    })
    .join(
      '',
    )}</div><div class="trCaption"><small>${qty(span(bars[0][1].start, bars[0][1].end), 'day')} per group${span(bars[0][1].start, bars[0][1].end) !== span(bars.at(-1)[1].start, bars.at(-1)[1].end) ? ' · shorter last group' : ''}</small>${button('trSessions', 'See sessions ' + ic('next'), 'link')}</div>`
    for (const b of node.querySelectorAll('[data-bin]'))
      b.onclick = () => inspect(bars[+b.dataset.bin])
    $('trSessions').onclick = () => inspect([p, c])
    for (const b of node.querySelectorAll('[data-stat]'))
      b.setAttribute('aria-pressed', String(m === b.dataset.stat))
  }
  function selectLift(id, key) {
    const line = selected.find((l) => l.id === id)
    if (!line) return
    const { sides, choices } = line
    const name = esc(ex[id][0])
    const best = choices.find((c) => c.key === key) || choices[0]
    const condition = ui.mode === 'kg' ? 'weight' : 'rep count'
    const detail = (
      s,
      cls,
      label,
      n,
      count,
    ) => `<button class="trSource" data-origin="${esc(s.w.id)}">
   <span class="${cls}">${label} · ${stamp(s.date, true)}</span><strong>${setLabel(s)}</strong>
   <small>${esc(s.w.title)} · Exercise ${s.block}, set ${s.number}</small>
   <small>Best of ${qty(n, 'matching set')} in ${qty(count, 'session')}</small>${ic('next')}</button>`
    pop(
      'Compare sets',
      `<div id="trDetails"><h3>${name}</h3>
    ${
      best
        ? `<label>Matching ${condition}${ui.effort ? ' and reserve' : ''}${ui.position ? ' · Same set number' : ''}<select id="trValue">${choices.map((c) => `<option ${c === best ? 'selected' : ''} value="${c.key}">${choiceLabel(c, ui.mode)}</option>`).join('')}</select></label>
    <div class="trResult">${result(best, best.best[0])} ${ic('next')} ${result(best, best.best[1])}<b>${textDelta(best)}</b></div>
    ${best.best.map((s, i) => detail(s, i ? 'trCurrent' : 'trPrevious', i ? 'Current' : 'Earlier', best.rows[i].length, best.counts[i])).join('')}
    ${typicalView(best, esc, ic)}
    <small>${ui.effort ? 'Both sets have the same recorded reps in reserve.' : 'Effort can differ. RIR means reps in reserve.'} ${ui.mode === 'kg' && best.value === 0 ? 'Bodyweight sets can differ in actual body mass.' : ''} ${ui.position ? 'Both sets are number ' + best.position + ' for this lift.' : best.best[0].position !== best.best[1].position ? 'These sets came at different points in the exercise. Try Same set number.' : ''}</small>
    ${button('trGoal', (goals.some((g) => g.move === id) ? 'View goal' : 'Set a goal') + ' ' + ic('next'), 'primary wide')}`
        : `<p>${sides[0].length && sides[1].length ? 'No shared ' + condition + (ui.effort ? ' with the same recorded reserve' : '') + (ui.position ? ' at the same set number' : '') + (ui.mode === 'reps' ? ' on loaded sets' : '') + '.' : 'This exercise appears in one period only.'} Review each session below.</p>`
    }
    <details ${best ? '' : 'open'}><summary>All sets · ${sides[0].length + sides[1].length}</summary>
    ${sides.map((side, i) => `<b class="${i ? 'trCurrent' : 'trPrevious'}">${i ? 'Current' : 'Earlier'}</b>${side.length ? [...workoutGroups(side)].map(([w, logs]) => `<button data-origin="${esc(w.id)}"><span>${stamp(logs[0].date, true)} · ${esc(w.title)}<small>${logs.map(setLabel).join(' · ')}</small></span>${ic('next')}</button>`).join('') : '<small>No sets</small>'}`).join('')}</details></div>`,
    )
    if (best) {
      $('trValue').onchange = (e) => {
        selectLift(id, e.target.value)
        $('trValue').focus()
      }
      $('trGoal').onclick = () => {
        const { kg, reps } = best.best[1]
        goal(id, { kg, reps, sets: 1, review: true })
      }
    }
    listSources({ move: id, key: best?.key })
  }

  function compareLifts() {
    selected = report.lifts
      .map((l) => ({ ...l, choices: matchLift(l, ui.mode, ui.effort, ui.position) }))
      .sort(
        (a, b) =>
          Number(!!b.choices.length) - Number(!!a.choices.length) ||
          b.sides[1].length - a.sides[1].length ||
          ex[a.id][0].localeCompare(ex[b.id][0]),
      )
    const n = selected.filter((l) => l.choices.length).length
    $('trMatchCount').textContent = n + ' of ' + qty(selected.length, 'exercise') + ' matched'
    function display() {
      const filter = $('trSearch').value.trim().toLowerCase()
      const shown = selected.filter((l) => ex[l.id][0].toLowerCase().includes(filter))
      $('trResults').innerHTML =
        shown
          .map(({ id, choices, sides }) => {
            const c = choices[0]
            const label = c
              ? choiceLabel(c, ui.mode)
              : !sides[0].length
                ? 'Current period only'
                : !sides[1].length
                  ? 'Earlier period only'
                  : 'No matching sets'
            return `<button class="trLine" data-lift="${esc(id)}"><span>${esc(ex[id][0])}<small>${label}</small></span>
    <span>${c ? `<b ${c.delta > 0 ? 'class="trUp"' : ''}>${textDelta(c)}</b><small>${fmt(c.best[0][c.metric])} → ${result(c, c.best[1])}</small>` : `<small>${sides[0].length} → ${sides[1].length} sets</small>`}</span>${ic('next')}</button>`
          })
          .join('') ||
        (filter
          ? '<p>No exercises found.</p>'
          : '<p>No working sets in these periods. Choose another date range.</p>')
      for (const btn of node.querySelectorAll('[data-lift]'))
        btn.onclick = () => selectLift(btn.dataset.lift)
    }
    $('trSearch').oninput = display
    display()
  }
  function change(period) {
    ui.period = period
    report = ui.showTimed ? { period } : trainingReview(history, period)
    const { current: c, previous: p } = report
    const switcher =
      history.length && kinds.length
        ? `<div class="trModes" role="group" aria-label="Review training"><button data-review="strength" aria-pressed="${!ui.showTimed}">Strength</button><button data-review="timed" aria-pressed="${!!ui.showTimed}">Time & distance</button></div>`
        : '<h2>' + (ui.showTimed ? 'Time & distance' : 'Training review') + '</h2>'
    node.innerHTML = `<div class="trHead">${switcher}
    <div class="trModes">${[
      ['week', 'This week'],
      ['28', '4 weeks'],
      ['84', '12 weeks'],
      ['custom', 'Dates'],
    ]
      .map(
        ([k, label]) =>
          `<button data-range="${k}" aria-pressed="${period.mode === k}">${label}</button>`,
      )
      .join('')}</div>
    </div>
    `
    if (ui.showTimed) {
      const latest = timedSessions
        .filter((r) => r.activity.kind === ui.sport)
        .map((r) => r.activity.day)
        .sort()
        .at(-1)
      const expanded = new Map()
      node.innerHTML += `<div class="mxTools"><label>Activity<select id="trSport">${kinds.map((k) => `<option value="${k}" ${k === ui.sport ? 'selected' : ''}>${sports[k]}</option>`).join('')}</select></label>
      ${latest && (latest < period.start || latest > period.end) ? (latest >= '1990-02-25' ? button('mxLast', 'Jump to latest', 'link') : `<button class="link" data-do="calendar:${latest}">Open last session</button>`) : ''}</div>
      <div class="trGrid mxCompare" aria-live="polite"></div>`
      const area = node.querySelector('.mxCompare')
      const renderSport = () => {
        area.innerHTML = compareSport(timedSessions, ui.sport, period, esc, ic, expanded)
      }
      renderSport()
      area.onclick = (e) => {
        const more = e.target.closest('[data-older]')
        if (!more) return
        const start = Array.from(area.querySelectorAll('.mxLog, [data-older]')).indexOf(more)
        expanded.set(more.dataset.older, (expanded.get(more.dataset.older) ?? 24) + 24)
        renderSport()
        area.querySelectorAll('.mxLog, [data-older]')[start]?.focus()
      }
      $('trSport').onchange = (e) => {
        ui.sport = e.target.value
        change(period)
        $('trSport').focus({ preventScroll: true })
      }
      if ($('mxLast'))
        $('mxLast').onclick = () =>
          change(
            preset('custom', {
              start: plus(latest, -27),
              end: latest,
              priorEnd: plus(latest, -28),
            }),
          )
    } else
      node.innerHTML += `<div class="trGrid"><section class="trActivity"><div id="trPlot" aria-live="polite"></div>
    <div class="trStats">${Object.entries(metrics)
      .map(
        ([m, label]) =>
          `<button data-stat="${m}"><small>${label}</small><b>${value(c, m)}</b><span>${p.workouts ? 'Prior ' + value(p, m) : 'None'}</span></button>`,
      )
      .join('')}</div>
    <small class="trNote">${period.mode === 'week' ? `${c.days} / ${weekTarget} days · Same weekdays last week. ` : ''}External load only. Warm-ups excluded. ${c.timed < c.workouts || p.timed < p.workouts ? 'Time omits sessions without a duration.' : ''}</small>
    ${!c.workouts && lastDay && lastDay !== period.end ? button('trLast', 'Show 4 weeks to last workout', 'link') : ''}
    ${beforeLast && (period.days !== 1 || period.end !== lastDay || period.priorEnd !== beforeLast) ? button('trTwo', 'Compare last two training days ' + ic('next'), 'link') : ''}
    </section>
    <section class="trLifts"><div><h3>Compare lifts</h3><small id="trMatchCount"></small></div>
    <div class="trFilters"><select id="trMode" aria-label="Match sets by">
    <option value="kg">Same weight</option><option value="reps">Same reps · weighted</option></select><div class="trConditions">
    <label><input id="trEffort" type="checkbox" ${ui.effort ? 'checked' : ''}> Same RIR</label>
 <label><input id="trPosition" type="checkbox" ${ui.position ? 'checked' : ''}> Same set number</label></div></div>
    <small>${pair('Earlier', 'Current')} · Best set in each period.</small>
    <input id="trSearch" type="search" aria-label="Filter exercises in review" placeholder="Find an exercise" ${report.lifts.length < 5 ? 'hidden' : ''}>
    <div id="trResults"></div>
    <details class="trInfo"><summary>How sets are matched</summary>
    <p>Same weight compares your highest reps at an exact load. Bodyweight counts separately. Same reps compares your heaviest added weight at an exact rep count. Same RIR requires equal recorded reps in reserve, including zero. Same set number compares first sets with first sets, second sets with second sets, and so on. The count continues across repeated blocks of that exercise in one workout.</p>
    <p>We start with the match seen in the most sessions on both sides. Ties use total sessions, recency, then the larger weight or rep count. Open a lift to choose another match or inspect every set.</p>
    </details></section></div>`
    for (const b of node.querySelectorAll('[data-review]'))
      b.onclick = () => {
        ui.showTimed = b.dataset.review === 'timed'
        change(period)
        node.querySelector('[data-review][aria-pressed=true]').focus({ preventScroll: true })
      }
    for (const b of node.querySelectorAll('[data-range]'))
      b.onclick = () => {
        const mode = b.dataset.range
        if (mode === 'custom') return dates()
        change(preset(mode))
        node.querySelector('[data-range="' + mode + '"]').focus({ preventScroll: true })
      }
    if (ui.showTimed) return
    for (const b of node.querySelectorAll('[data-stat]'))
      b.onclick = () => {
        ui.metric = b.dataset.stat
        graph()
      }
    if ($('trTwo'))
      $('trTwo').onclick = () =>
        change(preset('custom', { start: lastDay, end: lastDay, priorEnd: beforeLast }))
    if ($('trLast'))
      $('trLast').onclick = () => {
        const end = lastDay,
          start = plus(end, -27)
        change(preset('custom', { start, end, priorEnd: plus(start, -1) }))
      }
    $('trMode').value = ui.mode
    $('trMode').onchange = (e) => {
      ui.mode = e.target.value
      compareLifts()
    }
    $('trPosition').onchange = (e) => {
      ui.position = e.target.checked
      compareLifts()
    }
    $('trEffort').onchange = (e) => {
      ui.effort = e.target.checked
      compareLifts()
    }
    graph()
    compareLifts()
  }
  change(ui.period)
  if (ui.restore && !ui.showTimed) {
    const { move, key, scroll, filter, bin, expanded, dialogScroll, listScroll } = ui.restore
    delete ui.restore
    $('trSearch').value = filter
    $('trSearch').oninput()
    $('trResults').scrollTop = listScroll
    scrollTo(0, scroll)
    if (move) selectLift(move, key)
    else if (bin === 'all') inspect([report.previous, report.current])
    else if (report.bars[bin]) inspect(report.bars[bin])
    document.querySelectorAll('#trDetails details').forEach((d, i) => {
      d.open = !!expanded[i]
    })
    $('modal').scrollTop = dialogScroll
  }
}
