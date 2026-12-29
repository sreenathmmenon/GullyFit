import { toKg, fromKg, limit } from './load-units.mjs'
import { canPair, matchPick } from './dumbbells.mjs'
import { setType } from './set-types.mjs'

// Numeric text stays editable while a decimal is being entered. Keep only
// the combined weight in the workout form and draft, regardless of display.
export function padValue(text, reps = false, u = 'kg') {
  if (typeof text !== 'string' || !(reps ? /^\d{1,3}$/ : /^\d{1,4}(?:\.\d{0,2})?$/).test(text))
    return null
  const value = Number(text)
  if (value > (reps ? 500 : limit(u)) || value < (reps ? 1 : 0)) return null
  return value
}
export function inputDigit(text, key, reps = false, replace = false, u = 'kg') {
  if (key === 'clear') return ''
  if (key === 'back') return text.slice(0, -1)
  if (!/^[0-9.]$/.test(key)) return null
  let value = replace ? '' : text
  if (key === '.') {
    if (reps || value.includes('.')) return null
    return (value || '0') + '.'
  }
  if (value === '0') value = ''
  value += key
  if (padValue(value, reps, u) == null && !(reps && value === '0')) return null
  return value
}
export function asPair(text, u = 'kg') {
  const kg = padValue(text, false, u)
  if (kg == null || Math.round(kg * 100) % 2) return null
  return String(Math.round(kg * 100) / 200)
}
export function combined(text, pair, u = 'kg') {
  return padValue(text, false, u) == null ? null : toKg(text, u, pair ? 2 : 1)
}
export function padStep(text, sign, step, reps = false, u = 'kg') {
  if (![-1, 1].includes(sign) || !Number.isFinite(step) || step <= 0) return null
  const n = padValue(text, reps, u)
  if (n == null && text !== '' && !(reps && text === '0')) return null
  const result = (Math.round((n ?? 0) * 100) + sign * Math.round(step * 100)) / 100
  return padValue(String(result), reps, u) == null ? null : String(result)
}
export function padRefs(row, previous) {
  const i = row.logs.length
  const prior = previous?.logs?.[i] ?? previous?.logs?.at(-1)
  const plan = row.steps?.[i] ?? { reps: row.target }
  return [
    { label: 'Target', entry: plan },
    { label: 'Last set', entry: row.logs.at(-1) },
    { label: prior?.source === 'import' ? 'Imported' : 'Last time', entry: prior },
  ].filter(({ entry }) => entry && !setType(entry) && Number.isInteger(entry.reps))
}
export function compareSet(row, previous, kg, reps) {
  const prior = previous?.logs?.[row.logs.length]
  if (kg == null || !reps || !prior || setType(prior) || prior.kg !== kg) return ''
  const diff = reps - prior.reps
  if (!Number.isInteger(diff)) return ''
  const base = prior.source === 'import' ? 'imported set' : 'last time'
  return diff === 0
    ? 'Same reps as ' + base
    : Math.abs(diff) +
        (Math.abs(diff) === 1 ? ' rep ' : ' reps ') +
        (diff > 0 ? 'more' : 'fewer') +
        ' than ' +
        base
}
const shown = (s, u) =>
  s.kg == null ? s.reps + ' reps' : s.kg === 0 ? 'BW × ' + s.reps : fromKg(s.kg, u) + ' × ' + s.reps
