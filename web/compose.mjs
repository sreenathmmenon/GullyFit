import { decode, hz, wave } from './message-audio.mjs'
import { saveDialog, editInventory, kitTitles, compareSetup, comparisonMarkup } from './setups.mjs'
import { progression } from './program.mjs'
import { missing, equipment, places, readKits } from './gear.mjs'
import { estimate, clockLabel } from './time-plan.mjs'
import { oneSide, still } from './kinetics/player.mjs'

const groups = {
  squat: 'goblet squat front hack leg chair zpress',
  hinge: 'hinge bridge dead rdl hip sumo ham',
  single: 'reverse lunge split walk',
  press: 'dbench floor bench push chest knees wall incline inc fly',
  row: 'row cable bbrow swim reversefly',
  vertical: 'lat pull pullover',
  overhead: 'press ohp machine',
  delts: 'side face reversefly shrug',
  curl: 'curl hammer curlbar hang preach',
  extend: 'pushdown tri kick ez dip',
  calf: 'calf heel calfm',
  trunk: 'bug bird taps touch march',
  hip: 'clams raise abduct adduct seated',
  pec: 'inc incline fly push knees wall chest dbench bench floor',
  rear: 'face reversefly swim shrug',
}
const orders = {
  Full: 'squat press row hinge trunk overhead single vertical',
  Upper: 'press row overhead vertical curl extend delts',
  Lower: 'squat hinge single calf hip',
  Push: 'press overhead extend pec delts',
  Pull: 'row vertical curl rear',
  Core: 'trunk',
  Arms: 'curl extend',
  Back: 'row vertical rear',
  Chest: 'press pec',
  Shoulders: 'overhead delts rear',
}
export const focuses = Object.keys(orders)
const labels = {
  Weekly: 'Weekly sets',
  Full: 'Full body',
  Upper: 'Upper body',
  Lower: 'Lower body',
}
const kits = kitTitles
const basic = { Gym: places.Gym, Dumbbells: ['db'], Bodyweight: [], Chair: ['chair', 'wall'] }
export const skips = {
  bench: 'Bench',
  rack: 'Rack',
  bar: 'Barbells',
  db: 'Dumbbells',
  cable: 'Cables',
  machines: 'Machines',
  floor: 'Floor work',
  squats: 'Squats',
  lunges: 'Lunges',
  pushups: 'Push-ups',
  deadlifts: 'Deadlifts',
}
const removes = {
  bench: ['flat', 'incline', 'pad'],
  bar: ['bar', 'ez'],
  cable: ['cable', 'pulldown', 'seatedRow'],
  rack: ['rack'],
  db: ['db'],
}
const omits = {
  floor: 'bridge bug bird clams taps raise swim touch knees push floor hip',
  squats: groups.squat,
  lunges: groups.single,
  pushups: 'push knees wall',
  deadlifts: 'dead sumo rdl hinge',
}
const harder = 'front dead bbrow pull rdl hip hinge bench hack zpress ohp incline dip sumo'.split(' ')
const words = (s) => s.split(' ')
const distinct = (a) => [...new Set(a)]
const duration = (s) => Math.floor(s / 60) + 'm ' + (s % 60 ? (s % 60) + 's' : '')
const setsOf = (lines) => lines.reduce((s, a) => s + a[1], 0)

