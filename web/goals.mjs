import { iso, local, plus } from './program.mjs'

// Goal evidence is recomputed from completed sessions, including historical imports.
// Never add sets from different workouts. Count bodyweight separately from external weight.
export function scoreLift(g, w) {
  const logs = w.exercises.filter((x) => x.id === g.move).flatMap((e) => e.logs)
  const usable = logs.filter((s) => (g.kg === 0 ? s.kg === 0 : s.kg >= g.kg))
  const best = usable
    .slice()
    .sort((a, b) => b.reps - a.reps || b.kg - a.kg)
    .slice(0, g.sets)
  const matched = best.filter((s) => s.reps >= g.reps).length
  const reps = best.reduce((n, s) => n + Math.min(g.reps, s.reps), 0)
  return { logs, best, matched, reps, met: matched === g.sets }
}
function compare(a, b) {
  return b.matched - a.matched || b.reps - a.reps || b.w.updated - a.w.updated
}
const current = (g, d) => g.since <= d && (!g.until || d <= g.until)
export function historyFor(g, workouts, today = iso(Date.now())) {
  const events = [],
    baseline = []
  for (const w of workouts) {
    if (!w.finished || w.template) continue
    const date = iso(w.updated * 1000)
    if (date > today || (g.until && date > g.until)) continue
    const score = scoreLift(g, w)
    if (score.logs.length) (date < g.since ? baseline : events).push({ ...score, w, date })
  }
  events.sort((a, b) => b.w.updated - a.w.updated)
  const best = events.slice().sort(compare)[0]
  const first = events.filter((e) => e.met).at(-1)
  const status = first
    ? 'Achieved'
    : today < g.since
      ? 'Scheduled'
      : g.until && g.until < today
        ? 'Ended'
        : 'In progress'
  return { events, best, first, status, baseline: baseline.sort(compare)[0] }
}
export function weekly(events, anchor, count) {
  const end = plus(anchor, 6 - ((local(anchor).getDay() + 6) % 7))
  const groups = new Map()
  for (const event of events) {
    const key = plus(event.date, -((local(event.date).getDay() + 6) % 7))
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(event)
  }
  return Array.from({ length: count }, (_, i) => {
    const date = plus(end, -6 - 7 * (count - 1 - i))
    const rows = groups.get(date) || []
    return { date, rows, best: rows.slice().sort(compare)[0] }
  })
}
export function goalPlan(g, name) {
  return {
    id: 'custom',
    title: name.slice(0, 60),
    rest: 90,
    lines: [
      [
        g.move,
        g.sets,
        g.reps,
        { steps: Array.from({ length: g.sets }, () => ({ reps: g.reps, kg: g.kg })) },
      ],
    ],
  }
}
const date = (d) =>
  local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const short = (d) => local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const units = (g) => (g.kg ? g.kg + ' kg or more' : 'Bodyweight only')
const rule = (g) =>
  g.sets +
  (g.sets === 1 ? ' set' : ' sets') +
  ' × ' +
  g.reps +
  (g.reps === 1 ? ' rep' : ' reps') +
  ' · ' +
  units(g)
