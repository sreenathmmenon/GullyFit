import { totals, showPending, showConflict } from './sync-review.mjs'
import { checkFiles, fileMonitor, devicePanel } from './device.mjs'
// Device mode is opt-in. Workouts and the send queue commit in the same IndexedDB transaction.
// Each write has a monotonic version. The exact request in flight survives lost replies.
export const key = 'gf.offline'
const storageFailure = () =>
  Object.assign(Error('The browser could not save this change. Check available device space.'), {
    storage: 'browser',
  })
const stale = 'Your training log changed in another tab. Reload before logging more sets.'
const mismatch =
  'This browser is linked to a different training profile. Keep your device backup before switching.'
const trim = (w) => ({
  ...w,
  title: w.title.trim(),
  note: (w.note || '').trim(),
  exercises: w.exercises.map((x) => ({ ...x, memo: (x.memo || '').trim() })),
})
function diarySnapshot(data) {
  return {
    checkins: data.checkins ?? [],
    habit_defs: data.habit_defs ?? null,
    biometrics: data.biometrics ?? [],
    nutrition_profile: data.nutrition_profile ?? null,
    nutrition_logs: data.nutrition_logs ?? [],
    nutrition_presets: data.nutrition_presets ?? [],
    resolution: data.resolution ?? null,
  }
}
// The same allowlist is used by the browser and by the offline device log.
// Session tokens, provider settings, queue internals and server summaries stay out.
export function trainingBackup(data, scope = 'training') {
  const copy = {
    format: 'GullyFit-1', scope,
    goals: data.goals ?? [], weekly: data.weekly ?? null,
    setups: data.setups ?? null, personal: data.personal ?? [],
    measurements: data.measurements ?? [], timed_sessions: data.timed_sessions ?? [],
    ...diarySnapshot(data),
    workouts: [...data.workouts, ...(data.templates ?? []), ...(data.bookings ?? [])],
    program: data.program ?? null,
  }
  copy.export_counts = Object.fromEntries(Object.entries(copy)
    .filter(([key]) => !['format', 'scope'].includes(key))
    .map(([key, value]) => [key, Array.isArray(value) ? value.length : Number(value != null)]))
  return copy
}

