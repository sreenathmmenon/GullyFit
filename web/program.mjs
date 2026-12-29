import { fixedSession } from './rotation.mjs'
import { missing } from './gear.mjs'
// The queue counts finished sessions. Calendar dates can move independently.
export function iso(date) {
  const d = new Date(date)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const local = (d) => new Date(d + 'T12:00:00')
export function plus(d, n = 1) {
  const x = local(d)
  x.setDate(x.getDate() + n)
  return iso(x)
}
export function nextDay(d, days) {
  for (let i = 0; i < 7; i++) {
    if (days.includes((local(d).getDay() + 6) % 7)) return d
    d = plus(d)
  }
  throw Error('Choose training days.')
}
export function queue(program, history, now = iso(Date.now())) {
  if (!program) return null
  const { days, id, start, move, pointer } = program
  const length = days.length * (program.weeks ?? 4),
    items = history.filter((w) => w.program === id)
  const sessions = Array.from({ length }, (_, slot) => items.find((w) => w.slot === slot))
  const done = items.filter((w) => w.finished).length
  const draft = items.find((w) => !w.finished)
  const last = done ? iso(sessions[done - 1].updated * 1000) : null
  const from = last && last >= start ? plus(last) : start
  const away = new Set(program.days_off || [])
  const booked = new Map((program.bookings || []).map(({ slot, day }) => [slot, day]))
  if (pointer === done && move) booked.set(done, move)
  const available = (d) => {
    let day = nextDay(d, days)
    while (away.has(day)) day = nextDay(plus(day), days)
    return day
  }
  // A missed appointment never skips a lift or takes precedence over a later actual finish.
  let next = from
  let due = available(from)
  const released = []
  const dates = sessions.map((w, i) => {
    if (w?.finished) return iso(w.updated * 1000)
    const chosen = booked.get(i)
    const usable = chosen && chosen >= next && !away.has(chosen)
    const target = usable ? chosen : available(next)
    if (i === done) due = target
    const date = w ? iso(w.created * 1000) : target < now ? available(now) : target
    if (!w && chosen && chosen !== date) released.push(i)
    // During an unfinished session forecast the next date from today at the earliest.
    next = plus(date > now ? date : now)
    return date
  })
  return {
    length,
    done,
    draft,
    sessions,
    dates,
    missed: due < now,
    due,
    finished: done === length,
    released,
    away,
  }
}

const pools = {
  squat: ['leg', 'goblet', 'squat', 'front', 'split', 'chair', 'hack'],
  push: ['chest', 'bench', 'floor', 'push', 'knees', 'wall'],
  pull: ['cable', 'row', 'lat', 'swim', 'bbrow'],
  hinge: ['hinge', 'bridge', 'ham', 'dead', 'rdl', 'hip'],
  core: ['bug', 'bird', 'touch', 'taps'],
  delts: ['machine', 'press', 'side', 'face', 'reversefly', 'swim'],
  arms: ['curl', 'hammer', 'pushdown', 'kick', 'tri'],
  lower: ['reverse', 'split', 'goblet', 'calf', 'clams', 'raise', 'squat', 'bridge'],
  vertical: ['lat', 'row', 'pull', 'swim', 'reversefly'],
  calf: ['calf', 'heel', 'calfm'],
}
const splits = {
  full: ['Full body', 0, 'squat push pull hinge core arms'],
  posterior: ['Back & legs', 7, 'hinge vertical lower pull calf core'],
  upper: ['Upper body', 5, 'push pull delts vertical arms core'],
  lower: ['Lower body', 7, 'squat hinge lower calf core lower'],
  push: ['Push & core', 5, 'push delts core push arms delts'],
  pull: ['Pull & core', 6, 'pull vertical arms core delts pull'],
  balance: ['Full body', 3, 'lower pull push core hinge delts'],
}
export function split(p, i) {
  const a = p.days.length
  return (
    a === 2
      ? ['full', 'balance']
      : a === 3
        ? ['full', 'upper', 'posterior']
        : a === 4
          ? ['upper', 'lower', 'push', 'posterior']
          : ['push', 'posterior', 'pull', 'lower', 'upper']
  )[i % a]
}
export function canUse(m, gear) {
  if (m[2] === 'Bodyweight') return true
  if (gear === 'Bodyweight') return false
  if (gear === 'Dumbbells')
    return m[2] === 'Dumbbells' && !['dbench', 'inc', 'fly', 'pullover'].includes(m.id)
  return m[2] !== 'Chair'
}
function lastLogged(history, id) {
  for (const w of history) {
    if (!w.finished) continue
    const e = w.exercises.find((e) => e.id === id && e.logs.length)
    if (e) return { e, w }
  }
}
export function progression(history, id, base, sets, easy) {
  const last = lastLogged(history, id)
  if (!last) return { sets, target: base, reason: 'First session · choose a familiar load' }
  const { w, e } = last,
    prev = e.logs.at(-1)
  if (prev.source === 'import')
    return { sets, target: base, reason: 'Previous log imported · review the load before training' }
  if (e.logs.some((s) => s.kind === 'failure' || s.kind === 'drop'))
    return {
      sets: easy || w.effort === 'Hard' ? Math.max(1, sets - 1) : sets,
      target: base,
      reason: 'Drop or failure sets · review the usual target',
    }
  if (w.follow_up || w.plan === 'recorded' || w.plan === 'freestyle') {
    const reduce = easy || w.effort === 'Hard' || e.logs.some((x) => x.rir != null && x.rir <= 1)
    return {
      sets: reduce ? Math.max(1, sets - 1) : sets,
      target: Math.min(base, ...e.logs.map((s) => s.reps)),
      reason: reduce
        ? 'Fewer sets where possible · review your last effort'
        : w.follow_up
          ? 'Follow-up sets · review your full workout before increasing'
          : w.plan === 'freestyle'
          ? 'Freestyle · no planned target to compare'
          : 'Logged after training · no planned target to compare',
    }
  }
  const complete =
    e.logs.length >= e.sets &&
    e.logs.every(
      (x, j) => x.reps >= (e.steps?.[j]?.reps ?? e.target) && x.kg >= (e.steps?.[j]?.kg ?? 0),
    )
  const feedback = e.logs.filter((x) => x.rir != null)
  const hard = w.effort === 'Hard' || feedback.some((x) => x.rir <= 1)
  const light =
    w.effort === 'Light' || (feedback.length === e.logs.length && feedback.every((x) => x.rir >= 3))
  const clipped = Math.max(1, Math.min(e.target, base + 3))
  if (hard || easy)
    return {
      sets: Math.max(1, sets - 1),
      target: Math.min(clipped, prev.reps),
      reason: easy
        ? 'Lighter day · fewer sets where possible'
        : 'Last session felt hard · reduced volume where possible',
    }
  if (complete && light && clipped < base + 3)
    return {
      sets,
      target: clipped + 1,
      reason: 'All targets reached with room left · try one more rep',
    }
  return {
    sets,
    target: clipped,
    reason: complete
      ? 'Repeat your target before increasing'
      : 'Finish the previous target at your pace',
  }
}
export function trainingDay(p, i, date) {
  if (!p.routine?.length) return null
  // On a regular weekday use that day's room. On a rest day retain the original slot.
  const weekday = (d) => (local(d).getDay() + 6) % 7
  const scheduled = date && p.routine.find((entry) => entry.day === weekday(date))
  if (scheduled) return scheduled
  const start = weekday(p.start)
  const sequence = [...p.routine].sort(
    (a, b) => ((a.day - start + 7) % 7) - ((b.day - start + 7) % 7),
  )
  return sequence[i % sequence.length]
}
export function trainingMode(items) {
  if (items.some((k) => !['chair', 'wall', 'support', 'db'].includes(k))) return 'Gym'
  return items.includes('db') ? 'Dumbbells' : 'Bodyweight'
}
export function build(p, i, history, moves, over = {}) {
  const focus = split(p, i),
    [title, image, tags] = splits[focus]
  const day = trainingDay(p, i, over.date)
  const place = over.gear ? null : day?.place
  const gear = over.gear || (place ? trainingMode(p.kits[place]) : p.equipment),
    mins = over.minutes || day?.minutes || p.minutes,
    week = Math.floor(i / p.days.length)
  const kit = place
    ? new Set(p.kits[place])
    : gear === 'Bodyweight'
      ? new Set()
      : gear === 'Dumbbells'
        ? new Set(['db'])
        : null
  const fixed = !over.auto && p.rotation?.[i % p.days.length]
  if (fixed)
    return fixedSession({ p, i, fixed, history, moves, over, kit, place, gear, mins, image })
  const easy = !!over.easy || week % 4 === 3,
    beginner = p.level === 'New'
  const rest =
    gear === 'Bodyweight' ? 60 : p.goal === 'Strength' ? 105 : p.goal === 'Muscle' ? 75 : 60
  const banned = new Set([...p.excluded, ...(over.excluded || [])])
  const weeklySets = beginner || p.goal === 'Consistency' || mins <= 20 ? 2 : 3
  const goal = p.goal === 'Strength' ? 6 : p.goal === 'Muscle' ? 10 : 8
  const slots = tags.split(' '),
    selected = [],
    reasons = {}
  const recent = history.filter((w) => w.finished).slice(0, 2)
  const candidates = (key) =>
    pools[key].filter((id) => {
      const m = moves[id]
      return (
        m &&
        !banned.has(id) &&
        (kit ? !missing(id, kit, moves).length : canUse({ ...m, id }, gear)) &&
        !(
          beginner &&
          ['front', 'dead', 'bbrow', 'pull', 'rdl', 'hip', 'hinge', 'bench', 'hack'].includes(id)
        ) &&
        !selected.find((a) => a[0] === id)
      )
    })
  let spent = 120
  function cost(n, r, id) {
    const paired = [
      'bug',
      'bird',
      'touch',
      'taps',
      'reverse',
      'split',
      'heel',
      'clams',
      'raise',
      'lunge',
    ].includes(id)
    return 25 + n * ((paired ? 6 : 4) * r + rest + 10)
  }
  const rank = (id, pos, key) => {
    const last = recent.findIndex((w) => w.exercises.some((e) => e.id === id && e.logs.length))
    let score = pos + (last === 0 ? 1.4 : last === 1 ? 0.6 : 0)
    if (gear !== 'Bodyweight' && moves[id][2] === 'Bodyweight' && key !== 'core') score += 3
    if (p.goal === 'Strength' && moves[id][2] === 'Barbell') score -= 3
    if (gear === 'Gym' && moves[id][4]) score -= 0.75
    if (gear === 'Dumbbells' && moves[id][2] === 'Dumbbells') score -= 2
    return score
  }
  for (const key of [
    ...slots,
    'core',
    'lower',
    'push',
    'pull',
    'hinge',
    'squat',
    'delts',
    'arms',
    'calf',
  ]) {
    if (selected.length >= 6) break
    const list = candidates(key)
    if (!list.length) continue
    const id = list.map((id, pos) => [id, rank(id, pos, key)]).sort((a, b) => a[1] - b[1])[0][0]
    const base = ['core', 'calf', 'arms', 'delts'].includes(key) ? 8 : goal
    const advance = progression(history, id, base, weeklySets, easy)
    let n = advance.sets
    if (easy) n = Math.min(n, Math.max(1, weeklySets - 1))
    while (n > 0 && spent + cost(n, advance.target, id) > mins * 60) n--
    if (!n) continue
    selected.push([id, n, advance.target])
    reasons[id] = advance.reason
    spent += cost(n, advance.target, id)
  }
  if (selected.length < 1)
    throw Error('No exercises fit these choices. Change the equipment, time or exclusions.')
  return {
    id: 'custom',
    program: p.id,
    slot: i,
    title: title + ' ' + String.fromCharCode(65 + (i % p.days.length)),
    lines: selected,
    rest,
    image: gear === 'Bodyweight' ? 3 : image,
    gear: place || gear,
    place,
    limit: mins,
    minutes: Math.ceil(spent / 60),
    reasons,
    easy,
  }
}
export function personalBests(work, history) {
  const best = []
  const ids = new Set(work.exercises.map((e) => e.id))
  for (const id of ids) {
    const sets = (w) => w.exercises.filter((x) => x.id === id).flatMap((x) => x.logs)
    const before = history
      .filter((w) => w.id !== work.id && w.finished && w.updated < work.updated)
      .flatMap(sets)
    if (!before.length) continue
    const current = sets(work)
    if (!current.length) continue
    const highest = (a, k) => Math.max(...a.map((s) => s[k]))
    const kg = highest(current, 'kg'),
      prev = highest(before, 'kg')
    if (kg > prev) best.push({ id, now: kg, before: prev, unit: 'kg' })
    else {
      const old = before.filter((s) => s.kg === kg),
        reps = highest(
          current.filter((s) => s.kg === kg),
          'reps',
        )
      if (old.length && reps > highest(old, 'reps'))
        best.push({
          id,
          now: reps,
          before: highest(old, 'reps'),
          unit: 'reps' + (kg ? ' at ' + kg + ' kg' : ''),
        })
    }
  }
  return best
}
// Integer grams avoid rounding mistakes. Bounded subset search minimizes plates with a limited rack.
export function loadBar(target, bar, stock) {
  if (!Number.isFinite(target) || target < bar || target > 1500 || bar < 0 || !Number.isFinite(bar))
    return null
  const need = Math.round((target - bar) * 500)
  const map = new Map([[0, []]])
  for (const [weight, n] of stock) {
    for (let j = 0; j < n; j++)
      for (const [mass, choice] of [...map]) {
        const next = mass + Math.round(weight * 1000)
        if (next <= need && (!map.has(next) || map.get(next).length > choice.length + 1))
          map.set(next, [...choice, weight])
      }
  }
  const max = Math.max(...map.keys())
  return {
    each: map.get(max),
    total: (Math.round(bar * 1000) + 2 * max) / 1000,
    exact: max === need,
  }
}
