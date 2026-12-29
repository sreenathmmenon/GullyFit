import { iso, local } from './program.mjs'
import { canonical, liftAliases } from './lift-languages.mjs'
import { digits } from './spoken.mjs'
import { sports, summary, compare } from './timed-data.mjs'

const key = (text) =>
  canonical(digits(text || ''))
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim()
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const dateText = (date) => dateFormatter.format(local(date))
const list = (...parts) => parts.filter(Boolean).map(key).join(' ')
const byDate = (a, b) =>
  b.day.localeCompare(a.day) ||
  Number(a.timed) - Number(b.timed) ||
  b.time - a.time ||
  a.key.localeCompare(b.key)
export function logIndex(workouts, timed, ex) {
  const names = new Map()
  const rows = []
  for (const w of workouts) {
    if (!w.finished || w.template) continue
    const day = iso(w.updated * 1000)
    const blocks = []
    let total = 0,
      reps = 0,
      sets = 0
    for (const e of w.exercises) {
      if (!e.logs.length) continue
      const name = ex[e.id]?.[0] || e.id
      if (!names.has(e.id)) names.set(e.id, list(name, ...liftAliases(e.id)))
      const block = { id: e.id, name, search: names.get(e.id), note: key(e.memo), e }
      blocks.push(block)
      for (const s of e.logs) {
        total += Math.round(s.kg * 100) * s.reps
        reps += s.reps
        sets++
      }
    }
    if (!sets) continue
    rows.push({
      key: 'w' + w.id,
      day,
      time: w.updated,
      timed: false,
      source: w,
      title: w.title,
      kind: 'strength',
      text: list(w.title, w.note, w.effort, day, dateText(day)),
      sets,
      reps,
      total: total / 100,
      blocks,
    })
  }
  for (const t of timed) {
    const a = t.activity
    if (!a.rounds.length) continue
    const day = a.day
    rows.push({
      key: 't' + t.id,
      day,
      time: 0,
      timed: true,
      source: t,
      title: a.name,
      kind: a.kind,
      text: list(a.name, sports[a.kind], a.note, day, dateText(day)),
      summary: summary(a.rounds),
    })
  }
  return rows.sort(byDate)
}
export function defaults() {
  return {
    query: '',
    type: 'all',
    from: '',
    to: '',
    order: 'new',
    move: '',
    kg: '',
    reps: '',
    tag: '',
    sport: '',
    distance: '',
    minutes: '',
  }
}
const positive = (v, label, decimal = false, min = 1) => {
  const s = digits(String(v ?? ''))
    .trim()
    .replace(',', '.')
  if (!s) return null
  if (!(decimal ? /^(?:\d+|\d*\.\d{1,2})$/ : /^\d+$/).test(s) || Number(s) < min || Number(s) > 999999)
    throw Error(
      label +
        (decimal
          ? ' needs a number with up to two decimal places.'
          : ' needs a positive whole number.'),
    )
  return Number(s)
}
export function findSessions(index, filters = {}) {
  const f = { ...defaults(), ...filters }
  for (const d of [f.from, f.to])
    if (d && (!/^\d{4}-\d\d-\d\d$/.test(d) || iso(local(d)) !== d)) throw Error('Check both dates.')
  if (f.from && f.to && f.from > f.to) throw Error('Start date must come before or on the end date.')
  const strength = f.type === 'strength',
    timed = f.type === 'timed'
  const kg = strength ? positive(f.kg, 'Weight', true, 0) : null
  const reps = strength ? positive(f.reps, 'Reps') : null
  const metres = timed ? positive(f.distance, 'Distance') : null
  const minutes = timed ? positive(f.minutes, 'Minutes', true, 0.01) : null
  const words = key(f.query).split(' ').filter(Boolean)
  const results = []
  for (const row of index) {
    if (
      (strength && row.timed) ||
      (timed && !row.timed) ||
      (f.from && row.day < f.from) ||
      (f.to && row.day > f.to)
    )
      continue
    const rest = words.filter((t) => !row.text.includes(t))
    if (row.timed) {
      if (rest.length) continue
      if (
        timed &&
        ((f.sport && row.kind !== f.sport) ||
          (minutes != null && row.summary.seconds < Math.round(minutes * 60)) ||
          (metres != null && row.summary.meters < metres))
      )
        continue
      results.push({ row })
    } else {
      // A matching memo, weight, set tag and rep count must belong together.
      const hits = new Map()
      for (const block of row.blocks) {
        if (strength && f.move && f.move !== block.id) continue
        if (!rest.every((t) => block.search.includes(t) || block.note.includes(t))) continue
        const sets = block.e.logs.filter(
          (s) =>
            (kg == null || kg === s.kg) &&
            (reps == null || s.reps >= reps) &&
            (!strength || !f.tag || (s.kind || 'normal') === f.tag),
        )
        if (sets.length) hits.set(block, sets)
      }
      if (hits.size) results.push({ row, hits })
    }
  }
  if (f.order === 'old') results.reverse()
  return results
}
export function alignSessions(first, second) {
  if (!first || !second || first.key === second.key || first.kind !== second.kind)
    throw Error('Choose two strength sessions or two sessions of the same timed activity.')
  const [a, b] = [first, second].sort((x, y) => x.day.localeCompare(y.day) || x.time - y.time)
  const pairs = []
  if (a.timed) {
    const rounds = [a, b].map((r) => r.source.activity.rounds)
    for (let i = 0; i < Math.max(...rounds.map((x) => x.length)); i++)
      pairs.push({ name: 'Round ' + (i + 1), left: rounds[0][i], right: rounds[1][i] })
  } else {
    const byKey = new Map()
    for (const [side, row] of [
      ['left', a],
      ['right', b],
    ]) {
      const count = new Map()
      for (const block of row.blocks) {
        const n = (count.get(block.id) || 0) + 1
        count.set(block.id, n)
        const k = block.id + '~' + n
        if (!byKey.has(k)) byKey.set(k, { name: block.name + (n > 1 ? ' · ' + n : ''), id: block.id })
        byKey.get(k)[side] = block.e
      }
    }
    pairs.push(...byKey.values())
  }
  return { a, b, pairs }
}

// Compare like-for-like working sets by position. Different recorded effort,
// load or set type must not silently become a personal record.
export function changes(pair) {
  const { a, b, pairs } = pair
  if (a.timed) {
    const timed = compare(b.source, [a.source])
    return timed ? { seconds: timed.delta } : null
  }
  let matches = 0,
    reps = 0
  for (const { left, right } of pairs) {
    if (!left || !right) continue
    left.logs.forEach((s, i) => {
      const t = right.logs[i]
      if (
        !t ||
        s.kg !== t.kg ||
        (s.kind || 'normal') !== (t.kind || 'normal') ||
        (s.rir ?? null) !== (t.rir ?? null)
      )
        return
      matches++
      reps += t.reps - s.reps
    })
  }
  return matches ? { matches, reps } : null
}
