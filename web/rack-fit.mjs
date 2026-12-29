// Use the actual matching pairs for a bar and listed working weights for other equipment.
// Values in the training record are always total kg. Never infer a dumbbell count from kg.
import { loadBar } from './program.mjs'
import { rackOf, bars, discs, readRack, storeRack } from './warmup.mjs'
import { canPair, rackValues, totalLoad } from './dumbbells.mjs'
import { personal } from './personal.mjs'
import { needs } from './gear.mjs'

const cents = (n) => Math.round(n * 100)
const usable = (n) => Number.isFinite(n) && n > 0 && n <= 1500 && cents(n) / 100 === n
const places = ['Gym', 'Home', 'Travel']
export function rackKind(id, ex) {
  const tag = ex[id]?.[2]
  if (tag === 'Barbell' && !needs(id, ex).includes('ez') && personal(id)?.tool !== 'ez')
    return 'bar'
  if (tag === 'Dumbbells') return 'db'
  if (tag === 'Machine' || tag === 'Cable') return 'stack'
  return null
}
export function listed(kind, values, count = 1) {
  if (
    !['db', 'stack'].includes(kind) ||
    ![1, 2].includes(count) ||
    (kind === 'stack' && count !== 1) ||
    !Array.isArray(values) ||
    !values.length ||
    values.length > 40 ||
    !values.every(usable)
  )
    return null
  const kg = rackValues(values.join(','))
  if (!kg?.length) return null
  return { kind, values: kg, count }
}
export function barStock(bar, counts) {
  const rack = rackOf(bar, counts)
  return rack ? { kind: 'bar', bar, counts: counts.slice() } : null
}
export function loadAtMost(stock, kg) {
  if (!stock || !usable(kg)) return null
  if (stock.kind === 'bar') {
    const rack = rackOf(stock.bar, stock.counts)
    if (!rack) return null
    const answer = loadBar(kg, rack.bar, rack.stock)
    if (!answer || answer.total > kg) return null
    return { kg: answer.total, each: answer.each, exact: answer.total === kg }
  }
  const rack = listed(stock.kind, stock.values, stock.count)
  if (!rack) return null
  for (const each of rack.values.slice().reverse()) {
    const total = totalLoad(each, rack.count)
    if (total != null && total <= kg)
      return { kg: total, each, count: rack.count, exact: total === kg }
  }
  return null
}
export function instruction(stock, result) {
  if (!result) return ''
  if (stock.kind === 'bar') {
    if (!result.each.length) return stock.bar + ' kg bar only'
    return stock.bar + ' kg bar · ' + result.each.join(' + ') + ' kg per side'
  }
  if (stock.kind === 'stack') return result.kg + ' kg on the stack'
  return result.count === 2
    ? '2 × ' + result.each + ' kg · ' + result.kg + ' kg total'
    : 'One ' + result.each + ' kg dumbbell'
}
export function fitOffer(offer, row, stock, low) {
  // No inventory can create a progression opportunity or undo an effort hold.
  if (!stock || !['rep', 'load'].includes(offer.kind)) return offer
  const old = row.logs[0].kg
  const target = offer.kind === 'rep' ? old : offer.kg
  const match = loadAtMost(stock, target)
  if (match?.exact) return { ...offer, match, requested: target }
  const why = target + ' kg is unavailable on this rack. '
  if (offer.kind !== 'load' || !match || match.kg <= old) {
    return {
      kind: 'repeat',
      label: 'Repeat',
      requested: target,
      unavailable: true,
      reason:
        why +
        (loadAtMost(stock, old)?.exact
          ? 'Keep ' + old + ' kg or change your equipment.'
          : 'Leave kg open or choose different equipment.'),
    }
  }
  const step = (cents(match.kg) - cents(old)) / 100
  return {
    kind: 'load',
    label: '+' + step + ' kg',
    kg: match.kg,
    match,
    requested: target,
    reason:
      why +
      'Both sessions reached the top of your range at ' +
      old +
      ' kg. ' +
      match.kg +
      ' kg is the highest available total within your step. ' +
      (low ? 'Start with ' + low + ' reps per set. ' : '') +
      'Your rule stays unchanged.',
  }
}
export function inspectLoads(steps, stock) {
  if (!stock) return []
  const groups = new Map()
  for (const [index, s] of steps.entries()) {
    if (s.kg == null) continue
    if (!groups.has(s.kg))
      groups.set(s.kg, { kg: s.kg, ordinals: [], fit: loadAtMost(stock, s.kg) })
    groups.get(s.kg).ordinals.push(index + 1)
  }
  return [...groups.values()]
}
const rackKey = (kind, profile, place, id) =>
  kind === 'db'
    ? 'gf.weights.' + profile + '.' + place
    : 'gf.stack.1.' + profile + '.' + place + '.' + id
