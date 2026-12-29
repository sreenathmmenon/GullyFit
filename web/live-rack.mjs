// The set logger records actual total kg. Equipment only helps with entry.
// Build a sorted set of all reachable totals once per saved inventory.
import { rackControl, listed, changedStock } from './rack-fit.mjs'
import { fromKg } from './load-units.mjs'
import { totalLoad } from './dumbbells.mjs'
import { discs, rackOf, changeBar } from './warmup.mjs'

export function rackLoads(stock) {
  if (!stock) return []
  if (stock.kind !== 'bar') {
    const rack = listed(stock.kind, stock.values, stock.count)
    if (!rack) return []
    return rack.values
      .map((each) => ({ each, count: rack.count, kg: totalLoad(each, rack.count) }))
      .filter((v) => v.kg != null)
  }
  const rack = rackOf(stock.bar, stock.counts)
  if (!rack) return []
  // Bar and plate values are multiples of .25 kg. Use one matching pair per pass.
  const reached = new Map([[rack.bar, []]])
  for (const [plate, count] of rack.stock) {
    for (let i = 0; i < count; i++) {
      for (const [kg, each] of [...reached]) {
        const next = kg + 2 * plate
        if (next <= 1500 && (!reached.has(next) || reached.get(next).length > each.length + 1))
          reached.set(next, [...each, plate])
      }
    }
  }
  return [...reached].sort(([a], [b]) => a - b).map(([kg, each]) => ({ kg, each }))
}

export function aroundLoad(rows, value) {
  const kg = value === '' || value == null ? null : Number(value)
  if (!Number.isFinite(kg)) return { less: null, match: null, more: rows[0] ?? null }
  const at = rows.findIndex((row) => row.kg >= kg)
  if (at < 0) return { less: rows.at(-1) ?? null, match: null, more: null }
  const match = rows[at].kg === kg ? rows[at] : null
  return { less: rows[at - 1] ?? null, match, more: rows[at + (match ? 1 : 0)] ?? null }
}

// When possible retain the plates already on the bar, starting at the collar.
export function moveLoad(stock, before, target) {
  if (!target || stock.kind !== 'bar' || !before?.each?.length) return target
  const result = changeBar(rackOf(stock.bar, stock.counts), target.kg, before.each)
  return result?.exact ? { kg: target.kg, each: result.each } : target
}

export function fromPlates(stock, each) {
  if (stock?.kind !== 'bar' || !rackOf(stock.bar, stock.counts) || !Array.isArray(each)) return null
  const remaining = stock.counts.slice()
  let kg = stock.bar
  for (const plate of each) {
    const slot = discs.indexOf(plate)
    if (slot < 0 || --remaining[slot] < 0) return null
    kg += 2 * plate
  }
  return kg <= 1500 ? { kg, each: [...each], remaining } : null
}

const label = (kg) => kg + ' kg'
const stepLabel = (row) => (row ? label(row.kg) : '')
const prefs = new Map()
function remember(key, choice) {
  prefs.delete(key)
  if (!choice) return
  if (prefs.size >= 64) prefs.delete(prefs.keys().next().value)
  prefs.set(key, choice)
}
function totals(cfg, selected) {
  if (!selected) return ''
  const stock = cfg.stock
  if (stock.kind === 'bar') {
    if (!selected.each.length) return label(stock.bar) + ' bar only'
    const groups = new Map()
    for (const plate of selected.each) groups.set(plate, (groups.get(plate) || 0) + 1)
    return [...groups].map(([p, n]) => (n > 1 ? n + '×' : '') + p).join(' + ') + ' kg / side'
  }
  return stock.kind === 'db'
    ? (selected.count === 2 ? '2 × ' : '1 × ') + label(selected.each)
    : cfg.place + ' · ' + label(selected.kg)
}
const sides = (elements) =>
  '<div class="lrSteel" role="img" aria-label="' +
  (elements.length
    ? 'Plates on each side from inside to outside in kg, ' + elements.join(', ')
    : 'No plates') +
  '"><i></i>' +
  elements
    .map(
      (v) =>
        '<b data-disc="' + v + '" style="height:' + Math.round(30 + v * 1.9) + 'px">' + v + '</b>',
    )
    .join('') +
  '</div>'
