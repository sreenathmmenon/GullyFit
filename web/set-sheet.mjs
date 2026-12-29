import { sameType, setType } from './set-types.mjs'
// A plan is a list of targets. Logged sets and warm-ups never enter a plan write.
export function referencesFor(history, id) {
  return history
    .filter((w) => w.finished && !w.template)
    .slice()
    .sort((a, b) => b.updated - a.updated)
    .flatMap((w) =>
      w.exercises
        .filter((e) => e.id === id && e.logs.length)
        .map((e, i) => ({
          date: w.updated,
          title: w.title,
          occurrence: i + 1,
          logs: e.logs,
        })),
    )
}

const equal = (a, b) => a.reps === b.reps && (a.kg ?? null) === (b.kg ?? null)
export function targetsFor(e) {
  return Array.from({ length: e.sets }, (_, i) => ({
    reps: e.steps?.[i]?.reps ?? e.target,
    kg: e.steps?.[i]?.kg ?? null,
  }))
}

export function reviseTargets(e, rows, weighted) {
  const previous = targetsFor(e)
  if (rows.length < Math.min(e.sets, e.logs.length + 1) || rows.length > 15)
    throw Error('Keep the current set, all completed sets and at most 15 in total.')
  const steps = rows.map(({ kg, reps }, i) => {
    if (
      (kg != null && !['number', 'string'].includes(typeof kg)) ||
      !['number', 'string'].includes(typeof reps)
    )
      throw Error('Use numbers for weight and reps.')
    const amount = kg === '' || kg == null ? null : Number(kg)
    const count = Number(reps)
    if (!Number.isInteger(count) || count < 1 || count > 500)
      throw Error(`Set ${i + 1} needs 1–500 whole reps.`)
    if (
      amount !== null &&
      (!Number.isFinite(amount) ||
        amount < 0 ||
        amount > 1500 ||
        (weighted && amount === 0) ||
        Number(amount.toFixed(2)) !== amount)
    )
      throw Error(`Check the total kg in set ${i + 1}. Use up to two decimals or leave it blank.`)
    const point = { kg: amount, reps: count }
    if (i < e.logs.length && !equal(point, previous[i])) throw Error('Logged sets are locked.')
    return point
  })
  const changes =
    steps.filter((s, i) => !previous[i] || !equal(previous[i], s)).length +
    Math.max(0, previous.length - steps.length)
  const current = e.logs.length
  return {
    sets: steps.length,
    steps,
    changes,
    currentChanged:
      !!steps[current] && (!previous[current] || !equal(previous[current], steps[current])),
  }
}

// Side-by-side results use the same exercise and ordinal. Never compare reps at different loads.
export function compareSet(actual, prior) {
  if (!actual || !prior) return ''
  if (!sameType(actual, prior)) return 'Different set type'
  if (actual.kg !== prior.kg) return 'Different load'
  const d = actual.reps - prior.reps
  return d === 0
    ? 'Matched'
    : (d > 0 ? '+' : '−') + Math.abs(d) + (Math.abs(d) === 1 ? ' rep' : ' reps')
}
// Compare the completed portion only when all loads and positions match.
export function matchedPrefix(logs, previous) {
  const n = logs.length
  if (
    n < 2 ||
    n > previous.length ||
    logs.some((r, i) => previous[i].kg !== r.kg || !sameType(r, previous[i]))
  )
    return ''
  const reps = (rows) => rows.slice(0, n).reduce((s, r) => s + r.reps, 0)
  const now = reps(logs),
    then = reps(previous)
  return 'First ' + n + ' sets · same loads · ' + now + ' vs ' + then + ' reps'
}
export function copyReference(rows, logs, start) {
  return rows.map((r, i) =>
    i < start || !logs[i] ? { ...r } : { kg: logs[i].kg, reps: logs[i].reps },
  )
}

