// Physical prerequisites are more specific than the catalog's single equipment label.
export const equipment = {
  db: 'Dumbbells',
  bar: 'Barbell',
  flat: 'Flat bench',
  incline: 'Incline bench',
  rack: 'Rack & safeties',
  chair: 'Chair',
  wall: 'Wall',
  support: 'Stable support',
  chin: 'Pull-up bar',
  bars: 'Parallel bars',
  cable: 'Cable & rope',
  pulldown: 'Lat pulldown',
  seatedRow: 'Cable row',
  ez: 'EZ bar',
  pad: 'Preacher bench',
  leg: 'Leg press',
  hack: 'Hack squat',
  ham: 'Leg curl',
  chest: 'Chest press',
  machine: 'Shoulder press',
  adduct: 'Adduction',
  abduct: 'Abduction',
  calfm: 'Calf machine',
}
export const places = {
  Home: ['db', 'chair', 'wall', 'support'],
  Gym: Object.keys(equipment),
  Travel: [],
}
const extra = {
  bench: ['bar', 'flat', 'rack'],
  incline: ['bar', 'incline', 'rack'],
  ohp: ['bar', 'rack'],
  front: ['bar', 'rack'],
  zpress: ['bar', 'rack'],
  dbench: ['db', 'flat'],
  fly: ['db', 'flat'],
  pullover: ['db', 'flat'],
  inc: ['db', 'incline'],
  ez: ['ez', 'flat'],
  preach: ['bar', 'pad'],
  hip: ['bar', 'flat'],
  lat: ['pulldown'],
  cable: ['seatedRow'],
  chair: ['wall', 'chair'],
  wall: ['wall'],
  march: ['support'],
  heel: ['support'],
}
const main = {
  Bodyweight: [],
  Dumbbells: ['db'],
  Barbell: ['bar'],
  Chair: ['chair'],
  Cable: ['cable'],
  'Pull-up bar': ['chin'],
  'Parallel bars': ['bars'],
}
export function needs(id, catalog) {
  if (catalog[id].personal) return catalog[id].requires
  const tag = catalog[id][2]
  return extra[id] ?? (tag === 'Machine' ? [id] : main[tag])
}
export function missing(id, available, catalog) {
  return needs(id, catalog).filter((key) => !available.has(key))
}
// Allow listed movement families only. A shared muscle label alone isn't a replacement.
const families = [
  'bench dbench floor chest push knees wall incline inc',
  'squat goblet front zpress hack leg chair',
  'reverse lunge split walk',
  'dead sumo rdl hinge',
  'bridge hip',
  'cable row bbrow',
  'pull lat',
  'ohp press machine',
  'curl curlbar hammer hang preach',
  'pushdown tri ez kick',
  'face reversefly swim',
  'calf heel calfm',
  'abduct raise clams',
  'bug bird touch taps',
].map((s) => s.split(' '))
const preferred = {
  bench: 'dbench floor push',
  incline: 'inc dbench floor push',
  dbench: 'floor push',
  inc: 'floor push',
  leg: 'goblet squat',
  front: 'goblet squat',
  hack: 'goblet squat',
  dead: 'sumo hinge',
  cable: 'row bbrow',
  lat: 'pull',
  rdl: 'hinge',
  chest: 'dbench floor push',
  pushdown: 'tri kick',
  machine: 'press',
}
export function reviewGear(work, available, catalog, history = [], excluded = []) {
  const blocked = new Set([...excluded, ...work.exercises.map((e) => e.id)])
  const used = new Set(
    history
      .filter((w) => w.finished)
      .flatMap((w) => w.exercises.filter((e) => e.logs.length).map((e) => e.id)),
  )
  const changes = []
  work.exercises.forEach((e, i) => {
    const left = (work.time_plan?.limits[i] ?? e.sets) - e.logs.length
    if (left <= 0) return
    const absent = missing(e.id, available, catalog)
    if (!absent.length) return
    const locked = !!e.warmups?.length && !e.logs.length
    const group = families.find((g) => g.includes(e.id)) ?? []
    const ids = [...new Set([...(preferred[e.id]?.split(' ') ?? []), ...group])]
    const choices = locked
      ? []
      : ids
          .filter((id) => catalog[id] && !blocked.has(id) && !missing(id, available, catalog).length)
          .sort((a, b) => Number(used.has(b)) - Number(used.has(a)))
    changes.push({ i, absent, choices, left, locked, used })
  })
  return changes
}

