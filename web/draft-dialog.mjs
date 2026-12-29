// The chooser only fills fields. The normal log and review actions remain the only writers.
export function draftDialog({ choices, ex, work, esc, formatTime, pop, restore, skip }) {
  function describe(item) {
    const { live, follow } = item
    const guide = live.guidedDraft?.slot === live.index ? live.guidedDraft : null
    const point = guide?.phase === 'review' ? guide : live.input
    const move = work.exercises[live.index]
    const label = ex[move.id][0]
    const n = move.logs.length + 1
    const value = point
      ? [
          point.kg !== '' ? (Number(point.kg) > 0 ? point.kg + ' kg' : 'Bodyweight') : '',
          point.reps !== '' ? point.reps + ' reps' : '',
          point.rir !== '' ? point.rir + ' RIR' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    const kind = follow?.review
      ? 'Review sets'
      : follow
        ? 'Paused workout guide'
        : guide?.phase === 'review'
          ? 'Review guided set'
          : guide
            ? 'Paused set timer'
            : 'Workout in progress'
    const stamp = new Date(live.at).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    })
    const summary = follow?.review
      ? follow.entries.filter((e) => e.reps !== '').length +
        ' of ' +
        follow.entries.length +
        ' rep counts entered'
      : value
    return `<article class="draftOption"><small>${esc(kind)} · ${esc(stamp)}</small>
 <h3>${esc(label)}${n <= move.sets ? ' · Set ' + n : ''}</h3>
 <div>${esc(summary || 'No new numbers entered')}</div>
 ${live.stops?.length ? live.stops.map((s) => `<small>Unlogged · ${esc(ex[s.id][0])} · Exercise ${s.slot + 1} · Set ${s.done + 1}</small>`).join('') : ''}
 <small>Workout time ${formatTime(live.seconds)}${follow ? ' · ' + follow.count + ' planned sets' : ''}</small></article>`
  }
  pop(
    'Pick up your workout',
    `<div id="draftChoice">
 <p>${esc(work.title)} · ${choices.length > 1 ? 'Choose the draft you want to review.' : 'Review your last draft on this device.'} Restoring fills in the fields. You decide what to log.</p>
 <div class="draftList">${choices.map((x, i) => `<div>${describe(x)}<button class="primary wide" data-restore="${i}">${choices.length === 1 ? 'Restore draft' : 'Restore draft ' + (i + 1)}</button></div>`).join('')}</div>
 <button id="draftSkip" class="ghost wide">Use saved workout only</button>
 <small>Saving this workout replaces its earlier drafts.</small>
 </div>`,
  )
  const root = document.getElementById('draftChoice')
  for (const el of root.querySelectorAll('[data-restore]')) {
    el.onclick = () => restore(choices[Number(el.dataset.restore)])
  }
  root.querySelector('#draftSkip').onclick = skip
}
export function recoveryControl(on) {
  return `<div class="draftControl">
 <div><strong>Recover after closing</strong><small>${on ? 'On for this profile. Turn off to erase device drafts.' : 'Save unlogged numbers and timers for up to 12 hours in this browser. Use on a private device.'}</small></div>
 <button type="button" data-do="toggleRecovery" class="ghost" aria-label="Recover after closing" aria-pressed="${on}">${on ? 'On' : 'Off'}</button>
 </div>`
}
