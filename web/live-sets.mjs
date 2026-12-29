import { tagged, typeOptions, sameType, suffix } from './set-types.mjs'
// Compare by exercise occurrence and working-set position. Missing lifts,
// warm-ups, future sets and changes in load never contribute to rep deltas.
export function liveSets(rows, history) {
  const latest = new Map(),
    seen = new Map()
  for (const session of history) {
    if (!session.finished || session.template) continue
    for (const row of session.exercises) {
      const ref = latest.get(row.id)
      if (row.logs.length && (!ref || session.updated > ref.updated)) latest.set(row.id, session)
    }
  }
  let reps = 0,
    volume = 0,
    logged = 0,
    planned = 0,
    comparable = 0,
    delta = 0
  const lifts = rows.map((row) => {
    const n = seen.get(row.id) ?? 0
    seen.set(row.id, n + 1)
    const session = latest.get(row.id)
    const prior = session?.exercises.filter((e) => e.id === row.id)[n]
    const sets = Array.from({ length: row.sets }, (_, i) => {
      const actual = row.logs[i],
        last = prior?.logs[i],
        plan = row.steps?.[i] ?? { reps: row.target }
      const change =
        actual && last && sameType(actual, last) && actual.kg === last.kg
          ? actual.reps - last.reps
          : null
      if (actual) {
        reps += actual.reps
        volume += actual.reps * actual.kg
        logged++
      }
      if (change !== null) {
        comparable++
        delta += change
      }
      planned++
      return { actual, last, plan, change }
    })
    return { sets, previous: prior?.logs.length ? session.updated : null }
  })
  return { lifts, reps, volume: +volume.toFixed(2), logged, planned, comparable, delta }
}
export function correctSet(original, values, weighted) {
  const rawKg = String(values.kg).trim().replace(',', '.'),
    rawReps = String(values.reps).trim()
  const kg = Number(rawKg),
    reps = Number(rawReps)
  if (!/^\d+(?:\.\d{1,2})?$/.test(rawKg) || kg > 1500 || (weighted && !kg))
    throw Error(
      weighted
        ? 'Enter total kg above 0, up to 1,500.'
        : 'Enter 0 for bodyweight or up to 1,500 kg.',
    )
  if (!/^\d+$/.test(rawReps) || reps < 1 || reps > 500) throw Error('Enter 1 to 500 whole reps.')
  if (!['', '0', '1', '2', '3', '4', '5'].includes(values.rir))
    throw Error('Check reps in reserve.')
  const rir = values.rir === '' ? null : +values.rir
  if (kg === original.kg && reps === original.reps && rir === (original.rir ?? null))
    return original
  return { ...original, kg, reps, rir, source: 'manual' }
}

const qty = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const diff = (n) =>
  n === 0 ? 'Matched' : (n > 0 ? '+' : '−') + Math.abs(n) + (Math.abs(n) === 1 ? ' rep' : ' reps')
const unit = (set) =>
  set
    ? (set.kg ? qty(set.kg) + ' × ' : '') +
      set.reps +
      (set.kg ? '' : set.reps === 1 ? ' rep' : ' reps') +
      suffix(set)
    : '—'
const reserve = (set) =>
  set?.rir == null ? '' : '<small>' + set.rir + (set.rir === 5 ? '+' : '') + ' RIR</small>'