export function buildSession(
  q,
  { ex, history = [], profileKits = {}, program, goals = [], coach = {} },
) {
  const {
    minutes,
    kit,
    focus,
    rest = 60,
    include = [],
    avoid = [],
    skip = [],
    easy = false,
    turn = 0,
  } = q
  const fail = (error) => ({ error, lines: [] })
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 90)
    return fail('Choose between 5 and 90 whole minutes.')
  if (!Number.isInteger(rest) || rest < 0 || rest > 300)
    return fail('Use a rest of 0 to 300 whole seconds.')
  if (include.length > 6) return fail('Pin up to six exercises.')
  const limits = focus === 'Weekly' ? q.limits : null
  const constrained = limits && Object.keys(limits).length > 0
  const gear = kit === 'Custom' ? q.equipment : (basic[kit] ?? profileKits[kit])
  if (
    !Array.isArray(gear) ||
    (!focuses.includes(focus) && !constrained) ||
    skip.some((k) => !Object.hasOwn(skips, k))
  )
    return fail('Check the equipment and focus.')
  const allowed = new Set(gear),
    banned = new Set([...avoid, ...(program?.excluded ?? [])])
  for (const k of skip) {
    for (const g of removes[k] ?? []) allowed.delete(g)
    if (omits[k]) for (const id of words(omits[k])) banned.add(id)
    if (k === 'machines') for (const id in ex) if (ex[id][2] === 'Machine') banned.add(id)
  }
  const blocked = (id) => banned.has(id) || missing(id, allowed, ex).length > 0
  for (const id of include) {
    if (!Object.hasOwn(ex, id)) return fail('Choose an exercise from the library.')
    if (banned.has(id))
      return fail(ex[id][0] + ' is excluded. Remove the pin or review your exclusions.')
    if (blocked(id))
      return fail(
        ex[id][0] +
          ' needs ' +
          missing(id, allowed, ex)
            .map((k) => equipment[k])
            .join(' + ') +
          '. Change equipment or remove this pin.',
      )
  }
  const beginner = q.experience ? q.experience !== 'Regular' : !program || program.level === 'New'
  const returning = q.experience === 'Returning'
  const gentle = q.experience === 'New' || returning
  const aim = q.training_goal ?? program?.goal
  const past = history.filter((w) => w.finished),
    known = new Map()
  for (const w of past)
    for (const e of w.exercises)
      if (e.logs.length && !known.has(e.id))
        known.set(e.id, e.logs.findLast((s) => s.kind !== 'drop') ?? e.logs.at(-1))
  const goal = new Set(goals.map((g) => g.move))
  const base = aim === 'Strength' ? 6 : aim === 'Muscle' ? 10 : 8
  const count =
    easy || returning ? 1 : beginner || minutes <= 20 || q.training_goal === 'Consistency' ? 2 : 3
  const prep = Math.min(120, minutes * 6),
    budget = minutes * 60
  const rows = [],
    reasons = {},
    last = {}
  // Use the runner's timing model plus a minimum cue allowance and a side change.
  function total() {
    const prefs = Object.fromEntries(
      rows.map(({ id }) => [
        id,
        { seconds: coach[id]?.seconds, delay: Math.max(5, coach[id]?.delay || 0) },
      ]),
    )
    return (
      prep +
      estimate(rows, 0, rest, prefs).seconds +
      rows.reduce((s, r) => s + (oneSide(r.id) ? 5 * r.sets : 0), 0)
    )
  }
  const remaining = (id) => {
    const group = ex[id][1]
    return constrained
      ? (limits[group] || 0) - rows.reduce((n, r) => n + (ex[r.id][1] === group ? r.sets : 0), 0)
      : Infinity
  }
  function add(id) {
    if (remaining(id) <= 0) return false
    const p = gentle
      ? {
          target: base,
          sets: count,
          reason: returning ? 'Fresh start · choose your load' : 'Choose your load',
        }
      : progression(past, id, base, count, easy)
    rows.push({ id, sets: 1, target: p.target, limit: p.sets, logs: [] })
    if (total() > budget) {
      rows.pop()
      return false
    }
    const previous = known.get(id)
    if (previous) last[id] = { kg: previous.kg, reps: previous.reps }
    reasons[id] = [
      include.includes(id) ? 'Pinned' : '',
      goal.has(id) ? 'Goal exercise' : '',
      previous ? p.reason : easy ? 'Light day' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return true
  }
  for (const id of distinct(include)) {
    if (remaining(id) <= 0)
      return fail(ex[id][0] + ' exceeds the open sets for ' + ex[id][1] + '. Unpin it or switch focus.')
    if (!add(id)) return fail('The pinned exercises need more time. Add minutes or unpin a movement.')
  }
  const order = constrained ? Object.keys(limits) : words(orders[focus])
  const poolFor = (key) =>
    constrained ? Object.keys(ex).filter((id) => ex[id][1] === key) : words(groups[key])
  function select(key) {
    const pool = poolFor(key).filter(
      (id) =>
        ex[id] &&
        !ex[id].personal &&
        !blocked(id) &&
        !rows.some((r) => r.id === id) &&
        (!beginner || !harder.includes(id) || (!gentle && known.has(id))),
    )
    const rank = (id) =>
      Number(goal.has(id)) * 8 +
      Number(known.has(id)) * 4 +
      (q.experience === 'Regular' && q.training_goal === 'Strength' && ex[id][2] === 'Barbell'
        ? 2
        : 0) +
      Number(ex[id][2] !== 'Bodyweight')
    pool.sort((a, b) => rank(b) - rank(a))
    for (let i = 0; i < pool.length; i++) if (add(pool[(turn + i) % pool.length])) return true
    return false
  }
  const max = Math.min(
    returning ? 4 : gentle ? 5 : 8,
    Math.ceil(minutes / 5) + 1,
    order.length + (order.length < 4 ? 2 : 0),
  )
  const fill = () => {
    for (let pass = 2; pass <= count; pass++)
      for (const r of rows) {
        if (r.sets >= r.limit || r.sets >= pass || remaining(r.id) <= 0) continue
        r.sets++
        if (total() > budget) r.sets--
      }
  }
  if (constrained) {
    for (const key of order) {
      if (rows.length >= max) break
      if (!rows.some((r) => ex[r.id][1] === key)) select(key)
    }
    fill()
    if (!rows.length)
      return fail(
        'No open sets fit your equipment, time and exclusions. Change equipment or choose another focus.',
      )
  } else {
    // Cover different movement patterns before allocating extra sets to the primary lifts.
    for (const key of order) {
      if (rows.length >= max) break
      if (!rows.some((r) => words(groups[key]).includes(r.id))) select(key)
      if (rows.length === 3) fill()
    }
    fill()
    if (order.length < 4)
      for (const key of order.concat(order)) {
        if (rows.length >= max) break
        if (select(key)) fill()
      }
    if (!rows.some((r) => order.some((key) => words(groups[key]).includes(r.id))))
      return fail(
        'No ' +
          (labels[focus] || focus).toLowerCase() +
          ' session fits. Try a different focus, more time or other equipment.',
      )
  }
  // Open steps prevent a previous session's weight from being filled into a new or returning lifter's set.
  const lines = rows.map((r) =>
      gentle
        ? [
            r.id,
            r.sets,
            r.target,
            { steps: Array.from({ length: r.sets }, () => ({ kg: null, reps: r.target })) },
          ]
        : [r.id, r.sets, r.target],
    ),
    seconds = total()
  return {
    id: 'custom',
    title:
      (labels[focus] || focus) +
      (easy
        ? ' · Light'
        : returning
          ? ' return'
          : q.training_goal === 'Muscle'
            ? ' muscle'
            : q.training_goal === 'Consistency'
              ? ' practice'
              : ' · Strength'),
    rest,
    lines,
    reasons,
    last,
    seconds,
    prep,
    restTime: rest * (setsOf(lines) - 1),
    setup: 25 * lines.length,
  }
}

