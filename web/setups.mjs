// A setup describes the constraints to plan against. It never stores generated targets.
import { equipment } from './gear.mjs'

export const kitTitles = {
  Gym: 'Full gym',
  Dumbbells: 'Dumbbells',
  Bodyweight: 'No equipment',
  Chair: 'Chair + wall',
  Custom: 'My equipment',
}
const goalName = (f) => ({ Full: 'Full body', Upper: 'Upper body', Lower: 'Lower body' })[f] || f

export function captureSetup(q, profileKits, id, name) {
  const { minutes, rest, focus, easy, include, avoid, skip, turn } = q
  if (focus === 'Weekly') throw Error('Plan from current weekly targets again next time.')
  const custom = q.kit === 'Custom' || q.kit.startsWith('saved')
  const items = q.kit === 'Custom' ? q.equipment : profileKits[q.kit]
  if (custom && !Array.isArray(items)) throw Error('Choose your equipment again.')
  return {
    id,
    name: name.trim(),
    minutes,
    rest,
    focus,
    easy,
    ...(q.experience ? { experience: q.experience, training_goal: q.training_goal } : {}),
    include: [...include],
    avoid: [...avoid],
    skip: [...skip],
    turn,
    kit: custom ? 'Custom' : q.kit,
    equipment: custom ? [...items] : [],
  }
}
export function changeSetups(items, item, first = false) {
  if (!item.name || item.name.length > 40) throw Error('Use a name between 1 and 40 characters.')
  const key = (s) => s.trim().normalize('NFKC').toLowerCase()
  if (items.some((s) => s.id !== item.id && key(s.name) === key(item.name)))
    throw Error('Choose a different name for this setup.')
  const updated = items.some((s) => s.id === item.id)
    ? items.map((s) => (s.id === item.id ? item : s))
    : [...items, item]
  if (updated.length > 12) throw Error('You can keep 12 setups. Remove one to make space.')
  return first ? [item, ...updated.filter((s) => s.id !== item.id)] : updated
}
export function summary(s) {
  const gear =
    s.kit === 'Custom'
      ? s.equipment.length
        ? s.equipment.map((k) => equipment[k]).join(' + ')
        : 'No equipment'
      : kitTitles[s.kit]
  return [
    s.minutes + ' min',
    goalName(s.focus),
    gear,
    s.training_goal || '',
    s.experience || '',
    s.easy ? 'Light day' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function chooseSetup({ items, esc, b, ic, pop }) {
  pop(
    'My setups',
    `<p>Open a fresh plan using your latest sets, goals and equipment. Your first setup appears on Today when there’s no program.</p><div class="suList">${items.map((s, i) => b('useSetup:' + s.id, `<span><b>${esc(s.name)}</b>${i === 0 ? '<em>First</em>' : ''}<small>${esc(summary(s))}</small></span>${ic('next')}`, 'suItem')).join('')}</div><div class="actions">${b('newSetup', ic('plus') + ' New setup', 'ghost')}</div>`,
  )
}
export function editInventory({ pop, close, esc }, selected, commit) {
  pop(
    'Available equipment',
    `<p>Choose everything you have here. Leave all unchecked for bodyweight only.</p>
 <div class="suToggles"><button type="button" id="suAll" class="link">Select all</button><button type="button" id="suNone" class="link">Clear all</button></div>
 <div class="suKit">${Object.entries(equipment)
   .map(
     ([id, title]) =>
       `<label><input type="checkbox" value="${id}" ${selected.includes(id) ? 'checked' : ''}>${esc(title)}</label>`,
   )
   .join('')}</div>
 <div class="actions"><button type="button" class="primary wide" id="suApply">Use equipment</button></div>`,
  )
  const all = [...document.querySelectorAll('.suKit input')]
  for (const [id, value] of [
    ['suAll', true],
    ['suNone', false],
  ])
    document.getElementById(id).onclick = () => all.forEach((el) => (el.checked = value))
  document.getElementById('suApply').onclick = () => {
    const inventory = all.filter((el) => el.checked).map((el) => el.value)
    close()
    commit(inventory)
  }
}
export function saveDialog(ctx, q, kits, invalid) {
  const { setup, items, esc, pop, close, saveSetup, openSaved, goHome } = ctx
  const $ = (id) => document.getElementById(id)
  const proposed = setup?.name ?? goalName(q.focus) + ' · ' + q.minutes + ' min'
  const primary = !items.length || items[0]?.id === setup?.id
  const name = esc(proposed)
  pop(
    setup ? 'Manage setup' : 'Save setup',
    `<div class="suSave">
 <label>Setup name<input id="suName" type="text" maxlength="40" autocomplete="off" value="${name}"></label>
 <strong>${esc(summary(captureSetup(q, kits, '', proposed)))}</strong>
 <p>Saves your training choices, time, rest, equipment, pins and exclusions. Exercises and targets update with your training. Your program stays on schedule.</p>
 <label class="suFirst"><input type="checkbox" id="suFirst" ${primary ? 'checked' : ''} ${items.length === 0 ? 'disabled' : ''}>Show first on Today</label>
 ${invalid ? '<p>Resolve the preview before saving changes.</p>' : ''}
 <div class="actions">
 <button type="button" id="suSave" class="primary" ${invalid ? 'disabled' : ''}>${setup ? 'Update setup' : 'Save setup'}</button>
 ${setup ? '<button type="button" id="suCopy" class="ghost" ' + (invalid ? 'disabled' : '') + '>Save a copy</button>' : ''}</div>
 ${setup ? '<button type="button" class="link" id="suRemove">Delete setup</button>' : ''}</div>`,
  )
  const submit = async (button, fn) => {
    const active = button.closest('dialog')
    const error = $('err')
    const controls = [...active.querySelectorAll('.suSave button:not(:disabled)')]
    controls.forEach((el) => (el.disabled = true))
    error.textContent = ''
    try {
      const { next, id } = fn()
      await saveSetup(next)
      if (!button.isConnected) return
      close()
      if (id) openSaved(id)
      else goHome()
    } catch (e) {
      if (button.isConnected) error.textContent = e.message
    } finally {
      controls.forEach((el) => (el.disabled = false))
    }
  }
  const upsert = (copy) => (e) =>
    submit(e.currentTarget, () => {
      const id = copy || !setup ? crypto.randomUUID().replaceAll('-', '') : setup.id
      const entry = captureSetup(q, kits, id, $('suName').value)
      let next = changeSetups(items, entry, $('suFirst').checked)
      if (!$('suFirst').checked && next.length > 1 && next[0].id === id)
        next = [...next.slice(1), next[0]]
      return { next, id }
    })
  $('suSave').onclick = upsert(false)
  if (setup) {
    $('suCopy').onclick = upsert(true)
    $('suRemove').onclick = () => {
      pop(
        'Delete setup?',
        `<p>Remove “${esc(setup.name)}” from Today? Your workouts, routines and program stay in place.</p><div class="suSave"><button type="button" id="suDelete" class="primary">Confirm deletion</button></div>`,
      )
      $('suDelete').onclick = (e) =>
        submit(e.currentTarget, () => ({ next: items.filter((s) => s.id !== setup.id) }))
    }
  }
  if (!setup) $('suName').select()
}

export function compareSetup(lines, history, id) {
  if (!id) return null
  const past = history.filter((w) => w.setup_id === id && w.finished && !w.template)
  if (!past.length) return null
  const previous = past[0]
  if (past[1]?.updated === previous.updated) return null
  const rows = []
  for (const [move, sets, reps] of lines) {
    const hits = previous.exercises.filter((e) => e.id === move)
    if (hits.length !== 1 || !hits[0].logs.length) continue
    const e = hits[0]
    const targets = Array.from({ length: e.sets }, (_, i) => e.steps?.[i]?.reps ?? e.target)
    const changed = sets !== e.sets || targets.some((r) => r !== reps)
    const prior = targets.every((r) => r === targets[0])
      ? e.sets + ' × ' + targets[0]
      : targets.join(', ') + ' reps'
    const actual = e.logs
      .map((s) => (s.kg ? s.kg + ' kg × ' : '') + s.reps + (s.kg ? '' : ' reps'))
      .join(' · ')
    rows.push({ move, prior, actual, next: sets + ' × ' + reps, changed })
  }
  return { previous, count: past.length, rows, first: rows.find((r) => r.changed) }
}

export function comparisonMarkup(compare, { ex, esc, b, ic, fmt }) {
  if (!compare) return ''
  const { previous, count, rows, first } = compare
  const title = first
    ? esc(ex[first.move][0]) + ' · ' + first.prior + ' → ' + first.next
    : 'Last session with this setup'
  return `<details class="suDelta"><summary><span><small>${count} ${count === 1 ? 'session' : 'sessions'} · Last on ${fmt(previous.updated * 1000)}</small><strong>${title}</strong></span>${ic('down')}</summary>
 ${rows.length ? `<div class="suCompare"><div><span>Exercise</span><span>Last plan</span><span>Now</span></div>${rows.map((r) => `<div><b>${esc(ex[r.move][0])}</b><span>${r.prior}</span><strong>${r.next}</strong><small>Logged · ${r.actual}</small></div>`).join('')}</div><p>Sets × reps, for exercises you logged last time. Your latest training, time and equipment can change these targets.</p>` : '<p>No matching logged exercises in this preview.</p>'}
 ${b('summary:' + previous.id, 'View last workout ' + ic('next'), 'link')}</details>`
}