export function readStock(kind, profile, place, id, count = 1) {
  try {
    if (kind === 'bar') {
      const r = readRack()
      return r ? barStock(r.bar, r.counts) : null
    }
    if (!profile || !places.includes(place)) return null
    const values = JSON.parse(localStorage.getItem(rackKey(kind, profile, place, id)))
    return listed(kind, values, count)
  } catch {
    return null
  }
}
export const currentStock = (config, profile, id) =>
  readStock(config.kind, profile, config.place, id, config.count)
const identical = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function changedStock(cfg, profile, id) {
  return cfg && !identical(cfg.stock, currentStock(cfg, profile, id))
}
function writeStock(config, stock, profile, id) {
  if (stock.kind === 'bar') return storeRack(stock)
  try {
    localStorage.setItem(
      rackKey(stock.kind, profile, config.place, id),
      JSON.stringify(stock.values),
    )
  } catch {
    throw Error('Device storage unavailable. Choose manual weights.')
  }
}

export function rackControl({ root, id, ex, profile, place, changed, esc, live = false, known }) {
  const kind = rackKind(id, ex)
  if (!kind || !profile) {
    root.hidden = true
    return null
  }
  const bar = kind === 'bar',
    pair = kind === 'db' && canPair(id)
  const title = bar ? 'Bar & plates' : kind === 'db' ? 'Dumbbell rack' : 'Machine stack'
  const config = {
    kind,
    place: places.includes(place) ? place : 'Gym',
    count: pair && known === 2 ? 2 : 1,
  }
  if (!bar && !places.includes(place) && !currentStock(config, profile, id)) {
    const found = places.filter((key) => readStock(kind, profile, key, id))
    if (found.length === 1) config.place = found[0]
  }
  let stock = currentStock(config, profile, id)
  let enabled = !!stock
  let countKnown = !pair || known === 1 || known === 2
  let dirty = false
  root.innerHTML = `<details class="rkOptions"><summary><b>${title}</b><span data-rk-caption></span></summary>
 <div class="rkInner">
 ${bar ? '' : `<label>Location<select data-rk-place>${places.map((k) => '<option>' + k + '</option>').join('')}</select></label>`}
 ${pair ? '<div class="rkMode"><button type="button" data-rk-count="1">One dumbbell</button><button type="button" data-rk-count="2">Pair</button></div>' : ''}
 <label class="nextCheck" ${live ? 'hidden' : ''}><input type="checkbox" data-rk-check>Use this rack for targets</label>
 <details class="rkEdit"><summary>${bar ? 'Bar weight and plate pairs' : 'Edit available weights'}</summary>
 ${bar ? `<label>Bar weight<select data-rk-bar>${bars.map((v) => '<option value="' + v + '">' + v + ' kg</option>').join('')}</select></label><span>Matching pairs of each plate</span><div class="rkDiscs">${discs.map((v) => `<label>${v} kg<input type="number" min="0" max="10" inputmode="numeric" data-rk-disc="${v}"></label>`).join('')}</div>` : `<label>${kind === 'db' ? 'Available kg per dumbbell' : 'Total kg for ' + esc(ex[id][0])}<textarea data-rk-list rows="2" maxlength="360" placeholder="5, 7.5, 10, 12.5"></textarea></label><small>Separate weights with commas. Use a dot for decimals.</small>`}
 <small>${bar ? 'Shared with Plates and Warm-up on this browser.' : kind === 'db' ? 'Shared with Dumbbells at this location on this device.' : 'Saved for this exercise and location on this device.'}</small>
 <div class="rkActions"><button type="button" class="ghost" data-rk-save>Save rack</button><button type="button" class="link" data-rk-cancel>Cancel</button></div>
 </details>
 <small data-rk-msg role="status"></small>
 </div></details><div class="rkProof" data-rk-proof hidden></div>`
  const get = (q) => root.querySelector(q)
  const box = get('.rkOptions'),
    editor = get('.rkEdit'),
    check = get('[data-rk-check]'),
    message = get('[data-rk-msg]')
  const fields = () => [...root.querySelectorAll('[data-rk-disc]')]
  const available = () => (enabled && stock && countKnown ? { ...config, stock } : null)
  function sync() {
    check.checked = enabled
    check.disabled = !stock
    get('[data-rk-caption]').textContent = dirty
      ? 'Unsaved'
      : !stock
        ? 'Set up'
        : !enabled
          ? 'Manual'
          : bar
            ? stock.bar + ' kg bar'
            : config.place +
              (pair
                ? countKnown
                  ? ' · ' + (config.count === 2 ? 'Pair' : 'Single')
                  : ' · Pick count'
                : '')
    for (const btn of root.querySelectorAll('[data-rk-count]'))
      btn.setAttribute('aria-pressed', String(countKnown && +btn.dataset.rkCount === config.count))
  }
  function restore() {
    dirty = false
    message.textContent = ''
    if (bar) {
      get('[data-rk-bar]').value = stock?.bar ?? 20
      fields().forEach((field, i) => (field.value = stock?.counts[i] ?? 0))
    } else {
      get('[data-rk-place]').value = config.place
      get('[data-rk-list]').value = stock?.values.join(', ') || ''
    }
    sync()
  }
  function reset() {
    sync()
    changed()
  }
  editor.oninput = () => {
    dirty = true
    message.textContent = live
      ? 'Save or cancel your rack edits.'
      : 'Save or cancel your rack edits before reviewing sets.'
    reset()
  }
  check.onchange = () => {
    enabled = check.checked
    reset()
  }
  if (!bar)
    get('[data-rk-place]').onchange = (e) => {
      if (dirty) {
        e.target.value = config.place
        message.textContent = 'Save or cancel before changing location.'
        return
      }
      config.place = e.target.value
      stock = currentStock(config, profile, id)
      enabled = !!stock
      restore()
      editor.open = !stock
      reset()
    }
  for (const btn of root.querySelectorAll('[data-rk-count]'))
    btn.onclick = () => {
      config.count = Number(btn.dataset.rkCount)
      countKnown = true
      if (stock) stock = { ...stock, count: config.count }
      reset()
    }
  get('[data-rk-cancel]').onclick = () => {
    const next = currentStock(config, profile, id)
    if (!identical(next, stock)) {
      stock = next
      enabled = !!stock
    }
    restore()
    editor.open = false
    reset()
  }
  get('[data-rk-save]').onclick = () => {
    try {
      const next = bar
        ? barStock(
            +get('[data-rk-bar]').value,
            fields().map((el) => el.valueAsNumber),
          )
        : listed(kind, rackValues(get('[data-rk-list]').value), config.count)
      if (!next)
        throw Error(
          bar
            ? 'Choose a bar and enter 0–10 pairs for each plate.'
            : 'Enter 1–40 positive weights in kg.',
        )
      if (!identical(stock, currentStock(config, profile, id)))
        throw Error('Rack changed. Cancel and refresh the saved weights.')
      writeStock(config, next, profile, id)
      stock = next
      enabled = true
      restore()
      editor.open = false
      message.textContent = 'Rack saved on this device.'
      reset()
    } catch (e) {
      message.textContent = e.message
    }
  }
  editor.open = !stock
  restore()
  return {
    value: available,
    problem: () =>
      dirty
        ? 'Save or cancel the rack changes.'
        : enabled && !countKnown
          ? live
            ? 'Choose one dumbbell or a pair.'
            : 'Choose one dumbbell or a pair, or turn off the rack check.'
          : '',
    refresh() {
      if (dirty) return false
      const next = currentStock(config, profile, id)
      if (identical(stock, next)) return false
      stock = next
      enabled = !!stock
      restore()
      message.textContent = 'Rack updated. Review your choices again.'
      return true
    },
    show(offer, checks) {
      const proof = get('[data-rk-proof]')
      let body = ''
      if (enabled && stock && !countKnown) {
        body =
          '<button type="button" class="link" data-choose-count>Choose one dumbbell or a pair</button>'
      } else if (available()) {
        if (offer?.match && !checks.length)
          body =
            '<b>' +
            offer.match.kg +
            ' kg available</b><small>' +
            instruction(stock, offer.match) +
            '</small>'
        if (offer?.unavailable && !checks.length) body = '<b class="rkBad">Target unavailable</b>'
        body += checks
          .map(
            ({ kg, fit, ordinals }) =>
              `<div><b class="${fit?.exact ? '' : 'rkBad'}">${ordinals.length === 1 ? 'Set ' : 'Sets '}${ordinals.join(', ')} · ${kg} kg</b><small>${fit?.exact ? instruction(stock, fit) : 'Unavailable · leave the weight open or change the rack.'}</small></div>`,
          )
          .join('')
      }
      proof.hidden = !body
      proof.innerHTML = body
      const prompt = get('[data-choose-count]')
      if (prompt)
        prompt.onclick = () => {
          box.open = true
          get('[data-rk-count]').focus()
        }
    },
  }
}