// Favor the closest familiar option, but move an earlier match if that lets
// another lift use its only available alternative. Manual choices take priority.
export function assign(changes, manual = {}) {
  const taken = new Map(),
    fixed = new Set(),
    chosen = {}
  for (const { i, choices } of changes) {
    if (!Object.hasOwn(manual, i)) continue
    const id = manual[i]
    if (id && (!choices.includes(id) || taken.has(id))) continue
    if (id) taken.set(id, i)
    fixed.add(i)
    chosen[i] = id
  }
  const byIndex = new Map(changes.map((x) => [x.i, x]))
  function find(i, seen) {
    if (seen.has(i) || fixed.has(i)) return false
    seen.add(i)
    const opts = byIndex.get(i).choices
    const free = opts.find((id) => !taken.has(id))
    const next = free ?? opts.find((id) => find(taken.get(id), seen))
    if (!next) return false
    taken.set(next, i)
    chosen[i] = next
    return true
  }
  for (const { i } of changes) find(i, new Set())
  return chosen
}

export function changeGear(work, chosen, cursor) {
  const exercises = [],
    limits = [],
    priorities = [],
    mapping = []
  const rows = work.exercises
  const original = work.time_plan
  const used = new Set(rows.map((e) => e.id))
  let changes = 0
  function append({ row, limit, rule, key }) {
    if (key != null) mapping[key] = exercises.length
    exercises.push(row)
    limits.push(limit)
    priorities.push(rule)
  }
  for (let i = 0; i < rows.length; i++) {
    const ids = rows[i].paired ? [i, i + 1] : [i]
    const before = [],
      active = [],
      after = []
    for (const k of ids) {
      const e = rows[k]
      const id = chosen[k]
      const limit = original?.limits[k] ?? e.sets
      const rule = original?.priorities?.[k] ?? 'auto'
      if (!id) {
        active.push({ row: structuredClone(e), limit, rule, key: k })
        continue
      }
      if (used.has(id) || limit <= e.logs.length || (!e.logs.length && e.warmups?.length))
        throw Error('Review the available lifts again.')
      changes++
      used.add(id)
      const n = e.logs.length
      if (n) {
        const past = {
          ...structuredClone(e),
          sets: n,
          paired: false,
          steps: e.steps?.slice(0, n) ?? [],
        }
        ;(k === i ? before : after).push({ row: past, limit: n, rule: 'auto' })
      }
      const steps = Array.from({ length: e.sets - n }, (_, j) => ({
        reps: e.steps?.[n + j]?.reps ?? e.target,
        kg: null,
      }))
      const row = {
        id,
        sets: steps.length,
        target: steps[0].reps,
        steps,
        paired: !!e.paired,
        rest: e.rest ?? null,
        logs: [],
        warmups: [],
      }
      active.push({ row, limit: limit - n, rule, key: k })
    }
    ;[...before, ...active, ...after].forEach(append)
    if (ids.length === 2) i++
  }
  if (exercises.length > 20)
    throw Error('Keep more original lifts. Preserving finished sets would exceed 20 exercise blocks.')
  return {
    exercises,
    mapping,
    cursor: mapping[cursor],
    time_plan: original ? { ...original, limits, priorities } : null,
    changes,
  }
}

export function fromEditor(plan) {
  return {
    exercises: plan.lines.map(([id, sets, target, opts]) => ({
      id,
      sets,
      target,
      paired: opts?.paired,
      steps: opts?.steps,
      rest: opts?.rest,
      logs: [],
    })),
  }
}
export function toEditor(plan, chosen, result) {
  const p = structuredClone(plan)
  p.lines = p.lines.map((line, i) => {
    if (!chosen[i]) return line
    const { id, sets, target, steps, paired, rest } = result.exercises[i]
    return [id, sets, target, { steps, paired, rest }]
  })
  // Saving an adaptation must never silently overwrite the source template.
  delete p.templateId
  delete p.version
  return p
}

import { still } from './kinetics/player.mjs'

