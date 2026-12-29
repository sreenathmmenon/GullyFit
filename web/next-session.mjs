import { fitOffer, rackControl, inspectLoads } from './rack-fit.mjs'
import { sameType, setType, suffix } from './set-types.mjs'
import { iso } from './program.mjs'

// Exercise comparisons use complete, ordered rows from a single workout.
const imported = (e) => e.logs.some((s) => s.source === 'import')
const met = (e) =>
  e.sets === e.logs.length &&
  e.logs.every(
    (s, i) => s.reps >= (e.steps?.[i]?.reps ?? e.target) && s.kg >= (e.steps?.[i]?.kg ?? 0),
  )
const hard = (w, e) => w.effort === 'Hard' || e.logs.some((s) => s.rir != null && s.rir <= 1)
const enough = (w, e) =>
  !hard(w, e) && (w.effort === 'Light' || e.logs.every((s) => s.rir != null && s.rir >= 2))
const range = (low, high) =>
  Number.isInteger(low) && Number.isInteger(high) && low > 0 && high > low && high <= 500
const kgHundredths = (n) => Math.round(n * 100)
const total = (e) => e.logs.reduce((s, x) => s + x.reps, 0)
const single = (w, id) => w.exercises.filter((t) => t.id === id && t.logs.length)
export function validRule(rule) {
  return (
    !!rule &&
    range(rule.low, rule.high) &&
    Number.isFinite(rule.increment) &&
    rule.increment >= 0 &&
    rule.increment <= 1500 &&
    kgHundredths(rule.increment) / 100 === rule.increment
  )
}
export function evidence(w, ix, workouts) {
  const e = w.exercises[ix]
  if (!w.finished || w.template || !e?.logs.length) throw Error('Choose a finished exercise.')
  const unique = single(w, e.id).length === 1
  const timeline = []
  let newer = false
  for (const day of workouts) {
    if (day.id === w.id || !day.finished || day.template) continue
    const hits = single(day, e.id)
    if (!hits.length) continue
    if (day.updated >= w.updated) {
      newer = true
      continue
    }
    timeline.push({ day, row: hits[0], unique: hits.length === 1 })
  }
  timeline.sort((a, b) => b.day.updated - a.day.updated)
  for (let i = 1; i < timeline.length; i++) {
    if (timeline[i].day.updated === timeline[i - 1].day.updated)
      timeline[i].unique = timeline[i - 1].unique = false
  }
  const matches = unique
    ? timeline.filter(
        (x) =>
          x.unique &&
          x.row.logs.length === e.logs.length &&
          x.row.logs.every((s, i) => s.kg === e.logs[i].kg && sameType(s, e.logs[i])),
      )
    : []
  const previous = matches[0] ?? null
  const delta = previous ? total(e) - total(previous.row) : null
  return {
    unique,
    newer,
    latest: timeline[0],
    previous,
    delta,
    matched: matches.slice(0, 4).reverse(),
    complete: met(e),
    hard: hard(w, e),
    comfortable: enough(w, e),
  }
}

