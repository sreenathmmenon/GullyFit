import { open, partner } from './lifting.mjs'
import { equipment, needs } from './gear.mjs'

// Each unfinished set belongs to a particular block, including duplicate lifts.
// Session entries are local and never included in a workout request.
const numeric = (s) => typeof s === 'string' && s.length <= 32 && /^(?:\d+(?:\.\d*)?|\.\d+)?$/.test(s)
export function fields(x) {
  if (
    !x ||
    !numeric(x.kg) ||
    !numeric(x.reps) ||
    typeof x.rir !== 'string' ||
    !/^[0-5]?$/.test(x.rir) ||
    !['manual', 'voice', 'camera'].includes(x.source)
  )
    return null
  return { kg: x.kg, reps: x.reps, rir: x.rir, source: x.source }
}
export function validStops(rows, items) {
  if (!Array.isArray(items) || items.length > rows.length) return []
  const seen = new Set(),
    out = []
  for (const s of items) {
    if (!Number.isInteger(s?.slot) || seen.has(s.slot)) continue
    const e = rows[s.slot]
    if (!e || !open(e) || e.id !== s.id || e.logs.length !== s.done) continue
    const input = fields(s.input)
    if (s.input != null && !input) continue
    seen.add(s.slot)
    out.push({ slot: s.slot, id: e.id, done: e.logs.length, input })
  }
  return out
}
export function hold(rows, items, slot, input) {
  const e = rows[slot]
  if (!open(e)) return items
  if (input && !fields(input)) throw Error('Check the weight and reps before switching.')
  return [
    { slot, id: e.id, done: e.logs.length, input: fields(input) },
    ...items.filter((x) => x.slot !== slot),
  ]
}
// Follow the exact cloned row through moves and pairing. A replacement,
// removal or newly logged set must never inherit an old entry.
export function remap(items, original, updated, mapping) {
  const out = []
  for (const s of items) {
    const slot = mapping ? mapping[s.slot] : updated.indexOf(original[s.slot])
    if (slot >= 0) out.push({ ...s, slot })
  }
  return validStops(updated, out)
}
export function take(rows, items, slot) {
  const result = items.find((s) => s.slot === slot)
  if (!result || !open(rows[slot])) return { items }
  return {
    items: items.filter((s) => s !== result),
    input: result.input
      ? { ...result.input, entered: true, origin: 'Restored entry · Not logged' }
      : null,
  }
}

export function stations(rows, ex, blocked = []) {
  const busy = new Set(blocked)
  return rows.map((r, slot) => {
    const mate = partner(rows, slot)
    const linked = mate >= 0 && open(rows[mate])
    const gear = [...new Set([...needs(r.id, ex), ...(linked ? needs(rows[mate].id, ex) : [])])]
    return {
      slot,
      gear,
      blocked: gear.filter((k) => busy.has(k)),
      mate: linked ? mate : -1,
      remaining: r.sets - r.logs.length,
    }
  })
}

const display = (input) =>
  [
    input.kg !== '' ? (Number(input.kg) === 0 ? 'Bodyweight' : input.kg + ' kg') : '',
    input.reps !== '' ? input.reps + ' reps' : '',
    input.rir !== '' ? (input.rir === '5' ? '5+' : input.rir) + ' RIR' : '',
  ]
    .filter(Boolean)
    .join(' · ') || 'Empty fields'
