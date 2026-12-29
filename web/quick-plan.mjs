import { buildSession, focuses } from './compose.mjs'
import { clockLabel, estimate } from './time-plan.mjs'
import { oneSide } from './kinetics/player.mjs'
import { equipment, needs } from './gear.mjs'

const names = { Full: 'Full body', Upper: 'Upper body', Lower: 'Lower body' }
const caption = (key) => names[key] || key
const kits = { Gym: 'Gym', Dumbbells: 'Dumbbells', Bodyweight: 'Bodyweight', Chair: 'Chair + wall' }
const kitLabel = (k) => kits[k] || 'My ' + k.slice(5).toLowerCase()
const totalSets = (p) => p.lines.reduce((n, line) => n + line[1], 0)
const span = (s) => Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'
const dateKey = (t) => new Date(t).toDateString()
export const clockText = (t, now) => clockLabel(t) + (dateKey(t) !== dateKey(now) ? ' tomorrow' : '')
export function endTime(value, now = Date.now()) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  const [h, m] = value.split(':').map(Number)
  const end = new Date(now)
  end.setHours(h, m, 0, 0)
  if (+end <= now) end.setDate(end.getDate() + 1)
  if (end.getHours() !== h || end.getMinutes() !== m) return null
  const minutes = Math.floor((end - now) / 60000)
  return minutes >= 5 && end - now <= 90 * 60000 ? +end : null
}
export function makeQuick(query, ctx, now = Date.now()) {
  const minutes = query.until ? Math.floor((query.until - now) / 60000) : query.minutes
  const request = {
    kit: query.kit,
    minutes,
    focus: query.focus,
    turn: query.turn || 0,
    ...(query.skip && { skip: [...query.skip] }),
    ...(query.include && { include: [...query.include] }),
    ...(query.avoid && { avoid: [...query.avoid] }),
    ...(query.easy != null && { easy: query.easy }),
    ...(query.rest != null && { rest: query.rest }),
    ...(query.experience
      ? {
          experience: query.experience,
          training_goal: query.training_goal,
        }
      : {}),
  }
  if (query.until && (minutes < 5 || query.until - now > 90 * 60000))
    return {
      error: 'Choose a new finish time at least five minutes from now.',
      request,
      expired: true,
    }
  const result = buildSession(request, ctx)
  if (result.error) {
    const alternatives = focuses.filter(
      (f) => f !== request.focus && !buildSession({ ...request, focus: f }, ctx).error,
    )
    return { error: result.error, request, alternatives }
  }
  const { kit, focus } = request
  const image =
    kit === 'Chair'
      ? 9
      : kit === 'Bodyweight'
        ? 3
        : kit === 'Dumbbells'
          ? 5
          : kit.startsWith('saved')
            ? ctx.profileKits[kit]?.includes('db')
              ? 5
              : ctx.profileKits[kit]?.length
                ? 1
                : 3
            : ['Lower', 'Core'].includes(focus)
              ? 7
              : ['Pull', 'Back'].includes(focus)
                ? 6
                : ['Upper', 'Push', 'Chest', 'Shoulders', 'Arms'].includes(focus)
                  ? 5
                  : 0
  const plan = {
    ...result,
    title: result.title.replace(' · Strength', ' strength'),
    gear: kitLabel(kit),
    image,
    minutes: Math.ceil(result.seconds / 60),
  }
  const current = JSON.stringify(plan.lines)
  let next = null
  for (let i = 1; i <= 10; i++) {
    const turn = request.turn + i
    const candidate = buildSession({ ...request, turn }, ctx)
    if (!candidate.error && JSON.stringify(candidate.lines) !== current) {
      next = turn
      break
    }
  }
  return { request, plan, next, until: query.until || null }
}
export function readyForStart(result, now = Date.now()) {
  if (!result?.plan) return false
  return (
    !result.until || (result.until - now >= result.plan.seconds * 1000 && result.until - now <= 5400000)
  )
}
// Plan the same traversal as the logger. Rest belongs to the block it follows.
export function itinerary(p, coach = {}) {
  return p.lines.map(([id, sets, target], i) => {
    const prefs = {
      [id]: { seconds: coach[id]?.seconds, delay: Math.max(5, coach[id]?.delay || 0) },
    }
    const { seconds } = estimate([{ id, sets, target, logs: [] }], 0, p.rest, prefs)
    return {
      id,
      sets,
      target,
      seconds: seconds + (i === p.lines.length - 1 ? 0 : p.rest) + (oneSide(id) ? 5 * sets : 0),
    }
  })
}
export function planControls({ q, result, profileKits, ic, b, esc }) {
  const select = (id, label, values, value) =>
    `<label class="qpSelect"><select id="${id}" aria-label="${label}">${values.map(([k, v]) => `<option value="${esc(String(k))}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>${ic('down')}</label>`
  const gear = [...Object.keys(profileKits), ...Object.keys(kits)].map((k) => [k, kitLabel(k)])
  const lengths = Array.from({ length: 86 }, (_, i) => i + 5)
  const times = lengths.map((n) => [n, n + ' min'])
  if (q.until) times.unshift(['until', 'By ' + clockLabel(q.until)])
  const focus = focuses.map((k) => [k, caption(k)])
  return `<div class="qpControls" aria-label="Plan today’s workout">
 ${select('quickKit', 'Equipment for today', gear, q.kit)}
 ${select('quickLength', 'Time for today', times, q.until ? 'until' : q.minutes)}
 ${select('quickFocus', 'Focus for today', focus, q.focus)}
 <div class="qpActions">${b('compose', ic('plus') + 'Plan a session', 'cpOpen')}
 ${b('quickClock', ic('clock') + '<span>Finish by</span>', 'qpClock' + (q.until ? ' qpOn' : ''), 'aria-label="Finish by" title="Finish by"')}
 ${result && result.next == null ? '' : b('rotate', ic('reset') + '<span>Another workout</span>', 'qpShuffle', 'aria-label="Another workout" title="Another workout"')}
 ${result ? b('quickReset', ic('x'), 'link qpReset', 'aria-label="Reset choices" title="Reset choices"') : ''}</div>
 </div>`
}
export function suggestion(result, { b, ic, esc }) {
  if (result.error)
    return `<section class="qpMissing" role="status"><h2>${result.expired ? 'Check your finish time' : 'Try another focus'}</h2><p>${result.alternatives?.length ? 'These options fit your time, equipment and exercise preferences.' : esc(result.error)}</p><div>${
      result.expired
        ? b('quickClock', 'Set finish time', 'primary')
        : result.alternatives
            .slice(0, 3)
            .map((f) => b('quickFocus:' + f, caption(f), 'ghost'))
            .join('')
    }</div></section>`
  const { plan, until } = result
  return `<div class="qpSummary">${b('quickTiming', ic('clock') + '<span>' + span(plan.seconds) + ' estimated · ' + plan.rest + 's rest</span>' + ic('next'), 'link', 'aria-label="See workout timing"')}<span role="status">${totalSets(plan)} sets</span></div>`
}
export function showTiming({ result, ex, coach, esc, pop, b, ic }) {
  const { plan, until, request } = result
  const now = Date.now()
  const data = itinerary(plan, coach)
  const tools = [...new Set(data.flatMap((r) => needs(r.id, ex)))]
  const row = (title, value) => `<div class="qpLine"><span>${title}</span><b>${value}</b></div>`
  const work = plan.seconds - plan.restTime - plan.setup - plan.prep
  const remaining = Math.floor((until ? until - now : request.minutes * 60000) / 1000) - plan.seconds
  pop(
    'Workout timing',
    `<div class="qpSheet">
 <div class="qpTotal"><strong>${span(plan.seconds)}</strong><span>${remaining < 0 ? 'Review time' : span(remaining) + ' spare'}</span></div>
 <p>${until ? 'Finish by ' + clockText(until, now) : request.minutes + ' minutes available'} · ${totalSets(plan)} working sets</p>
 <div class="qpParts" aria-hidden="true">${[plan.prep, plan.setup, work, plan.restTime].map((v) => `<i style="flex:${v}"></i>`).join('')}</div>
 ${row('Preparation', span(plan.prep))}${row('Equipment setup', span(plan.setup))}${row('Work, cues and logging', span(work))}${row(plan.rest + 's between sets', span(plan.restTime))}
 <h3>${esc(plan.title)}</h3>
 ${data.map((r) => row(esc(ex[r.id][0]) + `<small>${r.sets} × ${r.target}${oneSide(r.id) ? ' each side' : ''}</small>`, span(r.seconds))).join('')}
 <p>${tools.map((k) => esc(equipment[k])).join(' · ') || 'No equipment needed'}</p>
 <small>Each exercise includes setup and rest before the next one. Preparation is separate. Allow extra time for warm-ups or a busy gym.</small>
 ${b('quickClock', ic('clock') + (until ? ' Change finish time' : ' Set a finish time'), 'ghost wide')}</div>`,
  )
}
export function finishDialog({ q, pop, close, apply }) {
  const now = Date.now()
  const initial =
    q.until > now + 300000 ? q.until : Math.ceil(now / 60000) * 60000 + Math.min(q.minutes, 89) * 60000
  pop(
    'Finish by',
    `<div class="qpSheet">
 <label>Local time<input id="qpTime" type="time" required value="${clockLabel(initial)}"></label>
 <div class="qpTimes">${[10, 15, 20, 30].map((m) => `<button type="button" data-qp="${m}">+${m} min</button>`).join('')}</div>
 <p id="qpFeedback" role="status"></p>
 <small>The clock keeps running through breaks. You can change the finish time while training.</small>
 <button class="primary wide" id="qpApply">Preview workout</button>${q.until ? '<button class="link wide" id="qpClear">Remove finish time</button>' : ''}</div>`,
  )
  const get = (id) => document.getElementById(id),
    input = get('qpTime')
  const update = () => {
    const t = Date.now(),
      until = endTime(input.value, t)
    get('qpApply').disabled = !until
    get('qpFeedback').textContent = until
      ? Math.floor((until - t) / 60000) + ' full minutes · ' + clockText(until, t)
      : 'Choose a time 5 to 90 minutes from now.'
    return until
  }
  input.oninput = update
  document.querySelectorAll('[data-qp]').forEach(
    (el) =>
      (el.onclick = () => {
        input.value = clockLabel((Math.ceil(Date.now() / 60000) + Number(el.dataset.qp)) * 60000)
        update()
      }),
  )
  get('qpApply').onclick = () => {
    const until = update()
    if (until) {
      close()
      apply(until)
    }
  }
  if (get('qpClear'))
    get('qpClear').onclick = () => {
      close()
      apply(null)
    }
  update()
}
