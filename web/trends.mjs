import { iso, plus, local } from './program.mjs'

const monday = (d) => plus(d, -((local(d).getDay() + 6) % 7))
const short = (d) => local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const stamp = (d) =>
  local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const metricNames = { sets: 'Sets', reps: 'Reps', load: 'Load × reps', days: 'Training days' }
const qty = (n, k) => n + ' ' + k + (n === 1 ? '' : 's')
const format = (n, m) =>
  n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + (m === 'load' ? ' kg' : '')
function sum(item, set) {
  item.sets++
  item.reps += set.reps
  // Sum before rounding so fractional plate loads contribute to the combined total.
  item.load += set.kg * set.reps
}
const blank = () => ({ sets: 0, reps: 0, load: 0 })

// No estimated duration or body mass is added to the history.
export function series(
  workouts,
  ex,
  { group = '', move = '', count = 8, end = iso(Date.now()), today = iso(Date.now()) } = {},
) {
  const last = monday(end)
  const weeks = Array.from({ length: count }, (_, i) => {
    const start = plus(last, (i - count + 1) * 7)
    return {
      ...blank(),
      start,
      days: 0,
      rows: [],
      lifts: new Map(),
      dates: new Set(),
      through: plus(start, 6),
    }
  })
  const bins = new Map(weeks.map((w) => [w.start, w]))
  for (const w of workouts) {
    if (!w.finished || w.template) continue
    const d = iso(w.updated * 1000)
    if (d < weeks[0].start || d > today || d > weeks.at(-1).through) continue
    const week = bins.get(monday(d))
    const result = { ...blank(), id: w.id, date: d, title: w.title, exercises: [] }
    for (const e of w.exercises) {
      if (!e.logs.length || (group && ex[e.id][1] !== group) || (move && e.id !== move)) continue
      if (!week.lifts.has(e.id)) week.lifts.set(e.id, { ...blank(), id: e.id })
      const lift = week.lifts.get(e.id)
      result.exercises.push(e.id)
      for (const s of e.logs) {
        sum(result, s)
        sum(lift, s)
        sum(week, s)
      }
    }
    if (result.sets) {
      week.dates.add(d)
      week.rows.push(result)
    }
  }
  for (const week of weeks) {
    week.days = week.dates.size
    for (const x of [week, ...week.rows, ...week.lifts.values()]) x.load = +x.load.toFixed(2)
    week.rows.sort((a, b) => b.date.localeCompare(a.date))
  }
  return weeks
}

