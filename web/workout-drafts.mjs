import { validStops } from './lift-switch.mjs'
// Opt-in browser recovery for unlogged fields. The training log remains authoritative.
import { recoverPace } from './pace.mjs'
import { sequence, readDraft } from './follow.mjs'

export const retention = 12 * 3600 * 1000
const namespace = 'gf.draft.1.'
const validProfile = (p) => typeof p === 'string' && /^[a-f0-9]{32}$/.test(p)
const scope = (p) => namespace + p + '.'
const preference = (p) => scope(p) + 'enabled'
const prefix = (p, w) => scope(p) + 'session.' + w.id + '.'
const fresh = (at, now) => Number.isSafeInteger(at) && at <= now && now - at < retention
const fields = (source, keys) =>
  Object.fromEntries(
    keys
      .split(' ')
      .filter((k) => Object.hasOwn(source, k))
      .map((k) => [k, source[k]]),
  )
const numbers = (v) => typeof v === 'string' && v.length <= 32 && /^(?:\d+(?:\.\d*)?|\.\d+)?$/.test(v)
const validInput = (s) =>
  s &&
  numbers(s.kg) &&
  numbers(s.reps) &&
  /^[0-5]?$/.test(s.rir) &&
  typeof s.rir === 'string' &&
  ['manual', 'voice', 'camera'].includes(s.source)
const validEntry = (s) =>
  s && numbers(s.kg) && numbers(s.reps) && typeof s.rir === 'string' && /^[0-5]?$/.test(s.rir)
const partFields = 'at version ids n elapsed review lead language sound count'
function followFields(f) {
  const result = fields(f, partFields)
  result.options = f.options.map((o) => fields(o, 'kg goal seconds'))
  if (f.entries) result.entries = f.entries.map((s) => fields(s, 'kg reps rir'))
  return result
}
function verifyFollow(w, f, now) {
  if (
    !f ||
    !fresh(f.at, now) ||
    typeof f.ids !== 'string' ||
    typeof f.language !== 'string' ||
    !/^(?:en|hi|bn|gu|ml|kn|ta|te|mr|pa|od)-IN$/.test(f.language) ||
    (f.entries != null && !Array.isArray(f.entries))
  )
    return
  const slot = Number(f.ids.split(':')[1])
  if (!Number.isInteger(slot) || slot < 0 || slot >= w.exercises.length) return
  const queue = sequence(w, slot)
  if (
    !readDraft(f, queue, w.version, now) ||
    !f.options.every((x) => numbers(x.kg)) ||
    f.entries?.some((e) => !validEntry(e))
  )
    return
  return followFields(f)
}
const guideFields =
  'workout version slot move completed at open phase elapsed target interval lead sound follow edited kg reps rir'
