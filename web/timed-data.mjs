import { iso, local, plus } from './program.mjs'
export const sports = {
  walk: 'Walk',
  run: 'Run',
  cycle: 'Cycling',
  row: 'Rowing',
  swim: 'Swim',
  carry: 'Loaded carry',
  plank: 'Plank',
  wall: 'Wall sit',
  hang: 'Dead hang',
  hold: 'Other hold',
  interval: 'Intervals',
}
export const distanceKind = (kind) =>
  ['walk', 'run', 'cycle', 'row', 'swim', 'carry', 'interval'].includes(kind)
export const loadKind = (kind) =>
  ['plank', 'wall', 'hang', 'hold', 'carry', 'interval'].includes(kind)
export const token = () => crypto.randomUUID().replaceAll('-', '')
const pad = (n) => String(n).padStart(2, '0')
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60)
  )
}
export function secondsFrom(text) {
  const fields = String(text).trim().split(':')
  if (
    !fields.length ||
    fields.length > 3 ||
    fields.some((v, i) => (i ? !/^\d{2}$/.test(v) || Number(v) > 59 : !/^\d{1,5}$/.test(v)))
  )
    return null
  const seconds = fields.reduce((s, v) => s * 60 + Number(v), 0)
  return seconds >= 1 && seconds <= 86400 ? seconds : null
}
export function roundData(kind, row, number) {
  const seconds = secondsFrom(row.time)
  const fail = (text) => {
    throw Error('Round ' + number + ' · ' + text)
  }
  if (!seconds) fail('Enter seconds, mm:ss or h:mm:ss.')
  const m = String(row.distance ?? '').trim()
  const mass = String(row.weight ?? '').trim()
  let meters = null,
    kg = null
  if (m) {
    if (!distanceKind(kind)) fail('Remove distance or choose a distance activity.')
    if (!/^\d{1,7}$/.test(m) || +m < 1 || +m > 1000000) fail('Enter whole metres above zero.')
    meters = Number(m)
  }
  if (mass) {
    if (!loadKind(kind)) fail('Remove kg or choose a loaded activity.')
    if (!/^\d{1,4}(?:\.\d{1,2})?$/.test(mass) || +mass <= 0 || +mass > 1500)
      fail('Enter 0.01–1,500 kg or leave blank.')
    kg = Number(mass)
  }
  return { seconds, meters, kg }
}
export function validateActivity(d, today = iso(Date.now())) {
  if (!Object.hasOwn(sports, d.kind)) throw Error('Choose an activity.')
  const name = d.name.trim(),
    note = d.note.trim()
  if (!name || name.length > 60 || note.length > 240)
    throw Error('Use a name up to 60 characters and a note up to 240.')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(d.day) ||
    d.day < '1970-01-01' ||
    d.day > today ||
    iso(local(d.day)) !== d.day
  )
    throw Error('Choose a valid date through today.')
  if (!d.rows.length || d.rows.length > 50) throw Error('Include 1 to 50 rounds.')
  const rounds = d.rows.map((r, i) => roundData(d.kind, r, i + 1))
  if (rounds.reduce((a, r) => a + r.seconds, 0) > 86400)
    throw Error('Keep active time within 24 hours.')
  const result = { kind: d.kind, name, day: d.day, rounds, note }
  if (d.intervals) result.intervals = { ...d.intervals }
  return result
}
export const emptyRow = () => ({ time: '', distance: '', weight: '' })
export function draftOf(record) {
  const a = record?.activity
  return {
    id: record?.id ?? token(),
    base: record?.revision ?? null,
    revision: token(),
    day: a?.day ?? iso(Date.now()),
    name: a?.name ?? sports.walk,
    kind: a?.kind ?? 'walk',
    note: a?.note ?? '',
    ...(a?.intervals ? { intervals: { ...a.intervals } } : {}),
    rows:
      a?.rounds.map((r) => ({
        time: clock(r.seconds),
        distance: String(r.meters ?? ''),
        weight: String(r.kg ?? ''),
      })) ?? [],
    target: '',
    sound: 'off',
    started: null,
    elapsed: 0,
  }
}
export function elapsed(d, now) {
  if (
    !Number.isFinite(d.elapsed) ||
    d.elapsed < 0 ||
    (d.started !== null && (!Number.isFinite(d.started) || now < d.started))
  )
    return null
  const ms = d.elapsed + (d.started === null ? 0 : now - d.started)
  return ms > 86400000 ? null : ms
}
export function transition(d, action, now) {
  const ms = elapsed(d, now)
  if (action === 'reset') return { ...d, started: null, elapsed: 0 }
  if (ms == null)
    throw Error('Clock changed or 24 hours passed. Reset this timer and enter time manually.')
  if (action === 'pause' && d.started !== null) return { ...d, started: null, elapsed: ms }
  if (action === 'start' && d.started === null && d.rows.length < 50) return { ...d, started: now }
  if (['split', 'stop'].includes(action)) {
    if (ms < 1000) throw Error('Count at least one full second first.')
    if (d.rows.length >= 50 || (action === 'split' && d.rows.length >= 49))
      throw Error('Use Stop for the final round. Keep up to 50 rounds.')
    // Carry fractions through continuous splits. Stopping rounds once at the end.
    const seconds = action === 'split' ? Math.floor(ms / 1000) : Math.round(ms / 1000)
    return {
      ...d,
      rows: [...d.rows, { ...emptyRow(), time: clock(seconds) }],
      elapsed: action === 'split' ? ms % 1000 : 0,
      started: action === 'split' ? now : null,
    }
  }
  throw Error('Check the timer before continuing.')
}
export function summary(rounds) {
  const seconds = rounds.reduce((s, r) => s + r.seconds, 0)
  const measured = rounds.filter((r) => r.meters != null)
  const meters = measured.reduce((s, r) => s + r.meters, 0)
  const complete = meters > 0 && rounds.length === measured.length
  const pace = complete ? Math.max(1, Math.round((seconds * 1000) / meters)) : null
  return {
    seconds,
    meters,
    partial: meters > 0 && !complete,
    pace,
    best: Math.max(0, ...rounds.map((r) => r.seconds)),
  }
}
export function timeline(records, kind, today = iso(Date.now())) {
  const history = records
    .filter((r) => !kind || r.activity.kind === kind)
    .sort((a, b) => b.activity.day.localeCompare(a.activity.day))
  const days = Array.from({ length: 7 }, (_, i) => ({ day: plus(today, i - 6), seconds: 0 }))
  for (const { activity: a } of history) {
    const day = days.find((v) => v.day === a.day)
    if (day) day.seconds += summary(a.rounds).seconds
  }
  return { history, days, total: days.reduce((s, d) => s + d.seconds, 0) }
}
// A comparison needs identical distance, added load and round count. Never compare a partial distance.
export function compare(row, records) {
  const a = row.activity
  const metrics = summary(a.rounds)
  if (metrics.partial || (!metrics.meters && distanceKind(a.kind))) return null
  const signature = (a) =>
    JSON.stringify([
      a.kind,
      a.name.trim().toLowerCase(),
      a.rounds.map((r) => [r.meters, r.kg]),
      a.intervals
        ? [
            a.intervals.rounds,
            a.intervals.work,
            a.intervals.rest,
            Math.floor(a.intervals.recovery_ms / 1000),
          ]
        : null,
    ])
  const prior = timeline(records, a.kind).history.find(
    (r) => r.activity.day < a.day && signature(r.activity) === signature(a),
  )
  if (!prior) return null
  return {
    day: prior.activity.day,
    delta: metrics.seconds - summary(prior.activity.rounds).seconds,
  }
}