const setWord = (g) => (g.sets === 1 ? ' set' : ' sets')
const counts = (g, s) => (s?.matched ?? 0) + ' / ' + g.sets
function bars(g, score) {
  return (
    '<div class="milestoneBars" aria-hidden="true">' +
    Array.from({ length: g.sets }, (_, i) => {
      const reps = score?.best[i]?.reps || 0
      return (
        '<i><span class="' +
        (reps >= g.reps ? 'hit' : '') +
        '" style="width:' +
        Math.min(100, (100 * reps) / g.reps) +
        '%"></span></i>'
      )
    }).join('') +
    '</div>'
  )
}
// Keep a missing set distinct from a rep shortfall or a load mismatch.
export function gap(g, e) {
  if (!e?.logs.length || e.met) return ''
  if (!e.best.length) {
    if (!g.kg) return 'No bodyweight-only sets.'
    const max = Math.max(...e.logs.map((s) => s.kg))
    return 'Heaviest set · ' + max + ' kg, ' + Number((g.kg - max).toFixed(2)) + ' kg below target.'
  }
  const missing = g.sets - e.best.length
  const short = e.best.length * g.reps - e.reps
  return [
    missing ? missing + (missing === 1 ? ' set' : ' sets') + ' missing at the target load' : '',
    short ? short + (short === 1 ? ' rep' : ' reps') + ' short at the target load or above' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
const numbers = (logs) => {
  const common = logs.every((s) => s.kg === logs[0].kg)
  if (common)
    return (
      (logs[0].kg ? logs[0].kg + ' kg · ' : 'Bodyweight · ') +
      logs.map((s) => s.reps).join(' / ') +
      (logs.length === 1 && logs[0].reps === 1 ? ' rep' : ' reps')
    )
  return logs
    .map((s) => (s.kg ? s.kg + ' kg × ' : '') + s.reps + (s.reps === 1 ? ' rep' : ' reps'))
    .join(' · ')
}
const anchorDate = (g, today = iso(Date.now())) =>
  g.since > today ? g.since : g.until && g.until < today ? g.until : today
function mini(g, h) {
  if (!h.events.length) return ''
  const list = weekly(h.events, anchorDate(g), 8)
  return (
    '<span class="goalMini" aria-hidden="true"><small>Weekly best · 8 weeks</small><span class="miniChart">' +
    list
      .map(({ best }) => {
        const hit = best ? (100 * best.matched) / g.sets : 0
        const fill = best ? (100 * best.reps) / (g.sets * g.reps) : 0
        return (
          '<i style="background:linear-gradient(to top,var(--lime) ' +
          hit +
          '%,#a79afa ' +
          hit +
          '% ' +
          fill +
          '%,#333639 ' +
          fill +
          '%);opacity:' +
          (best ? 1 : 0.4) +
          '"></i>'
        )
      })
      .join('') +
    '</span><span class="between"><small>' +
    short(list[0].date) +
    '</small><small>' +
    short(list.at(-1).date) +
    '</small></span></span>'
  )
}
export function liftGoals({
  ex,
  b,
  ic,
  esc,
  pop,
  state,
  api,
  close,
  notice,
  editPlan,
  progress,
  weighted,
}) {
  const $ = (id) => document.getElementById(id)
  const goals = () => state().goals
  const find = (id) => goals().find((g) => g.move === id)
  const history = (g) => historyFor(g, state().workouts)
  const name = (g) => esc(ex[g.move][0])
  const title = (g) => '<h3>' + name(g) + '</h3><span>' + rule(g) + '</span>'
  function card(g) {
    const h = history(g)
    const message = h.first
      ? 'First achieved · ' + date(h.first.date)
      : h.best
        ? 'Best session · ' + date(h.best.date)
        : 'No finished session in this period'
    return b(
      'goalDetail:' + g.move,
      '<span class="targetTop"><span class="targetState ' +
        (h.first ? 'achieved' : '') +
        '">' +
        h.status +
        '</span>' +
        ic('next') +
        '</span><strong>' +
        name(g) +
        '</strong><span>' +
        rule(g) +
        '</span>' +
        '<span class="targetCount"><b>' +
        counts(g, h.best) +
        '</b>' +
        setWord(g) +
        ' matched</span>' +
        bars(g, h.best) +
        '<small>' +
        message +
        '</small>' +
        (h.best && !h.first ? '<small>' + gap(g, h.best) + '</small>' : '') +
        (goals().length === 1 ? mini(g, h) : ''),
      'targetCard',
    )
  }
  function render() {
    const list = goals()
    return (
      '<section id="liftGoals" aria-labelledby="goalHeading"><div class="between"><h2 id="goalHeading">Strength goals</h2>' +
      (list.length < Object.keys(ex).length
        ? b('newGoal', ic('plus') + ' Set goal', 'ghost')
        : '') +
      '</div>' +
      (list.length
        ? '<div class="targetCards">' + list.map(card).join('') + '</div>'
        : '<p>Choose a lift, weight and rep target. Track how many sets you can match in one workout.</p>') +
      '</section>'
    )
  }
  const home = () => {
    const active = goals().filter((g) => current(g, iso(Date.now())))
    if (!active.length) return ''
    const g = active.find((g) => !history(g).first) || active[0]
    const h = history(g)
    return b(
      'goalDetail:' + g.move,
      '<span><small>Strength goal · ' +
        h.status +
        '</small><strong>' +
        name(g) +
        '</strong><span>' +
        rule(g) +
        '</span></span><span><b>' +
        counts(g, h.best) +
        setWord(g) +
        '</b>' +
        bars(g, h.best) +
        '</span>' +
        ic('next'),
      'homeTarget',
    )
  }
  function live(w, id) {
    const g = find(id)
    if (!g || !current(g, iso(Date.now()))) return ''
    const score = scoreLift(g, w)
    return (
      'Goal · ' + counts(g, score) + setWord(g) + ' matched · ' + g.reps + '+ reps · ' + units(g)
    )
  }
  function recap(w) {
    const day = iso(w.updated * 1000)
    return goals()
      .filter((g) => current(g, day))
      .map((g) => {
        const score = scoreLift(g, w)
        if (!score.logs.length) return ''
        return b(
          'goalDetail:' + g.move,
          '<span><small>' +
            (score.met ? 'Goal achieved' : 'Goal progress') +
            '</small><strong>' +
            name(g) +
            '</strong></span><span>' +
            counts(g, score) +
            setWord(g) +
            bars(g, score) +
            '</span>' +
            ic('next'),
          'homeTarget',
        )
      })
      .join('')
  }
  function editor(move, existing = false, seed = null) {
    const g = existing ? find(move) : null
    const options = Object.keys(ex)
      .filter((k) => (g ? k === move : !find(k)))
      .sort((a, b) => ex[a][0].localeCompare(ex[b][0]))
    if (!options.length) throw Error('Edit an existing exercise goal.')
    const selected = options.includes(move)
      ? move
      : options.includes('squat')
        ? 'squat'
        : options[0]
    pop(
      g ? 'Edit goal' : 'Set a strength goal',
      '<div id="goalEdit"><label>Exercise<select id="goalMove" ' +
        (g ? 'disabled' : '') +
        '>' +
        options
          .map(
            (k) =>
              '<option value="' +
              k +
              '" ' +
              (k === selected ? 'selected' : '') +
              '>' +
              esc(ex[k][0]) +
              '</option>',
          )
          .join('') +
        '</select></label>' +
        '<div class="goalForm"><label>Sets<input id="goalSets" type="number" required min="1" max="15" inputmode="numeric" value="' +
        (g?.sets ?? seed?.sets ?? 1) +
        '"></label><label>Reps per set<input id="goalReps" type="number" required min="1" max="500" inputmode="numeric" value="' +
        (g?.reps ?? seed?.reps ?? '') +
        '"></label><label>Total kg<input id="goalKg" required type="number" step=".01" max="1500" inputmode="decimal"></label></div>' +
        '<small id="loadRule"></small><div class="fields"><label>Start date<input required type="date" id="goalStart" min="1970-01-01" max="2099-12-31" value="' +
        (g?.since ?? iso(Date.now())) +
        '"></label><label>End · optional<input type="date" id="goalEnd" max="2099-12-31" value="' +
        (g?.until ?? '') +
        '"></label></div>' +
        '<small>All sets must reach at least the selected reps in one completed workout. Both dates count, including earlier sessions today.</small><div id="goalPreview" role="status"></div>' +
        b('saveGoal', 'Save goal', 'primary wide') +
        '</div>',
    )
    const root = $('goalEdit')
    if (seed) {
      const help = document.createElement('p')
      help.textContent = seed.review
        ? 'Starting from your selected set. Goals use reps and load, regardless of reserve.'
        : 'Starting from your record. Adjust the sets, reps or load before saving.'
      root.prepend(help)
      $('goalMove').disabled = true
    }
    const syncLoad = () => {
      const id = $('goalMove').value
      $('goalKg').min = weighted(id) ? '0.01' : '0'
      $('goalKg').value = g?.kg ?? (id === move ? seed?.kg : undefined) ?? (weighted(id) ? '' : 0)
      $('loadRule').textContent = weighted(id)
        ? 'Total external weight, including both dumbbells if used. Heavier sets qualify.'
        : 'Use zero for bodyweight only. A positive target accepts that much external weight or more.'
    }
    function preview() {
      $('goalEnd').min = $('goalStart').value
      const el = $('goalPreview')
      if (root.querySelector(':invalid')) {
        el.textContent = ''
        return
      }
      const target = fields()
      const h = history(target)
      el.innerHTML =
        '<b>' +
        rule(target) +
        '</b>' +
        bars(target, h.best) +
        '<small>' +
        (h.best
          ? 'Best in this period · ' +
            counts(target, h.best) +
            setWord(target) +
            ' on ' +
            date(h.best.date)
          : 'No sessions in this period') +
        '</small>' +
        (h.baseline
          ? '<small>Before start · ' +
            counts(target, h.baseline) +
            setWord(target) +
            ' on ' +
            date(h.baseline.date) +
            '</small>'
          : '')
    }
    $('goalMove').oninput = syncLoad
    root.oninput = preview
    syncLoad()
    preview()
  }
  function fields() {
    return {
      move: $('goalMove').value,
      kg: +$('goalKg').value,
      sets: +$('goalSets').value,
      reps: +$('goalReps').value,
      since: $('goalStart').value,
      until: $('goalEnd').value || null,
    }
  }
  async function change(id, goal) {
    const origin = $('goalEdit') || $('removeLift')
    const result = await api(
      'training/goals',
      { move: id, goal, revision: find(id)?.revision ?? null },
      'PUT',
    )
    state().goals = result
    if (origin?.isConnected) {
      close()
      progress()
      $('liftGoals').scrollIntoView({ block: 'start' })
    }
    notice(goal ? 'Goal saved' : 'Goal removed. Workout history kept.')
  }
  function detail(id) {
    const g = find(id),
      h = history(g)
    const range = date(g.since) + (g.until ? ' – ' + date(g.until) : ' onwards')
    const anchor = anchorDate(g)
    let weeks = 8
    pop(
      'Strength goal',
      '<div id="goalDetails"><div class="targetState ' +
        (h.first ? 'achieved' : '') +
        '">' +
        h.status +
        '</div>' +
        title(g) +
        '<small>' +
        range +
        '</small><div class="targetCount"><b>' +
        counts(g, h.best) +
        '</b> best in one workout</div>' +
        bars(g, h.best) +
        (h.best
          ? '<button type="button" class="bestLift" data-do="summary:' +
            h.best.w.id +
            '"><span><b>Best · ' +
            date(h.best.date) +
            '</b><small>' +
            numbers(h.best.logs) +
            '</small>' +
            (h.best.met ? '' : '<small>' + gap(g, h.best) + '</small>') +
            '</span>' +
            ic('next') +
            '</button>'
          : '') +
        (h.first ? '<p>First achieved on ' + date(h.first.date) + '</p>' : '') +
        (h.baseline
          ? '<small>Best before start · ' +
            counts(g, h.baseline) +
            setWord(g) +
            ' on ' +
            date(h.baseline.date) +
            '</small>'
          : '') +
        '<div class="actions">' +
        b('planGoal:' + id, 'Review workout', 'primary') +
        b('editGoal:' + id, 'Edit goal', 'ghost') +
        '</div>' +
        (h.events.length
          ? '<div class="goalScale"><h3>Weekly best</h3><select aria-label="Weeks shown" id="goalRange"><option value="8">8 weeks</option><option value="16">16 weeks</option></select></div><div id="goalChart"></div><div id="goalRead" aria-live="polite"></div><small>Each column shows one workout. Green sets met the target. Purple shows partial reps at the required load.</small><h3 class="goalEvidence">Session history</h3><div id="goalEvents"></div>'
          : '<p>Finish a workout with this exercise to see how it compares.</p>') +
        b('removeGoal:' + id, 'Remove goal', 'link') +
        '</div>',
    )
    if (!h.events.length) return
    function proof(e) {
      return b(
        'summary:' + e.w.id,
        '<span><b>' +
          date(e.date) +
          ' · ' +
          counts(g, e) +
          setWord(g) +
          '</b><small>' +
          esc(e.w.title) +
          '</small><small>' +
          numbers(e.logs) +
          (e.met ? '' : '</small><small>' + gap(g, e)) +
          '</small></span>' +
          ic('next'),
        'goalProof',
      )
    }
    function draw() {
      const list = weekly(h.events, anchor, weeks)
      const chart = $('goalChart')
      const last = list.findLastIndex((w) => w.best)
      chart.innerHTML =
        '<div class="goalColumns">' +
        list
          .map((w, i) => {
            const label =
              'Week of ' +
              date(w.date) +
              ' · ' +
              (w.best ? counts(g, w.best) + setWord(g) : 'No session')
            const height = w.best ? (100 * w.best.matched) / g.sets : 0
            const partial = w.best ? (100 * w.best.reps) / (g.sets * g.reps) - height : 0
            return (
              '<button type="button" aria-label="' +
              label +
              '" aria-pressed="' +
              (i === last) +
              '" ' +
              (w.best ? '' : 'disabled') +
              '><span style="height:' +
              Math.max(0, partial) +
              '%"></span><span style="height:' +
              height +
              '%" class="hit"></span></button>'
            )
          })
          .join('') +
        '</div><div class="between"><small>' +
        short(list[0].date) +
        '</small><small>Week of ' +
        short(list.at(-1).date) +
        '</small></div>'
      const buttons = [...chart.querySelectorAll('button')]
      const explain = (i) => {
        $('goalRead').innerHTML =
          i < 0 ? 'No matching exercise in these weeks.' : proof(list[i].best)
        buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)))
      }
      buttons.forEach((b, i) => (b.onclick = () => explain(i)))
      explain(last)
    }
    $('goalRange').onchange = (e) => {
      weeks = +e.target.value
      draw()
    }
    draw()
    let offset = 0
    function show() {
      const area = $('goalEvents')
      area.querySelector('.link')?.remove()
      area.insertAdjacentHTML(
        'beforeend',
        h.events
          .slice(offset, offset + 6)
          .map(proof)
          .join(''),
      )
      offset += 6
      if (offset < h.events.length) {
        const more = document.createElement('button')
        more.className = 'link'
        more.textContent = 'Earlier sessions'
        more.onclick = show
        area.append(more)
      }
    }
    show()
  }
  const actions = {
    newGoal: () => editor($('trend')?.value),
    liftGoal: (id) => (find(id) ? detail(id) : editor(id)),
    editGoal: (id) => editor(id, true),
    goalDetail: detail,
    planGoal: (id) => editPlan(goalPlan(find(id), ex[id][0])),
    saveGoal: async () => {
      const invalid = $('goalEdit').querySelector(':invalid')
      if (invalid) {
        invalid.reportValidity()
        return
      }
      const g = fields()
      await change(g.move, g)
    },
    removeGoal: (id) =>
      pop(
        'Remove goal?',
        '<p id="removeLift">Remove the ' +
          name(find(id)) +
          ' target? Your sessions and personal records stay in your log.</p><div class="actions">' +
          b('goalDetail:' + id, 'Keep goal', 'ghost') +
          b('confirmRemoveGoal:' + id, 'Remove goal', 'primary') +
          '</div>',
      ),
    confirmRemoveGoal: (id) => change(id, null),
  }
  return {
    render,
    home,
    live,
    recap,
    actions,
    fromRecord: (id, seed) => (find(id) ? detail(id) : editor(id, false, seed)),
  }
}
