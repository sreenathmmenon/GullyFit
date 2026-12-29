import { following, open, partner } from './lifting.mjs'
import { oneSide } from './kinetics/player.mjs'

// Keep the full workout intact. The runner sees shorter prefixes only while the time plan is active.
export function activeRows(work) {
  const limits = work.time_plan?.limits
  if (!limits) return work.exercises
  return work.exercises.map((e, i) => ({ ...e, sets: limits[i], steps: e.steps?.slice(0, limits[i]) }))
}

export const clockLabel = (t) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const remainingRest = (work, now) => Math.max(0, Math.ceil(((work.rest_until || 0) - now) / 1000))
function cost(e, k, prefs) {
  const seconds = prefs?.[e.id]?.seconds
  const pace = Number.isFinite(seconds) && seconds >= 1.5 && seconds <= 12 ? seconds : 3
  const delay = prefs?.[e.id]?.delay
  const lead = Number.isInteger(delay) && delay > 0 && delay <= 30 ? delay : 0
  const reps = e.steps?.[k]?.reps ?? e.target
  return Math.ceil(reps * pace * (oneSide(e.id) ? 2 : 1)) + 10 + lead
}
function startAt(rows, cursor) {
  if (open(rows[cursor])) return cursor
  const mate = partner(rows, cursor)
  if (mate >= 0 && open(rows[mate])) return mate
  return following(rows, cursor).index
}
// Use the same traversal as the logger, including no rest from A to B.
export function estimate(rows, current, rest, prefs) {
  const live = rows.map((e) => ({ ...e, logs: e.logs.slice() }))
  let slot = startAt(live, current)
  let seconds = 0,
    tail = 0
  const seen = new Set()
  const order = []
  while (slot >= 0) {
    const e = live[slot]
    if (!seen.has(slot)) {
      if (!e.logs.length && !e.warmups?.length) seconds += 25
      seen.add(slot)
    }
    order.push(slot)
    seconds += cost(e, e.logs.length, prefs)
    e.logs.push({})
    const after = following(live, slot)
    tail = after.transition ? 0 : (e.rest ?? rest)
    if (after.index >= 0) seconds += tail
    slot = after.index
  }
  return { seconds, tail, order }
}

function blocks(rows, cursor) {
  const all = []
  for (let i = 0; i < rows.length; i++) {
    const ids = rows[i].paired ? [i, i + 1] : [i]
    if (ids.some((k) => open(rows[k]))) all.push({ ids, first: ids.includes(cursor) ? cursor : i })
    if (ids.length === 2) i++
  }
  const first = startAt(rows, cursor)
  const start = all.findIndex((g) => g.ids.includes(first))
  if (start < 0) return []
  return [...all.slice(start), ...all.slice(0, start)]
}
function options(rows, group, rest, prefs) {
  const { ids, first } = group
  const max = Math.max(...ids.map((i) => rows[i].sets - rows[i].logs.length))
  return Array.from({ length: max + 1 }, (_, n) => {
    const moves = ids.map((i) => {
      const e = rows[i]
      return { ...e, sets: Math.min(e.sets, e.logs.length + n) }
    })
    const { seconds, tail, order } = estimate(moves, ids.indexOf(first), rest, prefs)
    // A first round is worth more than additional sets in the same exercise.
    const score = moves.reduce(
      (s, e) =>
        s +
        (e.sets === e.logs.length ? 0 : 10000 + Math.round(100 * Math.sqrt(e.sets - e.logs.length))),
      0,
    )
    return { seconds, tail, score, limits: moves.map((e) => e.sets), order: order.map((k) => ids[k]) }
  })
}