export function setSheet({ lang = "en-IN", row, name, history, weighted, esc, pop, b, ic, reason, pending }) {
  const choices = referencesFor(history, row.id)
  const done = row.logs.length
  const date = (s) =>
    new Date(s * 1000).toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  let at = 0,
    draft = targetsFor(row),
    followingOnly = false
  const $ = (id) => document.getElementById(id)
  const htmlSet = (s) => (s.kg === null ? '—' : s.kg ? s.kg : 'BW') + ' × ' + s.reps
  const priorLabel = (s) =>
    [
      setType(s),
      s.source === 'import' ? 'Import' : '',
      s.rir == null ? '' : (s.rir === 5 ? '5+' : s.rir) + ' RIR',
    ]
      .filter(Boolean)
      .join(' · ')
  const option = (s, i) =>
    `<option value="${i}">${date(s.date)} · ${esc(s.title)}${s.occurrence > 1 ? ' (' + s.occurrence + ')' : ''}</option>`
  pop(
    'Working sets',
    `<section id="ssBoard">
 <div class="ssTitle"><strong>${esc(name)}</strong><span id="ssRest"></span></div>
 ${choices.length ? `<label>Compare with<select id="ssDate">${choices.map(option).join('')}</select></label>` : '<p>No earlier sets for this exercise.</p>'}
 <div id="ssGain" hidden></div><div id="ssRows"></div>
 <div id="ssExtra" hidden></div>
 <gf-set-guide language="${esc(lang)}"></gf-set-guide>
 <div class="ssSummary" id="ssSummary" role="status"></div>
 ${
   reason
     ? `<p>${esc(reason)}</p>`
     : `<div id="ssTools"></div><div id="ssConfirm"></div>
 <small>${choices.length ? 'Tap a previous set to copy it. ' : ''}${draft.length - done > 1 ? 'The arrow fills the rows below. ' : ''}Leave kg blank to choose later.</small>
 <div class="ssBottom"><button type="button" id="ssReset" class="link">Reset</button>${b('saveSheet', 'Apply targets', 'primary', 'id="ssSave"')}</div>`
 }
 </section>`,
  )
  const plan = () => {
    if (boardInputError()) throw Error('Check the highlighted number before applying.')
    return reviseTargets(row, draft, weighted)
  }
  const boardInputError = () =>
    [...$('ssRows').querySelectorAll('input')].some((el) => el.validity.badInput)
  function status() {
    const n = draft.length - done,
      reps = draft.slice(done).reduce((s, r) => s + Number(r.reps), 0)
    const summary = $('ssSummary')
    const left = `${done} logged · ${n} ${n === 1 ? 'set' : 'sets'} left${n ? ' · ' + reps + ' planned reps' : ''}`
    if (reason) {
      summary.textContent = left
      return
    }
    const save = $('ssSave')
    let result
    try {
      result = plan()
    } catch (e) {
      save.disabled = true
      summary.textContent = e.message
      summary.classList.add('invalid')
      return
    }
    summary.classList.remove('invalid')
    summary.textContent = left
    save.disabled = !result.changes
    const current = result.steps[done]
    const differs =
      result.currentChanged &&
      current &&
      pending &&
      (String(current.kg ?? (weighted ? '' : 0)) !== pending.kg ||
        String(current.reps) !== pending.reps)
    const box = $('ssConfirm')
    if (differs) {
      if (!box.firstChild) {
        box.innerHTML = `<label><input id="ssKeep" type="checkbox">Keep current entry · ${esc(pending.kg || '—')} kg × ${esc(pending.reps || '—')}</label><small>When unchecked, the logger will show the new target.</small>`
        $('ssKeep').checked = followingOnly
        $('ssKeep').onchange = (e) => {
          followingOnly = e.target.checked
        }
      }
    } else box.replaceChildren()
  }
  const fields = (
    i,
    r,
  ) => `<input data-value="kg" data-index="${i}" aria-label="Set ${i + 1} total kg" type="number" inputmode="decimal" min="${weighted ? '.01' : '0'}" max="1500" step="0.01" placeholder="—" value="${esc(r.kg ?? '')}">
 <input data-value="reps" data-index="${i}" aria-label="Set ${i + 1} reps" type="number" inputmode="numeric" min="1" max="500" value="${esc(r.reps)}">`
  function render() {
    const reference = choices[at]?.logs || []
    const board = $('ssRows')
    const summary = matchedPrefix(row.logs, reference)
    $('ssGain').textContent = summary
    $('ssGain').hidden = !summary
    const extra = reference.slice(draft.length)
    $('ssExtra').hidden = !extra.length
    $('ssExtra').innerHTML = extra.length
      ? `<details><summary>${extra.length} more ${extra.length === 1 ? 'set' : 'sets'} last time</summary><div>${extra.map((s, i) => `<span>${draft.length + i + 1} · ${htmlSet(s)} ${priorLabel(s)}</span>`).join('')}</div></details>`
      : ''

    board.innerHTML =
      `<div class="ssLine ssHeader"><span>Set</span><span>Previous</span><span>Total kg</span><span>Reps</span><span></span></div>` +
      draft
        .map((r, i) => {
          const now = row.logs[i],
            old = reference[i],
            editable = !reason && !now
          const previous = old
            ? `<span>${htmlSet(old)}</span>${priorLabel(old) ? '<small>' + priorLabel(old) + '</small>' : ''}`
            : '—'
          const match = compareSet(now, old)
          return `<div class="ssLine ${now ? 'ssDone' : i === done ? 'ssActive' : ''}"><b>${i + 1}</b>
 ${old && editable ? `<button class="ssPrev" data-use="${i}" aria-label="Copy previous set ${i + 1}">${previous}</button>` : '<span>' + previous + '</span>'}
 ${editable ? fields(i, r) : `<strong>${now?.kg ?? r.kg ?? '—'}</strong><strong>${now?.reps ?? r.reps}</strong>`}
 ${now ? ic('tick') : editable && i + 1 < draft.length ? `<button data-down="${i}" aria-label="Copy set ${i + 1} to all sets below" title="Copy down">${ic('down')}</button>` : '<span></span>'}
 ${now ? `<small class="ssCompare">${['Logged', priorLabel(now), 'Plan ' + htmlSet(r), match].filter(Boolean).join(' · ')}</small>` : i === done ? '<small class="ssCompare">Next set</small>' : ''}
 </div>`
        })
        .join('')
    if (!reason) {
      const tools = $('ssTools')
      tools.innerHTML = `${reference.length > done && draft.length > done ? '<button id="ssCopy">Use previous sets</button>' : ''}
 ${done > 0 && draft.length > done ? '<button id="ssRepeat">Repeat last logged set</button>' : ''}
 ${draft.length < 15 ? '<button id="ssAdd">+ Add set</button>' : ''}
 ${draft.length > Math.min(row.sets, done + 1) ? '<button id="ssLess">− Remove last</button>' : ''}`
      for (const input of board.querySelectorAll('input')) {
        input.onfocus = () => input.select()
        input.oninput = () => {
          const key = input.dataset.value
          draft[+input.dataset.index][key] = input.validity.badInput ? 'invalid' : input.value
          status()
        }
      }
      for (const button of board.querySelectorAll('[data-use]'))
        button.onclick = () => {
          const i = Number(button.dataset.use)
          draft[i] = { kg: reference[i].kg, reps: reference[i].reps }
          render()
        }
      const repeat = (from, value) => {
        for (let i = from; i < draft.length; i++) draft[i] = { reps: value.reps, kg: value.kg }
        render()
      }
      for (const button of board.querySelectorAll('[data-down]'))
        button.onclick = () => {
          const i = Number(button.dataset.down)
          repeat(i + 1, draft[i])
        }
      if ($('ssCopy'))
        $('ssCopy').onclick = () => {
          draft = copyReference(draft, reference, done)
          render()
        }
      if ($('ssRepeat')) $('ssRepeat').onclick = () => repeat(done, row.logs[done - 1])
      if ($('ssAdd'))
        $('ssAdd').onclick = () => {
          draft.push({ ...draft.at(-1) })
          render()
          board.lastElementChild.scrollIntoView({ block: 'nearest' })
        }
      if ($('ssLess'))
        $('ssLess').onclick = () => {
          draft.pop()
          render()
        }
      $('ssReset').onclick = () => {
        draft = targetsFor(row)
        $('ssConfirm').replaceChildren()
        followingOnly = !!pending?.protect
        render()
      }
    }
    status()
  }
  followingOnly = !!pending?.protect
  if ($('ssDate'))
    $('ssDate').onchange = (e) => {
      at = Number(e.target.value)
      render()
    }
  render()
  return () => {
    if (reason || !$('ssBoard')) throw Error('Reopen the set list.')
    const result = plan()
    if (!result.changes) throw Error('No changes to apply.')
    return { ...result, keep: !result.currentChanged || !!$('ssKeep')?.checked }
  }
}
