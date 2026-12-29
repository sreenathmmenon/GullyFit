import { iso, plus } from './program.mjs'
import { dateLabel } from './appointments.mjs'
import { setType } from './set-types.mjs'

const sets = (n) => n + (n === 1 ? ' set' : ' sets')
const dayOf = (w) => iso(w.updated * 1000)
export function remainingTargets(w) {
  if (!w?.finished || w.template || ['freestyle', 'recorded'].includes(w.plan)) return []
  return w.exercises.flatMap((row, i) => {
    const done = row.logs.length
    if (done >= row.sets || row.logs.some(setType) || row.logs.some((s) => s.source === 'import'))
      return []
    const steps = Array.from({ length: row.sets - done }, (_, n) => {
      const step = row.steps?.[done + n]
      return { number: done + n + 1, kg: step?.kg ?? null, reps: step?.reps ?? row.target }
    })
    return [{ i, id: row.id, done, steps }]
  })
}
export function followUpPlan(w, selection, now = Date.now()) {
  const lines = [],
    indices = []
  for (const { i, id, steps } of remainingTargets(w)) {
    const chosen = steps.filter((s) => selection.has(i + '.' + s.number))
    if (!chosen.length) continue
    const source = w.exercises[i]
    indices.push(i)
    lines.push([
      id,
      chosen.length,
      chosen[0].reps,
      {
        paired: false,
        rest: source.rest ?? null,
        memo: source.memo || '',
        steps: chosen.map(({ kg, reps }) => ({ kg, reps })),
      },
    ])
  }
  if (!lines.length) throw Error('Choose at least one remaining set.')
  for (let i = 0; i < indices.length - 1; i++) {
    const idx = indices[i]
    if (w.exercises[idx].paired && indices[i + 1] === idx + 1) lines[i][3].paired = true
  }
  const title =
    Array.from(w.title.replace(/ · Follow-up$/, ''))
      .slice(0, 47)
      .join('') + ' · Follow-up'
  return {
    id: 'custom',
    title,
    lines,
    rest: w.rest,
    bookDate: plus(iso(now)),
    follow_up: { id: w.id, version: w.version },
  }
}
// Traverse once in each direction. An edited follow-up may have different targets,
// so aggregate actual work only and never turn these totals into a completion score.
export function linkedWork(w, workouts) {
  if (!w.finished) return null
  const records = workouts.filter((r) => r.finished && !r.template)
  const lookup = new Map(records.map((r) => [r.id, r]))
  const next = new Map(records.filter((r) => r.follow_up).map((r) => [r.follow_up.id, r]))
  const seen = new Set([w.id])
  const linked = [w]
  let row = w
  while (row.follow_up && lookup.has(row.follow_up.id)) {
    row = lookup.get(row.follow_up.id)
    if (seen.has(row.id)) return null
    seen.add(row.id)
    linked.unshift(row)
  }
  row = w
  while (next.has(row.id)) {
    row = next.get(row.id)
    if (seen.has(row.id)) return null
    seen.add(row.id)
    linked.push(row)
  }
  if (linked.length < 2) return null
  const logs = linked.flatMap((item) => item.exercises.flatMap((e) => e.logs))
  return {
    count: linked.length,
    sets: logs.length,
    reps: logs.reduce((n, s) => n + s.reps, 0),
    volume: Math.round(logs.reduce((n, s) => n + s.kg * s.reps, 0) * 100) / 100,
  }
}
export function recapLinks(w, { workouts, bookings, b, esc, ic, fmt }) {
  const source = w.follow_up && workouts.find((p) => p.id === w.follow_up.id)
  const child = [...workouts, ...bookings].find((p) => p.follow_up?.id === w.id)
  const original = source
    ? b(
        'summary:' + source.id,
        ic('back') + ' Original workout · ' + fmt(source.updated * 1000),
        'link remSource',
      )
    : ''
  const changed = source && source.version !== w.follow_up.version
  const totals = linkedWork(w, workouts)
  const panel = totals
    ? `<div class="remTotals">
    <strong>Across ${totals.count} linked workouts</strong>
    <div><span>${sets(totals.sets)}</span><span>${totals.reps} reps</span>${totals.volume ? '<span>' + totals.volume.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' kg</span>' : ''}</div>
  </div>`
    : ''
  const from =
    panel +
    original +
    (changed ? '<small class="remWarn">The original workout has since been edited.</small>' : '')
  if (child) {
    const action = child.template
      ? 'calendar:' + child.planned_for
      : child.finished
        ? 'summary:' + child.id
        : 'resume:' + child.id
    const label = child.template
      ? 'Scheduled · ' + dateLabel(child.planned_for)
      : child.finished
        ? 'Finished · ' + fmt(child.updated * 1000)
        : 'In progress'
    return (
      from +
      `<div class="remPanel"><small>Follow-up</small>${b(action, '<span>' + esc(child.title) + '<small>' + label + '</small></span>' + ic('next'), 'remJump')}${child.follow_up.version !== w.version ? '<small class="remWarn">You edited this workout after creating the follow-up. Check the targets before reusing them.</small>' : ''}</div>`
    )
  }
  const pending = remainingTargets(w)
  if (!pending.length) return from
  const count = pending.reduce((n, r) => n + r.steps.length, 0)
  return (
    from +
    `<div class="remPanel"><small>Unfinished work</small>
 <h3>${sets(count)} still in the plan</h3>
 <p>Choose which targets to keep for another day. Your logged sets stay here.</p>
 ${b('remaining:' + w.id, ic('calendar') + ' Plan remaining sets', 'ghost wide')}</div>`
  )
}
export function reviewRemaining(w, { ex, esc, pop, b, ic, edit }) {
  const options = remainingTargets(w)
  const count = options.reduce((n, r) => n + r.steps.length, 0)
  if (!count) throw Error('There are no remaining working targets.')
  const excluded = w.exercises.some(
    (row) =>
      row.logs.length < row.sets &&
      (row.logs.some(setType) || row.logs.some((s) => s.source === 'import')),
  )
  pop(
    'Remaining sets',
    `<section id="remChoose">
 <div class="remHeading"><div><small>${dateLabel(dayOf(w))}</small><strong>${esc(w.title)}</strong></div>
 <button class="link" type="button" id="remAll">Clear all</button></div>
 <p>Only unlogged targets are shown. Select what belongs in your follow-up.</p>
 ${options
   .map(({ i, id, done, steps }) => {
     const e = w.exercises[i]
     const paired = e.paired || w.exercises[i - 1]?.paired
     return `<fieldset><legend>${esc(ex[id][0])}</legend><small>${done} of ${e.sets} logged${paired ? ' · Superset ' + (e.paired ? 'A' : 'B') : ''}</small>${steps.map((s) => `<label><input type="checkbox" data-remaining="${i}.${s.number}" checked><span>Set ${s.number}</span><strong>${s.kg == null ? s.reps + ' reps' : (s.kg === 0 ? 'BW' : s.kg + ' kg') + ' × ' + s.reps}</strong></label>`).join('')}</fieldset>`
   })
   .join('')}
 ${excluded ? '<p>Imported lifts and blocks with drops or failure sets need manual review and are excluded.</p>' : ''}
 <small>One follow-up per workout. Check your date, weights and rest before scheduling. Only the original session counts toward program completion.</small>
 <footer><button type="button" id="remReview" class="primary wide"></button></footer></section>`,
  )
  const panel = document.getElementById('remChoose')
  const all = panel.querySelector('#remAll'),
    review = panel.querySelector('#remReview')
  const inputs = [...panel.querySelectorAll('[data-remaining]')]
  const selection = () => new Set(inputs.filter((el) => el.checked).map((el) => el.dataset.remaining))
  const render = () => {
    const n = selection().size
    all.textContent = n === count ? 'Clear all' : 'Select all'
    review.disabled = !n
    review.innerHTML = (n ? 'Review ' + sets(n) : 'Select sets') + ic('next')
  }
  panel.onchange = render
  all.onclick = () => {
    const check = selection().size !== count
    inputs.forEach((el) => {
      el.checked = check
    })
    render()
  }
  review.onclick = () => edit(followUpPlan(w, selection()))
  render()
}