const RIR = ['0', '1', '2', '3', '4', '5', '']
export function setPad({
  row,
  previous,
  requiresWeight,
  name,
  thumb,
  pop,
  esc,
  ic,
  b,
  rack,
  key,
  next,
  stamp,
  receipt,
  waiting,
  canUndo,
}) {
  const $ = (id) => document.getElementById(id)
  const kg = $('kg'),
    reps = $('reps')
  const initial = {
    kg: kg.value,
    reps: reps.value,
    rir: document.querySelector('[name=rir]:checked')?.value ?? '',
  }
  const dual = canPair(row.id)
  const u = $('loadUnit').value
  const shownKg = () => String(fromKg(kg.value, u))
  const split = (text) => asPair(text, u)
  const chosen = dual && matchPick(key, kg.value, u)
  let pair = chosen?.count === 2
  let field = requiresWeight && !kg.value ? 'kg' : 'reps',
    fresh = true
  let weight = pair ? String(chosen.each) : shownKg(),
    count = reps.value,
    reserve = initial.rir
  const adjustBy = () => (u === 'lb' ? (pair ? 2.5 : 5) : pair ? 1 : 2.5)
  const refs = padRefs(row, previous)
  const btn = (action, html, extra = '') =>
    `<button type="button" data-key="${action}" ${extra}>${html}</button>`
  const keyboard = [
    '1',
    '2',
    '3',
    'back',
    '4',
    '5',
    '6',
    'up',
    '7',
    '8',
    '9',
    'down',
    '.',
    '0',
    'clear',
    'switch',
  ]
  pop(
    'Set keypad',
    `<section id="setPad">
  <div class="kpLift">${thumb}<div><small>${esc(stamp)} · Set ${row.logs.length + 1} of ${row.sets}</small><h3>${esc(name)}</h3></div></div>
  <div class="kpStatus"><span id="kpRest"></span><div id="kpBreak" hidden>${b('padLonger', '+15s', 'link', 'aria-label="Add 15 seconds of rest"')}${b('padSkip', 'Skip', 'link', 'aria-label="Skip rest"')}</div><small id="kpUpcoming">${esc(next)}</small></div>
  <div class="kpRefs">${refs.map(({ label, entry }, i) => btn('copy' + i, '<small>' + label + '</small><b>' + shown(entry, u) + '</b>')).join('')}</div>
  <div class="kpInputs">${btn('kg', '<small id="kpLabel"></small><strong id="kpWeight"></strong>')}${btn('reps', '<small>Reps</small><strong id="kpCount"></strong>')}</div>
  <div class="kpAux"><span id="kpTotal"></span>${dual ? btn('pair', 'Each × 2', 'id="kpPair"') : ''}${requiresWeight ? '' : btn('body', 'Bodyweight')}</div>
  <div class="kpRir"><small>Reps left in reserve</small><div role="group" aria-label="Reps left in reserve">${RIR.map((n, i) => btn('rir' + i, n === '5' ? '5+' : n || 'Skip')).join('')}</div></div>
  <div class="kpKeys">${keyboard.map((k) => btn(k, k === 'back' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 5h12v14H9l-7-7zM12 9l6 6m0-6-6 6"/></svg>' : k === 'clear' ? 'Clear' : k, k === 'back' ? 'aria-label="Backspace"' : k === '.' ? 'aria-label="Decimal point"' : '')).join('')}</div>
  <div class="kpFeedback" role="status"><span id="kpMessage"></span>${receipt ? b('undoPad', 'Undo', 'link', 'aria-label="Undo last set" id="kpUndo"') : ''}</div>
  ${b('logPad', ic('tick') + '<span id="kpSave"></span>', 'primary wide', 'id="kpSubmit"')}
 </section>`,
  )
  const panel = $('setPad')
  const root = panel.closest('dialog')
  const control = (k) => panel.querySelector('[data-key="' + k + '"]')
  const pressed = (key, on) => control(key).setAttribute('aria-pressed', String(on))
  let error = '',
    lastReceipt = receipt
  const calc = () => combined(weight, pair, u)
  const paint = () => {
    const w = calc(),
      r = padValue(count, true)
    const typingWeight = field === 'kg'
    $('kpWeight').textContent = weight || '–'
    $('kpCount').textContent = count || '–'
    $('kpLabel').textContent = (pair ? 'Each · ' : 'Total · ') + u
    pressed('kg', typingWeight)
    pressed('reps', !typingWeight)
    for (const f of ['kg', 'reps']) control(f).classList.toggle('kpFresh', fresh && f === field)
    if (dual) {
      pressed('pair', pair)
      $('kpPair').textContent = pair ? 'Use total ' + u : 'Each × 2'
    }
    RIR.forEach((n, i) => pressed('rir' + i, n === reserve))
    const currentRack = rack?.preview()
    const detail = currentRack?.text
    $('kpTotal').textContent = pair
      ? w == null
        ? 'Enter ' + u + ' per dumbbell'
        : u === 'lb'
          ? weight + ' × 2 ≈ ' + w + ' kg'
          : weight + ' × 2 = ' + w + ' kg'
      : detail ||
        (u === 'lb' && w ? '≈ ' + w + ' kg' : null) ||
        (w === 0 && !requiresWeight
          ? 'Bodyweight'
          : w != null && r != null
            ? +(w * r).toFixed(2) + ' kg volume'
            : 'Enter weight and reps')
    $('kpTotal').classList.toggle('kpOff', !!currentRack?.off)
    control('.').disabled = !typingWeight
    for (const [action, sign] of [
      ['up', 1],
      ['down', -1],
    ]) {
      const direct = typingWeight && currentRack
      const value = direct ? currentRack[sign === 1 ? 'more' : 'less'] : null
      const unit = typingWeight ? adjustBy() : 1
      control(action).textContent = direct
        ? value != null
          ? pair && split(String(fromKg(value, u))) != null
            ? split(String(fromKg(value, u))) + ' ea'
            : fromKg(value, u) + ' ' + u
          : '–'
        : (sign > 0 ? '+' : '−') + unit
      control(action).disabled = direct
        ? value == null
        : padStep(typingWeight ? weight : count, sign, unit, !typingWeight, u) == null
      control(action).setAttribute(
        'aria-label',
        (sign > 0 ? 'Increase ' : 'Decrease ') + (typingWeight ? 'weight' : 'reps'),
      )
    }
    control('switch').textContent = typingWeight ? 'Reps →' : u === 'lb' ? '← Lb' : '← Kg'
    const problem =
      w === null || (requiresWeight && w === 0)
        ? pair
          ? 'Enter ' + u + ' per dumbbell'
          : 'Enter total weight'
        : !r
          ? 'Enter completed reps'
          : ''
    $('kpSubmit').disabled = !!problem || !!error
    $('kpSave').textContent =
      problem ||
      'Log set · ' +
        (w
          ? (Math.round(+weight * 100) * (pair ? 2 : 1)) / 100 + ' ' + u + ' × ' + r
          : r + (r === 1 ? ' rep' : ' reps'))
    $('kpMessage').textContent =
      error ||
      lastReceipt ||
      compareSet(row, previous, w, r) ||
      (fresh ? 'Type to replace ' + (typingWeight ? 'weight' : 'reps') : '')
    $('kpMessage').classList.toggle('kpOff', !!error)
    if ($('kpUndo')) $('kpUndo').hidden = !lastReceipt || !canUndo()
  }
  const warn = (msg) => {
    error = msg
    paint()
  }
  const sync = (numbers = true) => {
    if (numbers) {
      kg.value = calc() ?? ''
      if (dual)
        try {
          if (pair && calc())
            sessionStorage.setItem(
              'gf.pair.' + key,
              JSON.stringify({ each: Number(weight), count: 2, unit: u }),
            )
          else sessionStorage.removeItem('gf.pair.' + key)
        } catch {}
      reps.value = count
      kg.dispatchEvent(new Event('input'))
    }
    const radio = document.querySelector('input[name=rir][value="' + reserve + '"]')
    radio.checked = true
    radio.dispatchEvent(new Event('change'))
    lastReceipt = ''
    paint()
  }
  const press = (k) => {
    if (waiting() || root.inert || !panel.isConnected) return
    const typingWeight = field === 'kg'
    const value = typingWeight ? weight : count
    if ($('err')) $('err').textContent = ''
    if (['kg', 'reps', 'switch'].includes(k)) {
      field = k === 'switch' ? (typingWeight ? 'reps' : 'kg') : k
      fresh = true
      return paint()
    }
    if (k.startsWith('rir')) {
      reserve = RIR[+k.slice(3)]
      return sync(false)
    }
    error = ''
    if (k.startsWith('copy')) {
      const set = refs[+k.slice(4)].entry
      if (set.kg != null) {
        const total = String(fromKg(set.kg, u))
        if (pair && split(total) === null) pair = false
        weight = pair ? split(total) : total
      }
      count = String(set.reps)
      fresh = true
      field = 'reps'
      return sync()
    }
    if (k === 'body') {
      weight = '0'
      field = 'reps'
      fresh = true
      return sync()
    }
    if (k === 'pair') {
      const total = calc() == null ? null : (Math.round(+weight * 100) * (pair ? 2 : 1)) / 100
      if (total != null && !pair && split(String(total)) === null)
        return warn('This load can’t split evenly. Change the total first.')
      pair = !pair
      weight = total == null ? '' : pair ? split(String(total)) : String(total)
      field = 'kg'
      fresh = true
      return sync()
    }
    let next
    if (k === 'up' || k === 'down') {
      const sign = k === 'up' ? 1 : -1
      if (typingWeight && rack?.preview()) {
        if (!rack.adjust(sign)) return
        if (pair && split(shownKg()) == null) pair = false
        weight = pair ? split(shownKg()) : shownKg()
        fresh = true
        lastReceipt = ''
        return paint()
      }
      next = padStep(value, sign, typingWeight ? adjustBy() : 1, !typingWeight, u)
    } else next = inputDigit(value, k, !typingWeight, fresh, u)
    if (next == null || (typingWeight && next !== '' && combined(next, pair, u) == null)) {
      // Never restore or submit a valid-looking prefix after an invalid digit.
      if (typingWeight) weight = ''
      else count = ''
      fresh = true
      sync()
      return warn(
        typingWeight
          ? u === 'lb'
            ? 'Check pounds and use up to two decimals.'
            : pair
              ? 'Use up to 750 kg each and two decimals.'
              : 'Use up to 1,500 kg and two decimals.'
          : 'Use 1–500 whole reps.',
      )
    }
    if (typingWeight) weight = next
    else count = next
    fresh = k === 'up' || k === 'down'
    sync()
  }
  panel.onclick = (e) => {
    const target = e.target.closest('[data-key]')
    if (target && !target.disabled) press(target.dataset.key)
  }
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || waiting()) return
    const k = /^[0-9.]$/.test(e.key)
      ? e.key
      : {
          Backspace: 'back',
          Delete: 'clear',
          ',': '.',
          '+': 'up',
          '-': 'down',
          ArrowUp: 'up',
          ArrowDown: 'down',
          ArrowLeft: 'kg',
          ArrowRight: 'reps',
        }[e.key]
    if (k) {
      e.preventDefault()
      press(k)
    }
  }
  root.addEventListener('keydown', onKey)
  window.addEventListener('storage', paint)
  paint()
  return () => {
    root.removeEventListener('keydown', onKey)
    window.removeEventListener('storage', paint)
  }
}
