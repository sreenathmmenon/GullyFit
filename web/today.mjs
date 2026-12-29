import { setType } from './set-types.mjs'
import { iso, personalBests, plus } from './program.mjs'

// Only offer a rotation after two complete cycles on distinct days.
// A spelling change, different lineup, long break or skipped lift breaks the sequence.
export function rotation(recent, now = Date.now()) {
  const signature = (w) => JSON.stringify([w.title, w.exercises.map((e) => e.id)])
  for (const size of [2, 3, 4]) {
    const cycle = recent.slice(0, size * 2)
    if (cycle.length !== size * 2) continue
    if (cycle.some((w) => !w.finished || w.program || w.exercises.some((e) => !e.logs.length)))
      continue
    const dates = cycle.map((w) => iso(w.updated * 1000))
    if (new Set(dates).size !== dates.length || plus(dates[0], 14) < iso(now)) continue
    if (dates.some((d, i) => i && plus(d, 14) < dates[i - 1])) continue
    const first = cycle.slice(0, size)
    if (new Set(first.map((w) => w.title)).size !== size) continue
    if (first.every((w, i) => signature(w) === signature(cycle[i + size]))) return first[size - 1]
  }
  return null
}

// Compare only the same exercise and load, across distinct local dates.
export function comparisons(sessions, history) {
  const groups = new Map()
  const keyFor = (id, s) => JSON.stringify([id, s.kg, setType(s)])
  for (const w of [...sessions].sort((a, b) => a.updated - b.updated))
    for (const e of w.exercises)
      for (const s of e.logs) {
        const key = keyFor(e.id, s)
        if (!groups.has(key)) groups.set(key, { id: e.id, kg: s.kg, reps: [], type: setType(s) })
        groups.get(key).reps.push(s.reps)
      }
  if (!sessions.length) return []
  const cutoff = iso(sessions[0].updated * 1000)
  for (const w of [...history].sort((a, b) => a.updated - b.updated)) {
    if (!w.finished || w.template) continue
    const date = iso(w.updated * 1000)
    if (date >= cutoff) continue
    for (const e of w.exercises)
      for (const s of e.logs) {
        const g = groups.get(keyFor(e.id, s))
        if (!g || g.date > date) continue
        if (g.date !== date) g.previous = []
        g.previous.push(s.reps)
        if (!g.date || date > g.date || s.reps > g.before) {
          Object.assign(g, { date, before: s.reps, session: w.id })
        }
      }
  }
  return [...groups.values()].map((g) => ({ ...g, best: Math.max(...g.reps) }))
}

function setTable(g, fmt) {
  if (!g.previous)
    return (
      '<div class="repDots">' +
      g.reps
        .map(
          (r, i) =>
            '<span aria-label="Set ' +
            (i + 1) +
            ', ' +
            r +
            ' reps" class="' +
            (r === g.best ? 'topReps' : '') +
            '">' +
            r +
            '</span>',
        )
        .join('') +
      '</div>'
    )
  const previous = fmt(new Date(g.date + 'T12:00:00'))
  const total = (sets) => sets.reduce((sum, r) => sum + r, 0)
  const difference = (a, b) =>
    a == null ? '-' : b == null ? 'New' : a === b ? '0' : a > b ? '+' + (a - b) : '-' + (b - a)
  const row = (label, a, b) =>
    '<tr><th scope="row">' +
    label +
    '</th><td>' +
    (b ?? '-') +
    '</td><td>' +
    (a ?? '-') +
    '</td><td class="' +
    (a > b ? 'gain' : '') +
    '">' +
    difference(a, b) +
    '</td></tr>'
  return (
    '<table class="setTable"><thead><tr><th>Set</th><th>' +
    previous +
    '</th><th>This day</th><th>Change</th></tr></thead><tbody>' +
    Array.from({ length: Math.max(g.reps.length, g.previous.length) }, (_, i) =>
      row(i + 1, g.reps[i], g.previous[i]),
    ).join('') +
    '</tbody><tfoot>' +
    row('Reps', total(g.reps), total(g.previous)) +
    '</tfoot></table>'
  )
}