export function liveBoard({
  rows,
  history,
  names,
  esc,
  fmt,
  icon,
  pop,
  b,
  slot,
  pair,
  queue,
  gear,
  lock,
  weighted,
  position,
}) {
  const model = liveSets(rows, history)
  const caption = model.comparable
    ? '<strong>' +
      diff(model.delta) +
      '</strong> across ' +
      model.comparable +
      ' of ' +
      model.logged +
      ' logged sets at the same load and set number.'
    : model.logged
      ? 'No sets match the same weight and set number from your last session.'
      : 'Log a set to compare reps at the same weight and set number.'
  const cards = model.lifts
    .map(({ sets, previous }, i) => {
      const row = rows[i],
        now = i === slot,
        group = pair(rows, i)
      const heading = `<header><div>${group ? '<em>' + group + '</em>' : ''}<h3>${names[i]}</h3></div><span>${row.sets ? row.logs.length + ' / ' + row.sets : 'Skipped'}</span></header>`
      const head = `<div class="lsLine lsLabels"><span>Set</span><span>${previous ? fmt(previous * 1000) : 'Last'}</span><span>Plan</span><span>Logged</span></div>`
      const lines = sets
        .map(({ actual, last, plan, change }, j) => {
          const pending = now && j === row.logs.length
          const title = names[i] + ' set ' + (j + 1)
          const result = actual
            ? `<b>${unit(actual)}</b>${reserve(actual)}${change != null ? '<small class="' + (change > 0 ? 'lsGain' : '') + '">' + diff(change) + '</small>' : last ? (sameType(last, actual) ? '<small>Load changed</small>' : '<small>Type changed</small>') : ''}`
            : pending
              ? 'Now'
              : '—'
          const value =
            actual && !lock
              ? b(
                  'fixLive:' + i + '-' + j,
                  result + icon('pencil'),
                  'lsFix',
                  'aria-label="Edit ' + title + ' · ' + unit(actual) + '"',
                )
              : '<span>' + result + '</span>'
          return `<div class="lsLine${pending ? ' lsNow' : ''}" data-ls="${i}-${j}"><span>${j + 1}</span><span>${unit(last)}${reserve(last)}</span><span>${unit(plan)}</span>${value}</div>`
        })
        .join('')
      return `<section class="lsCard" data-lift-slot="${i}">${heading}${sets.length ? head + lines : ''}</section>`
    })
    .join('')
  pop(
    'Workout overview',
    `<div id="lsBoard">
  <div class="lsNav"><button type="button" aria-pressed="true" id="lsSets">Working sets</button><button type="button" aria-pressed="false" id="lsList">Exercises</button><span id="ssRest"></span></div>
  <div id="lsCards">
  <div class="lsTotals"><div><b>${model.logged} / ${model.planned}</b>Sets</div><div><b>${qty(model.reps)}</b>Reps</div><div><b>${qty(model.volume)}</b>Volume · kg</div></div>
  <div class="lsCaption">${caption}</div>
  <div class="lsTools"><span>kg × reps · Working sets only</span>${b('liveCurrent', 'Current lift', 'link')}</div>
  ${cards}
  <small>${lock ? esc(lock) : 'Tap a logged set to correct it. Your current entry stays in place.'}</small></div>
  <div class="routine liveList" id="lsQueue" hidden>${queue}</div>
  ${gear}
  </div>`,
  )
  const $ = (id) => document.getElementById(id)
  const board = $('lsBoard')
  function display(list) {
    $('lsList').setAttribute('aria-pressed', String(list))
    $('lsSets').setAttribute('aria-pressed', String(!list))
    $('lsCards').hidden = list
    $('lsQueue').hidden = !list
  }
  $('lsSets').onclick = () => display(false)
  $('lsList').onclick = () => display(true)
  if (position) {
    const trigger = board.querySelector('[data-ls="' + position + '"] button')
    trigger?.focus({ preventScroll: true })
    trigger?.scrollIntoView({ block: 'center' })
  }
  return {
    current() {
      board.querySelector('[data-lift-slot="' + slot + '"]')?.scrollIntoView({ block: 'start' })
    },
    edit(key) {
      const [i, j] = key.split('-').map(Number)
      const saved = rows[i]?.logs[j]
      if (lock || !saved || board.querySelector('#lsEdit')) return
      const line = board.querySelector('[data-ls="' + key + '"]')
      const form = document.createElement('div')
      form.id = 'lsEdit'
      form.innerHTML = `<div><strong>${names[i]} · Set ${j + 1}</strong><small>Saved · ${unit(saved)}${saved.rir != null ? ' · ' + saved.rir + (saved.rir === 5 ? '+' : '') + ' RIR' : ''}</small></div>
     <div class="lsFields"><label>Total kg<input id="lsKg" type="text" inputmode="decimal" value="${saved.kg}" autocomplete="off"></label><label>Reps<input id="lsReps" type="text" inputmode="numeric" value="${saved.reps}" autocomplete="off"></label>
     <label>RIR<select id="lsRir">${['', 0, 1, 2, 3, 4, 5].map((v) => '<option value="' + v + '" ' + (v === (saved.rir ?? '') ? 'selected' : '') + '>' + (v === '' ? 'Skip' : v === 5 ? '5+' : v) + '</option>').join('')}</select></label></div>
     <label class="dsType">Set type<select id="lsType">${typeOptions(saved)}</select></label>
     <small class="lsError" role="alert"></small>
     <div class="lsActions"><button type="button" class="ghost" id="lsCancel">Cancel</button>${b('applyLive', 'Save change', 'primary')}</div>`
      line.after(form)
      const controls = board.querySelectorAll('button:enabled')
      const locked = [...controls].filter((c) => !form.contains(c))
      locked.forEach((c) => (c.disabled = true))
      $('lsCancel').onclick = () => {
        form.remove()
        locked.forEach((c) => (c.disabled = false))
        line.querySelector('button').focus()
      }
      $('lsKg').focus({ preventScroll: true })
      $('lsKg').select()
      form.scrollIntoView({ block: 'center' })
      return () => {
        try {
          const set = correctSet(
            saved,
            { kg: $('lsKg').value, reps: $('lsReps').value, rir: $('lsRir').value },
            weighted(rows[i].id),
          )
          const kind = $('lsType').value
          const updated = kind === (saved.kind || 'normal') ? set : tagged(set, kind)
          if (updated.kind === 'failure' && updated.rir > 0)
            throw Error('For failure choose 0 or skip RIR.')
          return { i, j, key, set: updated, unchanged: updated === saved }
        } catch (e) {
          form.querySelector('.lsError').textContent = e.message
          return null
        }
      }
    },
  }
}
