import { activeRows } from './time-plan.mjs'
import { suffix } from './set-types.mjs'

// Keep time-plan exclusions separate from sets left open on the active plan.
export function finishTotals(work) {
  const rows = activeRows(work).map((r, i) => ({
    id: r.id,
    logs: r.logs,
    expected: r.sets,
    left: Math.max(0, r.sets - r.logs.length),
    omitted: Math.max(0, work.exercises[i].sets - r.sets),
  }))
  const sum = (fn) => rows.reduce((n, r) => n + fn(r), 0)
  return {
    rows,
    done: sum((r) => r.logs.length),
    planned: sum((r) => r.expected),
    left: sum((r) => r.left),
    omitted: sum((r) => r.omitted),
  }
}
export function pendingEntry({ entry, edit, original, kind, attempted, guide }) {
  if (edit != null) {
    if (!entry || !original) return ''
    return entry.kg === '' ||
      entry.reps === '' ||
      Number(entry.kg) !== original.kg ||
      Number(entry.reps) !== original.reps ||
      entry.rir !== String(original.rir ?? '') ||
      kind !== (original.kind ?? 'normal')
      ? 'Unsaved correction'
      : ''
  }
  if (attempted) return 'Last tap did not log a set'
  if (guide) return 'Unfinished guide'
  if (
    entry &&
    (entry.entered ||
      entry.rir !== '' ||
      entry.source !== 'manual' ||
      entry.kg !== entry.initialKg ||
      entry.reps !== entry.initialReps)
  )
    return 'Set not logged'
  return ''
}
const sets = (n) => n + (n === 1 ? ' set' : ' sets')
const format = (s) =>
  (s.kg ? s.kg + ' kg × ' + s.reps : s.reps + (s.reps === 1 ? ' rep' : ' reps')) + suffix(s)
export function finishReview({ work, ex, esc, entry, edit, slot, kind, attempted, guide }) {
  const row = work.exercises[slot]
  const original = row.logs[edit]
  const pending = pendingEntry({ entry, edit, original, kind, attempted, guide })
  const stats = finishTotals(work)
  const pendingSize =
    entry && entry.kg !== '' && entry.reps !== ''
      ? esc(
          (Number(entry.kg) === 0 ? 'Bodyweight' : entry.kg + ' kg') +
            ' × ' +
            entry.reps +
            (entry.rir !== '' ? ' · ' + entry.rir + ' RIR' : ''),
        )
      : 'Check weight and reps'
  const detail = guide
    ? 'Resume the guide to check your work.'
    : esc(ex[row.id][0]) +
      (work.exercises.filter((e) => e.id === row.id).length > 1 ? ' · Exercise ' + (slot + 1) : '') +
      ' · Set ' +
      ((edit ?? row.logs.length) + 1) +
      '<br>' +
      pendingSize
  const caution = pending
    ? `<div class="frAlert" role="status"><b>${pending}</b><div>${detail}</div>
 <button type="button" id="frReturn" class="ghost">${guide ? 'Return to workout' : edit != null ? 'Return to edit' : 'Return to set'}</button>
 <label><input id="frDiscard" type="checkbox">${edit != null ? 'Keep the original set' : guide ? 'Finish without the guide' : 'Leave this set out'}</label>
 <small role="alert" id="frError"></small></div>`
    : ''
  const lines = stats.rows
    .map(({ id, expected, left, logs, omitted }, i) => {
      const title = !expected ? 'Outside time plan' : logs.length + ' / ' + expected
      const actuals = logs.map((s) => '<span>' + format(s) + '</span>').join('')
      const remaining = left ? '<em>' + sets(left) + ' left</em>' : ''
      const exclusions = omitted ? '<em>' + omitted + ' excluded</em>' : ''
      return `<li><div><b>${esc(ex[id][0])}</b><strong>${title}</strong></div><div>${actuals}${remaining}${exclusions}</div>${left && !pending && edit == null ? '<button type="button" data-fr-slot="' + i + '" class="link">Continue ' + esc(ex[id][0]) + '</button>' : ''}</li>`
    })
    .join('')
  const title = stats.done + ' of ' + sets(stats.planned) + ' logged'
  return (
    caution +
    `<details class="frReview"><summary><b>${title}</b><span>${stats.left ? stats.left + ' left' : 'Review'}</span></summary>
 <ol>${lines}</ol></details>` +
    (stats.omitted ? '<small>' + sets(stats.omitted) + ' excluded by your time plan.</small>' : '')
  )
}