export function inspectDay({ ids, history, ex, fmt, esc, ic, b, pop }) {
  const sessions = ids.map((id) => history.find((w) => w.id === id)).filter(Boolean)
  if (!sessions.length) return
  const groups = comparisons(sessions, history)
  const date = fmt(sessions[0].updated * 1000)
  pop(
    'Sets · ' + date,
    '<p>Compare reps with the last day you logged this lift at the same weight and set type.</p>' +
      groups
        .map((g) => {
          const delta = g.best - g.before
          const change =
            delta === 0
              ? 'Matched'
              : (delta > 0 ? '+' : '') + delta + (Math.abs(delta) === 1 ? ' rep' : ' reps')
          return (
            '<section class="liftCompare"><h3>' +
            esc(ex[g.id][0]) +
            '<small>' +
            (g.kg ? g.kg + ' kg' : 'Bodyweight') +
            (g.type ? ' · ' + g.type : '') +
            '</small></h3>' +
            setTable(g, fmt) +
            (g.date
              ? b(
                  'summary:' + g.session,
                  '<span>Best ' +
                    g.best +
                    ' vs ' +
                    g.before +
                    ' on ' +
                    fmt(new Date(g.date + 'T12:00:00')) +
                    '</span><b>' +
                    change +
                    '</b>' +
                    ic('next'),
                  'priorLift',
                )
              : '<small>First log at this load</small>') +
            '</section>'
          )
        })
        .join(''),
  )
}

export function overview(history, now = Date.now()) {
  const today = iso(now)
  const recent = history
    .filter((w) => w.finished && iso(w.updated * 1000) <= today)
    .sort((a, b) => b.updated - a.updated)
  const group = recent.filter((w) => iso(w.updated * 1000) === today)
  const sessions = group.length ? group : recent.slice(0, 1)
  let reps = 0,
    sets = 0,
    grams = 0
  const moves = new Map()
  for (const w of sessions) {
    for (const e of w.exercises) {
      if (!e.logs.length) continue
      const move = moves.get(e.id) || { id: e.id, sets: 0, reps: 0 }
      for (const s of e.logs) {
        move.sets++
        move.reps += s.reps
        sets++
        reps += s.reps
        grams += s.reps * Math.round(s.kg * 1000)
      }
      moves.set(e.id, move)
    }
  }
  // A single record links back to its exact source. Never pool two sessions into one PR.
  let record
  for (const w of sessions) {
    const best = personalBests(w, recent)[0]
    if (best) {
      record = { ...best, session: w.id }
      break
    }
  }
  return {
    today: !!group.length,
    sessions,
    sets,
    reps,
    kg: grams / 1000,
    record,
    moves: [...moves.values()].sort((a, b) => b.sets - a.sets),
  }
}

export function pending(w, cursor) {
  const total = w.exercises.reduce((sum, e) => sum + e.sets, 0)
  const logged = w.exercises.reduce((sum, e) => sum + e.logs.length, 0)
  const move = w.exercises[cursor]
  const result = { total, logged }
  if (!move || move.logs.length >= move.sets) return result
  const i = move.logs.length
  const step = move.steps?.[i]
  return {
    ...result,
    id: move.id,
    number: i + 1,
    reps: step?.reps ?? move.target,
    kg: step?.kg ?? null,
  }
}

