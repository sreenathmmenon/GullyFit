import { loadBar } from './program.mjs'

export const discs = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25]
export const bars = [5, 7.5, 10, 15, 20, 25]
export function rackOf(bar, counts) {
  if (
    !bars.includes(bar) ||
    !Array.isArray(counts) ||
    counts.length !== discs.length ||
    !counts.every((n) => Number.isInteger(n) && n >= 0 && n <= 10)
  )
    return null
  return { bar, counts, stock: discs.map((mass, i) => [mass, counts[i]]) }
}
const storageKey = 'gf.plates.v1'
export function readRack() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey))
    return rackOf(value.bar, value.counts)
  } catch {
    return null
  }
}
export function storeRack(rack) {
  if (!rack) throw Error('Check the bar and number of plate pairs.')
  try {
    localStorage.setItem(storageKey, JSON.stringify({ bar: rack.bar, counts: rack.counts }))
  } catch {
    throw Error('Browser storage unavailable. Use manual kg instead.')
  }
}
export function warmEntry(kg, reps, weighted) {
  if (
    typeof kg !== 'number' ||
    !Number.isFinite(kg) ||
    kg < 0 ||
    kg > 1500 ||
    (weighted && kg === 0) ||
    Math.round(kg * 100) / 100 !== kg
  )
    throw Error('Check total kg. Use up to two decimal places.')
  if (!Number.isInteger(reps) || reps < 1 || reps > 500)
    throw Error('Enter the reps you finished, from 1 to 500.')
  return { kg, reps }
}
export function ratioLoad(kg, percent) {
  if (
    !Number.isFinite(kg) ||
    kg <= 0 ||
    kg > 1500 ||
    Math.round(kg * 100) / 100 !== kg ||
    !Number.isInteger(percent) ||
    percent < 1 ||
    percent > 100
  )
    return null
  // Hundredths of kg, rounded down so a percentage never exceeds the chosen target.
  return Math.floor((Math.round(kg * 100) * percent) / 100) / 100
}

// A plate on the inside cannot be removed through its neighbours. Try every
// retained inner stack and fill the remainder with the fewest available plates.
export function changeBar(rack, target, previous = []) {
  if (!rack || !Number.isFinite(target) || Math.round(target * 100) / 100 !== target) return null
  const { bar, stock } = rack
  const best = loadBar(target, bar, stock)
  if (!best) return null
  const left = new Map(stock)
  const valid = previous.every((mass, i) => {
    if ((left.get(mass) ?? 0) <= 0 || (i && previous[i - 1] < mass)) return false
    left.set(mass, left.get(mass) - 1)
    return true
  })
  if (!valid) return null
  let winner = { ...best, keep: [], remove: [...previous].reverse(), add: best.each }
  let base = bar
  const remaining = stock.map((row) => [...row])
  for (let i = 0; i < previous.length; i++) {
    const mass = previous[i]
    base += 2 * mass
    if (base > best.total) break
    remaining.find((row) => row[0] === mass)[1]--
    const suffix = loadBar(
      best.total,
      base,
      remaining.filter((row) => row[0] <= mass),
    )
    if (!suffix?.exact) continue
    const keep = previous.slice(0, i + 1),
      remove = previous.slice(i + 1).reverse(),
      add = suffix.each
    const cost = remove.length + add.length
    if (
      cost < winner.remove.length + winner.add.length ||
      (cost === winner.remove.length + winner.add.length && keep.length > winner.keep.length)
    )
      winner = { ...best, each: [...keep, ...add], keep, remove, add }
  }
  return winner
}
const perSide = (arr) => arr.join(' + ') || 'Bare bar'
const label = (s) => (s.kg ? s.kg + ' kg' : 'Bodyweight') + ' × ' + s.reps
function reference(rack, entries) {
  let each = []
  for (const s of entries) {
    const step = changeBar(rack, s.kg, each)
    if (!step?.exact) return null
    each = step.each
  }
  return each
}
function stack(plates) {
  return (
    '<div class="wuStack" aria-hidden="true"><i></i>' +
    plates
      .map(
        (m) =>
          '<b style="--size:' + Math.round(32 + 1.6 * m) + 'px" data-weight="' + m + '">' + m + '</b>',
      )
      .join('') +
    '</div>'
  )
}
function transition(plan, from) {
  if (!plan)
    return '<small>Below this bar’s weight. Check your equipment or enter actual kg manually.</small>'
  const matched = from !== null
  const changes = [
    plan.remove.length ? 'Remove ' + perSide(plan.remove) : '',
    plan.add.length ? 'Add ' + perSide(plan.add) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    '<div class="wuLoad"><div class="between"><b>' +
    plan.total +
    ' kg</b><small>Each side · kg</small></div>' +
    stack(plan.each) +
    '<strong>' +
    perSide(plan.each) +
    '</strong>' +
    (matched && from.length
      ? '<small>From ' +
        perSide(from) +
        ' per side</small><span>' +
        (changes || 'Keep the same plates') +
        '</span>'
      : '') +
    '</div>'
  )
}

