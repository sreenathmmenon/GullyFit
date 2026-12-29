import { setType } from './set-types.mjs'
import { activeRows } from './time-plan.mjs'
import { pending } from './today.mjs'

export function describeWorkout(work, index) {
  const exercises = activeRows(work)
  const row = exercises[index]
  const { logged, total, number } = pending({ ...work, exercises }, index)
  return {
    id: row.id,
    logged,
    total,
    step:
      logged === total
        ? work.plan === 'freestyle'
          ? 'Continue or finish'
          : 'Review and finish'
        : number
          ? `Set ${number} of ${row.sets}`
          : row.sets
            ? 'Exercise complete'
            : 'Skipped',
  }
}

// Restore only the tab's own recent browsing session. A stale checkpoint still
// belongs to ordinary manual recovery. It may never start an unattended clock.
export function canRestoreBar(saved, work, profile, now) {
  return !!(
    saved?.browsing &&
    saved.running &&
    profile &&
    saved.profile === profile &&
    !work.finished &&
    !work.template &&
    work.version === saved.version &&
    Number.isInteger(saved.index) &&
    work.exercises[saved.index]?.id === saved.id &&
    Number.isFinite(saved.at) &&
    now >= saved.at &&
    now - saved.at < 90000
  )
}

export function showWorkoutBar({
  host,
  work,
  index,
  ex,
  esc,
  ic,
  min,
  elapsed,
  restEnd,
  now,
  checkpoint,
  active,
  onReady,
}) {
  const { id, logged, total, step } = describeWorkout(work, index)
  const label = ex[id][0]
  const fraction = total ? Math.round((logged / total) * 100) : 0
  host.innerHTML = `<div class="wrap">
  <button type="button" data-do="returnWorkout" aria-label="Return to workout" aria-describedby="wbMove wbStep">
    <span class="wbRing" aria-hidden="true">
      <svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="18"/><circle cx="21" cy="21" r="18" pathLength="100" stroke-dasharray="${fraction} 100"/></svg>
      ${ic('dumb')}
    </span>
    <span class="wbTitle"><strong id="wbMove">${esc(label)}</strong>
      <small id="wbStep">${esc(step)}<span> · ${logged}/${total} sets logged</span></small></span>
    <span class="wbTime"><span id="wbBreak" hidden></span><small id="wbDuration"></small></span>
    <span class="wbGo"><span>Return</span>${ic('next')}</span>
  </button></div>`
  const rest = host.querySelector('#wbBreak')
  const watch = host.querySelector('#wbDuration')
  let last = now(),
    resting = restEnd > 0
  const refresh = () => {
    if (!active()) return
    const stamp = now()
    if (stamp - last >= 4000 || stamp < last) {
      checkpoint()
      last = stamp
    }
    const left = Math.ceil((restEnd - stamp) / 1000)
    const display = 'Workout ' + min(elapsed())
    if (watch.textContent !== display) watch.textContent = display
    rest.hidden = left <= 0
    if (left > 0) {
      const text = 'Rest ' + min(left)
      if (rest.textContent !== text) rest.textContent = text
    } else if (resting) {
      resting = false
      onReady(left)
    }
  }
  host.hidden = false
  refresh()
  const interval = setInterval(refresh, 400)
  return () => {
    clearInterval(interval)
    host.hidden = true
    host.replaceChildren()
  }
}

// A repeat load in two separate blocks of the same exercise must not
// double-count warm-ups, drops, failures or the current unsaved entry.
export function sameLoadAtSet(work, slot, raw, sessions, weighted) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const kg = Number(raw)
  if (!Number.isFinite(kg) || kg < 0 || kg > 1500 || +kg.toFixed(2) !== kg || (weighted && !kg))
    return null
  const row = activeRows(work)[slot]
  if (!row || row.logs.length >= row.sets) return null
  const match = (s) => s.kg === kg && !setType(s)
  const prior = work.exercises
    .filter((e) => e.id === row.id)
    .flatMap((e) => e.logs)
    .filter(match)
  const recent = []
  for (const s of [...sessions].sort((a, b) => b.time - a.time)) {
    const logged = s.sets.filter(match)
    if (logged.length <= prior.length) continue
    recent.push({
      time: s.time,
      reps: logged[prior.length].reps,
      rir: logged[prior.length].rir ?? null,
    })
    if (recent.length === 4) break
  }
  return { kg, ordinal: prior.length + 1, recent }
}

export function loadContext(data) {
  if (!data) return ''
  const { kg, ordinal, recent } = data
  const title = kg ? kg + ' kg' : 'Bodyweight'
  const body = recent.length
    ? `<ol>${recent
        .map(
          (s) => `<li>
      <small>${new Date(s.time * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</small>
      <strong>${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}</strong>
      <small>${s.rir == null ? 'RIR —' : s.rir === 5 ? '5+ RIR' : s.rir + ' RIR'}</small></li>`,
        )
        .join('')}</ol>`
    : '<p>No previous workout has a matching set yet.</p>'
  return `<section class="wbReference" aria-label="Previous results at this load"><h3>${title} · Set ${ordinal} at this load</h3>${body}<small>Only regular sets at the current weight. Warm-ups, drops and failure sets are excluded.</small></section>`
}