function verifyGuide(w, g, now) {
  if (
    !g ||
    !fresh(g.at, now) ||
    !Number.isInteger(g.slot) ||
    g.slot < 0 ||
    g.slot >= w.exercises.length
  )
    return
  if (!recoverPace(g, w, g.slot, now)) return
  if (g.phase === 'review' && !validEntry(g)) return
  return fields(g, guideFields)
}
export function snapshot(profile, w, raw, follow, now) {
  if (
    !validProfile(profile) ||
    !w ||
    w.finished ||
    w.template ||
    !raw ||
    raw.profile !== profile ||
    raw.version !== w.version ||
    !fresh(raw.at, now) ||
    !Number.isInteger(raw.index) ||
    raw.index < 0 ||
    raw.index >= w.exercises.length ||
    w.exercises[raw.index].id !== raw.id ||
    !Number.isInteger(raw.seconds) ||
    raw.seconds < 0 ||
    raw.seconds > 86400
  )
    return
  const live = { ...fields(raw, 'profile version index id seconds at'), running: false }
  if (Number.isInteger(raw.remainder) && raw.remainder > 0 && raw.remainder < 1000)
    live.remainder = raw.remainder
  if (validInput(raw.input)) live.input = fields(raw.input, 'kg reps rir source')
  const stops = validStops(w.exercises, raw.stops).filter((s) => s.input)
  if (stops.length) live.stops = stops
  const guide = verifyGuide(w, raw.guidedDraft, now)
  if (guide) live.guidedDraft = guide
  const verified = verifyFollow(w, follow, now)
  return {
    workout: w.id,
    created: w.created,
    logged: w.exercises.map((e) => [e.id, e.logs.length]),
    live,
    ...(verified ? { follow: verified } : {}),
  }
}
export function decode(profile, w, data, now) {
  if (
    !data ||
    !w ||
    data.workout !== w.id ||
    data.created !== w.created ||
    JSON.stringify(data.logged) !== JSON.stringify(w.exercises.map((e) => [e.id, e.logs.length]))
  )
    return
  const copy = snapshot(profile, w, data.live, data.follow, now)
  if (
    !copy ||
    (data.live.input && !copy.live.input) ||
    (data.live.stops &&
      (!Array.isArray(data.live.stops) || copy.live.stops?.length !== data.live.stops.length)) ||
    (data.live.guidedDraft && !copy.live.guidedDraft) ||
    (data.follow && !copy.follow)
  )
    return
  return copy
}
function keys(store, stem) {
  const out = []
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (k?.startsWith(stem)) out.push(k)
  }
  return out
}
function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
export function removeDeviceDrafts(profile, store = localStorage) {
  if (!validProfile(profile)) return
  for (const key of keys(store, scope(profile))) store.removeItem(key)
}
export function draftStore(store, writer, clock = Date.now) {
  function enabled(p) {
    try {
      return validProfile(p) && store.getItem(preference(p)) === 'yes'
    } catch {
      return false
    }
  }
  function set(p, on) {
    if (!validProfile(p)) throw Error('Reconnect to your training profile first.')
    if (on) store.setItem(preference(p), 'yes')
    else removeDeviceDrafts(p, store)
  }
  function prune() {
    // No browser process runs while the device is asleep. Recheck age on every read.
    const now = clock()
    for (const k of keys(store, namespace)) {
      if (!k.includes('.session.')) continue
      if (!fresh(parse(store.getItem(k))?.live?.at, now)) store.removeItem(k)
    }
  }
  function drop(p, w) {
    if (!validProfile(p) || !w?.id) return
    for (const k of keys(store, prefix(p, w))) {
      const entry = parse(store.getItem(k))
      // An older tab must never erase a newer revision.
      if (!entry || entry.live?.version <= w.version) store.removeItem(k)
    }
  }
  function candidates(p, w) {
    if (!enabled(p) || !w || w.finished || w.template) return []
    const matches = []
    for (const k of keys(store, prefix(p, w))) {
      const raw = store.getItem(k)
      const entry = parse(raw)
      const choice = decode(p, w, entry, clock())
      if (choice) matches.push({ key: k, raw, ...choice })
      else if (!entry || entry.live?.version <= w.version) store.removeItem(k)
    }
    return matches.sort((a, b) => b.live.at - a.live.at)
  }
  function current(p, w, candidate) {
    return (
      enabled(p) &&
      !!w &&
      candidate?.key?.startsWith(prefix(p, w)) &&
      store.getItem(candidate.key) === candidate.raw &&
      decode(p, w, parse(candidate.raw), clock())
    )
  }
  function write(p, w, live, follow, donor) {
    if (!enabled(p)) return false
    const point = snapshot(p, w, live, follow, clock())
    if (!point) return false
    const k = prefix(p, w) + writer
    store.setItem(k, JSON.stringify(point))
    // Consume only the exact copy the user reviewed. Another tab can keep working.
    if (donor && k !== donor.key && current(p, w, donor)) store.removeItem(donor.key)
    return true
  }
  return { enabled, set, write, candidates, current, drop, prune }
}