export function initial(data, profile, release) {
  if (!/^[a-f0-9]{32}$/.test(profile)) throw Error('Reconnect to the training server first.')
  return {
    profile,
    release,
    goals: data.goals ?? [],
    weekly: data.weekly ?? null,
    setups: data.setups ?? null,
    personal: data.personal ?? [],
    measurements: data.measurements ?? [],
    timed_sessions: data.timed_sessions ?? [],
    ...diarySnapshot(data),
    program: data.program,
    workouts: data.workouts,
    queue: [],
    flight: null,
    synced: Date.now(),
  }
}
export function applyTraining(device, body, stamp, created = stamp) {
  const original = device.workouts.find((x) => x.id === body.id)
  const link = body.follow_up
  if (original) {
    const detach = original.template && body.template && !body.planned_for && !link
    if (!detach && (original.follow_up?.id !== link?.id || original.follow_up?.version !== link?.version))
      throw Error(stale)
  } else if (link) {
    const source = device.workouts.find(w => w.id === link.id && w.finished)
    if (!source || source.version !== link.version || device.workouts.some(w => w.follow_up?.id === link.id))
      throw Error('Check the latest workout and any existing follow-up before scheduling.')
  }
  const sameSchedule = original && ['planned_for','planned_at','planned_minutes'].every(
    k => (original[k] ?? null) === (body[k] ?? null)
  )
  const starting = original?.template && original.planned_for && !body.template &&
    sameSchedule && !body.program && !body.setup_id
  if (
    (original?.version ?? 0) !== body.version ||
    original?.finished ||
    (original && !starting && !!body.template !== !!original.template) ||
    (original && !original.template && !sameSchedule)
  )
    throw Error(stale)
  if (body.program && !original) {
    const recent = device.workouts.filter((x) => x.program === body.program)
    if (
      device.program?.id !== body.program ||
      recent.some((x) => !x.finished) ||
      (device.program.days &&
        body.slot >= device.program.days.length * (device.program.weeks ?? 4)) ||
      body.slot !== recent.length
    )
      throw Error(stale)
  }
  const value = trim({
    ...body,
    created: starting ? Math.max(stamp, original.updated) : (original?.created ?? created),
    updated: Math.max(stamp, original?.updated || 0),
    version: body.version + 1,
  })
  if (!device.queue.some((x) => x.id === value.id))
    device.queue.push({ id: value.id, base: body.version })
  device.workouts = [value, ...device.workouts.filter((w) => w.id !== value.id)].sort(
    (a, b) => b.updated - a.updated,
  )
  return value
}
// Offline corrections are ordered after the original finished snapshot. Once a
// request may have reached the Mac its exact body stays frozen until acknowledged.
function remember(d, id, version, previous) {
  d.undo = (d.undo || []).filter((r) => r.id !== id)
  if (previous) d.undo.push({ id, version, previous })
}
export function localRevision(d, id) {
  const current = d.workouts.find((w) => w.id === id && w.finished)
  if (!current) throw Error(stale)
  return {
    current,
    previous: d.undo?.find((r) => r.id === id && r.version === current.version)?.previous ?? null,
  }
}
export function stageEdit(d, command, candidate) {
  const { id, version, edit } = command
  const { current, previous } = localRevision(d, id)
  if (version !== current.version || (!edit && !previous)) throw Error(stale)
  const after = edit ? candidate : previous
  if (
    !after?.finished ||
    after.id !== id ||
    after.created !== current.created ||
    after.updated !== current.updated ||
    (after.program ?? null) !== (current.program ?? null) ||
    (after.slot ?? null) !== (current.slot ?? null)
  )
    throw Error(stale)
  const result = { ...structuredClone(after), version: version + 1 }
  let job = d.queue.find((x) => x.id === id)
  if (!job) {
    job = { id, base: version, edits: [] }
    d.queue.push(job)
  } else if (!job.edits) {
    job.frozen = structuredClone(current)
    job.edits = []
  }
  job.edits.push(structuredClone(command))
  remember(d, id, result.version, edit ? current : null)
  d.workouts = d.workouts.map((w) => (w.id === id ? result : w))
  return result
}
// Keep each change in order. A second edit may refer to an unacknowledged first one.
export function stageMeasurement(d, command) {
  if (command.profile !== d.profile) throw Error(mismatch)
  const { day, revision, values, base } = command
  const rows = d.measurements ?? []
  const old = rows.find((r) => r.day === day)
  if ((old?.revision ?? null) !== base || base === revision)
    throw Error('Measurements changed. Reload before editing this date.')
  if (!old && rows.length >= 3650) throw Error('Keep up to 3,650 dates.')
  if (!old && !Object.keys(values).length) throw Error('Enter at least one measurement.')
  const next = rows.filter((r) => r.day !== day)
  if (Object.keys(values).length) next.push({ day, revision, values: structuredClone(values) })
  d.measurements = next.sort((a, b) => b.day.localeCompare(a.day))
  d.queue.push({ id: 'measure:' + revision, measurement: structuredClone(command) })
}
export function stageTimed(d, command) {
  if (command.profile !== d.profile) throw Error(mismatch)
  const { id, revision, base, activity } = command
  const rows = d.timed_sessions ?? []
  const old = rows.find((r) => r.id === id)
  if ((old?.revision ?? null) !== base || base === revision || (!old && !activity))
    throw Error(stale)
  if (!old && rows.length >= 3000) throw Error('Keep up to 3,000 timed sessions.')
  const next = rows.filter((r) => r.id !== id)
  if (activity) next.unshift({ id, revision, activity: structuredClone(activity) })
  d.timed_sessions = next
  d.queue.push({ id: 'timed:' + revision, timed: structuredClone(command) })
}
export function outgoing(device) {
  if (device.flight) return device.flight
  const job = device.queue[0]
  if (!job) return null
  if (job.timed) {
    device.flight = { profile: device.profile, timed: job.timed }
    return device.flight
  }
  if (job.measurement) {
    device.flight = { profile: device.profile, measurement: job.measurement }
    return device.flight
  }
  if (job.edits?.length && !job.frozen) {
    const correction = job.edits[0]
    if (correction.id !== job.id || correction.version !== job.base) throw Error(stale)
    device.flight = {
      profile: device.profile,
      correction,
      workout: { id: job.id, version: correction.version + 1 },
    }
    return device.flight
  }
  const { updated, created, ...workout } =
    job.frozen ?? device.workouts.find((w) => w.id === job.id)
  device.flight = { profile: device.profile, base: job.base, updated, created, workout }
  return device.flight
}
export function accept(device, reply) {
  const job = device.queue[0],
    sent = device.flight
  if (sent?.timed) {
    if (
      sent.profile !== device.profile ||
      !job?.timed ||
      job.timed.id !== reply.id ||
      sent.timed.id !== reply.id ||
      job.timed.revision !== reply.revision ||
      sent.timed.revision !== reply.revision
    )
      throw Error(stale)
    device.queue.shift()
    device.flight = null
    device.synced = Date.now()
    return
  }
  if (sent?.measurement) {
    if (
      sent.profile !== device.profile ||
      !job?.measurement ||
      reply.revision !== sent.measurement.revision ||
      reply.day !== sent.measurement.day ||
      job.measurement.revision !== reply.revision
    )
      throw Error(stale)
    device.queue.shift()
    device.flight = null
    device.synced = Date.now()
    return
  }
  if (
    !sent ||
    sent.profile !== device.profile ||
    reply.id !== sent.workout.id ||
    reply.version !== sent.workout.version ||
    job.id !== reply.id
  )
    throw Error(stale)
  const current = device.workouts.find((w) => w.id === job.id)
  if (!current) throw Error(stale)
  if (sent.correction) {
    if (
      !reply.finished ||
      reply.updated !== current.updated ||
      reply.created !== current.created ||
      job.edits?.[0]?.version !== sent.correction.version
    )
      throw Error(stale)
    job.edits.shift()
    if (current.version === reply.version)
      device.workouts = device.workouts.map((w) => (w.id === job.id ? reply : w))
  } else if (job.frozen?.version === reply.version) delete job.frozen
  if (current.version === reply.version) device.queue.shift()
  else job.base = reply.version
  device.flight = null
  device.synced = Date.now()
}
// Only expand defaults the training server writes to storage. Keep unknown
// fields and array order. A mismatch must take the normal server conflict path.
function storedWorkout(row) {
  const w = JSON.parse(JSON.stringify(row))
  return {
    follow_up: null,
    planned_for: null,
    planned_at: null,
    planned_minutes: null,
    setup_id: null,
    time_plan: null,
    note: '',
    effort: '',
    finished: false,
    template: false,
    program: null,
    cursor: null,
    rest_until: 0,
    slot: null,
    ...w,
    ...(w.time_plan && { time_plan: { priorities: [], ...w.time_plan } }),
    exercises: w.exercises.map((x) => ({
      warmups: [],
      progression: null,
      paired: false,
      rest: null,
      memo: '',
      ...x,
      steps: (x.steps ?? []).map((step) => ({ kg: null, ...step })),
      logs: (x.logs ?? []).map((set) => ({ rir: null, source: 'manual', ...set })),
    })),
  }
}
function sameValue(a, b) {
  if (a === b) return true
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && sameValue(a[k], b[k]))
  )
}
function confirmSnapshot(device, rows) {
  const sent = device.flight,
    job = device.queue[0]
  if (
    !sent?.workout ||
    sent.correction ||
    sent.profile !== device.profile ||
    !job ||
    job.id !== sent.workout.id ||
    job.base !== sent.base
  )
    return
  const saved = rows.find((w) => w.id === job.id)
  if (
    !saved ||
    saved.version !== sent.workout.version ||
    saved.created !== sent.created ||
    saved.updated !== sent.updated
  )
    return
  const expected = { ...sent.workout, created: sent.created, updated: sent.updated }
  if (sameValue(storedWorkout(expected), storedWorkout(saved))) accept(device, saved)
}
// Allow only aligned active sessions with identical non-set content. Ignore
// the revision and update timestamp, but preserve all other metadata, including
// sources, notes, the plan and any fields introduced by a newer client.
export function choicesFor(device, server) {
  const job = device.queue[0]
  if (
    !server ||
    !job ||
    job.timed ||
    job.measurement ||
    job.edits ||
    server.id !== job.id ||
    server.finished ||
    server.template ||
    server.version <= job.base
  )
    return null
  const here = device.workouts.find((w) => w.id === job.id)
  if (!here || here.finished || here.template || !Number.isSafeInteger(server.version)) return null
  const strip = (w) => {
    const row = storedWorkout(w)
    delete row.updated
    delete row.version
    for (const x of row.exercises)
      for (const set of x.logs) {
        delete set.kg
        delete set.reps
        delete set.rir
        delete set.kind
      }
    return row
  }
  if (!sameValue(strip(here), strip(server))) return null
  const picks = []
  here.exercises.forEach((row, i) =>
    row.logs?.forEach((a, j) => {
      const b = server.exercises[i].logs[j]
      if (
        a.reps !== b.reps ||
        a.kg !== b.kg ||
        (a.rir ?? null) !== (b.rir ?? null) ||
        (a.kind || 'normal') !== (b.kind || 'normal')
      )
        picks.push([i, j])
    }),
  )
  return picks.length ? picks : null
}
export function stageChoices(d, fresh, review, picks) {
  if (d.profile !== fresh.profile || d.profile !== review.profile) throw Error(mismatch)
  const here = d.workouts.find((w) => w.id === review.here.id)
  const server = fresh.workouts.find((w) => w.id === review.here.id)
  if (
    !sameValue(here, review.here) ||
    !sameValue(server, review.server) ||
    !sameValue(d.queue[0], review.job)
  )
    throw Error(stale)
  const slots = choicesFor(d, server)
  if (!slots || slots.length !== picks.length || picks.some((x) => x !== 'device' && x !== 'mac'))
    throw Error('Choose a value for every highlighted set.')
  const result = structuredClone(here)
  for (const [n, [i, j]] of slots.entries()) {
    if (picks[n] === 'mac')
      result.exercises[i].logs[j] = structuredClone(server.exercises[i].logs[j])
  }
  result.version = Math.max(here.version, server.version) + 1
  if (!Number.isSafeInteger(result.version) || result.version - server.version > 100000)
    throw Error(stale)
  result.updated = Math.max(here.updated, server.updated, Math.floor(Date.now() / 1000))
  d.workouts = d.workouts.map((w) => (w.id === result.id ? result : w))
  d.queue[0] = { id: result.id, base: server.version }
  d.flight = null
  return d
}