export function openTrends({ ex, b, ic, pop, esc, workouts, group = '' }) {
  const $ = (id) => document.getElementById(id)
  const today = iso(Date.now()),
    now = monday(today)
  const groups = [...new Set(Object.values(ex).map((m) => m[1]))].sort()
  const earliest = workouts.reduce(
    (d, w) => (w.finished && !w.template && w.updated ? [d, iso(w.updated * 1000)].sort()[0] : d),
    today,
  )
  let metric = 'sets',
    move = '',
    anchor = now,
    selected = now,
    count = 8,
    all
  pop(
    'Training trends',
    `<div id="trainingTrends">
 <div class="fields"><label>Muscle group<select id="trendGroup"><option value="">All groups</option>${groups.map((g) => '<option>' + esc(g) + '</option>').join('')}</select></label><label>Exercise<select id="trendMove"></select></label></div>
 <div class="trendMetric">${Object.entries(metricNames)
   .map(([k, label]) => '<button data-key="' + k + '">' + label + '</button>')
   .join('')}</div>
 <div class="trendDates"><button class="ghost" id="trendBack" aria-label="Earlier weeks">${ic('back')}</button><select id="trendRange" aria-label="Weeks displayed"><option value="8">8 weeks</option><option value="16">16 weeks</option><option value="52">52 weeks</option></select><button class="ghost" aria-label="Later weeks" id="trendNext">${ic('next')}</button><button class="link" id="trendToday">This week</button></div>
 <div id="trendAxis"></div><div id="trendPlot" role="group" aria-label="Weeks starting Monday"></div>
 <div id="trendWeek" aria-live="polite"></div>
 <small>Each exercise counts once under its catalog group. Load × reps uses external kg only. Days count distinct local dates.</small>
 <div id="byExercise"></div><div id="trendSessions"></div></div>`,
  )
  const plot = $('trendPlot')
  const value = (x) => format(x[metric], metric)
  function moves() {
    const ids = [
      ...new Set(
        workouts.flatMap((w) =>
          w.finished && !w.template
            ? w.exercises
                .filter((e) => e.logs.length && (!group || ex[e.id][1] === group))
                .map((e) => e.id)
            : [],
        ),
      ),
    ].sort((a, b) => ex[a][0].localeCompare(ex[b][0]))
    $('trendMove').innerHTML =
      '<option value="">All exercises</option>' +
      ids.map((k) => '<option value="' + k + '">' + esc(ex[k][0]) + '</option>').join('')
    if (!ids.includes(move)) move = ''
    $('trendMove').value = move
  }
  function inspect() {
    $('trendToday').disabled = anchor === now && selected === now
    const i = all.findIndex((q) => q.start === selected)
    const w = all[i],
      prior = all[i - 1]
    for (const btn of plot.querySelectorAll('button'))
      btn.setAttribute('aria-pressed', String(btn.dataset.week === selected))
    // Compare equivalent elapsed weekdays for a week in progress.
    const partial = selected === now && today < w.through
    const cutoff = partial ? plus(today, -7) : prior.through
    const rows = prior.rows.filter((row) => row.date <= cutoff)
    const prev =
      metric === 'days'
        ? new Set(rows.map((row) => row.date)).size
        : rows.reduce((n, r) => n + r[metric], 0)
    const delta = +(w[metric] - prev).toFixed(2)
    const previous =
      rows.length && w.rows.length
        ? (delta > 0 ? '+' : '') +
          format(delta, metric) +
          (partial ? ' vs same days last week' : ' vs prior week')
        : ''
    const dates = short(selected) + ' – ' + stamp(partial ? today : w.through)
    $('trendWeek').innerHTML =
      '<small>' +
      dates +
      (partial ? ' · so far' : '') +
      '</small><div><strong>' +
      value(w) +
      '</strong> ' +
      (metric === 'load'
        ? 'load × reps'
        : metric === 'days'
          ? w.days === 1
            ? 'training day'
            : 'training days'
          : metric === 'sets'
            ? w.sets === 1
              ? 'set'
              : 'sets'
            : w.reps === 1
              ? 'rep'
              : 'reps') +
      '</div>' +
      (previous ? '<span>' + previous + '</span>' : '') +
      '<small>' +
      Object.entries({
        days: qty(w.days, 'day'),
        sets: qty(w.sets, 'set'),
        reps: qty(w.reps, 'rep'),
        load: format(w.load, 'load') + ' load × reps',
      })
        .filter(([k]) => k !== metric)
        .map(([, t]) => t)
        .join(' · ') +
      '</small>'
    const entries = [...w.lifts.values()].sort((a, b) => b.sets - a.sets || b.reps - a.reps)
    $('byExercise').innerHTML = entries.length
      ? '<h3>Exercises</h3>' +
        entries
          .map(
            (e) =>
              '<button data-ex="' +
              e.id +
              '"><span>' +
              esc(ex[e.id][0]) +
              (move ? ' · Show all' : '') +
              '<small>' +
              qty(e.sets, 'set') +
              ' · ' +
              qty(e.reps, 'rep') +
              ' · ' +
              format(e.load, 'load') +
              '</small></span>' +
              ic('next') +
              '</button>',
          )
          .join('')
      : '<p>No matching sets logged this week.</p>'
    for (const el of $('byExercise').querySelectorAll('button'))
      el.onclick = () => {
        move = move === el.dataset.ex ? '' : el.dataset.ex
        $('trendMove').value = move
        refresh()
        $('trendGroup').closest('dialog').scrollTop = 0
        $('trendMove').focus({ preventScroll: true })
      }
    $('trendSessions').innerHTML = w.rows.length
      ? '<h3>Sessions</h3>' +
        w.rows
          .map((r) =>
            b(
              'summary:' + r.id,
              '<span>' +
                esc(r.title) +
                '<small>' +
                stamp(r.date) +
                ' · ' +
                qty(r.sets, 'set') +
                ' · ' +
                qty(r.reps, 'rep') +
                '</small></span>' +
                ic('next'),
              'goalProof',
            ),
          )
          .join('')
      : ''
  }
  function refresh() {
    all = series(workouts, ex, { count: count + 1, end: anchor, today, move, group })
    const visible = all.slice(1)
    const max = Math.max(1, ...visible.map((x) => x[metric]))
    $('trendAxis').innerHTML =
      '<span>' +
      stamp(visible[0].start) +
      ' – ' +
      stamp(anchor === now ? today : visible.at(-1).through) +
      '</span><span>Peak · ' +
      format(Math.max(...visible.map((x) => x[metric])), metric) +
      '</span>'
    plot.innerHTML = visible
      .map(
        (x, i) =>
          '<button data-week="' +
          x.start +
          '" aria-label="Week of ' +
          stamp(x.start) +
          ' · ' +
          value(x) +
          ' ' +
          metricNames[metric] +
          '"><i><span style="height:' +
          (x[metric] ? Math.max(2, (100 * x[metric]) / max) : 0) +
          '%"></span></i><small>' +
          (count > 8 && i % 2 === 0 ? '' : short(x.start)) +
          '</small></button>',
      )
      .join('')
    for (const el of plot.querySelectorAll('button'))
      el.onclick = () => {
        selected = el.dataset.week
        inspect()
      }
    $('trendBack').disabled = visible[0].start <= earliest
    $('trendNext').disabled = anchor >= now
    $('trendToday').disabled = anchor === now && selected === now
    for (const el of document.querySelectorAll('.trendMetric button'))
      el.setAttribute('aria-pressed', String(el.dataset.key === metric))
    inspect()
    const el = plot.querySelector('[aria-pressed=true]')
    plot.scrollLeft = el.offsetLeft - plot.clientWidth / 2 + el.offsetWidth / 2
  }
  $('trendGroup').value = group
  $('trendGroup').onchange = (e) => {
    group = e.target.value
    move = ''
    moves()
    refresh()
  }
  $('trendMove').onchange = (e) => {
    move = e.target.value
    refresh()
  }
  $('trendRange').onchange = (e) => {
    count = +e.target.value
    if (selected < plus(anchor, -7 * (count - 1))) selected = anchor
    refresh()
  }
  $('trendBack').onclick = () => {
    anchor = selected = plus(anchor, -7 * count)
    refresh()
  }
  $('trendNext').onclick = () => {
    const next = plus(anchor, 7 * count)
    anchor = selected = next > now ? now : next
    refresh()
  }
  $('trendToday').onclick = () => {
    anchor = selected = now
    refresh()
  }
  for (const el of document.querySelectorAll('.trendMetric button'))
    el.onclick = () => {
      metric = el.dataset.key
      refresh()
    }
  moves()
  refresh()
}