function barBuilder(stock, selected) {
  const set = fromPlates(stock, selected?.each ?? [])
  const used = selected?.each ?? []
  const add = discs
    .map((p, i) =>
      stock.counts[i]
        ? '<button type="button" data-lr-disc="' +
          p +
          '" aria-label="Add ' +
          p +
          ' kg on each side" ' +
          (!set.remaining[i] || set.kg + 2 * p > 1500 ? 'disabled' : '') +
          '><strong>' +
          p +
          '</strong><small>' +
          set.remaining[i] +
          ' left</small></button>'
        : '',
    )
    .join('')
  const desc = selected
    ? label(stock.bar) + ' bar + 2 × ' + label((set.kg - stock.bar) / 2)
    : 'With a ' + label(stock.bar) + ' bar'
  return `<div class="lrBar">
 <div class="lrTitle"><b>One side · kg</b><button type="button" class="link" data-lr-undo ${used.length ? '' : 'disabled'}>Remove last</button></div>
 ${sides(used)}<small>${desc}</small>
 <div class="lrBank">${add}</div>
 <button type="button" data-lr-clear class="link">${used.length ? 'Clear to bare bar' : 'Use bar only'}</button>
 </div>`
}
function listBuilder(stock, rows, selected) {
  return (
    '<div class="lrBank lrList">' +
    rows
      .map(
        (row) =>
          `<button type="button" data-lr-load="${row.kg}" aria-pressed="${selected?.kg === row.kg}"><strong>${row.each}</strong>${row.count === 2 ? '<small>' + row.kg + ' total</small>' : ''}</button>`,
      )
      .join('') +
    '</div>'
  )
}

