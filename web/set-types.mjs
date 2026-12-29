import { digits } from './spoken.mjs'
// A tag describes what was completed. It does not prescribe the next set or infer failure from RIR.
export const setType = (s) => (s?.kind === 'failure' ? 'Failure' : s?.kind === 'drop' ? 'Drop' : '')
export const suffix = (s) => (setType(s) ? ' · ' + setType(s) : '')
export const sameType = (a, b) => setType(a) === setType(b)
export function typeOptions(s) {
  return ['normal', 'drop', 'failure']
    .map(
      (k) =>
        `<option value="${k}" ${k === (s.kind || 'normal') ? 'selected' : ''}>${setType({ kind: k }) || 'Normal'}</option>`,
    )
    .join('')
}
export function tagged(set, kind) {
  const result = { ...set }
  if (!kind || kind === 'normal') delete result.kind
  else {
    if (!['drop', 'failure'].includes(kind)) throw Error('Check set type.')
    if (kind === 'failure' && set.rir != null && set.rir !== 0)
      throw Error('For a failure set, choose 0 or skip reps in reserve.')
    result.kind = kind
  }
  return result
}

export function sequence(row, fields, weighted, limited = false) {
  if (!fields.length || row.logs.length + fields.length > 15)
    throw Error('Keep up to 15 working sets for one exercise.')
  const extra = Math.max(0, row.logs.length + fields.length - row.sets)
  if (extra && limited)
    throw Error('These sets exceed your time plan. Restore the full workout to add more.')
  let prior = row.logs.at(-1)?.kg
  let volume = 0,
    reps = 0
  const logs = fields.map((s, i) => {
    const n = row.logs.length + i + 1
    const raw = digits(String(s.kg ?? ''))
        .trim()
        .replace(',', '.'),
      count = digits(String(s.reps ?? '')).trim()
    const kg = Number(raw),
      num = Number(count)
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || kg > 1500 || (weighted && kg === 0))
      throw Error(
        'Set ' + n + ' needs ' + (weighted ? 'a positive weight' : 'a weight') + ' up to 1,500 kg.',
      )
    if (!/^\d+$/.test(count) || num < 1 || num > 500)
      throw Error('Enter 1–500 completed reps for set ' + n + '.')
    if (!['', '0', '1', '2', '3', '4', '5'].includes(s.rir))
      throw Error('Check reps in reserve for set ' + n + '.')
    if (i && s.kind !== 'drop') throw Error('Use a lower weight for each drop.')
    if (s.kind === 'drop' && !(kg < prior))
      throw Error('Set ' + n + ' needs a lower weight than the preceding set.')
    prior = kg
    volume += Math.round(kg * 100) * num
    reps += num
    return tagged(
      { kg, reps: num, rir: s.rir === '' ? null : Number(s.rir), source: 'manual' },
      s.kind,
    )
  })
  return { logs, extra, volume: volume / 100, reps }
}

// Strict full-line grammar. A comma is a decimal mark, never a set separator.
export function parseSequence(text, firstKind = 'normal') {
  const parts = digits(text.trim()).split(/\s*(?:→|->|>|;|\n)\s*/)
  if (parts.length > 15 || (parts.length === 1 && firstKind === 'normal'))
    throw Error('Use two or more rows separated by > for a new sequence.')
  return parts.map((token, i) => {
    const match =
      /^(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:kg\s*)?[x×]\s*(\d{1,3})(?:\s*@\s*([0-5]))?$/iu.exec(token)
    if (!match) throw Error('Check row ' + (i + 1) + '. Use kg × reps, such as 42.5x8.')
    return { kg: match[1], reps: match[2], rir: match[3] || '', kind: i ? 'drop' : firstKind }
  })
}