export function reconcile(device, data, profile) {
  if (device.profile !== profile || (data.profile && data.profile !== profile))
    throw Error(mismatch)
  confirmSnapshot(device, data.workouts)
  const ids = new Set(device.queue.map((q) => q.id))
  const changed = device.workouts.filter((w) => ids.has(w.id))
  device.workouts = changed
    .concat(data.workouts.filter((w) => !ids.has(w.id)))
    .sort((a, b) => b.updated - a.updated)
  if (device.undo?.length)
    device.undo = device.undo.filter((r) =>
      device.workouts.some((w) => w.id === r.id && w.version === r.version),
    )
  Object.assign(device, diarySnapshot(data))
  device.goals = data.goals ?? []
  device.weekly = data.weekly ?? null
  device.setups = data.setups ?? null
  device.personal = data.personal ?? []
  const pendingTimed = new Set(device.queue.filter((q) => q.timed).map((q) => q.timed.id))
  device.timed_sessions = (device.timed_sessions ?? [])
    .filter((r) => pendingTimed.has(r.id))
    .concat((data.timed_sessions ?? []).filter((r) => !pendingTimed.has(r.id)))
  const pending = new Set(device.queue.filter((q) => q.measurement).map((q) => q.measurement.day))
  device.measurements = (device.measurements ?? [])
    .filter((r) => pending.has(r.day))
    .concat((data.measurements ?? []).filter((r) => !pending.has(r.day)))
    .sort((a, b) => b.day.localeCompare(a.day))
  if (!changed.length) {
    device.program = data.program
    device.synced = Date.now()
  }
  return device
}
let store
const openDB = () =>
  (store ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('gullyfit-workouts', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('training')
    req.onerror = () => {
      store = null
      reject(storageFailure())
    }
    req.onsuccess = () => {
      req.result.onclose = () => {
        store = null
      }
      resolve(req.result)
    }
  }))
