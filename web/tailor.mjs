import { makeQuick } from './quick-plan.mjs'
import { skips, focuses } from './compose.mjs'
import { oneSide, still } from './kinetics/player.mjs'
import { equipment, needs } from './gear.mjs'
import { clockLabel } from './time-plan.mjs'

const aims = { Strength: 'Strength', Muscle: 'Build muscle', Consistency: 'Consistency' }
const levels = { New: 'Getting started', Returning: 'After a break', Regular: 'I lift regularly' }
const names = { Full: 'Full body', Upper: 'Upper body', Lower: 'Lower body' }
const summary = {
  New: 'Up to five exercises and two sets per lift. Choose your weights as you go.',
  Returning: 'Up to four exercises, one set each. Start fresh without your old weights.',
  Regular: 'More exercise options. Targets use your logged sets and effort when available.',
}
const rest = { Strength: 105, Muscle: 75, Consistency: 60 }
export function tailorButton(q, ic) {
  const label = q.experience ? levels[q.experience] : 'Personalise workout'
  return `<button id="tailor" type="button" data-do="tailor" aria-label="Personalise workout" aria-haspopup="dialog">${ic('tune')}${label}${ic('next')}</button>`
}
export function proposed(q, values) {
  const { kit, minutes, focus, experience, training_goal, skip } = values
  const until = minutes === 'until' ? q.until : null
  return {
    kit,
    minutes: until ? q.minutes : Number(minutes),
    until,
    focus,
    experience,
    training_goal,
    skip,
    avoid: values.avoid ?? [],
    rest: rest[training_goal],
    turn: 0,
  }
}
export function tailor({ q, ctx, esc, pop, ic, apply }) {
  const group = (name, label, choices, current) =>
    `<fieldset><legend>${label}</legend><div class="tlChoices">${Object.entries(choices)
      .map(
        ([id, text]) =>
          `<label><input type="radio" name="${name}" value="${id}" ${current === id ? 'checked' : ''}><span>${text}</span></label>`,
      )
      .join('')}</div></fieldset>`
  const pick = (name, title, choices, current) =>
    `<label>${title}<select name="${name}">${choices.map(([id, text]) => `<option value="${esc(String(id))}" ${id === current ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`
  const kits = [
    ...Object.keys(ctx.profileKits).map((k) => [k, 'My ' + k.slice(5).toLowerCase()]),
    ['Gym', 'Gym'],
    ['Dumbbells', 'Dumbbells'],
    ['Bodyweight', 'No equipment'],
    ['Chair', 'Chair + wall'],
  ]
  const times = Array.from({ length: 86 }, (_, i) => [i + 5, i + 5 + ' min'])
  if (q.until) times.unshift(['until', 'By ' + clockLabel(q.until)])
  pop(
    'Personalise workout',
    `<form id="tlForm">
 <section class="tlControls">
 ${group('experience', 'Lifting experience', levels, q.experience || 'New')}
 ${group('training_goal', 'My priority', aims, q.training_goal || 'Strength')}
 <div class="tlFields">${pick('kit', 'Equipment', kits, q.kit)}${pick('minutes', 'Time', times, q.until ? 'until' : q.minutes)}${pick(
   'focus',
   'Focus',
   focuses.map((f) => [f, names[f] || f]),
   q.focus,
 )}</div>
 <details id="tlSkips" ${q.skip?.length ? 'open' : ''}><summary>Leave out <span id="tlCount"></span>${ic('down')}</summary><div>${Object.entries(
   skips,
 )
   .map(
     ([id, name]) =>
       `<label><input type="checkbox" name="skip" value="${id}" ${q.skip?.includes(id) ? 'checked' : ''}><span>${name}</span></label>`,
   )
   .join('')}</div></details>
 </section>
 <section class="tlPreview" aria-label="Workout preview"><div id="tlMetrics" role="status"></div><div id="tlRemoved"></div><div id="tlResult"></div></section>
 <div class="tlCommit"><button type="button" id="tlEdit" class="ghost">Edit or save</button><button type="submit" id="tlApply" class="primary">Use on Today ${ic('next')}</button></div>
 </form>`,
  )
  const form = document.getElementById('tlForm')
  const el = (id) => form.querySelector('#tl' + id)
  const omitted = new Set(q.avoid || [])
  const read = () => {
    const data = new FormData(form)
    return proposed(q, { ...Object.fromEntries(data), skip: data.getAll('skip'), avoid: [...omitted] })
  }
  function render() {
    const query = read()
    const { plan, error } = makeQuick(query, ctx)
    el('Removed').innerHTML = [...omitted]
      .map(
        (id) =>
          `<button type="button" data-restore="${id}">${ic('reset')}Restore ${esc(ctx.ex[id][0])}</button>`,
      )
      .join('')
    el('Count').textContent = query.skip.length ? String(query.skip.length) : 'Optional'
    el('Apply').disabled = el('Edit').disabled = !plan
    el('Metrics').classList.toggle('tlMissing', !plan)
    if (!plan) {
      el('Metrics').textContent = error
      el('Result').innerHTML = ''
      return null
    }
    const n = plan.lines.reduce((a, row) => a + row[1], 0)
    const tools = [...new Set(plan.lines.flatMap(([id]) => needs(id, ctx.ex)))]
    el('Metrics').innerHTML =
      `<strong>${Math.floor(plan.seconds / 60)}<small>m</small> ${String(plan.seconds % 60).padStart(2, '0')}<small>s</small></strong><span>${n} ${n === 1 ? 'set' : 'sets'} · ${plan.rest}s rest</span>`
    el('Result').innerHTML = `<p>${summary[query.experience]}</p>${plan.lines
      .map(([id, n, r]) => {
        const move = ctx.ex[id]
        return `<div class="tlLift"><img alt="" src="${move[4] ? '/demos/' + id + '.jpg' : still(id)}"><span>${esc(move[0])}<small>${esc(move[1])}</small></span><b>${n} × ${r}${oneSide(id) ? '<small>each side</small>' : ''}</b><button type="button" data-omit="${id}" aria-label="Leave out ${esc(move[0])}">${ic('x')}</button></div>`
      })
      .join(
        '',
      )}<p>${tools.length ? tools.map((k) => esc(equipment[k])).join(' · ') + '.' : 'No equipment needed.'} Allow extra time for warm-ups.</p>`
    return plan
  }
  let plan = render()
  form.addEventListener('click', (e) => {
    const choice = e.target.closest('[data-omit],[data-restore]')
    if (!choice) return
    const id = choice.dataset.omit || choice.dataset.restore
    if (choice.dataset.omit) omitted.add(id)
    else omitted.delete(id)
    plan = render()
    const control = form.querySelector(`[data-restore="${id}"],[data-omit="${id}"]`)
    if (control) control.focus({ preventScroll: true })
    else el('Apply').focus({ preventScroll: true })
    el('Metrics').scrollIntoView({ block: 'nearest' })
  })
  form.onchange = () => {
    plan = render()
  }
  const submit = (edit) => {
    const fresh = render()
    if (!fresh || !plan || JSON.stringify(plan.lines) !== JSON.stringify(fresh.lines)) {
      plan = fresh
      document.getElementById('err').textContent = 'Review the updated plan before continuing.'
      el('Metrics').scrollIntoView({ block: 'center' })
      return
    }
    apply(read(), edit)
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    submit(false)
  }
  el('Edit').onclick = () => submit(true)
}