// The previous sequence is a reference only. Never copy completed reps, RIR or a failure tag.
export function lastSequence(history, id) {
  for (const w of history) {
    if (!w.finished || w.template) continue
    for (const r of w.exercises.slice().reverse()) {
      if (r.id !== id) continue
      for (let j = r.logs.length - 1; j > 0; j--) {
        if (r.logs[j].kind !== 'drop') continue
        let i = j
        while (i > 0 && r.logs[i].kind === 'drop') i--
        const chain = r.logs.slice(i, j + 1)
        if (chain[0].kind !== 'drop' && chain.every((s, k) => !k || s.kg < chain[k - 1].kg))
          return { time: w.updated, sets: chain }
        j = i
      }
    }
  }
}
export function showDrops({
  row,
  name,
  pending,
  previous,
  limited,
  weighted,
  esc,
  fmt,
  pop,
  b,
  ic,
}) {
  const $ = (id) => document.getElementById(id)
  const done = row.logs.length
  const cap = (limited ? row.sets : 15) - done
  const last = row.logs.at(-1)
  const canContinue = last?.kg > 0
  const blank = () => ({ kg: '', reps: '', kind: 'drop', rir: '' })
  const first = {
    kg: pending?.kg ?? '',
    reps: pending?.reps ?? '',
    rir: pending?.rir ?? '',
    kind: 'normal',
  }
  let fields = cap > 1 ? [first, blank()] : [{ ...first, kind: canContinue ? 'drop' : 'failure' }]
  const label = (s) => (s.kg ? s.kg + '×' : 'BW×') + s.reps
  pop(
    'Drop sets & failure',
    `<div id="dsBox">
 <div class="dsTitle"><b>${esc(name)}</b><small id="ssRest"></small></div>
 <p>Each row counts as one working set.</p>
 ${canContinue ? `<div class="dsPrior">Set ${done} saved · ${label(last)}${suffix(last)}</div>` : ''}
 <div class="dsMode">
 <button type="button" data-mode="normal" ${cap < 2 ? 'hidden' : ''}>New sequence</button>
 ${canContinue ? '<button type="button" data-mode="drop">Continue last</button>' : ''}
 <button type="button" data-mode="failure">Failure set</button>
 </div>
 <small id="dsHint"></small>
 ${
   previous
     ? `<div class="dsLast"><span>Previous · ${fmt(previous.time * 1000)}</span><b>${previous.sets.map(label).join(' → ')}</b>
 ${previous.sets.length <= cap ? '<button type="button" id="dsReuse" class="link">Use weights</button>' : ''}</div>`
     : ''
 }
 <details class="dsQuick"><summary>Enter one line</summary>
 <label>Kg × reps · optional @RIR<input id="dsLine" placeholder="60x10 > 50x8 > 40x6" autocomplete="off" maxlength="320"></label>
 <small id="dsLineSummary" role="status"></small><small id="dsError" role="alert"></small>
 <button type="button" class="primary wide" id="dsParse">Replace rows for review</button>
 <button type="button" class="link wide" id="dsCancel">Keep current rows</button>
 </details>
 <div class="dsColumns" aria-hidden="true"><span>Set</span><span>Total kg</span><span>Reps</span><span>RIR</span><span></span></div>
 <div id="dsRows"></div>
 <div class="dsTools"><button type="button" class="link" id="dsAdd">${ic('plus')} Add drop</button><button type="button" id="dsReset" class="link">Reset</button></div>
 <div class="dsCommit">
 <div id="dsResult" role="status"></div>
 <label id="dsExtend" hidden><input type="checkbox"> <span></span></label>
 ${b('confirmDrops', 'Save sets', 'primary wide', 'id="dsSave" disabled')}
 </div></div>`,
  )
  const box = $('dsBox'),
    board = $('dsRows'),
    save = $('dsSave'),
    add = $('dsAdd'),
    extend = $('dsExtend'),
    approve = extend.querySelector('input')
  const initial = structuredClone(fields)
  const status = () => {
    const output = $('dsResult')
    const extra = Math.max(0, done + fields.length - row.sets)
    extend.hidden = !extra
    extend.querySelector('span').textContent =
      'Extend ' +
      row.sets +
      ' planned ' +
      (row.sets === 1 ? 'set' : 'sets') +
      ' to ' +
      (done + fields.length) +
      ' for this workout'
    save.textContent =
      fields.length === 1
        ? fields[0].kind === 'failure'
          ? 'Save failure set'
          : 'Save drop'
        : 'Save ' + fields.length + ' sets'
    try {
      const result = sequence(row, fields, weighted, limited)
      if (fields.length === 1 && fields[0].kind === 'normal')
        throw Error('Add a drop or use Log set for a normal set.')
      output.innerHTML = `<strong>${result.reps} reps</strong><span>${result.volume.toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg volume</span>`
      output.classList.remove('dsInvalid')
      save.disabled = !!extra && !approve.checked
    } catch (err) {
      output.textContent = err.message
      output.classList.add('dsInvalid')
      save.disabled = true
    }
  }
  function render() {
    approve.checked = false
    const kind = fields[0].kind
    box
      .querySelectorAll('[data-mode]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.mode === kind)))
    $('dsHint').textContent =
      kind === 'drop'
        ? 'Only add the drops after set ' + done + '. The saved set stays in place.'
        : kind === 'failure'
          ? 'Count completed reps only. Leave failed reps out.'
          : 'Enter each weight in order, heaviest first.'
    board.innerHTML = fields
      .map((s, i) => {
        const n = done + i + 1
        return `<div class="dsRow"><b>${n}<small>${s.kind === 'failure' ? 'Fail' : s.kind === 'drop' ? 'Drop' : 'First'}</small></b>
    <input data-kg inputmode="decimal" aria-label="Set ${n} total kg" maxlength="9" value="${esc(s.kg)}" placeholder="kg">
    <input data-reps inputmode="numeric" aria-label="Set ${n} reps" maxlength="3" value="${esc(s.reps)}" placeholder="–">
    <select aria-label="Set ${n} reps in reserve">${['', '0', '1', '2', '3', '4', '5'].map((x) => `<option value="${x}" ${s.rir === x ? 'selected' : ''}>${x === '' ? '–' : x === '5' ? '5+' : x}</option>`).join('')}</select>
    ${i ? `<button type="button" data-remove="${i}" aria-label="Remove set ${n}">${ic('x')}</button>` : '<span></span>'}</div>`
      })
      .join('')
    add.hidden = fields.length >= cap
    for (const [i, el] of [...board.children].entries()) {
      const [kg, reps, rir] = el.querySelectorAll('input,select')
      const update = () => {
        Object.assign(fields[i], { kg: kg.value, reps: reps.value, rir: rir.value })
        status()
      }
      kg.oninput = reps.oninput = rir.onchange = update
      for (const field of [kg, reps])
        field.onkeydown = (ev) => {
          if (ev.key !== 'Enter' || ev.repeat) return
          ev.preventDefault()
          const next = field === kg ? reps : el.nextElementSibling?.querySelector('input')
          if (next) next.focus()
          else field.blur()
        }
      kg.onfocus = reps.onfocus = (e) => e.target.select()
    }
    status()
  }
  const line = $('dsLine'),
    quick = line.closest('details')
  const previewLine = () => {
    $('dsError').textContent = ''
    const summary = $('dsLineSummary')
    summary.textContent = ''
    $('dsParse').disabled = !line.value.trim()
    if (!line.value.trim()) return
    try {
      const parts = parseSequence(line.value, fields[0].kind)
      const { reps, volume } = sequence(row, parts, weighted, limited)
      summary.textContent =
        parts.length +
        (parts.length === 1 ? ' set' : ' sets') +
        ' · ' +
        reps +
        ' reps · ' +
        volume.toLocaleString('en-IN', { maximumFractionDigits: 2 }) +
        ' kg volume'
    } catch {
      // Give specific feedback when the lifter asks to review the line.
    }
  }
  line.oninput = previewLine
  line.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) $('dsParse').click()
    }
  }
  quick.ontoggle = () => {
    if (quick.open) {
      previewLine()
      line.focus()
    } else status()
  }
  $('dsCancel').onclick = () => {
    quick.open = false
    quick.querySelector('summary').focus()
  }
  $('dsParse').onclick = () => {
    try {
      const entries = parseSequence($('dsLine').value, fields[0].kind)
      sequence(row, entries, weighted, limited)
      fields = entries
      $('dsError').textContent = ''
      $('dsLine').closest('details').open = false
      render()
      board.querySelector('input').focus()
    } catch (e) {
      $('dsError').textContent = e.message
    }
  }
  approve.onchange = status
  let savedModes = {}
  box.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { mode, remove } = button.dataset
    if (mode) {
      if (mode === fields[0].kind) return
      savedModes[fields[0].kind] = fields
      fields =
        savedModes[mode] ??
        (mode === 'normal'
          ? structuredClone(initial)
          : mode === 'drop'
            ? [blank()]
            : [{ ...first, kind: 'failure' }])
    } else if (remove) fields.splice(+remove, 1)
    else if (button === add) fields.push(blank())
    else if (button.id === 'dsReset') {
      fields = structuredClone(initial)
      savedModes = {}
    } else if (button.id === 'dsReuse') {
      fields = previous.sets.map((s, i) => ({
        ...blank(),
        kg: String(s.kg),
        kind: i ? 'drop' : 'normal',
      }))
    } else return
    render()
    if (quick.open) previewLine()
    if (button === add) board.lastElementChild.querySelector('input').focus()
    if (button.id === 'dsReset') {
      $('dsLine').value = ''
      $('dsError').textContent = ''
    }
  })
  render()
  return () => {
    if (quick.open) throw Error('Review your one-line entry first.')
    if (!box.isConnected || (fields.length === 1 && fields[0].kind === 'normal'))
      throw Error('Review the sequence first.')
    const result = sequence(row, fields, weighted, limited)
    if (result.extra && !approve.checked) throw Error('Review the extra sets first.')
    if (
      pending &&
      +pending.kg === result.logs[0].kg &&
      +pending.reps === result.logs[0].reps &&
      fields[0].kind !== 'drop'
    )
      result.logs[0].source = pending.source
    return result
  }
}