export function changeFor(w, ix, signal, rule) {
  const e = w.exercises[ix],
    logs = e.logs
  const keep = (reason) => ({ kind: 'repeat', label: 'Repeat', reason })
  if (w.follow_up) return keep('Follow-up sets. Review your full session before increasing targets.')
  if (logs.some(setType))
    return keep('Drop or failure sets logged. Review your working targets before progressing.')
  if (w.plan === 'freestyle')
    return keep('Freestyle session. Set explicit targets for the next workout.')
  if (w.plan === 'recorded')
    return keep('Logged after training. These sets have no prior targets to compare against.')
  if (signal.newer)
    return keep(
      'A newer or simultaneous workout contains this exercise. Review that session before progressing.',
    )
  if (!signal.unique)
    return keep('This exercise appears in multiple blocks. Review each block separately.')
  if (logs.some((s) => kgHundredths(s.kg) / 100 !== s.kg))
    return keep('Enter a target weight to two decimal places in the editor.')
  if (imported(e))
    return keep('Imported session. Verify equipment and total kg before reusing weights.')
  if (logs.length < e.sets)
    return keep(
      'You completed ' +
        logs.length +
        ' of ' +
        e.sets +
        ' sets. Only completed sets carry forward.',
    )
  if (signal.hard) {
    const reason =
      w.effort === 'Hard'
        ? 'You marked the session hard.'
        : 'You reported at most one rep left on a set.'
    if (logs.length < 2) return keep(reason + ' Keep the single set.')
    return {
      kind: 'reduce',
      label: 'One fewer set',
      reason: reason + ' The last set can be left out.',
    }
  }
  if (!signal.complete)
    return keep(
      'One or more sets were below the planned reps or weight. Review the recorded numbers.',
    )
  if (!logs.every((s) => s.kg === logs[0].kg))
    return keep('Loads changed between sets. Keep each set separate in the editor.')
  if (!signal.comfortable)
    return keep(
      'To advance, mark the session light or record at least two reps in reserve on every set.',
    )
  if (!validRule(rule)) return keep('Choose a rep range to preview progression.')
  if (logs.some((x) => x.reps < rule.low))
    return keep('A set fell short of the lower end of your range.')
  const reps = logs.map((x) => x.reps)
  const smallest = Math.min(...reps)
  if (smallest < rule.high) {
    const at = reps.indexOf(smallest)
    return {
      kind: 'rep',
      label: '+1 rep',
      at,
      reason:
        'You met each target with room left. Add one rep to set ' + (at + 1) + ' at the same load.',
    }
  }
  const kg = logs[0].kg
  if (kg === 0 || !rule.increment)
    return keep('All sets reached the top of your range. Keep this target or edit your range.')
  const prior = signal.latest
  const twice =
    prior?.unique &&
    !prior.day.follow_up &&
    !['recorded', 'freestyle'].includes(prior.day.plan) &&
    prior.row.sets === e.sets &&
    met(prior.row) &&
    enough(prior.day, prior.row) &&
    !imported(prior.row) &&
    prior.row.logs.every((s) => !setType(s) && s.kg === kg && s.reps >= rule.high) &&
    iso(prior.day.updated * 1000) !== iso(w.updated * 1000)
  if (!twice)
    return keep(
      'Repeat the top of your range at this load on another day. A weight change needs two consecutive qualifying sessions on different dates.',
    )
  const next = (kgHundredths(kg) + kgHundredths(rule.increment)) / 100
  if (next > 1500) return keep('Your step exceeds the log limit. Edit the targets manually.')
  return {
    kind: 'load',
    label: '+' + rule.increment + ' kg',
    kg: next,
    reason:
      'Both sessions reached ' +
      rule.high +
      ' reps on each set at ' +
      kg +
      ' kg. Your rule resets each set to ' +
      rule.low +
      ' reps at ' +
      next +
      ' kg.',
  }
}

export function preview(w, ix, signal, choice) {
  const row = w.exercises[ix],
    rule = choice.rule
  if (rule && !validRule(rule)) throw Error('Check the rep range and weight step.')
  const offer = fitOffer(changeFor(w, ix, signal, rule), row, choice.rack?.stock, rule?.low)
  const apply = choice.use && offer.kind !== 'repeat'
  const steps = row.logs.map((s) => ({ reps: s.reps, kg: s.kg }))
  const trend = apply ? offer.kind : 'repeat'
  if (trend === 'load')
    steps.forEach((s) => {
      s.kg = offer.kg
      s.reps = rule.low
    })
  if (trend === 'rep') steps[offer.at].reps++
  if (trend === 'reduce') steps.pop()
  return { steps, trend, offer }
}