export function readKits(profile) {
  const presets = structuredClone(places)
  try {
    const saved = JSON.parse(localStorage.getItem('gf.equipment.' + profile))
    if (Object.hasOwn(places, saved?.place) && saved.presets) {
      for (const key of Object.keys(places))
        if (Array.isArray(saved.presets[key]))
          presets[key] = [
            ...new Set(
              saved.presets[key].filter((id) => typeof id === 'string' && Object.hasOwn(equipment, id)),
            ),
          ]
      return { presets, place: saved.place }
    }
  } catch {}
  return { presets, place: null }
}

export function equipmentReview({
  work,
  cursor,
  live,
  heldSlots = [],
  profile,
  ex,
  ic,
  esc,
  history,
  excluded,
  commit,
}) {
  const storeKey = 'gf.equipment.' + profile
  const { presets, place: savedPlace } = readKits(profile)
  let place = savedPlace ?? 'Home'
  let available = new Set(presets[place]),
    manual = {},
    choices,
    changes,
    locked = false
  const dialog = document.createElement('dialog')
  dialog.className = 'gearReview'
  dialog.setAttribute('aria-labelledby', 'gearTitle')
  dialog.innerHTML = `
 <header><h2 id="gearTitle">Change equipment</h2><button class="icon" aria-label="Close equipment review" data-cancel>${ic('x')}</button></header>
 <section class="gearScroll">
 <div class="gearPlaces">${Object.keys(places)
   .map((k) => '<button data-place="' + k + '">' + k + '</button>')
   .join('')}</div>
 <details id="gearOptions"><summary><span><strong>Available equipment</strong><small id="gearNames"></small></span>${ic('tune')}</summary>
 <div class="gearChecks">${Object.entries(equipment)
   .map(([id, label]) => '<label><input type="checkbox" value="' + id + '">' + esc(label) + '</label>')
   .join('')}</div>
 <button type="button" class="link" id="gearClear">Bodyweight only</button>
 </details>
 <div class="gearSave"><button class="link" id="saveGear"></button><small role="status" id="saveGearStatus">On this browser</small></div>
 <div class="gearHeading"><h3>Review changes</h3><small id="gearTotals" role="status"></small></div>
 <div id="gearRows"></div>
 <p id="gearExplain"></p>
 </section>
 <footer><div id="gearPending" role="status"></div><div id="gearError" role="alert"></div><button class="primary wide" id="gearApply"></button></footer>`
  document.body.append(dialog)
  dialog.oncancel = (e) => {
    if (locked) e.preventDefault()
  }
  dialog.onclose = () => dialog.remove()
  const get = (s) => dialog.querySelector(s)
  const confirm = get('#gearApply')
  get('[data-cancel]').onclick = () => dialog.close()
  function draw() {
    changes = reviewGear(work, available, ex, history, excluded)
    choices = assign(changes, manual)
    const changed = Object.values(choices).filter(Boolean).length
    const outstanding = changes.length - changed
    get('#gearError').textContent = ''
    get('#gearTotals').textContent = changes.length
      ? changed + ' of ' + changes.length + ' matched'
      : 'All available'
    get('#gearRows').innerHTML =
      changes
        .map(({ i, absent, choices: options, left, locked: guard, used }) => {
          const row = work.exercises[i]
          const current = choices[i]
          const blocked = Object.entries(choices)
            .filter(([j]) => Number(j) !== i && manual[j])
            .map(([, v]) => v)
          const id = current || row.id
          const name = esc(ex[row.id][0])
          const img = ex[row.id][4] ? '/demos/' + row.id + '.jpg' : still(row.id)
          const reason = guard
            ? 'Saved warm-ups · Keep this lift'
            : !options.length
              ? 'No matching alternative'
              : current
                ? (used.has(current) ? 'Previously logged' : 'Similar movement') + ' · ' + ex[id][2]
                : 'Original still needs equipment'
          return (
            '<section class="gearMove"><div><img alt="" src="' +
            img +
            '"><span><b>' +
            name +
            '</b><small>Needs ' +
            absent.map((k) => esc(equipment[k])).join(' + ') +
            '</small></span></div>' +
            (options.length
              ? '<select aria-label="Alternative for ' +
                name +
                '" data-replace="' +
                i +
                '"><option value="">Keep original</option>' +
                options
                  .map(
                    (key) =>
                      '<option value="' +
                      key +
                      '" ' +
                      (key === current ? 'selected' : '') +
                      (blocked.includes(key) ? ' disabled' : '') +
                      '>' +
                      esc(ex[key][0]) +
                      '</option>',
                  )
                  .join('') +
                '</select>'
              : '') +
            '<small class="' +
            (current ? 'gearMatched' : 'gearMissing') +
            '">' +
            esc(reason) +
            ' · ' +
            left +
            (left === 1 ? ' set' : ' sets') +
            '</small></section>'
          )
        })
        .join('') || '<p>All remaining lifts fit this equipment list.</p>'
    get('#gearRows')
      .querySelectorAll('select')
      .forEach(
        (s) =>
          (s.onchange = () => {
            manual[s.dataset.replace] = s.value
            draw()
            get('[data-replace="' + s.dataset.replace + '"]').focus({ preventScroll: true })
          }),
      )
    const notes = []
    if (changed) {
      notes.push(
        'Reps and rest carry over. Set new weights for replacement lifts. Each starts without notes or progression rules.',
      )
      const cleared = heldSlots.filter((i) => choices[i]).map((i) => i + 1)
      if (cleared.length)
        notes.push(
          'Unlogged entries will clear for exercise ' +
            cleared.join(', ') +
            '. Undo equipment changes immediately to restore them.',
        )
      if (live && choices[cursor]) notes.push('Unsaved input for the current lift will clear.')
      if (work.time_plan)
        notes.push('Your finish time stays set. Check the new estimate after applying.')
    }
    if (outstanding)
      notes.push('Unmatched lifts stay in your workout. You can skip them or change equipment.')
    get('#gearExplain').textContent = notes.join(' ')
    get('#gearPending').textContent = outstanding
      ? outstanding +
        (outstanding === 1 ? ' lift still needs equipment' : ' lifts still need equipment')
      : ''
    confirm.textContent = get('#gearOptions').open
      ? 'Review equipment list'
      : changed
        ? (live ? 'Apply ' : 'Review ') + changed + (changed === 1 ? ' swap' : ' swaps')
        : 'Back to workout'
  }
  function display() {
    dialog
      .querySelectorAll('[data-place]')
      .forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.place === place)))
    dialog
      .querySelectorAll('.gearChecks input')
      .forEach((input) => (input.checked = available.has(input.value)))
    get('#gearNames').textContent =
      available.size > 4
        ? available.size + ' equipment types'
        : Array.from(available, (k) => equipment[k]).join(' · ') || 'Bodyweight only'
    get('#saveGear').textContent = 'Save ' + place + ' equipment'
    get('#saveGearStatus').textContent = 'On this browser'
    manual = {}
    draw()
  }
  get('#gearOptions').ontoggle = () => {
    if (!locked) draw()
  }
  dialog.querySelectorAll('[data-place]').forEach(
    (button) =>
      (button.onclick = () => {
        place = button.dataset.place
        available = new Set(presets[place])
        display()
      }),
  )
  dialog.querySelectorAll('.gearChecks input').forEach(
    (input) =>
      (input.onchange = () => {
        if (input.checked) available.add(input.value)
        else available.delete(input.value)
        display()
      }),
  )
  get('#gearClear').onclick = () => {
    available.clear()
    display()
  }
  get('#saveGear').onclick = () => {
    try {
      presets[place] = [...available]
      localStorage.setItem(storeKey, JSON.stringify({ place, presets }))
      get('#saveGearStatus').textContent = 'Saved on this browser'
    } catch {
      get('#saveGearStatus').textContent = 'Could not save locally'
    }
  }
  confirm.onclick = async () => {
    if (locked) return
    if (get('#gearOptions').open) {
      get('#gearOptions').open = false
      get('.gearScroll').scrollTop = 0
      draw()
      return
    }
    try {
      const result = changeGear(work, choices, cursor)
      if (!result.changes) {
        dialog.close()
        return
      }
      locked = true
      dialog.querySelectorAll('button,select,input').forEach((el) => (el.disabled = true))
      await commit(choices, result)
      dialog.close()
    } catch (e) {
      get('#gearError').textContent = e.message
      dialog.querySelectorAll('button,select,input').forEach((el) => (el.disabled = false))
    } finally {
      locked = false
    }
  }
  display()
  dialog.showModal()
}