export function dashboard({
  history,
  templates,
  ex,
  esc,
  b,
  ic,
  fmt,
  image,
  goal,
  mixed = false,
  n,
  program,
  planned,
  split,
  when,
}) {
  const { today, sessions, sets, reps, kg, record, moves } = overview(history)
  const last = sessions[0]
  if (!last) return ''
  const one = sessions.length === 1
  const count = (value, unit) =>
    '<div><strong>' + value.toLocaleString('en-IN') + '</strong><span>' + unit + '</span></div>'
  const link = (w, title) => b('summary:' + w.id, title + ic('next'), 'logJump')
  const inspect = b(
    'inspectDay:' + sessions.map((w) => w.id).join(','),
    ic('bars') + ' Compare sets by lift ' + ic('next'),
    'logJump compareLink',
  )
  const recordLink = record
    ? b(
        'summary:' + record.session,
        ic('up') +
          '<span><small>Personal best · ' +
          esc(ex[record.id][0]) +
          '</small><b>' +
          record.before +
          ' → ' +
          record.now +
          ' ' +
          record.unit +
          '</b></span>' +
          ic('next'),
        'liftMark',
      )
    : ''
  const timeline =
    '<section class="dayReport"><div class="trainingPhoto"><img alt="" src="' +
    image +
    '"><div class="kicker">' +
    ic('check') +
    (today ? 'Completed today' : 'Last workout · ' + fmt(last.updated * 1000)) +
    '</div><h2>' +
    (one ? esc(last.title) : sessions.length + ' workouts') +
    '</h2><div class="dayTotals">' +
    count(sets, sets === 1 ? 'Work set' : 'Work sets') +
    count(reps, reps === 1 ? 'Rep' : 'Reps') +
    (kg
      ? count(kg, 'Volume · kg')
      : count(moves.length, moves.length === 1 ? 'Exercise' : 'Exercises')) +
    '</div>' +
    b(
      'trainingYear',
      '<span>' +
        (n >= goal
          ? n + (mixed ? ' lift' : '') + (n === 1 ? ' day' : ' days') + ' · Goal met'
          : n + ' of ' + goal + (mixed ? ' lift days' : ' days') + ' this week') +
        '</span><span class="goalBars">' +
        Array.from({ length: goal }, (_, i) => '<i class="' + (i < n ? 'met' : '') + '"></i>').join(
          '',
        ) +
        '</span>' +
        ic('next'),
      'dayGoal',
      'title="See your training year and weekly goal"',
    ) +
    '</div><div class="logLinks">' +
    recordLink +
    inspect +
    (one
      ? link(last, 'View workout')
      : sessions
          .map((w, i) =>
            link(
              w,
              '<span>' +
                esc(w.title) +
                '</span><small>Session ' +
                (sessions.length - i) +
                ' · ' +
                new Date(w.updated * 1000).toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                }) +
                '</small>',
            ),
          )
          .join('')) +
    '</div></section>'
  const source = split || last
  const action = planned?.setupId
    ? 'useSetup:' + planned.setupId
    : planned
      ? 'dayPlan'
      : program
        ? 'program'
        : 'repeat:' + source.id
  const nextTitle = planned ? esc(planned.title) : program ? 'Program complete' : esc(source.title)
  const review = planned ? 'Review session' : program ? 'My program' : 'Review next workout'
  const sub = planned?.setupId
    ? 'Your setup · ' + planned.minutes + ' min'
    : planned
      ? 'Scheduled · ' + when
      : program
        ? 'All sessions logged'
        : split
          ? 'Next in your rotation'
          : 'From your last workout'
  const row = (w, isSaved) =>
    b(
      (isSaved ? 'routine:' : 'repeat:') + w.id,
      ic(isSaved ? 'stack' : 'reset') +
        '<span>' +
        esc(w.title) +
        '<small>' +
        (isSaved ? 'Saved routine' : fmt(w.updated * 1000)) +
        ' · ' +
        w.exercises.length +
        (w.exercises.length === 1 ? ' exercise' : ' exercises') +
        '</small></span>' +
        ic('next'),
      'returnRow',
    )
  const seen = new Set([source.title])
  const recent = planned?.setupId ? [source] : []
  for (const w of history) {
    if (recent.length === 2) break
    if (!w.finished || seen.has(w.title) || w.updated > last.updated) continue
    seen.add(w.title)
    recent.push(w)
  }
  const saved = templates.slice(0, 2)
  const choices =
    (program ? '' : recent.map((w) => row(w, false)).join('')) +
    saved.map((w) => row(w, true)).join('')
  const side =
    '<section class="dayNext"><div class="kicker">' +
    sub +
    '</div><h3>' +
    nextTitle +
    '</h3>' +
    (planned || !program
      ? '<p>' +
        (planned
          ? planned.lines.map((l) => esc(ex[l[0]][0]))
          : source.exercises.map((e) => esc(ex[e.id][0]))
        )
          .slice(0, 3)
          .join(' · ') +
        ((planned ? planned.lines : source.exercises).length > 3 ? ' + more' : '') +
        '</p>'
      : '') +
    (planned?.comparison
      ? `<div class="suNext"><small>New target · ${esc(ex[planned.comparison.move][0])}</small><b>${planned.comparison.prior} → ${planned.comparison.next}</b></div>`
      : '') +
    b(action, review + ic('next'), 'primary') +
    (!program
      ? b('quickReturn', ic('clock') + ' Plan around a finish time', 'link qpReturn') +
        b('compose', ic('plus') + 'Plan a session', 'link cpOpen')
      : '') +
    (choices ? '<div class="dayChoices">' + choices + '</div>' : '') +
    b(program ? 'library' : 'browseToday', ic('swap') + ' Choose another workout', 'ghost') +
    '</section>'
  return '<div class="dayBoard">' + timeline + side + '</div>'
}