export function checkRackPlan(lines, profile) {
  for (const [id, , , opts] of lines) {
    if (!opts?.rackFit || !opts.steps?.some((s) => s.kg != null)) continue
    if (changedStock(opts.rackFit, profile, id))
      throw Error('A saved rack changed. Reopen the workout review or leave these weights blank.')
    if (inspectLoads(opts.steps, opts.rackFit.stock).some((x) => !x.fit?.exact))
      throw Error('A planned weight is unavailable. Check the rack or leave the weight blank.')
  }
}
// This editor is a draft only. Its rack snapshot is deliberately omitted from the workout payload.
export function bindRackEditor(root, lines, profile) {
  if (!lines.some((line) => line[3]?.rackFit)) return
  function draw() {
    for (const [i, [id, , , opts]] of lines.entries()) {
      const cfg = opts?.rackFit
      if (!cfg) continue
      const box = root.querySelector('[data-targets="' + i + '"]')
      if (!box) continue
      let output = box.querySelector('.rkPlan')
      if (!output) {
        output = document.createElement('div')
        output.className = 'rkPlan'
        output.setAttribute('role', 'status')
        box.append(output)
      }
      const checks = inspectLoads(opts.steps ?? [], cfg.stock)
      const stale = changedStock(cfg, profile, id)
      const missing = checks.filter((x) => stale || !x.fit?.exact)
      output.hidden = !checks.length
      output.innerHTML = checks
        .map(
          ({ kg, fit, ordinals }) =>
            `<div><strong class="${stale || !fit?.exact ? 'rkBad' : ''}">${ordinals.length > 1 ? 'Sets' : 'Set'} ${ordinals.join(', ')} · ${Number.isFinite(kg) ? kg + ' kg' : 'Check kg'}</strong><small>${stale ? 'Saved rack changed' : fit?.exact ? instruction(cfg.stock, fit) : 'Unavailable on the selected rack'}</small></div>`,
        )
        .join('')
      if (missing.length) {
        const clear = document.createElement('button')
        clear.type = 'button'
        clear.className = 'link'
        clear.textContent = stale ? 'Clear weights for this exercise' : 'Clear unavailable weights'
        clear.onclick = () => {
          for (const { ordinals } of missing)
            for (const n of ordinals) {
              const input = root.querySelector('[data-step="' + i + '-' + (n - 1) + '-kg"]')
              if (input) {
                input.value = ''
                opts.steps[n - 1].kg = null
              }
            }
          draw()
        }
        output.append(clear)
      }
    }
  }
  for (const name of ['input', 'change', 'click'])
    root.addEventListener(name, (e) => {
      if (e.target.closest('.rkPlan')) return
      if (name === 'click' && !e.target.closest('[data-split],[data-weights]')) return
      draw()
    })
  draw()
}
