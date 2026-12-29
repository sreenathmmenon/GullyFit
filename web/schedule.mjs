import { queue, iso, local, plus } from './program.mjs'

const valid = (d) =>
  typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && iso(local(d)) === d && d <= '2099-12-31'
const later = (a, b) => (a > b ? a : b)
export function ranges(days) {
  const spans = []
  for (const d of [...new Set(days)].sort()) {
    const prev = spans.at(-1)
    if (prev && d === plus(prev.end)) prev.end = d
    else spans.push({ start: d, end: d })
  }
  return spans
}
export function earliest(plan, q, slot, today) {
  return later(later(plan.start, today), slot ? plus(q.dates[slot - 1]) : plan.start)
}
// Prepare an immutable preview. Completed and in-progress sessions never get reassigned.
export function adjust(plan, history, today, change) {
  const old = queue(plan, history, today)
  if (!old || old.finished || old.draft)
    throw Error('Finish or discard the open program workout first.')
  const { kind, slot, start, end } = change
  const first = later(plan.start, today)
  const off = new Set((plan.days_off || []).filter((d) => d >= first))
  const pins = new Map(
    (plan.bookings || [])
      .filter((x) => x.slot >= old.done && x.day >= first)
      .map((x) => [x.slot, x.day]),
  )
  if (plan.move && plan.pointer === old.done && plan.move >= first) pins.set(old.done, plan.move)
  if (kind === 'move' || kind === 'unpin') {
    if (!Number.isInteger(slot) || slot < old.done || slot >= old.length)
      throw Error('Choose an upcoming session.')
    if (kind === 'unpin') pins.delete(slot)
    else {
      if (!valid(start) || start < earliest(plan, old, slot, today))
        throw Error('Choose an available date after the previous session.')
      if (off.has(start)) throw Error('This date is marked away. Remove the break first.')
      pins.set(slot, start)
    }
  } else if (kind === 'away' || kind === 'remove') {
    if (!valid(start) || !valid(end) || end < start || start < first)
      throw Error('Check the first and last days of the break.')
    if (kind === 'away' && start > old.dates.at(-1))
      throw Error('Choose a break that starts during this program.')
    for (let d = start; d <= end; d = plus(d)) {
      if (kind === 'away') off.add(d)
      else off.delete(d)
      if (off.size > 366) throw Error('Keep time away to 366 days or less.')
    }
  } else if (kind === 'reset') {
    pins.clear()
    off.clear()
  } else throw Error('Choose a change.')
  const next = {
    ...plan,
    pointer: old.done,
    move: null,
    days_off: [...off].sort(),
    bookings: [...pins].sort(([a], [b]) => a - b).map(([slot, day]) => ({ slot, day })),
  }
  const result = queue(next, history, today)
  if (result.dates.at(-1) > '2099-12-31')
    throw Error('Choose an earlier date to keep the program within 2099.')
  if (kind === 'move' && result.dates[slot] !== start)
    throw Error('This date is no longer available.')
  next.bookings = next.bookings.filter((entry) => !result.released.includes(entry.slot))
  // Keep the original single-session representation for existing backups and clients.
  if (next.bookings.length === 1 && next.bookings[0].slot === old.done) {
    next.move = next.bookings[0].day
    next.bookings = []
  }
  const changes = []
  for (let i = old.done; i < old.length; i++) {
    if (old.dates[i] !== result.dates[i])
      changes.push({ slot: i, before: old.dates[i], after: result.dates[i] })
  }
  return { plan: next, before: old, after: result, changes, released: result.released }
}
const compact = (d) => d.replaceAll('-', '')
const safeText = (value) =>
  String(value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\\;,]/g, '\\$&')
const encoder = new TextEncoder()
function fold(line) {
  let bytes = 0,
    result = ''
  for (const point of line) {
    const n = encoder.encode(point).length
    if (bytes + n > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += point
    bytes += n
  }
  return result
}
// One-way snapshot. A floating start follows the calendar's local time wherever the user is.
export function calendarFile({ events, time, includeNames = false, key, stamp = new Date() }) {
  if (!/^[a-f0-9-]{36}$/.test(key) || !events.length) throw Error('Choose at least one session.')
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Choose a start time.')
  const written = stamp.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GullyFit//Training//EN',
    'CALSCALE:GREGORIAN',
  ]
  for (const [i, e] of events.entries()) {
    if (!valid(e.day) || !Number.isInteger(e.minutes) || e.minutes < 1 || e.minutes > 1440)
      throw Error('Check the workout date and duration.')
    const day = compact(e.day)
    lines.push('BEGIN:VEVENT', 'UID:' + key + '-' + i + '@gullyfit.local', 'DTSTAMP:' + written)
    if (time)
      lines.push(
        'DTSTART:' + day + 'T' + time.replace(':', '') + '00',
        'DURATION:PT' + e.minutes + 'M',
        'TRANSP:OPAQUE',
      )
    else
      lines.push(
        'DTSTART;VALUE=DATE:' + day,
        'DTEND;VALUE=DATE:' + compact(plus(e.day)),
        'TRANSP:TRANSPARENT',
      )
    lines.push(
      'CLASS:PRIVATE',
      'SUMMARY:' + (includeNames ? safeText(e.title) : 'Workout'),
      'END:VEVENT',
    )
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
