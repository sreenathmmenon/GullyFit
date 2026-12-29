import { toKg, fromKg, limit } from './load-units.mjs'
import { personal } from './personal.mjs'
export const canPair = (id) =>
  personal(id)?.tool === 'db' ||
  [
    'row',
    'press',
    'curl',
    'floor',
    'side',
    'hinge',
    'dbench',
    'fly',
    'hammer',
    'reversefly',
    'kick',
    'shrug',
    'inc',
    'lunge',
    'hang',
    'walk',
  ].includes(id)
export function totalLoad(value, count, unit = 'kg') {
  const s = String(value).trim()
  if (![1, 2].includes(count) || !/^\d{1,4}(?:\.\d{1,2})?$/.test(s)) return null
  return +s > 0 ? toKg(s, unit, count) : null
}

export function rackValues(text, unit = 'kg') {
  if (!text.trim()) return []
  const list = text.split(',').map((x) => (totalLoad(x, 1, unit) ? Number(x) : null))
  if (list.length > 40 || list.includes(null)) return null
  return [...new Set(list)].sort((a, b) => a - b)
}
function read(key, store = 'localStorage') {
  try {
    return JSON.parse(window[store].getItem(key))
  } catch {
    return null
  }
}
function write(key, data, store = 'localStorage') {
  try {
    window[store].setItem(key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export function matchPick(key, value, unit = 'kg') {
  const chosen = read('gf.pair.' + key, 'sessionStorage')
  if (
    chosen &&
    (chosen.unit || 'kg') === unit &&
    totalLoad(chosen.each, chosen.count, unit) === Number(value)
  )
    return chosen
  return null
}
export function chooseDumbbells({ pop, profile, place, id, name, key, current, apply, unit = 'kg' }) {
  const pair = canPair(id),
    last = matchPick(key, current, unit)
  let count = last?.count === 2 && pair ? 2 : 1
  const rackKey = 'gf.weights.' + profile + '.' + (unit === 'lb' ? 'lb.' : '')
  const places = ['Home', 'Gym', 'Travel']
  let location = places.includes(place) ? place : 'Gym'
  if (places.includes(last?.location)) location = last.location
  const rack = () => {
    const list = read(rackKey + location)
    return Array.isArray(list) && list.every((v) => typeof v === 'number')
      ? rackValues(list.join(','), unit) || []
      : []
  }
  pop(
    'Dumbbells',
    `<section class="dbPicker">
  <div class="dbContext"><strong>${name}</strong><small>${+current ? 'Current total · ' + fromKg(current, unit) + ' ' + unit : 'Set weight'}</small></div>
  ${pair ? '<div class="dbCount"><button data-count="1">One dumbbell</button><button data-count="2">Pair</button></div>' : '<small>One dumbbell</small>'}
  <div class="dbWeight"><div><label for="dbEach">${unit === 'lb' ? 'Lb' : 'Kg'} per dumbbell</label><input inputmode="decimal" type="text" id="dbEach" maxlength="7" autocomplete="off" placeholder="0"></div><div id="dbTotal" aria-live="polite"></div></div>
  <div class="dbCaption"><label for="dbPlace">My rack</label><select id="dbPlace">${places.map((x) => '<option>' + x + '</option>').join('')}</select></div>
  <div id="dbRack"></div>
  <details id="dbSettings"><summary>Edit rack</summary>
   <label for="dbList">Available weights in ${unit}, separated by commas</label>
   <textarea id="dbList" rows="2" maxlength="360" placeholder="5, 7.5, 10, 12.5, 15"></textarea>
   <div class="between"><button class="ghost" id="dbSave">Save rack</button><small>On this device</small></div>
  </details>
  <small role="status" id="dbMessage"></small>
  <button class="primary wide" id="dbUse" disabled>Enter weight</button></section>`,
  )
  const el = (id) => document.getElementById('db' + id)
  const each = el('Each'),
    use = el('Use'),
    message = el('Message')
  const buttons = [...document.querySelectorAll('.dbCount button')]
  if (last) each.value = last.each
  const value = () => totalLoad(each.value, count, unit)
  function update() {
    const total = value()
    const display = total ? (Math.round(+each.value * 100) * count) / 100 : null
    for (const btn of buttons) btn.setAttribute('aria-pressed', +btn.dataset.count === count)
    for (const btn of el('Rack').querySelectorAll('button'))
      btn.setAttribute('aria-pressed', Number(each.value) === +btn.dataset.kg)
    el('Total').innerHTML =
      '<small>' +
      count +
      ' × ' +
      (total ? Number(each.value) : '–') +
      ' ' +
      unit +
      '</small><b>' +
      (display || '–') +
      ' <span>' +
      unit +
      ' total</span></b>' +
      (unit === 'lb' && total ? '<small>≈ ' + total + ' kg</small>' : '')
    use.disabled = !total
    use.textContent = total ? 'Use ' + display + ' ' + unit + ' total' : 'Enter weight'
    each.setAttribute('aria-invalid', !!each.value && !total)
    message.textContent =
      each.value && !total
        ? 'Use up to ' +
          Math.floor((limit(unit) * 100) / count) / 100 +
          ' ' +
          unit +
          ' with up to two decimals.'
        : ''
  }
  function draw() {
    const list = rack()
    el('Place').value = location
    el('List').value = list.join(', ')
    el('Rack').innerHTML = list.length
      ? list.map((v) => '<button data-kg="' + v + '">' + v + '</button>').join('')
      : '<small>Add your weights here for quick selection.</small>'
    for (const btn of el('Rack').querySelectorAll('button'))
      btn.onclick = () => {
        each.value = btn.dataset.kg
        update()
      }
    update()
  }
  buttons.forEach(
    (btn) =>
      (btn.onclick = () => {
        count = +btn.dataset.count
        update()
      }),
  )
  each.oninput = update
  each.onfocus = () => each.select()
  el('Place').onchange = () => {
    location = el('Place').value
    draw()
  }
  el('Save').onclick = () => {
    const list = rackValues(el('List').value, unit)
    if (!list) {
      message.textContent = 'Enter up to 40 weights, e.g. 5, 7.5, 10.'
      return
    }
    if (!write(rackKey + location, list)) {
      message.textContent = 'Storage unavailable. You can still enter a weight.'
      return
    }
    el('Settings').open = false
    draw()
    message.textContent = location + ' rack saved'
  }
  use.onclick = () => {
    const total = value()
    if (!total) return
    write('gf.pair.' + key, { location, count, unit, each: Number(each.value) }, 'sessionStorage')
    apply(total)
  }
  draw()
}