export function activityRate(kind, { seconds, meters, partial }) {
  if (!meters || !seconds || partial || !['run', 'walk', 'swim', 'row', 'cycle'].includes(kind))
    return null
  if (kind === 'cycle') {
    const value = Number(((meters * 3.6) / seconds).toFixed(1))
    return { value, label: value.toFixed(1) + ' km/h', unit: 'km/h' }
  }
  const length = kind === 'row' ? 500 : kind === 'swim' ? 100 : 1000
  const unit = length === 1000 ? 'km' : length + ' m'
  const value = Math.max(1, Math.round((seconds * length) / meters))
  return { value, label: clock(value) + '/' + unit, unit }
}

// Pace includes all timed rounds. Carries and holds use total load and elapsed time instead.
export function highlights(a) {
  const m = summary(a.rounds)
  const kg = a.rounds.map((r) => r.kg)
  const result = []
  if (m.meters)
    result.push(
      (m.meters >= 1000 ? m.meters / 1000 + ' km' : m.meters + ' m') +
        (m.partial ? ' measured' : ''),
    )
  if (loadKind(a.kind) && kg.some((k) => k != null)) {
    const weights = [...new Set(kg.filter((k) => k != null))].sort((a, b) => a - b)
    result.push(
      (weights.length === 1 ? weights[0] : weights[0] + '–' + weights.at(-1)) +
        ' kg' +
        (kg.includes(null) ? ' recorded' : ''),
    )
  }
  const rate = activityRate(a.kind, m)
  if (m.partial) result.push('Partial distance')
  else if (rate) result.push(rate.label)
  else if (a.rounds.length > 1) {
    result.push(a.rounds.length + ' rounds')
    if (['plank', 'hold', 'wall', 'hang'].includes(a.kind)) result.push('Longest ' + clock(m.best))
  }
  return result
}
