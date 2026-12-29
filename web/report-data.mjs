import { iso, local, plus } from './program.mjs'
import { liftLabel } from './lift-languages.mjs'

export const availableReports = (workouts) =>
  workouts
    .filter((w) => w.finished && !w.template && w.exercises.some((e) => e.logs.length))
    .sort((a, b) => a.updated - b.updated)
export function periodRows(workouts, end, days) {
  if (
    ![7, 14, 28, 56].includes(days) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    iso(local(end)) !== end ||
    end > iso(Date.now())
  )
    throw Error('Choose a valid end date through today.')
  const start = plus(end, 1 - days)
  return availableReports(workouts).filter((w) => {
    const date = iso(w.updated * 1000)
    return date >= start && date <= end
  })
}
export const displayNumber = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
export const displayDay = (day) =>
  local(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// No raw workout objects, identifiers, notes or media cross into the renderer.
// Group by exercise identity, even when two names happen to match.
export function reportData(workouts, ex, options = {}) {
  const rows = availableReports(workouts)
  if (!rows.length) throw Error('Select at least one completed session.')
  const {
    dates = false,
    loads = true,
    reserve = false,
    personal = false,
    details = true,
    lang = 'en-IN',
  } = options
  const index = new Map(),
    days = new Set()
  let privateNum = 0,
    sets = 0,
    reps = 0,
    volume = 0
  const sessions = rows.map((w, i) => {
    const day = iso(w.updated * 1000)
    days.add(day)
    const lifts = []
    for (const e of w.exercises) {
      if (!e.logs.length) continue
      const meta = ex[e.id]
      if (!index.has(e.id)) {
        const custom = !meta || !!meta.personal || e.id.startsWith('mine')
        const name =
          custom && (!personal || !meta)
            ? 'Personal exercise ' + ++privateNum
            : liftLabel(e.id, lang) || meta[0]
        index.set(e.id, { name, count: 0, reps: 0, efforts: new Map() })
      }
      const group = index.get(e.id)
      const logged = e.logs.map((s) => {
        if (
          !Number.isInteger(s.reps) ||
          s.reps < 1 ||
          s.reps > 500 ||
          !Number.isFinite(s.kg) ||
          s.kg < 0 ||
          s.kg > 1500
        )
          throw Error('Check the weight and reps in the selected sessions.')
        group.count++
        group.reps += s.reps
        sets++
        reps += s.reps
        const set = { reps: s.reps }
        if (loads) {
          set.kg = s.kg
          volume += Math.round(s.kg * 100) * s.reps
          if (!group.efforts.has(s.kg)) group.efforts.set(s.kg, new Map())
          const trials = group.efforts.get(s.kg)
          trials.set(i, Math.max(trials.get(i) || 0, s.reps))
        }
        if (reserve && ['drop', 'failure'].includes(s.kind)) set.kind = s.kind
        if (reserve && s.rir != null) set.rir = s.rir
        return set
      })
      lifts.push({ name: group.name, logged })
    }
    return { number: i + 1, ...(dates ? { day } : {}), lifts }
  })
  const summary = Array.from(index.values())
    .sort((a, b) => b.count - a.count)
    .map((g) => {
      // Prefer the most frequently repeated load, then the heavier one. Never pick by outcome.
      const match = [...g.efforts]
        .filter(([, log]) => log.size > 1)
        .sort(([k, a], [l, b]) => b.size - a.size || l - k)[0]
      const item = { name: g.name, sets: g.count, reps: g.reps }
      if (match) {
        const [kg, log] = match
        const trials = [...log.entries()]
        const [from, first] = trials[0],
          [to, last] = trials.at(-1)
        item.compare = { kg, first, last, from: from + 1, to: to + 1 }
      }
      return item
    })
  const report = {
    count: rows.length,
    days: days.size,
    sets,
    reps,
    summary,
    reserve: reserve && details,
  }
  if (loads) report.volume = volume / 100
  if (dates) report.range = [...days].map(displayDay)
  if (details) report.sessions = sessions
  return report
}

export function reportPages(report) {
  // Templates bound the number of text rows on a sheet. A full exercise always stays together.
  const pages = []
  for (let i = 0; i < report.summary.length; i += 8)
    pages.push({ kind: 'overview', offset: i, lifts: report.summary.slice(i, i + 8) })
  for (const session of report.sessions || []) {
    let page,
      space = 0
    for (const lift of session.lifts) {
      // Split unusually long exercises (>39 sets) so rows never overflow past the footer.
      const chunkSize = 39
      for (let start = 0; start < lift.logged.length; start += chunkSize) {
        const slice =
          lift.logged.length > chunkSize
            ? {
                name: start === 0 ? lift.name : lift.name + ' (cont.)',
                logged: lift.logged.slice(start, start + chunkSize),
              }
            : lift
        const units = 1 + Math.ceil(slice.logged.length / 3)
        if (units > space) {
          page = {
            kind: 'sets',
            number: session.number,
            day: session.day,
            part: page ? page.part + 1 : 1,
            lifts: [],
          }
          pages.push(page)
          space = 15
        }
        page.lifts.push(slice)
        space -= units
      }
    }
  }
  return pages
}