export function openComposer(ctx) {
  const { ex, page, pop, close, api, esc, ic, b, editPlan, program, profile, language } = ctx
  const saved = readKits(profile),
    profileKits = {},
    kitNames = { ...kits }
  if (saved.place)
    for (const [k, v] of Object.entries(saved.presets)) {
      profileKits['saved' + k] = v
      kitNames['saved' + k] = 'My ' + k.toLowerCase()
    }
  let q = {
    equipment: [],
    minutes: ctx.minutes || 25,
    kit:
      ctx.kit && ctx.kit !== 'Any' && ctx.kit !== 'Gym'
        ? ctx.kit
        : saved.place
          ? 'saved' + (ctx.kit === 'Gym' ? 'Gym' : saved.place)
          : ctx.kit === 'Gym'
            ? 'Gym'
            : 'Bodyweight',
    rest: 60,
    limits: ctx.limits,
    focus: ctx.limits ? 'Weekly' : 'Full',
    easy: false,
    skip: [],
    include: [],
    avoid: [],
    turn: 0,
    ...ctx.quick,
    ...ctx.setup,
  }
  const el = (k) => document.getElementById(k)
  const options = (m, s) =>
    Object.entries(m)
      .map(([id, name]) => `<option value="${id}" ${id === s ? 'selected' : ''}>${esc(name)}</option>`)
      .join('')
  const moves = Object.fromEntries(
    [...new Set([...Object.keys(ex), ...q.include, ...q.avoid])]
      .filter((id) => Object.hasOwn(ex, id))
      .sort((a, b) => ex[a][0].localeCompare(ex[b][0]))
      .map((id) => [id, ex[id][0]]),
  )
  let draft, undo
  page(
    'compose',
    `<div class="cpHead"><div>${b(ctx.quick ? 'browseToday' : 'today', '← Today', 'link')}<h1>${ctx.setup ? esc(ctx.setup.name) : 'Plan a session'}</h1></div><button class="ghost" id="cpVoice">${ic('mic')} Describe in <span id="cpLang">${esc(language())}</span></button></div>
 <div class="cpGrid"><section id="cpControls" aria-label="Session preferences"></section><section id="cpResult" aria-label="Session preview"></section></div>`,
  )
  function chips(k, map) {
    return q[k]
      .map(
        (id) =>
          `<button type="button" class="cpChip" data-remove="${k}" data-id="${id}" aria-label="Remove ${esc(map[id])}">${esc(map[id])} ×</button>`,
      )
      .join('')
  }
  function draw() {
    const focal = document.activeElement?.id
    const expanded = el('cpMore')?.open
    const inventory = q.kit === 'Custom' ? q.equipment : (profileKits[q.kit] ?? basic[q.kit] ?? [])
    el('cpControls').innerHTML =
      `${q.until ? `<section class="qpDeadline"><strong>Finish by ${clockLabel(q.until)}</strong><div id="qpGap" role="status"></div><div><button type="button" class="link" id="qpFit">Fit remaining time</button><button type="button" class="link" id="qpDetach">Remove timer</button></div></section>` : ''}
 <div class="cpPair"><label>Minutes<input id="cpTime" inputmode="numeric" type="number" min="5" max="90" value="${Number.isFinite(q.minutes) ? q.minutes : ''}"></label><label>Rest in seconds<input id="cpRest" inputmode="numeric" type="number" min="0" max="300" value="${Number.isFinite(q.rest) ? q.rest : ''}"></label></div>
 <div class="cpPair"><label>Focus<select id="cpFocus">${options(Object.fromEntries((ctx.limits ? ['Weekly', ...focuses] : focuses).map((k) => [k, labels[k] || k])), q.focus)}</select></label><label>Equipment<select id="cpKit">${options(kitNames, q.kit)}</select></label></div>
 <div class="suGear"><small>${q.kit === 'Gym' ? 'Full gym access' : inventory.length ? inventory.map((k) => equipment[k]).join(' · ') : 'Bodyweight only'}</small><button type="button" class="link" id="suGear">Choose equipment</button></div>
 ${ctx.limits ? '<div id="cpWeekly"></div>' : ''}
 ${q.experience
   ? `<div class="cpPair"><label>Experience<select id="cpExperience">${options({ New: 'Getting started', Regular: 'Regular', Returning: 'After a break' }, q.experience)}</select></label><label>Training goal<select id="cpAim">${options({ Strength: 'Strength', Muscle: 'Build muscle', Consistency: 'Consistency' }, q.training_goal)}</select></label></div><small>${q.experience === 'Returning' ? 'One set per lift. ' : ''}${q.experience !== 'Regular' ? 'Enter fresh weights. ' : ''}Rest stays as set above.</small>`
   : `<details id="cpLevel"><summary>Experience &amp; goal · ${esc(program?.level === 'Regular' ? 'Regular' : 'Getting started')}</summary><div class="cpPair"><label>Experience<select id="cpExperience">${options({ New: 'Getting started', Regular: 'Regular', Returning: 'After a break' }, program?.level || 'New')}</select></label><label>Training goal<select id="cpAim">${options({ Strength: 'Strength', Muscle: 'Build muscle', Consistency: 'Consistency' }, program?.goal || 'Strength')}</select></label></div><small>Choose Regular to unlock heavier compound barbell lifts and previous-weight progression.</small></details>`}
 <label class="cpTick"><input id="cpEasy" type="checkbox" ${q.easy ? 'checked' : ''}>Light day · one set per exercise</label>
 <details id="cpMore" ${expanded ? 'open' : ''}><summary>Pin or exclude exercises</summary>
 <div class="cpPair"><label>Always include<select id="cpPin"><option value="">Pin a move</option>${options(moves)}</select></label><label>Leave out<select id="cpAvoid"><option value="">Exclude a move</option>${options(moves)}</select></label></div>
 <p>Pin up to six moves, even outside your focus. Exclusions take priority.</p>
 <div class="cpSkips">${Object.entries(skips)
   .map(
     ([k, v]) =>
       `<label><input type="checkbox" value="${k}" ${q.skip.includes(k) ? 'checked' : ''}>No ${v.toLowerCase()}</label>`,
   )
   .join('')}</div></details>
 ${q.include.length ? '<div class="cpChips">Pinned ' + chips('include', moves) + '</div>' : ''}
 ${q.avoid.length || q.skip.length ? '<div class="cpChips">Excluded ' + chips('avoid', moves) + chips('skip', skips) + '</div>' : ''}
 ${program?.excluded?.length ? '<small>Program exclusions · ' + program.excluded.map((id) => esc(moves[id])).join(', ') + '</small>' : ''}
 ${q.focus === 'Weekly' ? '<small>Weekly limits update as you train.</small>' : `<div class="suBar"><small>${ctx.setup ? 'Edits apply once unless saved.' : 'Reuse these choices on Today.'}</small><button type="button" class="ghost" id="suManage">${ctx.setup ? 'Manage setup' : 'Save setup'}</button></div>`}
 <button id="cpUndo" class="link" ${undo ? '' : 'hidden'}>Undo last change</button>`
    if (q.until) {
      el('qpDetach').onclick = () => change({ until: null })
      el('qpFit').onclick = () => {
        const minutes = Math.floor((q.until - Date.now()) / 60000)
        if (minutes >= 5 && minutes <= 90) change({ minutes })
        else
          el('qpGap').textContent =
            'Under five minutes left or clock changed. Remove the timer or choose another finish time on Today.'
      }
    }
    for (const [field, key] of [
      ['cpTime', 'minutes'],
      ['cpRest', 'rest'],
    ]) {
      const input = el(field)
      input.oninput = () => {
        if (!input.dataset.editing) {
          undo = q
          input.dataset.editing = '1'
          el('cpUndo').hidden = false
        }
        q = { ...q, [key]: input.valueAsNumber }
        preview()
      }
    }
    const chooseGear = () =>
      editInventory(ctx, inventory, (equipment) => change({ kit: 'Custom', equipment, turn: 0 }))
    el('suGear').onclick = chooseGear
    el('cpKit').onchange = (e) => {
      if (e.target.value !== 'Custom') return change({ kit: e.target.value, turn: 0 })
      e.target.value = q.kit
      chooseGear()
    }
    if (el('suManage')) el('suManage').onclick = () => saveDialog(ctx, q, profileKits, !!draft.error)
    el('cpFocus').onchange = (e) => change({ focus: e.target.value, turn: 0 })
    if (el('cpExperience')) {
      el('cpExperience').onchange = (e) =>
        change({
          experience: e.target.value,
          training_goal: el('cpAim')?.value || program?.goal || 'Strength',
          turn: 0,
        })
      el('cpAim').onchange = (e) =>
        change({
          experience: el('cpExperience')?.value || program?.level || 'New',
          training_goal: e.target.value,
          turn: 0,
        })
    }
    el('cpEasy').onchange = (e) => change({ easy: e.target.checked })
    el('cpPin').onchange = (e) => append('include', e.target.value)
    el('cpAvoid').onchange = (e) => append('avoid', e.target.value)
    el('cpPin').disabled = q.include.length >= 6
    for (const input of document.querySelectorAll('.cpSkips input'))
      input.onchange = () => {
        change({
          skip: [...document.querySelectorAll('.cpSkips input:checked')].map((i) => i.value),
        })
        el('cpMore')
          .querySelector('input[value="' + input.value + '"]')
          .focus({ preventScroll: true })
      }
    for (const btn of el('cpControls').querySelectorAll('[data-remove]'))
      btn.onclick = () => {
        const k = btn.dataset.remove
        change({ [k]: q[k].filter((id) => id !== btn.dataset.id) })
      }
    el('cpUndo').onclick = () => {
      q = undo
      undo = null
      draw()
    }
    preview()
    if (focal && focal.startsWith('cp')) el(focal)?.focus({ preventScroll: true })
  }
  function change(delta) {
    undo = q
    q = { ...q, ...delta }
    draw()
  }
  function append(k, id) {
    if (id) change({ [k]: distinct([...q[k], id]) })
  }
  function preview() {
    draft = buildSession(q, { ...ctx, profileKits })
    if (ctx.quick && !draft.error) draft.title = draft.title.replace(' · Strength', ' strength')
    if (ctx.setup && !draft.error) {
      draft.title = ctx.setup.name
      draft.setup_id = ctx.setup.id
    }
    if (el('suManage')) el('suManage').disabled = !!draft.error && !ctx.setup
    const result = el('cpResult')
    if (q.until) {
      const gap = Math.floor((q.until - Date.now()) / 1000)
      el('qpGap').textContent =
        gap <= 0
          ? 'Finish time passed. Remove the timer to continue.'
          : gap > 5400
            ? 'Check your local clock or remove the timer.'
            : !draft.error && gap < draft.seconds
              ? 'This preview runs past your finish time. Fit the remaining time or shorten the session.'
              : duration(gap) + ' remaining when previewed. Breaks count towards this time.'
    }
    if (el('cpWeekly'))
      el('cpWeekly').innerHTML =
        q.focus === 'Weekly'
          ? `<b>Open weekly sets</b>${Object.entries(ctx.limits)
              .map(([group, n]) => {
                const included = draft.lines.reduce(
                  (a, [id, count]) => (ex[id][1] === group ? a + count : a),
                  0,
                )
                return `<span>${esc(group)} <strong>${included} of ${n} in preview</strong></span>`
              })
              .join(
                '',
              )}<small>Up to one exercise per group, plus your pins. Scheduled work is already accounted for. ${b('volumeWeek', 'Review week', 'link')}</small>`
          : '<small>Weekly limits are off. Select Weekly sets to use them again.</small>'
    if (draft.error) {
      result.innerHTML = `<div class="cpProblem" role="status"><h2>Check your choices</h2><p>${esc(draft.error)}</p></div>`
      return
    }
    const { seconds, restTime, setup, prep, lines, last, reasons } = draft
    const portions = [
      ['Preparation', prep],
      ['Setup', setup],
      ['Work & cues', seconds - prep - restTime - setup],
      ['Rest', restTime],
    ]
    const moveRows = lines
      .map(([id, n, r]) => {
        const prev = last[id],
          name = esc(moves[id])
        const note = prev
          ? `Last set · ${prev.kg ? prev.kg + ' kg × ' : ''}${prev.reps} reps`
          : ex[id][2]
        const pinned = q.include.includes(id)
        const is3d = !ex[id][4] && !ex[id].personal
        return `<div class="cpMove"><button class="cpGuide" data-do="guide:${id}" aria-label="Guide for ${name}"><span class="cpThumb"><img alt="" src="${ex[id][4] ? '/demos/' + id + '.jpg' : still(id)}">${is3d ? '<span class="badge3d">3D</span>' : ''}</span><span><strong>${name}</strong><small>${esc(note)}</small></span></button><b>${n} × ${r}${oneSide(id) ? '<small>each side</small>' : ''}</b><button class="cpSwap" data-omit="${id}" aria-label="${pinned ? 'Unpin' : 'Exclude'} ${name}" title="${pinned ? 'Unpin' : 'Exclude'} ${name}">${pinned ? '−' : ic('x')}</button>${reasons[id] ? '<small>' + esc(reasons[id]) + '</small>' : ''}</div>`
      })
      .join('')
    result.innerHTML = `<div class="cpMetrics" role="status"><div><strong>~${Math.ceil(seconds / 60)} min</strong><small>of ${q.minutes} available</small></div><div><strong>${setsOf(lines)}</strong><small>sets</small></div><div><strong>${lines.length}</strong><small>exercises</small></div><button class="link" id="cpMix">${ic('reset')} Remix</button></div>
 <details class="cpClock"><summary><span>${portions.map(([k, v]) => `<i style="flex:${v}"></i>`).join('')}</span>Time estimate</summary>
 <p>${portions.map(([k, v]) => k + ' ' + duration(v)).join(' · ')} </p>
 <p>Includes 25 seconds per setup, your saved pace or 3 seconds per rep, cue time, logging and rest between sets. Allow extra time for warm-ups or waiting for equipment.</p></details>
 ${comparisonMarkup(compareSetup(lines, ctx.history, ctx.setup?.id), ctx)}
 <div class="cpRows">${moveRows}</div>
 <div class="cpActions">${b('beginPlan', 'Start session', 'primary')}<button class="ghost" id="cpEdit">Edit or save routine</button></div>`
    if (q.until) {
      const left = q.until - Date.now()
      result.querySelector('[data-do="beginPlan"]').disabled =
        left < draft.seconds * 1000 || left > 5400000
      el('cpEdit').textContent = 'Edit routine without timer'
    }
    el('cpMix').onclick = () => {
      const original = JSON.stringify(lines)
      for (let i = 1; i <= 10; i++) {
        const turn = q.turn + i
        if (JSON.stringify(buildSession({ ...q, turn }, { ...ctx, profileKits }).lines) !== original) {
          change({ turn })
          return
        }
      }
      el('cpMix').textContent = 'Only fit'
    }
    el('cpEdit').onclick = () => editPlan(draft)
    for (const btn of result.querySelectorAll('[data-omit]'))
      btn.onclick = () => {
        const id = btn.dataset.omit
        if (q.include.includes(id)) change({ include: q.include.filter((k) => k !== id) })
        else append('avoid', id)
      }
  }
  function voice() {
    if (!navigator.onLine) {
      pop(
        'Plan offline',
        '<p>Describe a session when you reconnect. All manual choices work offline.</p>',
      )
      return
    }
    pop(
      'Describe your session',
      `<label>Type or speak in ${esc(language())}<textarea maxlength="160" id="cpRequest" rows="3" placeholder="18 minutes, upper body, dumbbells only. Include hammer curls."></textarea></label>
 <p>Type or use your keyboard’s microphone. Record sends audio to Sarvam when you stop or after 15 seconds. Preview sends the text.</p>
 <div class="cpActions">${b('record:cpRequest', ic('mic') + ' Record', 'ghost', 'id="record"')}<button id="send" class="primary">Preview changes</button></div>
 <details id="cpAlt"><summary>Other ways to enter a request</summary>
 <p>Use keyboard dictation or choose a voice memo up to 15 seconds long.</p>
 <button type="button" class="ghost" id="cpType">Use keyboard</button>
 <button type="button" class="ghost" id="cpChoose">Choose audio</button>
 <input id="cpClip" type="file" accept="audio/*,.m4a,.wav" hidden>
 <p role="status" id="cpClipInfo"></p>
 <button type="button" class="primary" id="cpTranscribe" hidden>Send audio to Sarvam</button>
 </details>`,
    )
    const send = el('send'),
      input = el('cpRequest'),
      record = el('record')
    const file = el('cpClip'), choose = el('cpChoose'), transcribe = el('cpTranscribe'),
      info = el('cpClipInfo'), error = el('err')
    el('cpType').onclick = () => input.focus()
    choose.onclick = () => { if (!record.disabled && !send.disabled) file.click() }
    file.onchange = () => {
      const clip = file.files[0]
      transcribe.hidden = !clip
      info.textContent = clip ? 'Sending will replace the text with a transcript.' : ''
    }
    transcribe.onclick = async () => {
      const clip = file.files[0], before = input.value
      if (!clip || record.disabled || send.disabled) return
      choose.disabled = transcribe.disabled = send.disabled = record.disabled = true
      error.textContent = ''
      info.textContent = 'Checking audio…'
      try {
        const samples = await decode(clip)
        if (samples.length > 15 * hz) throw Error('Choose a clip up to 15 seconds long.')
        if (!input.isConnected) return
        info.textContent = 'Transcribing…'
        const result = await api('hear?lang=' + ctx.languageCode(), wave(samples, 0, samples.length / hz))
        if (!input.isConnected) return
        if (before !== input.value) throw Error('Your edits were kept. Send the clip again to replace them.')
        if (!result.text?.trim() || result.text.length > input.maxLength)
          throw Error('Try a shorter, clearer voice memo or type your request.')
        input.value = result.text
        file.value = ''
        transcribe.hidden = true
        el('cpAlt').open = false
        input.scrollIntoView({ block: 'nearest' })
      } catch (e) {
        error.textContent = e.name === 'Error' ? e.message : 'Could not read audio. Try a short voice memo or type instead.'
      } finally {
        info.textContent = ''
        choose.disabled = transcribe.disabled = send.disabled = record.disabled = false
      }
    }
    send.onclick = async () => {
      const text = input.value.trim()
      if (!text) {
        el('err').textContent = 'Describe a session first.'
        return
      }
      send.disabled = record.disabled = input.disabled = true
      send.textContent = 'Reading…'
      try {
        const data = await api('training/compose', { text })
        if (!send.isConnected) return
        const updates = { ...data, turn: 0 }
        for (const k of ['include', 'avoid', 'skip'])
          if (data[k]) updates[k] = distinct([...q[k], ...data[k]])
        if (updates.include?.length > 6)
          throw Error('Up to six exercises can be pinned. Remove a pin first.')
        const rows = [
          data.minutes && data.minutes + ' min',
          kitNames[data.kit],
          labels[data.focus] || data.focus,
          data.focus && q.focus === 'Weekly' ? 'Changing the focus turns off weekly set limits.' : '',
          data.easy === undefined ? '' : data.easy ? 'Light day' : 'Standard sets',
          ...(data.include || []).map((k) => 'Pin ' + moves[k]),
          ...(data.avoid || []).map((k) => 'Exclude ' + moves[k]),
          ...(data.skip || []).map((k) => 'No ' + skips[k].toLowerCase()),
        ]
        pop(
          'Review your choices',
          `<p>“${esc(text)}”</p><ul>${rows
            .filter(Boolean)
            .map((s) => '<li>' + esc(s) + '</li>')
            .join(
              '',
            )}</ul><p>Check each detail. Other choices stay in place. Save the setup to reuse these choices, or start a session when ready.</p><button id="cpApply" class="primary">Apply to preview</button>`,
        )
        el('cpApply').onclick = () => {
          close()
          change(updates)
        }
      } catch (e) {
        if (send.isConnected) el('err').textContent = e.message
      } finally {
        if (send.isConnected) {
          send.disabled = input.disabled = record.disabled = false
          send.textContent = 'Preview changes'
        }
      }
    }
  }
  el('cpVoice').onclick = voice
  draw()
  return async () => {
    if (!el('cpResult') || draft.error) return
    const panel = el('cpControls').closest('.compose')
    panel.inert = true
    try {
      if (q.focus === 'Weekly') await ctx.validateWeekly()
      if (ctx.setup) await ctx.checkSetup()
      if (ctx.quick) await ctx.checkQuick()
      if (q.until && (q.until - Date.now() < draft.seconds * 1000 || q.until - Date.now() > 5400000)) {
        preview()
        el('qpGap').scrollIntoView({ block: 'center' })
        return
      }
      await ctx.start(draft, false, q.until)
    } finally {
      panel.inert = false
    }
  }
}
