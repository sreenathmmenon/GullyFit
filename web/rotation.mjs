import { assign, changeGear, equipment, reviewGear } from './gear.mjs'
import { estimate, fit } from './time-plan.mjs'

// Explicit allowlist: a schedule contains targets, never the original record,
// its key, notes about the workout, warm-up history, or results.
export function prescription(source) {
  const exercises =
    source.exercises ??
    source.lines.map(([id, sets, target, options]) => ({ id, sets, target, ...options }))
  return {
    title: source.title,
    rest: source.rest,
    exercises: exercises.map((e) => ({
      id: e.id,
      sets: e.sets,
      target: e.target,
      paired: !!e.paired,
      rest: e.rest ?? null,
      memo: e.memo ?? '',
      steps: structuredClone(e.steps || []),
      progression: structuredClone(e.progression ?? null),
    })),
  }
}

export function fixedSession({ p, i, fixed, history, moves, over, kit, place, gear, mins, image }) {
  const copy = prescription(fixed)
  const initial = copy.exercises.map((e) => ({ ...e, logs: [] }))
  const work = { ...copy, exercises: initial }
  const excluded = new Set([...(p.excluded || []), ...(over.excluded || [])])
  const forbidden = initial.find((e) => excluded.has(e.id))
  if (forbidden)
    throw Error(
      moves[forbidden.id][0] +
        ' is excluded. Choose another routine for ' +
        String.fromCharCode(65 + (i % p.days.length)) +
        '.',
    )
  const issues = kit ? reviewGear(work, kit, moves, history, [...excluded]) : []
  const proposals = assign(issues)
  const changes = []
  const chosen = over.swap ? proposals : {}
  const pending = issues.filter((x) => !chosen[x.i])
  const edited = over.swap ? changeGear(work, chosen, 0).exercises : initial
  const rows = edited.map((e) => {
    const sets = over.easy ? Math.max(1, e.sets - 1) : e.sets
    return { ...e, sets, steps: e.steps?.slice(0, sets) ?? [] }
  })
  const total = estimate(rows, 0, copy.rest).seconds
  let limits = rows.map((e) => e.sets),
    short = false,
    tooShort = false
  if (over.fit && total > mins * 60) {
    const draft = fit({ ...work, exercises: rows }, 0, mins * 60)
    if (draft.limits) {
      limits = draft.limits
      short = true
    } else tooShort = true
  }
  for (const item of issues) {
    if (!limits[item.i]) continue
    const old = moves[initial[item.i].id][0]
    changes.push(
      chosen[item.i]
        ? old + ' → ' + moves[chosen[item.i]][0] + ' · check fresh targets'
        : old + ' needs ' + item.absent.map((k) => equipment[k]).join(', '),
    )
  }
  const result = []
  rows.forEach((row, index) => {
    const sets = limits[index]
    if (sets !== initial[index].sets)
      changes.push(
        moves[sets ? row.id : initial[index].id][0] +
          ' · ' +
          initial[index].sets +
          ' → ' +
          sets +
          ' sets',
      )
    if (sets) result.push({ ...row, sets, steps: row.steps.slice(0, sets) })
  })
  const lines = result.map(({ id, sets, target, rest, paired, memo, steps, progression }) => [
    id,
    sets,
    target,
    { rest, paired, memo, steps, progression },
  ])
  const minutes = Math.ceil(estimate(result, 0, copy.rest).seconds / 60)
  return {
    id: 'custom',
    program: p.id,
    slot: i,
    title: copy.title,
    rest: copy.rest,
    gear: place || gear,
    place,
    limit: mins,
    image,
    minutes,
    lines,
    fixed: true,
    easy: !!over.easy,
    changes,
    canSwap: Object.keys(proposals).length > 0,
    blocked: pending.some((x) => limits[x.i] > 0) || tooShort,
    tooShort,
    short,
    overBudget: total > mins * 60,
    reasons: {},
  }
}

// Calculate results from the prescription stored with each finished session.
// A changed program or a different workout with the same name cannot rewrite it.
export function weekReview(q, week, frequency) {
  const done = q.sessions.slice(week * frequency, (week + 1) * frequency).filter((w) => w?.finished)
  const result = {
    count: done.length,
    total: 0,
    met: 0,
    below: 0,
    reps: 0,
    kg: 0,
    unlogged: 0,
    workouts: [],
  }
  let centi = 0
  for (const w of done) {
    const rows = []
    for (const e of w.exercises) {
      for (let i = 0; i < e.sets; i++) {
        const planned = e.steps?.[i] ?? { reps: e.target, kg: null }
        const actual = e.logs[i]
        const hit =
          actual &&
          actual.reps >= planned.reps &&
          (planned.kg === 0 ? actual.kg === 0 : actual.kg >= (planned.kg ?? 0))
        if (actual) {
          result.total++
          result.reps += actual.reps
          centi += Math.round(actual.kg * 100) * actual.reps
          if (hit) result.met++
          else result.below++
        } else result.unlogged++
        rows.push({ id: e.id, num: i + 1, planned, actual, hit })
      }
    }
    result.workouts.push({ id: w.id, title: w.title, rows })
  }
  result.kg = centi / 100
  return result
}