export function nextPlan(w, workouts, choices) {
  if (!w.finished || w.template) throw Error('Choose a completed session.')
  const lines = []
  for (let i = 0; i < w.exercises.length; i++) {
    const row = w.exercises[i],
      choice = choices[i]
    if (!row.logs.length || !choice?.include) continue
    const { steps, trend } = preview(w, i, evidence(w, i, workouts), choice)
    const selected = trend === 'rep' || trend === 'load' || choice.copy
    const opts = {
      steps: steps.map((s) => ({
        reps: s.reps,
        kg: (selected || s.kg === 0) && kgHundredths(s.kg) / 100 === s.kg ? s.kg : null,
      })),
      ...(choice.rack ? { rackFit: structuredClone(choice.rack) } : {}),
      paired: !!(row.paired && w.exercises[i + 1]?.logs.length && choices[i + 1]?.include),
      memo: row.memo ?? '',
      rest: row.rest ?? null,
      progression: choice.rule ? { ...choice.rule } : null,
      loads: row.logs.every((s) => kgHundredths(s.kg) / 100 === s.kg)
        ? row.logs.slice(0, steps.length).map((s) => s.kg)
        : [],
    }
    if (choice.rack && inspectLoads(opts.steps, choice.rack.stock).some((x) => !x.fit?.exact))
      throw Error('Check the selected rack before reviewing these weights.')
    lines.push([row.id, steps.length, steps[0].reps, opts])
  }
  if (!lines.length) throw Error('Include at least one exercise.')
  return {
    id: ['recorded', 'freestyle'].includes(w.plan) ? 'custom' : w.plan,
    rest: w.rest,
    title: w.title,
    lines,
  }
}

export function baseRange(row) {
  const from = Math.min(...row.logs.map((s) => s.reps))
  const low = Math.max(1, Math.min(498, from))
  return { low, high: low + 2, increment: 0 }
}

export function ruleFields(rule, target) {
  const r = rule ?? baseRange({ logs: [{ reps: target }] })
  return `<details class="gfRule">
 <summary>Progression rule <span>${rule ? ruleLabel(r) : 'Off'}</span></summary>
 <label class="nextCheck"><input type="checkbox" data-enable ${rule ? 'checked' : ''}>Suggest changes on repeat</label>
 <div class="ruleGrid">
 <label>Min reps<input type="number" inputmode="numeric" data-field="low" min="1" max="499" value="${r.low}"></label>
 <label>Max reps<input type="number" inputmode="numeric" data-field="high" min="2" max="500" value="${r.high}"></label>
 <label>Step · kg<input type="number" inputmode="decimal" data-field="increment" min="0" max="1500" step=".01" value="${r.increment}"></label>
 </div>
 <small>Start with reps. A step of 0 keeps weights fixed. A weight increase needs two consecutive qualifying days at the top of your range. You approve each change.</small>
 </details>`
}
const ruleLabel = (r) =>
  r.low + '–' + r.high + ' reps' + (r.increment ? ' · ' + r.increment + ' kg' : '')
