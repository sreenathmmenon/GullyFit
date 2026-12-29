// Store centi-kilograms. Sum both hands or sides BEFORE rounding.
const ratio = 45359237
export const limit = (u) => (u === 'lb' ? 3306.93 : 1500)
const cents = (n) => Math.round(n * 100)
const inKg = (lb100) => Math.round((lb100 * ratio) / 1e8)
const valid = (v, u) =>
  ['kg', 'lb'].includes(u) && /^\d{1,4}(?:\.\d{0,2})?$/.test(String(v)) && +v <= limit(u)
export function toKg(v, u = 'kg', count = 1) {
  if (!valid(v, u) || ![1, 2].includes(count)) return null
  const n = cents(v) * count
  if (n > cents(limit(u))) return null
  const k = u === 'lb' ? inKg(n) : n
  return n && !k ? null : k / 100
}
export function fromKg(kg, u = 'kg') {
  if (kg === '' || kg == null) return ''
  if (u !== 'lb') return +kg
  const lb100 = (cents(kg) * 1e8) / ratio
  // Prefer a familiar plate size only when it represents exactly the same saved mass.
  const near = Math.round(lb100 / 5) * 5
  return (inKg(near) === cents(kg) ? near : Math.round(lb100)) / 100
}
export function barTotal(bar, u, plates) {
  if (!valid(bar, u) || +bar <= 0 || !Array.isArray(plates) || plates.length > 16) return null
  const totals = { kg: 0, lb: 0 }
  totals[u] = cents(bar)
  for (const p of plates) {
    if (!p || !valid(p.weight, p.unit) || +p.weight <= 0) return null
    totals[p.unit] += 2 * cents(p.weight)
  }
  if (totals.lb > 330693) return null
  const k = totals.kg + inKg(totals.lb)
  if (k <= 0 || k > 150000) return null
  return { kg: k / 100, lb: (totals.lb + Math.round((totals.kg * 1e8) / ratio)) / 100 }
}
const unitKey = (profile, id) => 'gf.load-unit.' + profile + '.' + id
export function readUnit(profile, id) {
  try {
    if (localStorage.getItem(unitKey(profile, id)) === 'lb') return 'lb'
  } catch {}
  return 'kg'
}
export function bindUnits(profile, id, refresh) {
  const $ = (id) => document.getElementById(id)
  const kg = $('kg'),
    unit = $('loadUnit'),
    lb = $('lb'),
    eq = $('lbEq')
  unit.value = readUnit(profile, id)
  // Voice or video can update the provenance after a numeric edit.
  const origin = $('origin')
  const originVisibility = () =>
    origin.classList.toggle(
      'quietOrigin',
      unit.value === 'lb' &&
        ['Manual entry', 'Combined load · kg', 'Use 0 kg for bodyweight.'].includes(origin.textContent),
    )
  const observer = new MutationObserver(originVisibility)
  observer.observe(origin, { childList: true })
  let typing = false
  const sync = () => {
    const pounds = unit.value === 'lb'
    kg.hidden = pounds
    lb.hidden = !pounds
    const title = $('loadTitle')
    title.htmlFor = pounds ? 'lb' : 'kg'
    if (!typing && (kg.value === '' || toKg(lb.value, 'lb') !== +kg.value))
      lb.value = fromKg(kg.value, 'lb')
    lb.classList.toggle('longNumber', lb.value.length > 5)
    eq.hidden = !pounds
    eq.textContent =
      kg.value !== '' ? '≈ ' + kg.value + ' kg' : lb.value ? 'Check lb' : 'Stored to 0.01 kg'
    originVisibility()
    for (const el of document.querySelectorAll('[data-lift-kg]')) {
      el.textContent = fromKg(el.dataset.liftKg, unit.value) + ' ' + unit.value
      const row = el.closest('.setRow')
      if (row)
        row.setAttribute(
          'aria-label',
          'Edit set ' +
            Number(row.firstElementChild.textContent) +
            ' · ' +
            el.parentElement.textContent,
        )
    }
    for (const btn of kg.parentElement.querySelectorAll('button'))
      btn.setAttribute(
        'aria-label',
        (btn.dataset.do.endsWith('+') ? 'Increase' : 'Decrease') + ' Total weight · ' + unit.value,
      )
  }
  lb.oninput = () => {
    typing = true
    try {
      kg.value = lb.validity.valid ? (toKg(lb.value, 'lb') ?? '') : ''
      kg.dispatchEvent(new Event('input'))
    } finally {
      typing = false
    }
  }
  unit.onchange = () => {
    try {
      localStorage.setItem(unitKey(profile, id), unit.value)
    } catch {}
    refresh()
  }
  sync.dispose = () => observer.disconnect()
  return sync
}
export function mixedBar(pop, close) {
  const input = document.getElementById('kg')
  if (!input) return
  const plates = []
  const sizes = { lb: [45, 35, 25, 10, 5, 2.5, 1.25], kg: [25, 20, 15, 10, 5, 2.5, 1.25] }
  pop(
    'Weigh a loaded bar',
    `<section id="mix">
 <div class="barControls"><label>Bar weight<input id="mixBar" inputmode="decimal" type="number" min=".01" step=".01" value="20"></label><label>Bar unit<select id="mixBarUnit"><option>kg</option><option>lb</option></select></label></div>
 <div class="mixPresets">${['20 kg', '15 kg', '45 lb'].map((p) => `<button data-bar="${p}">${p}</button>`).join('')}</div>
 <div class="mixView"><strong id="mixResult" role="status"></strong><div id="mixShaft" aria-hidden="true"></div><small id="mixSide"></small></div>
 <div class="between"><b>Add a pair</b><button id="mixUndo" class="link">Undo</button><button id="mixReset" class="link">Clear plates</button></div>
 ${Object.entries(sizes)
   .map(
     ([u, weights]) =>
       `<div class="mixGroup ${u}"><b>${u}</b>${weights.map((w) => `<button data-disc="${w} ${u}" aria-label="Add two ${w} ${u} plates">${w}</button>`).join('')}</div>`,
   )
   .join('')}
 <small>Each tap adds one plate to each side. Include collars in the bar weight if needed. The log rounds to 0.01 kg.</small>
 <button class="primary wide" id="mixUse"></button></section>`,
  )
  const $ = (id) => document.getElementById('mix' + id)
  const root = $(''),
    bar = $('Bar'),
    unit = $('BarUnit')
  const total = () => barTotal(bar.value, unit.value, plates)
  function draw() {
    const t = total()
    $('Undo').disabled = $('Reset').disabled = !plates.length
    $('Result').textContent = t ? t.kg + ' kg · ' + t.lb + ' lb' : 'Check bar and plates · max 1,500 kg'
    $('Use').disabled = !t
    $('Use').textContent = t
      ? 'Use ' +
        t.kg +
        ' kg' +
        (document.getElementById('loadUnit').value === 'lb' ? ' · ≈ ' + fromKg(t.kg, 'lb') + ' lb' : '')
      : 'Check weight'
    const side = plates.map(
      ({ unit, weight }) =>
        `<i class="${unit}" style="height:${18 + Math.min(35, Math.sqrt(toKg(weight, unit)) * 8)}px"></i>`,
    )
    $('Shaft').innerHTML =
      '<div>' + side.join('') + '</div><span></span><div>' + side.join('') + '</div>'
    const names = new Map()
    for (const p of plates) {
      const key = p.weight + ' ' + p.unit
      names.set(key, (names.get(key) || 0) + 1)
    }
    $('Side').textContent = plates.length
      ? 'Each side · ' + [...names].map(([k, n]) => (n > 1 ? n + ' × ' + k : k)).join(' + ')
      : 'Empty bar'
    for (const btn of root.querySelectorAll('[data-bar]'))
      btn.setAttribute('aria-pressed', btn.dataset.bar === bar.value + ' ' + unit.value)
    for (const btn of root.querySelectorAll('[data-disc]')) btn.disabled = plates.length >= 16
  }
  bar.oninput = unit.onchange = draw
  root.onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    if (btn.dataset.bar) [bar.value, unit.value] = btn.dataset.bar.split(' ')
    if (btn.dataset.disc) {
      const [weight, unit] = btn.dataset.disc.split(' ')
      plates.push({ weight, unit })
    }
    if (btn === $('Undo')) plates.pop()
    if (btn === $('Reset')) plates.length = 0
    if (btn === $('Use')) {
      const t = total()
      if (!t || !input.isConnected) return
      close()
      input.value = t.kg
      input.dispatchEvent(new Event('input'))
      return
    }
    draw()
  }
  draw()
}