// Keep a choice for this lift in this open page. Reload and editing a past set are manual.
export function bindLiveRack({ key, id, ex, profile, place, pop, close, esc, notice }) {
  const input = document.getElementById('kg')
  const button = document.getElementById('lrOpen')
  if (!button) return null
  const detail = document.getElementById('lrDetail')
  const controls = [...input.parentElement.querySelectorAll('button')]
  const picker = document.querySelector('[data-do="dumbbells"]')
  let choice = prefs.get(key)
  let rows = rackLoads(choice?.cfg.stock)
  let openSheet = null
  function stale() {
    return !!choice && changedStock(choice.cfg, profile, id)
  }
  function draw() {
    const outdated = stale()
    const { less, match, more } = aroundLoad(rows, input.value)
    const selected = match && choice?.custom?.kg === match.kg ? choice.custom : match
    button.setAttribute('aria-pressed', String(!!choice))
    button.textContent = outdated ? 'Check rack' : choice ? 'Rack on' : 'Rack'
    for (const [i, btn] of controls.entries()) {
      const row = i ? more : less
      const blocked = !!choice && (outdated || !row)
      btn.setAttribute('aria-disabled', String(blocked))
      btn.title = !choice
        ? ''
        : outdated
          ? 'Review changed rack'
          : row
            ? stepLabel(row)
            : i
              ? 'Highest available load'
              : 'Lowest available load'
    }
    if (picker && choice) picker.hidden = true
    if (picker && !choice) picker.hidden = false
    detail.hidden = !choice
    if (!choice) return
    detail.classList.toggle('lrMiss', outdated || (!match && input.value !== ''))
    const alternatives = [less, more]
      .filter(Boolean)
      .map((row) => row.kg)
      .join(' or ')
    const activeUnit = document.getElementById('loadUnit')?.value === 'lb' ? 'lb' : 'kg'
    const text = outdated
      ? 'Rack changed. Review before stepping.'
      : match
        ? totals(choice.cfg, selected) +
          (activeUnit === 'lb' ? ' · ≈ ' + fromKg(selected.kg, 'lb') + ' lb' : '')
        : input.value === ''
          ? 'Press + to start at ' + stepLabel(more)
          : 'Off rack · ' + alternatives + ' kg available'
    detail.textContent = text
  }
  function adjust(sign) {
    if (!choice) return false
    if (stale()) {
      draw()
      notice('Check the new weights or switch to manual steps.')
      return true
    }
    const around = aroundLoad(rows, input.value)
    const row = sign > 0 ? around.more : around.less
    if (row) {
      const previous = choice.custom?.kg === Number(input.value) ? choice.custom : around.match
      choice.custom = moveLoad(choice.cfg.stock, previous, row)
      input.value = row.kg
      input.dispatchEvent(new Event('input'))
    }
    return true
  }
  function disable() {
    choice = null
    remember(key, null)
    rows = []
    input.dispatchEvent(new Event('refreshLoad'))
  }
  function open() {
    const active = choice && !stale() ? choice : null
    pop(
      'Rack weights',
      `<section class="lrSheet"><div class="lrTitle"><b>${esc(ex[id][0])}</b><span>${input.value ? label(Number(input.value)) + ' entered' : 'No weight entered'}</span></div>
   <div id="lrOptions"></div><div id="lrWork"></div>
   <small id="lrMsg" role="status"></small>
   <div class="lrFooter"><button type="button" id="lrApply" class="primary wide" disabled>Use rack</button>
   ${choice ? '<button type="button" class="link" id="lrManual">Switch to manual steps</button>' : ''}</div></section>`,
    )
    const root = document.getElementById('lrOptions')
    const area = document.getElementById('lrWork'),
      msg = document.getElementById('lrMsg'),
      apply = document.getElementById('lrApply')
    const manual = document.getElementById('lrManual')
    const config = rackControl({
      root,
      id,
      ex,
      profile,
      place: choice?.cfg.place ?? place,
      changed: reset,
      esc,
      live: true,
      known: active?.cfg.count,
    })
    const details = root.querySelector('.rkOptions')
    details.open = !config.value() || !!(choice && !active)
    let cfg, list, selected
    function reset() {
      cfg = config.problem() ? null : config.value()
      list = rackLoads(cfg?.stock)
      const { match } = aroundLoad(list, input.value)
      selected =
        match &&
        active?.custom?.kg === match.kg &&
        JSON.stringify(active.cfg) === JSON.stringify(cfg)
          ? active.custom
          : match
      render()
    }
    function render() {
      const key = document.activeElement?.dataset
      const ref = key?.lrDisc
        ? '[data-lr-disc="' + key.lrDisc + '"]'
        : key?.lrLoad
          ? '[data-lr-load="' + key.lrLoad + '"]'
          : key?.lrUndo != null
            ? '[data-lr-undo]'
            : key?.lrNeighbor
              ? '[data-lr-neighbor="' + key.lrNeighbor + '"]'
              : null
      apply.disabled = !list.length
      apply.textContent = selected ? 'Use ' + stepLabel(selected) : 'Use rack steps'
      area.hidden = !list.length
      msg.textContent =
        config.problem() ||
        (!cfg
          ? 'Save your available weights to get started.'
          : !list.length
            ? 'No weights fit the supported total.'
            : 'Use + and − for this rack until reload, or type any weight.')
      if (!list.length) {
        area.innerHTML = ''
        return
      }
      const stock = cfg.stock
      const { less, more } = aroundLoad(list, selected?.kg ?? input.value)
      const adjacent = (row, sign) =>
        `<button type="button" data-lr-neighbor="${sign}" ${row ? '' : 'disabled'} aria-label="${sign === '+' ? 'Next' : 'Previous'} rack weight">${sign}<small>${stepLabel(row)}</small></button>`
      const display = selected ? label(selected.kg) : input.value ? 'Off rack' : 'Choose kg'
      area.innerHTML =
        `<div class="lrTotal">${adjacent(less, '−')}<div aria-live="polite"><strong>${display}</strong><small>${selected ? 'Total weight' : 'Entry unchanged'}</small></div>${adjacent(more, '+')}</div>` +
        (stock.kind === 'bar'
          ? barBuilder(stock, selected)
          : '<small>' +
            (stock.kind === 'stack'
              ? 'Stack · kg'
              : stock.count === 2
                ? 'Pair · kg per hand'
                : 'One dumbbell · kg') +
            '</small>' +
            listBuilder(stock, list, selected))
      const diagram = area.querySelector('.lrSteel')
      if (diagram) diagram.scrollLeft = diagram.scrollWidth
      if (ref) area.querySelector(ref)?.focus({ preventScroll: true })
    }
    function fresh() {
      if (!input.isConnected || !root.isConnected) return false
      if (!cfg || config.problem()) return false
      if (changedStock(cfg, profile, id)) {
        config.refresh()
        reset()
        details.open = true
        msg.textContent = 'Rack changed. Review the new weights and choose again.'
        return false
      }
      return true
    }
    area.onclick = (e) => {
      const btn = e.target.closest('button')
      if (!btn || btn.disabled || !fresh()) return
      const d = btn.dataset
      if (d.lrNeighbor) {
        const options = aroundLoad(list, selected?.kg ?? input.value)
        selected = moveLoad(cfg.stock, selected, d.lrNeighbor === '+' ? options.more : options.less)
      } else if (d.lrLoad) selected = list.find((row) => row.kg === Number(d.lrLoad))
      else if (d.lrDisc)
        selected = fromPlates(cfg.stock, [...(selected?.each ?? []), Number(d.lrDisc)])
      else if (d.lrUndo != null) selected = fromPlates(cfg.stock, selected.each.slice(0, -1))
      else if (d.lrClear != null) selected = fromPlates(cfg.stock, [])
      render()
    }
    apply.onclick = () => {
      if (!fresh() || !list.length) return
      choice = { cfg: structuredClone(cfg), custom: selected }
      remember(key, choice)
      rows = list
      close()
      if (selected && Number(input.value) !== selected.kg) {
        input.value = selected.kg
        input.dispatchEvent(new Event('input'))
      } else draw()
      button.focus({ preventScroll: true })
    }
    if (manual)
      manual.onclick = () => {
        close()
        disable()
        button.focus({ preventScroll: true })
      }
    reset()
    openSheet = () => {
      if (root.isConnected && cfg && changedStock(cfg, profile, id)) {
        fresh()
      }
    }
  }
  function onChange(ev) {
    if (
      ev.key == null ||
      ev.key === 'gf.plates.v1' ||
      ev.key.startsWith('gf.stack.') ||
      ev.key.startsWith('gf.weights.')
    ) {
      draw()
      openSheet?.()
    }
  }
  window.addEventListener('storage', onChange)
  return {
    preview() {
      if (!choice) return null
      const outdated = stale()
      const { less, match, more } = aroundLoad(rows, input.value)
      return {
        less: outdated ? null : less?.kg,
        more: outdated ? null : more?.kg,
        text: detail.textContent,
        off: outdated || !match,
      }
    },
    adjust,
    open,
    draw,
    disable,
    dispose: () => window.removeEventListener('storage', onChange),
  }
}