// Dynamic programming over whole seconds. Each partial path pays its final rest
// only when another block is added. No shortening a rest to meet the budget.
export function fit(work, cursor, budget, prefs = {}, rules = {}, now = Date.now()) {
  const rows = work.exercises
  const groups = blocks(rows, cursor)
  const waiting = remainingRest(work, now)
  const full = estimate(rows, cursor, work.rest, prefs)
  const result = {
    groups,
    waiting,
    full: full.seconds + (full.order.length ? waiting : 0),
    original: full.order.length,
  }
  const base = { seconds: 0, tail: 0, score: 0, limits: rows.map((e) => e.logs.length), first: -1 }
  let paths = [base]
  let minimum = Infinity,
    reserved = 0,
    tailRest = 0
  for (const group of groups) {
    let choices = options(rows, group, work.rest, prefs)
    const rule = rules[group.ids[0]]
    if (rule === 'keep') {
      choices = choices.slice(-1)
      reserved += tailRest + choices[0].seconds
      tailRest = choices[0].tail
    }
    if (rule !== 'skip' && choices[1]) minimum = Math.min(minimum, choices[1].seconds)
    if (rule === 'skip') choices = choices.slice(0, 1)
    const best = new Map()
    for (const pick of choices)
      for (const path of paths) {
        const has = pick.order.length > 0
        const seconds = path.seconds + (has ? path.tail + pick.seconds : 0)
        if (seconds + waiting > budget) continue
        const tail = has ? pick.tail : path.tail
        const score = path.score + pick.score
        const key = seconds + tail
        const prev = best.get(key)
        if (prev && (prev.score > score || (prev.score === score && prev.seconds <= seconds))) continue
        const limits = path.limits.slice()
        group.ids.forEach((i, j) => (limits[i] = pick.limits[j]))
        best.set(key, {
          seconds,
          tail,
          score,
          limits,
          first: path.first >= 0 ? path.first : (pick.order[0] ?? -1),
        })
      }
    paths = [...best.values()]
  }
  const pick = paths
    .filter((x) => x.first >= 0)
    .sort((a, b) => b.score - a.score || a.seconds - b.seconds)[0]
  if (!pick) return { ...result, minimum: waiting + (reserved || minimum) }
  const projected = activeRows({ ...work, time_plan: { limits: pick.limits } })
  const actual = estimate(projected, pick.first, work.rest, prefs)
  if (actual.seconds + waiting > budget) return result
  return {
    ...result,
    limits: pick.limits,
    first: pick.first,
    seconds: actual.seconds + waiting,
    sets: actual.order.length,
  }
}
export function timeStatus(work, index, prefs, now = Date.now()) {
  const { seconds, order } = estimate(activeRows(work), index, work.rest, prefs)
  if (!order.length) return 'Plan done'
  const left = work.time_plan.until - now
  if (left <= 0) return 'Time up'
  const over = seconds + remainingRest(work, now) - left / 1000
  return over > 30 ? '~' + Math.ceil(over / 60) + 'm over' : Math.ceil(left / 60000) + ' min left'
}
export function scheduledWindow(work, now = Date.now()) {
  if (!work.planned_for || !work.planned_at || !work.planned_minutes) return null
  const start = new Date(work.planned_for + 'T' + work.planned_at + ':00').getTime()
  const until = start + work.planned_minutes * 60000
  const seconds = Math.floor((until - now) / 1000)
  if (!Number.isFinite(seconds)) return null
  return { start, until, seconds, active: start <= now && seconds > 0 }
}
export function showFit({
  work,
  cursor,
  ex,
  b,
  ic,
  esc,
  prefs,
  pop,
  apply,
  beforeStart = false,
  pending = false,
}) {
  const modes = {}
  const rows = work.exercises
  const groups = blocks(rows, cursor)
  const current = work.time_plan
  for (const { ids } of groups) modes[ids[0]] = current?.priorities?.[ids[0]] ?? 'auto'
  const left = current ? Math.ceil((current.until - Date.now()) / 60000) : 0
  const reserved = beforeStart && scheduledWindow(work)
  let useEnd = !!reserved?.active
  const initial =
    left > 0 && left <= 120 ? left : useEnd ? Math.min(120, Math.ceil(reserved.seconds / 60)) : 10
  const heading = beforeStart
    ? `<div class="remArrival"><b>${esc(work.title)}</b>
    ${reserved ? `<small>Scheduled ${clockLabel(reserved.start)} – ${clockLabel(reserved.until)}${reserved.seconds <= 0 ? ' · Time passed' : ''}</small>` : ''}
    ${reserved?.active ? `<button type="button" id="remEnd" aria-pressed="true">${ic('clock')} Finish by ${clockLabel(reserved.until)}</button>` : ''}</div>`
    : ''
  pop(
    'Fit my time',
    `<section id="fitTime">${heading}
 ${current ? '<div class="fitCurrent"><span>Finish by ' + clockLabel(current.until) + '</span>' + b('resetTime', 'Restore full workout', 'link') + '</div>' : ''}
 <label for="fitMinutes">Minutes left <span>Choose or enter a time</span></label>
 <div class="fitBudget">${[5, 10, 15, 20].map((m) => '<button type="button" data-minutes="' + m + '">' + m + '</button>').join('')}
 <div class="fitCustom"><input id="fitMinutes" type="number" min="1" max="120" step="1" inputmode="numeric" value="${initial}" required><small>min</small></div></div>
 <div id="fitResult" role="status"></div>
 <div class="fitHead"><b>Remaining sets</b><small>Priority</small></div>
 ${groups
   .map(({ ids }) => {
     const key = ids[0]
     const names = ids.map((i) => esc(ex[rows[i].id][0])).join(' + ')
     return (
       '<div class="fitBlock"><div><strong>' +
       names +
       '</strong><small id="fitCount' +
       key +
       '"></small></div><select aria-label="Priority for ' +
       names +
       '" data-fit-rule="' +
       key +
       '"><option value="auto">Auto</option><option value="keep">Keep all</option><option value="skip">Skip</option></select></div>'
     )
   })
   .join('')}
 <p id="fitHint"></p>
 <details><summary>How time is estimated</summary>
 <p>Auto spreads work across lifts before adding more sets. Pairs stay together. Keep all reserves every remaining set for a lift or pair. Skip leaves it out for now.</p>
 <p>Uses your planned reps, saved pace (3 seconds per rep by default), start delays, 10 seconds per log and 25 seconds to set up a new lift. Includes current rest and planned rests between sets. Allow extra time for warm-ups, equipment waits and breaks.</p></details>
 <div class="fitFoot"><div id="fitConfirm" hidden><label><input type="checkbox" id="fitDiscard">Discard my unlogged set for ${esc(ex[rows[cursor].id][0])}</label></div>${b('applyTime', ic('clock') + (beforeStart ? ' Start this plan' : ' Apply to this workout'), 'primary wide', 'id="fitApply"')}</div>
 </section>`,
  )
  const root = document.getElementById('fitTime')
  const mins = root.querySelector('#fitMinutes')
  const result = root.querySelector('#fitResult')
  const confirm = root.querySelector('#fitApply')
  const hint = root.querySelector('#fitHint')
  let preview
  const warning = root.querySelector('#fitConfirm')
  const discard = root.querySelector('#fitDiscard')
  discard.onchange = () => draw(true)
  function draw(retain = false) {
    if (!retain) discard.checked = false
    const now = Date.now()
    const amount = +mins.value
    const seconds = useEnd ? Math.max(0, Math.floor((reserved.until - now) / 1000)) : amount * 60
    const end = root.querySelector('#remEnd')
    if (end) end.setAttribute('aria-pressed', String(useEnd))
    if (useEnd) mins.value = Math.max(1, Math.min(Math.ceil(seconds / 60), 120))
    root
      .querySelectorAll('[data-minutes]')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(!useEnd && +button.dataset.minutes === amount)),
      )
    preview = mins.validity.valid || useEnd ? fit(work, cursor, seconds, prefs, modes, now) : null
    const enabled = !!preview?.limits
    warning.hidden = !(enabled && pending && preview.first !== cursor)
    confirm.disabled = !enabled || (!warning.hidden && !discard.checked)
    confirm.setAttribute('aria-disabled', String(confirm.disabled))
    result.classList.toggle('tooShort', !enabled)
    if (!preview) result.textContent = 'Enter 1–120 whole minutes.'
    else if (useEnd && !seconds) result.textContent = 'Scheduled time has ended. Choose a new duration.'
    else if (!preview.original) result.textContent = 'All planned sets are complete.'
    else if (!enabled) {
      const need = Math.ceil(preview.minimum / 60)
      result.textContent = !Number.isFinite(need)
        ? 'All lifts skipped. Choose a lift to include.'
        : (Object.values(modes).includes('keep') ? 'Keeping these lifts' : 'Your shortest option') +
          ' needs at least ' +
          need +
          ' min. ' +
          (need > 120
            ? 'Change a priority or keep the full workout.'
            : 'Add time or change a priority.')
    } else {
      const label = (s) => Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'
      const percent = (100 * preview.seconds) / seconds
      result.innerHTML =
        '<div><strong>' +
        label(preview.seconds) +
        '</strong><span>' +
        preview.sets +
        ' of ' +
        preview.original +
        ' sets</span></div><div class="fitTrack"><i style="width:' +
        percent +
        '%"></i></div><small>Full plan ' +
        label(preview.full) +
        ' · ' +
        (preview.waiting ? preview.waiting + 's current rest included' : 'Rest times kept') +
        '</small>' +
        (beforeStart
          ? '<small>' +
            (useEnd
              ? 'Finish by ' + clockLabel(reserved.until)
              : 'Starting now · until ' + clockLabel(now + seconds * 1000)) +
            ' · ' +
            (preview.original - preview.sets) +
            (preview.original - preview.sets === 1 ? ' set left out</small>' : ' sets left out</small>')
          : '')
    }
    for (const { ids } of groups) {
      const slot = root.querySelector('#fitCount' + ids[0])
      const remaining = ids.map((i) => rows[i].sets - rows[i].logs.length)
      const changed = ids.map((i) => preview?.limits?.[i] - rows[i].logs.length)
      slot.textContent = enabled
        ? remaining.length === 2 && remaining[0] === remaining[1] && changed[0] === changed[1]
          ? changed[0] + ' of ' + remaining[0] + ' rounds'
          : remaining.map((n, j) => changed[j] + ' of ' + n).join(' + ') + ' sets'
        : remaining.join(' + ') + ' left'
      slot.closest('.fitBlock').classList.toggle('fitOut', enabled && changed.every((n) => n === 0))
    }
    hint.textContent =
      enabled && beforeStart
        ? 'Your full targets stay saved. Restore them during training or plan the unfinished sets afterward. Allow extra time for warm-ups.'
        : enabled
          ? (preview.first !== cursor ? 'Starts with ' + ex[rows[preview.first].id][0] + '. ' : '') +
            'Time starts when you apply. You can restore the full workout until you finish. Your logged sets stay saved.'
          : ''
  }
  root.querySelectorAll('[data-minutes]').forEach(
    (button) =>
      (button.onclick = () => {
        useEnd = false
        mins.value = button.dataset.minutes
        draw()
      }),
  )
  root
    .querySelectorAll('[data-fit-rule]')
    .forEach((select) => (select.value = modes[select.dataset.fitRule]))
  root.querySelectorAll('[data-fit-rule]').forEach(
    (select) =>
      (select.onchange = () => {
        modes[select.dataset.fitRule] = select.value
        draw()
      }),
  )
  mins.oninput = () => {
    useEnd = false
    draw()
  }
  const end = root.querySelector('#remEnd')
  if (end)
    end.onclick = () => {
      useEnd = true
      draw()
    }
  draw()
  return async (reset) => {
    if (!root.isConnected) throw Error('Reopen the time planner.')
    if (reset) return apply(null, cursor)
    const proposed = preview?.limits
    draw(true)
    if (!warning.hidden && !discard.checked) throw Error('Confirm before discarding your unlogged set.')
    if (useEnd && JSON.stringify(preview?.limits) !== JSON.stringify(proposed))
      throw Error('Time has passed. Check the updated set counts before starting.')
    if (!preview?.limits || +mins.value < 1 || !mins.validity.valid)
      throw Error('Choose how many minutes you have.')
    await apply(
      {
        limits: preview.limits,
        priorities: rows.map((_, i) => modes[i] ?? 'auto'),
        until: useEnd ? reserved.until : Date.now() + 60000 * Number(mins.value),
      },
      preview.first,
    )
  }
}