export function bindRule(panel) {
  panel.oninput = ({ target }) => {
    if (target.hasAttribute('data-field')) panel.querySelector('[data-enable]').checked = true
    const caption = panel.querySelector('summary span')
    try {
      const rule = readRule(panel)
      caption.textContent = rule ? ruleLabel(rule) : 'Off'
    } catch {
      caption.textContent = 'Check range'
    }
  }
}
export function readRule(panel) {
  if (!panel.querySelector('[data-enable]').checked) return null
  const rule = Object.fromEntries(
    [...panel.querySelectorAll('[data-field]')].map((x) => [x.dataset.field, x.valueAsNumber]),
  )
  if (!validRule(rule))
    throw Error(
      'Choose a rep range from 1 to 500 with a higher maximum. Use a weight step of 0 to 1500 kg with up to two decimals.',
    )
  return rule
}
function label(s, include) {
  if (!s) return 'Skip'
  const load =
    s.kg === 0 ? 'BW' : include && kgHundredths(s.kg) / 100 === s.kg ? s.kg + ' kg' : 'Pick kg'
  return s.reps + ' × ' + load
}
function comparison(row, sig, w, fmt) {
  const matched = sig.matched
  if (!matched.length)
    return '<small class="gfBase">No earlier match for these sets and weights.</small>'
  const totals = matched
    .map(({ day, row }) => [day.updated, total(row)])
    .concat([[w.updated, total(row)]])
  const max = Math.max(...totals.map((t) => t[1]))
  const delta = sig.delta
  return `<details class="gfTrend"><summary><span>${delta === 0 ? 'Same reps' : (delta > 0 ? '+' : '') + delta + ' rep' + (Math.abs(delta) === 1 ? '' : 's')} vs ${fmt(sig.previous.day.updated * 1000)}</span> · Same weights</summary>
 <small>Total reps across ${row.logs.length} set${row.logs.length === 1 ? '' : 's'} at the same recorded weights</small>
 ${totals.map(([time, reps]) => `<div><time>${fmt(time * 1000)}</time><meter value="${reps}" max="${max}"></meter><b>${reps}</b></div>`).join('')}
 </details>`
}
export function openNext({
  w,
  workouts,
  ex,
  page,
  b,
  ic,
  esc,
  thumb,
  fmt,
  editPlan,
  notice,
  profile,
  place,
}) {
  const choices = [],
    signals = []
  const cards = w.exercises
    .map((row, i) => {
      if (!row.logs.length) return ''
      const sig = (signals[i] = evidence(w, i, workouts))
      choices[i] = { include: true, copy: false, use: false, rule: row.progression ?? null }
      const name = ex[row.id][0]
      return `<article class="gfLift" data-lift="${i}">
 <div class="gfHeading">${thumb(row.id)}<div><h3>${esc(name)}</h3><small>${esc(ex[row.id][2])} · ${row.rest ?? w.rest}s rest</small></div>
 <input aria-label="Include ${esc(name)}" type="checkbox" data-include checked></div>
 <div data-lift-body>
 ${comparison(row, sig, w, fmt)}
 <div data-sets></div>
 ${row.logs.some((x) => x.kg > 0) && row.logs.every((s) => kgHundredths(s.kg) / 100 === s.kg) ? '<label class="nextCheck"><input type="checkbox" data-copy>Use recorded weights</label>' : ''}
 ${ruleFields(row.progression, baseRange(row).low)}
 <div data-rack></div>
 <div data-reason aria-live="polite"></div>
 <button type="button" class="gfApply" data-use></button>
 </div>
 </article>`
    })
    .join('')
  page(
    'progress',
    b('summary:' + w.id, ic('back') + ' Workout summary', 'link') +
      `<section id="gfNext"><h1>Next workout</h1>
 <p>${esc(w.title)} · ${fmt(w.updated * 1000)}${w.program ? ' · Separate from your program' : ''}</p>
 <div class="gfReview">
 <div class="gfStack">${cards}</div>
 <aside class="gfReceipt"><div><small>Workout plan</small><strong data-count aria-live="polite"></strong></div>
 <div class="gfIncluded"></div>
 <small>Review individual sets and weights before starting or saving a routine.</small>
 <button type="button" class="primary" data-review>Review sets ${ic('next')}</button>
 </aside></div></section>`,
  )
  const root = document.getElementById('gfNext')
  const review = root.querySelector('[data-review]')
  function refresh() {
    const active = choices.filter((c) => c.include)
    const count = active.reduce((s, c) => s + c.count, 0)
    root.querySelector('[data-count]').textContent =
      active.length +
      ' ' +
      (active.length === 1 ? 'lift' : 'lifts') +
      ' · ' +
      count +
      ' ' +
      (count === 1 ? 'set' : 'sets')
    root.querySelector('.gfIncluded').innerHTML = choices
      .map((c, i) =>
        c.include
          ? `<div><span>${esc(ex[w.exercises[i].id][0])}</span><b>${c.action}</b></div>`
          : '',
      )
      .join('')
    review.disabled = !active.length || active.some((c) => c.error)
  }
  const controls = []
  function updateRacks(origin) {
    let changed = false
    for (const entry of controls) {
      if (!entry.rack) continue
      if (entry.rack === origin || entry.rack.refresh()) {
        entry.choice.use = false
        entry.render()
        changed = true
      }
    }
    if (changed) refresh()
    return changed
  }
  for (const card of root.querySelectorAll('[data-lift]')) {
    const i = +card.dataset.lift,
      row = w.exercises[i],
      choice = choices[i],
      signal = signals[i]
    const panel = card.querySelector('.gfRule'),
      toggle = card.querySelector('[data-use]'),
      copy = card.querySelector('[data-copy]')
    const rack = rackControl({
      root: card.querySelector('[data-rack]'),
      profile,
      place,
      ex,
      id: row.id,
      esc,
      changed: () => updateRacks(rack),
    })
    controls.push({ rack, choice, render })
    function render() {
      choice.rack = rack?.value()
      const error = card.querySelector('[data-reason]')
      choice.error = ''
      try {
        choice.rule = readRule(panel)
      } catch (e) {
        choice.rule = null
        choice.error = e.message
      }
      const { steps, trend, offer } = preview(w, i, signal, choice)
      const withLoad = trend === 'rep' || trend === 'load'
      const checks =
        choice.rack && (withLoad || choice.copy) ? inspectLoads(steps, choice.rack.stock) : []
      const blocked = rack?.problem()
      const unavailable = checks.some((check) => !check.fit?.exact)
      if (blocked) choice.error = blocked
      if (unavailable)
        choice.error =
          'The recorded weight does not fit this rack. Uncheck recorded weights or switch racks.'
      rack?.show(offer, checks)
      if (copy) {
        copy.parentElement.hidden = withLoad
        copy.disabled = withLoad
        copy.checked = withLoad || choice.copy
      }
      choice.count = steps.length
      choice.action = choice.error
        ? blocked || unavailable
          ? 'Check rack'
          : 'Check rule'
        : trend === 'repeat'
          ? steps.length + (steps.length === 1 ? ' set' : ' sets')
          : offer.label
      card.querySelector('[data-sets]').innerHTML =
        `<table><thead><tr><th>Set</th><th>Last session</th><th>Next target</th></tr></thead>
 <tbody>${row.logs
   .map(
     (
       s,
       j,
     ) => `<tr><th scope="row">${j + 1}</th><td>${s.reps + ' × ' + (s.kg ? s.kg + ' kg' : 'BW')}${suffix(s)}${s.rir == null ? '' : `<small>${s.rir} in reserve</small>`}</td>
 <td class="${!steps[j] || steps[j].reps !== s.reps || steps[j].kg !== s.kg ? 'gfChanged' : ''}">${label(steps[j], withLoad || choice.copy)}</td></tr>`,
   )
   .join('')}</tbody></table>`
      error.textContent = choice.error || offer.reason
      error.classList.toggle('invalid', !!choice.error)
      toggle.hidden = (!!choice.error && !choice.use) || offer.kind === 'repeat'
      toggle.textContent = choice.use ? 'Undo · ' + offer.label : 'Apply · ' + offer.label
      toggle.setAttribute('aria-pressed', String(choice.use))
    }
    bindRule(panel)
    card.oninput = ({ target }) => {
      if (target.closest('[data-rack]')) return
      if (target.hasAttribute('data-include')) {
        choice.include = target.checked
        card.querySelector('[data-lift-body]').hidden = !choice.include
      } else if (target === copy) {
        choice.copy = copy.checked
      } else if (panel.contains(target)) {
        choice.use = false
      }
      render()
      refresh()
    }
    toggle.onclick = () => {
      if (updateRacks(null)) {
        notice('Saved weights changed. Review the rack before applying.')
        return
      }
      choice.use = !choice.use
      render()
      refresh()
    }
    render()
  }
  review.onclick = () => {
    try {
      if (updateRacks(null)) {
        notice('Saved weights changed. Check the updated targets.')
        return
      }
      if (choices.some((c) => c?.include && c.error)) return
      editPlan(nextPlan(w, workouts, choices))
    } catch (e) {
      notice(e.message)
    }
  }
  refresh()
}