async function local(fn = null) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('training', fn ? 'readwrite' : 'readonly')
    const obj = tx.objectStore('training'),
      req = obj.get('log')
    let data, why
    req.onsuccess = () => {
      data = req.result
      if (!fn) return
      try {
        data = fn(data)
        if (data === undefined) obj.delete('log')
        else obj.put(data, 'log')
      } catch (e) {
        why = e
        tx.abort()
      }
    }
    tx.onabort = () => reject(why && why.name !== 'QuotaExceededError' ? why : storageFailure())
    tx.oncomplete = () => resolve(data)
  })
}
export async function clearOffline({ discardPending = false, clearDrafts = false } = {}) {
  const priorProfile = localStorage.getItem(key)
  const drafts = clearDrafts && priorProfile ? await import('./workout-drafts.mjs') : null
  if (typeof indexedDB !== 'undefined')
    await local((d) => {
      if (!discardPending && d?.queue?.length)
        throw Error('Sync the remaining workouts before removing your copy.')
      return undefined
    })
  if (drafts) {
    drafts.removeDeviceDrafts(priorProfile)
    try {
      sessionStorage.removeItem('gf.live.timed.' + priorProfile)
    } catch {}
  }
  localStorage.removeItem(key)
  localStorage.removeItem('gf.recheck')
  const registration = await navigator.serviceWorker?.getRegistration('/')
  if (registration?.active?.scriptURL.endsWith('/gym-offline.js')) await registration.unregister()
  if (typeof caches !== 'undefined')
    for (const k of await caches.keys())
      if (k.startsWith('gf-training-') || k === 'gf-cues-v1') await caches.delete(k)
}
async function install() {
  if (!navigator.serviceWorker || !navigator.locks || !window.indexedDB || !window.caches)
    throw Error('Offline training requires a compatible browser on localhost or HTTPS.')
  const r = await fetch('/offline-manifest', { cache: 'no-store' })
  if (!r.ok) throw Error('Cannot reach the app files.')
  const release = await r.json()
  const reg = await navigator.serviceWorker.register('/gym-offline.js', {
    scope: '/',
    updateViaCache: 'none',
  })
  const worker = reg.installing || reg.waiting || reg.active
  if (!worker) throw Error('Could not install offline training.')
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => done(Error('Download timed out. Reconnect and try again.')),
      120000,
    )
    function done(err) {
      clearTimeout(timer)
      worker.removeEventListener('statechange', inspect)
      err ? reject(err) : resolve()
    }
    function inspect() {
      if (worker.state === 'activated') done()
      if (worker.state === 'redundant')
        done(Error('Download interrupted. Check available disk space and retry.'))
    }
    worker.addEventListener('statechange', inspect)
    inspect()
  })
  let report = await checkFiles('verify')
  if (report.revision !== release.revision)
    throw Error('The download has changed. Reconnect and retry.')
  if (report.missing || report.damaged) report = await checkFiles('repair')
  if (report.revision !== release.revision || report.missing || report.damaged)
    throw Error('Offline files are incomplete. Reconnect to download them again.')
  return release
}
export function offlineLog({ b, pop, notice, online, selection, exercise }) {
  const $ = (id) => document.getElementById(id)
  let profile,
    enabled = !!localStorage.getItem(key),
    issue = '',
    busy = false,
    network = true,
    macProblem = '',
    device = null
  let readiness = 'checking'
  const monitor = fileMonitor(
    (result) => {
      readiness = !result || result.missing || result.damaged ? 'repair' : 'ok'
      render()
    },
    async () => {
      await install()
      return checkFiles('verify')
    },
  )
  let active = null,
    showSaving = false,
    waitBadge
  function render() {
    const bar = $('syncStatus'),
      n = device?.queue?.length || 0
    if (!bar) return
    const filesNeedCare = readiness === 'repair'
    const text = macProblem
      ? 'Mac save delayed'
      : issue
        ? 'Device log needs review'
        : filesNeedCare
          ? 'Check offline files'
          : !network
            ? 'Offline training'
            : n
              ? 'Saving to Mac…'
              : readiness === 'ok'
                ? 'Ready offline'
                : 'Checking offline files…'
    if (!n || !network || issue) {
      clearTimeout(waitBadge)
      waitBadge = null
      showSaving = false
    } else if (!waitBadge) {
      waitBadge = setTimeout(() => {
        showSaving = true
        render()
      }, 700)
    }
    bar.hidden = !enabled || (!issue && !filesNeedCare && network && !showSaving)
    bar.innerHTML = bar.hidden
      ? ''
      : b(
          'offlineInfo',
          '<i></i>' +
            text +
            '<span>' +
            (n
              ? n +
                (device.queue.some((q) => q.measurement || q.timed)
                  ? n === 1
                    ? ' change'
                    : ' changes'
                  : n === 1
                    ? ' workout'
                    : ' workouts') +
                ' on device'
              : 'Saved on device') +
            ' ›</span>',
          'syncBadge',
        )
    const shortcut = $('offlineBtn')
    if (shortcut) {
      shortcut.classList.toggle('enabled', enabled && readiness === 'ok')
      shortcut.classList.toggle('needsRepair', enabled && filesNeedCare)
      shortcut.setAttribute('aria-label', enabled ? text : 'Offline training')
      shortcut.title = enabled ? text : 'Offline training'
    }
    if (
      $('downloadPack') &&
      !$('downloadPack').hidden &&
      !$('downloadPack').textContent.startsWith('Saving cue')
    ) {
      $('downloadPack').disabled = !network
      describePack(false)
    }
    if ($('deviceCount') && device) {
      $('deviceCount').textContent = totals(device)
      showPending($('devicePending'), device, exercise)
    }
    if ($('networkState'))
      $('networkState').textContent =
        macProblem ||
        issue ||
        (busy
          ? 'Syncing your training log…'
          : n
            ? 'Stored on this device. ' +
              n +
              ' record' +
              (n > 1 ? 's' : '') +
              ' waiting for the Mac.'
            : !network
              ? 'Offline. Changes will sync when the server returns.'
              : 'All saved workouts are on this device and the Mac.' +
                (device?.measurements?.length ? ' Measurements synced.' : ''))
  }
  function ensure(d) {
    if (!d || !enabled || d.profile !== localStorage.getItem(key))
      throw Error('Device copy unavailable. Reload with the server connected.')
    return d
  }
  const asHistory = (d, ready) => ({
    profile: d.profile,
    ...diarySnapshot(d),
    goals: d.goals ?? [],
    weekly: d.weekly ?? null,
    setups: d.setups ?? null,
    personal: d.personal ?? [],
    measurements: d.measurements ?? [],
    timed_sessions: d.timed_sessions ?? [],
    workouts: d.workouts,
    program: d.program,
    ready,
  })
  const serialized = (fn) => navigator.locks.request('gf-sync', fn)
  async function check() {
    const result = await online('training')
    if (!result.profile) throw Error('Update the training server first.')
    profile = result.profile
    return result
  }
  async function load() {
    if (!enabled) return check()
    return serialized(async () => {
      const snapshot = await local()
      if (!snapshot) {
        const fresh = await check()
        enabled = false
        localStorage.removeItem(key)
        notice('Browser copy unavailable. Loaded the Mac log. Download again to work offline.')
        return fresh
      }
      device = ensure(snapshot)
      if (navigator.onLine === false) {
        network = false
        render()
        return asHistory(device, false)
      }
      try {
        const fresh = await check()
        device = await local((d) => reconcile(ensure(d), fresh, profile))
        network = true
        issue = ''
        macProblem = ''
        return asHistory(device, fresh.ready)
      } catch (e) {
        if (e.storage === 'mac') macProblem = e.message
        else if (!e.network) issue = e.message
        network = false
        return asHistory(device, false)
      } finally {
        render()
      }
    })
  }
  async function transmit() {
    busy = true
    render()
    try {
      let checked = !network || !profile
      if (checked) {
        const fresh = await check()
        device = await local((d) => reconcile(ensure(d), fresh, profile))
      }
      if (profile !== device?.profile) throw Error(mismatch)
      while (enabled) {
        // A different tab may have lost its reply since our last refresh.
        // Inspect the shared queue under the same lock before claiming a save.
        let verify = false
        device = await local((d) => {
          ensure(d)
          verify = !checked && !!d.flight?.workout && !d.flight.correction
          if (!verify) outgoing(d)
          return d
        })
        if (verify) {
          const fresh = await check()
          device = await local((d) => reconcile(ensure(d), fresh, profile))
          checked = true
          continue
        }
        if (!device.flight) break
        const reply = device.flight.timed
          ? await online('training/timed', device.flight.timed, 'PUT', device.profile)
          : device.flight.measurement
            ? await online('training/measurements', device.flight.measurement, 'PUT', device.profile)
            : device.flight.correction
              ? await online('training/correction', device.flight.correction, 'POST', device.profile)
              : await online('training/sync', device.flight, 'PUT', device.profile)
        device = await local((d) => {
          accept(ensure(d), reply)
          return d
        })
        render()
      }
      network = true
      issue = ''
      macProblem = ''
    } catch (e) {
      macProblem = e.storage === 'mac' ? e.message : ''
      if (e.network || macProblem) network = false
      else issue = e.message
    } finally {
      busy = false
      render()
    }
  }
  function sync(force = false) {
    if (!enabled || (!force && (issue || navigator.onLine === false))) return
    if (!active)
      active = serialized(transmit).finally(() => {
        active = null
        if (enabled && network && !issue && device?.queue.length) setTimeout(() => sync(), 100)
      })
    return active
  }
  async function write(body, period = null) {
    if (period) {
      if (
        !body.finished ||
        body.version ||
        body.program ||
        body.template ||
        body.plan !== 'recorded' ||
        period.created > period.updated ||
        period.updated > Math.floor(Date.now() / 1000)
      )
        throw Error('Check the recorded session time.')
      if (!enabled) {
        const workout = trim({ ...body, version: 1 })
        const ack = await online('training/sync', { workout, profile, base: 0, ...period }, 'PUT')
        if (ack?.id !== workout.id || ack.version !== 1)
          throw Object.assign(Error('Workout save was not confirmed.'), { network: true })
        return { ...workout, ...period }
      }
    }
    if (!enabled) return online('training', body, 'PUT', profile)
    let result
    device = await local((d) => {
      ensure(d)
      if (issue)
        throw Error('Sync needs attention. Open the device log before making more changes.')
      result = applyTraining(
        d,
        body,
        period?.updated ?? Math.floor(Date.now() / 1000),
        period?.created,
      )
      return d
    })
    render()
    if (network) void sync()
    return result
  }
  // Save only selected catalogue cues, never microphone input or general API traffic.
  const packCache = 'gf-cues-v1'
  const cueURL = (move, lang) =>
    '/saved-cue/' + lang + '/' + move + '?line=' + encodeURIComponent(exercise(move)[3])
  function describePack(done) {
    $('packDetails').textContent = done
      ? 'Use Hear cue in this workout, even with the server offline.'
      : network
        ? 'Sarvam converts the exercise instructions to speech using API credits. No notes or weights are sent.'
        : 'Reconnect to download missing cues.'
  }
  async function packInfo() {
    const button = $('downloadPack')
    if (!button) return
    const choice = selection()
    const cache = await caches.open(packCache)
    const saved = await Promise.all(choice.ids.map((id) => cache.match(cueURL(id, choice.lang))))
    if (!button.isConnected) return
    const have = saved.filter(Boolean).length
    $('packTitle').textContent = choice.name + ' coaching'
    $('packNote').textContent =
      have + ' of ' + choice.ids.length + ' cues on device · ' + choice.title
    const done = have === choice.ids.length
    button.hidden = done
    button.disabled = !network
    describePack(done)
    if (!done)
      button.textContent =
        'Save ' +
        (choice.ids.length - have) +
        ' ' +
        choice.name +
        ' ' +
        (choice.ids.length - have === 1 ? 'cue' : 'cues')
  }
  async function downloadPack() {
    const button = $('downloadPack')
    const { ids, lang } = selection()
    const cache = await caches.open(packCache)
    let saved = 0
    try {
      for (const move of ids) {
        if (!button.isConnected) return
        const target = cueURL(move, lang)
        if (!(await cache.match(target))) {
          button.textContent = 'Saving cue ' + (saved + 1) + ' of ' + ids.length + '…'
          const { text } = await online('training/guide', { move, lang })
          if (!button.isConnected) return
          const audio = await online('training/audio', { move, lang })
          if (!button.isConnected) return
          if (!(audio instanceof Blob) || !audio.size || !text)
            throw Error('Invalid audio response.')
          const head = new Uint8Array(await audio.slice(0, 12).arrayBuffer())
          if (
            String.fromCharCode(...head.slice(0, 4)) !== 'RIFF' ||
            String.fromCharCode(...head.slice(8)) !== 'WAVE'
          )
            throw Error('Unavailable audio format.')
          await cache.put(
            target,
            new Response(audio, {
              headers: { 'Content-Type': 'audio/wav', 'X-Cue': encodeURIComponent(text) },
            }),
          )
        }
        saved++
      }
      if (button.isConnected) notice('Offline coaching ready')
    } finally {
      if (button.isConnected) await packInfo()
    }
  }
  async function revisionRequest(path, body, method, after) {
    const get = path.startsWith('training/revision/')
    const id = get ? path.split('/').at(-1) : body.id
    if (issue) throw Error('Review the device log before editing a workout.')
    return serialized(async () => {
      const localCopy = ensure(await local())
      if (issue) throw Error('Review the device log before editing a workout.')
      const queued = localCopy.queue.some((x) => x.id === id)
      if (network && !queued) {
        try {
          const current = await check()
          if (current.profile !== localCopy.profile) throw Error(mismatch)
          const response = await online(path, body, method)
          const result = get ? response.current : response
          if (result.id !== id || !result.finished) throw Error(stale)
          device = await local((d) => {
            ensure(d)
            const prior = d.workouts.find((w) => w.id === id)
            if (
              !prior ||
              !prior.finished ||
              prior.version > result.version ||
              d.queue.some((x) => x.id === id)
            )
              throw Error(stale)
            if (get) remember(d, id, result.version, response.previous)
            else if (body.version === prior.version)
              remember(d, id, result.version, body.edit ? prior : null)
            d.workouts = d.workouts.map((w) => (w.id === id ? result : w))
            return d
          })
          return response
        } catch (e) {
          if (!e.network && e.storage !== 'mac') throw e
          network = false
          macProblem = e.storage === 'mac' ? e.message : ''
          render()
        }
      }
      if (get) return localRevision(localCopy, id)
      let result
      device = await local((d) => {
        ensure(d)
        result = stageEdit(d, body, after)
        return d
      })
      render()
      if (network) void sync()
      return result
    })
  }
  async function other(path, body, method, after) {
    if (!enabled) return online(path, body, method)
    if (path === 'training/timed') {
      device = await local((d) => {
        ensure(d)
        if (issue) throw Error('Review your device log before saving more changes.')
        stageTimed(d, body)
        return d
      })
      render()
      if (network) void sync()
      return { id: body.id, revision: body.revision }
    }
    if (path === 'training/measurements') {
      device = await local((d) => {
        ensure(d)
        if (issue) throw Error('Review your device log before saving more changes.')
        stageMeasurement(d, body)
        return d
      })
      render()
      if (network) void sync()
      return { revision: body.revision, day: body.day }
    }
    if (path.startsWith('training/revision/') || path === 'training/correction')
      return revisionRequest(path, body, method, after)
    const transfer = ['training/history', 'training/imports', 'training/undo-import'].includes(path)
    if (
      transfer ||
      path === 'training/goals' ||
      path === 'training/weekly' ||
      path === 'training/setups' ||
      path === 'training/movements' ||
      path === 'program' ||
      path === 'training/restore' ||
      method === 'DELETE'
    ) {
      await sync(true)
      if (issue || !network || device.queue.length)
        throw Error(
          'Reconnect and sync your workouts before changing exercises, setups, goals, scheduling or history.',
        )
      return serialized(async () => {
        const snapshot = ensure(await local())
        if (snapshot.queue.length) throw Error(stale)
        const current = await check()
        if (current.profile !== snapshot.profile) throw Error(mismatch)
        const result = await online(path, body, method)
        if (transfer && !result.batch && path !== 'training/undo-import') return result
        const refresh = transfer ? await check() : null
        device = await local((d) => {
          ensure(d)
          if (refresh) return reconcile(d, refresh, refresh.profile)
          if (path === 'training/goals') d.goals = result
          if (path === 'training/weekly') d.weekly = result
          if (path === 'training/setups') d.setups = result
          if (path === 'training/movements') d.personal = result
          if (path === 'program') d.program = result
          if (method === 'DELETE') {
            const id = path.split('/').at(-1)
            d.workouts = d.workouts.filter((w) => w.id !== id)
            if (d.undo) d.undo = d.undo.filter((r) => r.id !== id)
          }
          return d
        })
        return result
      })
    }
    if ((path === 'training/guide' || path === 'training/audio') && body) {
      const cached = await (await caches.open(packCache)).match(cueURL(body.move, body.lang))
      if (cached)
        return path === 'training/audio'
          ? cached.blob()
          : { text: decodeURIComponent(cached.headers.get('X-Cue')) }
    }
    if (!network) throw Error('This feature uses Sarvam. Reconnect or use manual entry.')
    return online(path, body, method)
  }
  async function offlineInfo() {
    if (!enabled) {
      pop(
        'Offline training',
        '<p>Keep your workouts available when the Mac server is unreachable. Log sets, use videos and 3D guides and follow your program. Sarvam voice and search need a connection.</p><p>This saves <span id="offlineEstSize">the app files</span> plus a plain copy of your training history, personal exercises, timed sessions, body measurements, setups, goals, routines and notes in this browser. Only enable it on your own device.</p><small>Changes sync while GullyFit is open. Keep your browser data until sync completes.</small><div class="actions">' +
          b('enableOffline', 'Download for offline use', 'primary', 'id="startCache"') +
          b('linkedDevices','Linked devices','ghost') +
          '</div>',
      )
      fetch('/offline-manifest', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((info) => {
          const el = $('offlineEstSize')
          if (el && info?.size)
            el.textContent = 'about ' + Math.ceil(info.size / 1048576) + ' MB of app files'
        })
        .catch(() => {})
      return
    }
    device = ensure(await local())
    const pack = selection()?.ids.length
      ? '<section class="cuePack"><h3 id="packTitle">Spoken cues</h3><p id="packNote"></p><small id="packDetails"></small>' +
        b('downloadPack', 'Save coaching cues', 'ghost', 'id="downloadPack"') +
        '</section>'
      : ''
    pop(
      'Offline training',
      '<p id="networkState" aria-live="polite"></p><div id="devicePending"></div><div class="deviceStats"><b id="deviceCount"></b><b id="dfSize">' +
        Math.ceil(device.release.size / 1048576) +
        ' MiB of files</b></div>' +
        devicePanel +
        pack +
        '<small>Voice logging, searches and schedule edits need a connection. Keep browser data until sync finishes. Backups include timed sessions, notes and body measurements.</small><div class="actions">' +
        b('retryDevice', 'Sync now', 'primary') +
        b('linkedDevices','Linked devices','ghost') +
        b('backupDevice', 'Back up device log', 'ghost') +
        '</div>' +
        (issue
          ? b('resolveDevice', 'Review conflict', 'link deviceLink')
          : b('stopDevice', 'Remove offline copy', 'link deviceLink')),
    )
    render()
    monitor.panel()
    await packInfo()
  }
  function download(d) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(trainingBackup(d, 'device')),
        ],
        {
          type: 'application/json',
        },
      ),
    )
    link.download = 'GullyFit-device-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 4000)
  }
  const actions = {
    offlineInfo,
    downloadPack,
    async enableOffline() {
      const btn = $('startCache')
      btn.textContent = 'Downloading exercise videos…'
      try {
        const fresh = await check()
        if (!btn.isConnected) return
        const release = await install()
        if (!btn.isConnected) {
          if (!localStorage.getItem(key)) await clearOffline()
          return
        }
        await serialized(async () => {
          const current = await check()
          if (current.profile !== fresh.profile) throw Error(mismatch)
          device = await local((d) => {
            if (d?.queue?.length)
              throw Error('A device log is already waiting to sync. Reload first.')
            return initial(current, profile, release)
          })
          localStorage.setItem(key, profile)
          enabled = true
          network = true
        })
        render()
        await offlineInfo()
        notice('Offline training ready')
      } catch (e) {
        if (!localStorage.getItem(key) && !enabled) {
          const prior = await local().catch(() => null)
          if (!prior?.queue?.length) await clearOffline().catch(() => {})
        }
        throw e
      } finally {
        btn.textContent = 'Download for offline use'
      }
    },
    async retryDevice() {
      await sync(true)
      await offlineInfo()
    },
    async backupDevice() {
      download(ensure(await local()))
    },
    async stopDevice() {
      if (ensure(await local()).queue.length)
        throw Error('Sync the remaining workouts before removing your copy.')
      pop(
        'Remove offline copy?',
        '<p>Your Mac keeps the saved workouts. This removes downloaded training files, the browser copy of your log and recovery drafts for this profile.</p>' +
          b('clearDevice', 'Remove from browser', 'primary'),
      )
    },
    async clearDevice() {
      await serialized(async () => {
        if (ensure(await local()).queue.length) throw Error('Sync changes first.')
        await clearOffline({ clearDrafts: true })
      })
      location.reload()
    },
    async saveSetChoices() {
      const box = $('syncCompare')
      const review = box?.review
      if (!review) return
      const picks = Array.from(
        box.querySelectorAll('tr.different'),
        (tr) => tr.querySelector('input:checked')?.value,
      )
      if (picks.some((x) => !x)) throw Error('Select one value per highlighted set.')
      await serialized(async () => {
        const fresh = await check()
        if (!box.isConnected) throw Error(stale)
        device = await local((d) => {
          if (!box.isConnected) throw Error(stale)
          return stageChoices(ensure(d), fresh, review, picks)
        })
      })
      // Re-open against the new revision before the next set. On restart
      // normal sync will re-check the profile and enforce the Mac revision.
      location.reload()
    },
    async resolveDevice() {
      pop(
        'Review conflict',
        '<p id="conflictText"></p><section id="syncCompare" hidden></section><p id="gfReplaceWarning">Back up this device first. You can restore the file into an empty profile. Using the Mac copy discards all pending changes and local recovery drafts.</p><div class="actions">' +
          b('backupDevice', 'Back up device log', 'primary') +
          b('retryDevice', 'Retry', 'ghost') +
          '</div>' +
          b('chooseServer', 'Use the Mac copy…', 'link deviceLink'),
      )
      $('conflictText').textContent = issue
      const box = $('syncCompare')
      const id = device?.queue[0]?.id
      if (!id || device.queue[0].timed || device.queue[0].measurement) return
      box.hidden = false
      box.textContent = 'Checking saved sets…'
      try {
        const fresh = await online('training')
        const d = ensure(await local())
        if (!box.isConnected) return
        if (d.profile !== fresh.profile) {
          box.textContent = 'Switch back to the linked profile to compare sets.'
          return
        }
        const here = d.workouts.find((w) => w.id === id)
        if (!here || id !== d.queue[0]?.id) {
          box.textContent = 'The device log changed. Retry before choosing a copy.'
          return
        }
        const server = fresh.workouts.find((w) => w.id === id)
        const canPick = !!choicesFor(d, server)
        showConflict(box, here, server, exercise, canPick)
        if (canPick) {
          box.review = { profile: d.profile, here, server, job: d.queue[0] }
          box.insertAdjacentHTML(
            'beforeend',
            b('saveSetChoices', 'Save selections & reopen', 'primary', 'disabled'),
          )
          const submit = box.querySelector('button')
          box.onchange = () => {
            submit.disabled =
              box.querySelectorAll('tr.different').length !==
              box.querySelectorAll('input:checked').length
          }
          $('gfReplaceWarning').textContent =
            'Back up this device to keep the original values. Replacing the entire device log discards all pending changes and local recovery drafts.'
          document.querySelector('[data-do="chooseServer"]').textContent =
            'Replace entire device log…'
        }
      } catch {
        box.textContent = 'Connect to the Mac to compare saved sets.'
      }
    },
    chooseServer() {
      pop(
        'Replace device log?',
        '<p>Any timed sessions, workouts and measurements waiting to sync will be lost on this device. Save your backup first.</p><div class="actions">' +
          b('backupDevice', 'Back up device log', 'ghost') +
          b('replaceDevice', 'Replace with Mac copy', 'primary') +
          '</div>',
      )
    },
    async replaceDevice() {
      await serialized(async () => {
        await check()
        await clearOffline({ discardPending: true, clearDrafts: true })
      })
      location.reload()
    },
  }
  const retry = () => {
    if (enabled && !document.hidden && !issue) void sync()
  }
  if (enabled) void monitor.start()
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (enabled) monitor.changed()
  })
  window.addEventListener('offline', () => {
    if (!enabled) return
    network = false
    render()
  })
  // The browser can announce connectivity before the Mac is reachable. Give
  // queued work one early retry, then fall back to the normal network check.
  let reconnect
  window.addEventListener('online', async () => {
    clearTimeout(reconnect)
    if (!enabled || document.hidden || issue) return
    await sync()
    if (!network && !macProblem && !issue && device?.queue.length) {
      reconnect = setTimeout(() => {
        if (!network && !macProblem && device?.queue.length) retry()
      }, 1200)
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (!network || device?.queue.length) retry()
  })
  window.addEventListener('storage', (e) => {
    if (e.key === key && e.newValue !== e.oldValue) location.reload()
  })
  setInterval(() => {
    if (!network || device?.queue.length) retry()
  }, 12000)
  async function savedCue(move, code) {
    if (!enabled || !('caches' in window)) return ''
    const cue = await caches.match(cueURL(move, code), { cacheName: packCache })
    const text = cue?.headers.get('X-Cue')
    return text ? decodeURIComponent(text) : ''
  }
  return { actions, load, write, other, render, sync, savedCue, enabled: () => enabled }
}