const draftLabel = (slot, e) => 'Exercise ' + (slot + 1) + ' · Set ' + (e.logs.length + 1)
const label = (k) => equipment[k] || k
export function switchPanel({
  rows,
  slot,
  ex,
  items,
  blocked,
  ic,
  b,
  esc,
  thumb,
  pop,
  remember,
  pending,
}) {
  const available = stations(rows, ex).filter((r) => r.remaining > 0)
  const keys = [...new Set(available.flatMap((r) => r.gear))]
  const busy = new Set(blocked.filter((k) => keys.includes(k)))
  const name = (i) => esc(ex[rows[i].id][0])
  const gear = (k) => esc(label(k))
  pop(
    'Switch exercise',
    `<div id="swPanel">
 <div class="swCurrent"><div><small>Exercise ${slot + 1} · Current</small><b>${name(slot)}</b></div><strong id="ssRest"></strong></div>
 <p>${pending ? 'Your entry stays with this set. ' : ' '}Switching keeps the workout order and rest timer.</p>
 ${
   keys.length
     ? `<div class="swTitle"><h3>What’s busy?</h3><button type="button" class="link" id="swReset">Clear</button></div>
 <div id="swGear">${keys.map((k) => `<button type="button" data-busy="${esc(k)}" aria-pressed="${busy.has(k)}">${gear(k)}${ic('x')}</button>`).join('')}</div><p>Mark equipment to filter the list. Both exercises in a superset need to be available.</p>`
     : ''
 }
 <div class="swTitle"><h3>Available now</h3><small id="swCount" aria-live="polite"></small></div>
 <div id="swOptions"></div>
 <div id="swLater"></div>
 <div class="swBottom">${b('gearLive', ic('dumb') + ' Change equipment', 'ghost')}${b('openQueue', 'All sets ' + ic('next'), 'link')}</div></div>`,
  )
  const root = document.getElementById('swPanel')
  function draw() {
    const choices = stations(rows, ex, [...busy]).filter((x) => x.remaining > 0 && x.slot !== slot)
    const options = choices.filter((x) => !x.blocked.length)
    const later = choices.filter((x) => x.blocked.length)
    const card = ({ slot: i, mate, gear: equipmentKeys }) => {
      const e = rows[i],
        held = items.find((x) => x.slot === i)?.input
      const step = e.steps?.[e.logs.length]
      const goal = step?.kg ? step.kg + ' kg × ' + step.reps : (step?.reps ?? e.target) + ' reps'
      return b(
        'exercise:' + i,
        thumb(e.id) +
          `<span><small>${draftLabel(i, e)} of ${e.sets}</small><b>${name(i)}</b>
      <small>${mate >= 0 ? 'Pair equipment · ' : ''}${equipmentKeys.map(gear).join(' · ') || 'Bodyweight'}</small>
      ${mate >= 0 ? `<small>Superset ${i < mate ? 'A' : 'B'} · ${name(mate)}</small>` : ''}
      ${held ? `<em>Entry · ${esc(display(held))}</em>` : `<small>Target · ${goal}</small>`}</span>${ic('next')}`,
        'swOption',
      )
    }
    document.getElementById('swCount').textContent = options.length + ' of ' + choices.length
    document.getElementById('swOptions').innerHTML =
      options.map(card).join('') ||
      '<p>No other exercises available. Clear a filter or change equipment.</p>'
    document.getElementById('swLater').innerHTML = later.length
      ? '<h3>Waiting for equipment</h3>' +
        later
          .map(
            (x) =>
              `<div><b>${x.slot + 1}. ${name(x.slot)}</b><small>${x.blocked.map(gear).join(' · ')}</small></div>`,
          )
          .join('')
      : ''
    for (const btn of root.querySelectorAll('[data-busy]'))
      btn.setAttribute('aria-pressed', String(busy.has(btn.dataset.busy)))
    if (document.getElementById('swReset')) document.getElementById('swReset').disabled = !busy.size
  }
  root.onclick = (e) => {
    const target = e.target.closest('button')
    if (!target) return
    if (target.id === 'swReset') busy.clear()
    else if (target.dataset.busy) {
      const key = target.dataset.busy
      if (busy.has(key)) busy.delete(key)
      else busy.add(key)
    } else return
    remember([...busy])
    draw()
  }
  draw()
}

export function returnStrip(rows, index, items, ex, b, ic, esc) {
  const targets = items.filter((s) => s.slot !== index && open(rows[s.slot]))
  if (!targets.length) return ''
  const s = targets[0],
    e = rows[s.slot]
  const repeated = rows.filter((row) => row.id === e.id).length > 1
  const text = s.input ? display(s.input) : draftLabel(s.slot, e)
  return b(
    'returnLift:' + s.slot,
    ic('back') +
      `<span><b>Return to ${esc(ex[e.id][0])}${repeated ? ' · ' + (s.slot + 1) : ''}</b><small>${s.input ? 'Entry · ' : ''}${esc(text)}</small></span>`,
    'swReturn',
  )
}
export function waitingReview(items, rows, slot, ex, b, esc) {
  const pending = items.filter((s) => s.input && (s.slot !== slot || !open(rows[slot])))
  if (!pending.length) return ''
  return `<div class="frAlert swReview" role="status"><b>${pending.length === 1 ? 'Another entry is unlogged' : pending.length + ' other entries are unlogged'}</b>
 ${pending.map((s) => `<div><strong>${esc(ex[s.id][0])} · Exercise ${s.slot + 1} · Set ${s.done + 1}</strong><small>${esc(display(s.input))}</small>${open(rows[s.slot]) ? b('exercise:' + s.slot, 'Review entry', 'link') : '<small>Outside time plan. Restore full workout to review.</small>'}</div>`).join('')}
 <label><input type="checkbox" id="swDiscard"> Leave ${pending.length === 1 ? 'this entry' : 'these entries'} out of my workout</label>
 <small id="swWarning" role="alert"></small></div>`
}