export function openWarmups({
  pop,
  esc,
  ic,
  name,
  weighted,
  barbell,
  working,
  previous,
  entries,
  save,
}) {
  pop(
    'Warm-up sets',
    `<div id="warmup">
    <div class="wuHead"><div><h2>${esc(name)}</h2><small id="wuStatus" role="status">Separate from work sets and records</small></div>
    ${working > 0 ? '<div><small>Work set</small><b>' + working + ' kg</b></div>' : ''}</div>
    <div id="wuLog"></div><div id="wuEditor"></div>
    <div id="wuRack"></div>
    <div id="wuNext"></div>
    <button class="ghost wide" id="wuBack" data-do="close">Back to work sets</button>
  </div>`,
  )
  const root = document.getElementById('warmup'),
    dlg = root.closest('dialog')
  const get = (id) => root.querySelector('#' + id)
  let rack = barbell ? readRack() : null
  let edit = null,
    busy = false
  function say(s) {
    get('wuStatus').textContent = s
  }
  function kit() {
    if (!barbell) return
    get('wuRack').innerHTML =
      `<details><summary>${rack ? 'Bar · ' + rack.bar + ' kg · Edit plates' : 'Set up bar and plates'}</summary>
    <label>Bar weight<select id="wuBar"><option value="">Choose bar</option>${bars.map((v) => '<option value="' + v + '" ' + (rack?.bar === v ? 'selected' : '') + '>' + v + ' kg</option>').join('')}</select></label>
    <p>Matching pairs available, including the plates on your bar.</p>
    <div class="wuStock">${discs.map((v, i) => '<label>' + v + ' kg<input type="number" inputmode="numeric" min="0" max="10" value="' + (rack?.counts[i] ?? 0) + '" data-pair="' + i + '"></label>').join('')}</div>
    <button class="ghost wide" id="wuKit">Save equipment on this browser</button>
    <small id="wuKitError" role="alert"></small></details>`
    get('wuKit').onclick = () => {
      const next = rackOf(
        +get('wuBar').value,
        Array.from(root.querySelectorAll('[data-pair]'), (e) => e.valueAsNumber),
      )
      try {
        storeRack(next)
      } catch (e) {
        get('wuKitError').textContent = e.message
        return
      }
      rack = next
      kit()
      if (get('wuBare')) get('wuBare').hidden = false
      refreshStack()
      say('Equipment saved · Check actual kg')
      dlg.scrollTop = 0
    }
  }
  let from = null
  function paint() {
    const target = get('wuKg').valueAsNumber
    const current = changeBar(rack, target, from ?? [])
    get('wuError').textContent = ''
    get('wuCommit').disabled = !!rack && !!get('wuRatio').value && !current?.exact
    get('wuPreview').innerHTML =
      !rack || !Number.isFinite(target)
        ? ''
        : current?.exact
          ? transition(current, from)
          : current
            ? '<button id="wuRound" class="ghost wide">Use ' +
              current.total +
              ' kg · available below</button>'
            : transition(null, from)
    if (get('wuRound')) get('wuRound').onclick = () => fill(current.total)
  }
  function refreshStack() {
    from = rack ? reference(rack, entries.slice(0, edit ?? entries.length)) : null
    if (get('wuKg')) paint()
    const toWork =
      rack && working > 0 && edit === null && entries.length
        ? changeBar(rack, working, from ?? [])
        : null
    get('wuNext').innerHTML = toWork?.exact
      ? '<details><summary>Load ' +
        working +
        ' kg for work sets</summary>' +
        transition(toWork, from) +
        '</details>'
      : rack && working > 0 && edit === null && entries.length
        ? '<small>Work target unavailable with this equipment. Check Plates before starting.</small>'
        : ''
  }
  function fill(kg, reps) {
    get('wuKg').value = kg
    if (reps != null) get('wuReps').value = reps
    get('wuRatio').value = ''
    paint()
    get('wuReps').focus()
    get('wuReps').select()
  }
  function render() {
    get('wuLog').innerHTML = entries
      .map(
        (s, i) =>
          `<button class="wuRow" data-warm="${i}" aria-label="Edit warm-up ${i + 1}"><small>W${i + 1}</small><b>${label(s)}</b>${ic('pencil')}</button>`,
      )
      .join('')
    for (const b of root.querySelectorAll('[data-warm]'))
      b.onclick = () => {
        edit = +b.dataset.warm
        render()
        get('wuKg').focus()
      }
    const initial = entries[edit]
    const old = previous[entries.length]
    const editor = get('wuEditor')
    editor.innerHTML = `<h3>${initial ? 'Edit warm-up ' + (edit + 1) : 'Warm-up ' + (entries.length + 1)}</h3>
      <div class="wuTools">
      <button id="wuBare" class="ghost" ${rack ? '' : 'hidden'}>Bar only</button>
      ${old && !initial ? '<button id="wuPrior" class="ghost">Last time · ' + label(old) + '</button>' : ''}
      </div>
      <div class="wuFields">
      <label ${working > 0 ? '' : 'hidden'}>% of work<input type="number" min="1" max="100" id="wuRatio" inputmode="numeric" placeholder="1–100"></label>
      <label>Total kg<input type="number" step=".01" min="${weighted ? 0.01 : 0}" max="1500" id="wuKg" inputmode="decimal" value="${initial?.kg ?? (weighted ? '' : 0)}"></label>
      <label>Reps done<input type="number" min="1" max="500" id="wuReps" inputmode="numeric" value="${initial?.reps ?? ''}"></label></div>
      <div id="wuPreview"></div>
      <p role="alert" id="wuError"></p>
      <button id="wuCommit" class="primary wide">${initial ? 'Update warm-up' : 'Log warm-up'}</button>
      ${initial ? '<div class="between"><button class="link" id="wuCancel">Cancel edit</button><button class="link danger" id="wuRemove">Remove warm-up</button></div>' : ''}`
    if (edit === null && entries.length >= 15) {
      editor.innerHTML = '<small>15 warm-ups logged. Choose a set to edit it.</small>'
      refreshStack()
      return
    }
    get('wuBare').onclick = () => fill(rack.bar)
    if (get('wuPrior')) get('wuPrior').onclick = () => fill(old.kg, old.reps)
    get('wuKg').oninput = () => {
      get('wuRatio').value = ''
      paint()
    }
    get('wuRatio').oninput = () => {
      const ratio = ratioLoad(working, get('wuRatio').valueAsNumber)
      get('wuKg').value = ratio ?? ''
      paint()
    }
    get('wuCommit').onclick = () => {
      try {
        const item = warmEntry(get('wuKg').valueAsNumber, get('wuReps').valueAsNumber, weighted)
        const copy = entries.slice()
        copy[edit ?? copy.length] = item
        void persist(copy, edit === null ? 'Warm-up saved' : 'Warm-up updated')
      } catch (e) {
        get('wuError').textContent = e.message
      }
    }
    if (initial) {
      get('wuCancel').onclick = () => {
        edit = null
        render()
      }
      get('wuRemove').onclick = (e) => {
        if (e.target.textContent !== 'Confirm removal') {
          e.target.textContent = 'Confirm removal'
          return
        }
        void persist(
          entries.filter((_, i) => i !== edit),
          'Warm-up removed',
        )
      }
    }
    refreshStack()
  }
  async function persist(next, msg) {
    if (busy) return
    busy = true
    const buttons = Array.from(dlg.querySelectorAll('button,input,select')).filter((e) => !e.disabled)
    buttons.forEach((b) => (b.disabled = true))
    const prevent = (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    dlg.addEventListener('cancel', prevent, { capture: true })
    try {
      await save(next)
      if (!root.isConnected) return
      entries = next
      edit = null
      render()
      say(msg + ' · ' + entries.length + ' total')
      dlg.scrollTop = 0
    } catch (e) {
      if (root.isConnected) get('wuError').textContent = e.message
    } finally {
      busy = false
      buttons.forEach((b) => (b.disabled = false))
      dlg.removeEventListener('cancel', prevent, true)
    }
  }
  kit()
  render()
}
