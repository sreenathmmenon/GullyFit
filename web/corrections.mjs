import { typeOptions, tagged, sameType, suffix } from './set-types.mjs'
import { historyFor } from './goals.mjs'
import { warmEntry } from './warmup.mjs'
const total = (w) => {
  const sets = w.exercises.flatMap((x) => x.logs)
  return [
    sets.length,
    sets.reduce((n, s) => n + s.reps, 0),
    +sets.reduce((n, s) => n + s.kg * s.reps, 0).toFixed(2),
  ]
}
const original = (s, i) => ({
  original: i,
  reps: s.reps,
  kg: s.kg,
  rir: s.rir ?? null,
  ...(s.kind ? { kind: s.kind } : {}),
})
const same = (a, b) => sameType(a, b) && sameNumbers(a, b)
const sameNumbers = (a, b) =>
  a && b && a.kg === b.kg && a.reps === b.reps && (a.rir ?? null) === (b.rir ?? null)
const imported = (e) => e.logs.some((s) => s.source === 'import')
const flexible = (w, e) => w.plan === 'recorded' || imported(e)
const maxSets = (w, e) => (flexible(w, e) ? 15 : e.sets)
export function draftFor(w) {
  return {
    note: w.note || '',
    effort: w.effort || '',
    blocks: w.exercises.map((e, index) => ({
      index,
      memo: e.memo || '',
      sets: e.logs.map(original),
      warmups: structuredClone(e.warmups ?? []),
    })),
  }
}
export function prepare(w, draft, weighted) {
  const after = structuredClone(w)
  const edit = { note: draft.note.trim(), effort: draft.effort, blocks: [] }
  after.note = edit.note
  after.effort = edit.effort
  for (const block of draft.blocks) {
    const e = w.exercises[block.index],
      out = after.exercises[block.index]
    const memo = (block.memo ?? e.memo ?? '').trim()
    if ([...memo].length > 240) throw Error('Use up to 240 characters per exercise note.')
    const changedMemo = memo !== (e.memo || '')
    if (changedMemo) out.memo = memo
    const warm = block.warmups ?? e.warmups ?? []
    const changedWarm =
      warm.length !== (e.warmups?.length ?? 0) || warm.some((s, i) => !same(s, e.warmups?.[i]))
    const changedSets =
      block.sets.length !== e.logs.length || !block.sets.every((s, i) => same(s, e.logs[i]))
    if (!changedMemo && !changedWarm && !changedSets) continue
    if (changedWarm) {
      if (warm.length > 15) throw Error('Use up to 15 warm-ups per exercise.')
      out.warmups = warm.map((s) => warmEntry(s.kg, s.reps, weighted(e.id)))
    }
    if (changedSets) {
      if (block.sets.length > maxSets(w, e))
        throw Error('Use the original number of planned sets or fewer.')
      if (flexible(w, e) && !block.sets.length)
        throw Error('Keep one set in each historical exercise.')
      out.logs = block.sets.map((s) => {
        if (!Number.isInteger(s.reps) || s.reps < 1 || s.reps > 500)
          throw Error('Use 1 to 500 whole reps per set.')
        const old = e.logs[s.original]
        if (
          !Number.isFinite(s.kg) ||
          s.kg < 0 ||
          s.kg > 1500 ||
          (old?.kg !== s.kg && Math.round(s.kg * 100) / 100 !== s.kg) ||
          (s.kg === 0 && weighted(e.id))
        )
          throw Error('Check the total kg for each set. Use 0 for bodyweight only.')
        if (s.rir !== null && (!Number.isInteger(s.rir) || s.rir < 0 || s.rir > 5))
          throw Error('Use 0 to 5 reps in reserve, or leave it blank.')
        if (same(old, s)) return { ...old }
        if (sameNumbers(old, s)) return tagged(old, s.kind)
        return tagged(
          { kg: s.kg, reps: s.reps, rir: s.rir, source: imported(e) ? 'import' : 'manual' },
          s.kind,
        )
      })
      if (
        flexible(w, e) &&
        (out.logs.length !== e.logs.length || out.logs.some((s, i) => !sameNumbers(s, e.logs[i])))
      ) {
        out.sets = out.logs.length
        out.target = out.logs[0].reps
      }
    }
    edit.blocks.push(
      structuredClone({
        index: block.index,
        sets: block.sets,
        ...(changedMemo ? { memo } : {}),
        ...(changedWarm ? { warmups: out.warmups } : {}),
      }),
    )
  }
  if (!total(after)[0]) throw Error('A finished workout needs at least one logged set.')
  if (!edit.blocks.length && edit.note === (w.note || '') && edit.effort === (w.effort || ''))
    throw Error('Change a set, the session effort or the note first.')
  return { after, edit }
}
const sequence = (e) =>
  e.logs
    .map(
      (s) =>
        s.reps +
        ' × ' +
        (s.kg ? s.kg + ' kg' : 'BW') +
        (s.rir == null ? '' : ' (' + s.rir + ' RIR)') +
        suffix(s),
    )
    .join(' · ') || 'No sets'
export function impact(w, next, state) {
  const rows = []
  const ramps = [],
    notes = []
  const before = total(w),
    after = total(next)
  const goals = []
  const history = state.workouts.map((x) => (x.id === w.id ? next : x))
  w.exercises.forEach((e, i) => {
    const other = next.exercises[i]
    if ((e.memo || '') !== (other.memo || ''))
      notes.push({
        id: e.id,
        slot: i + 1,
        before: e.memo || 'No note',
        after: other.memo || 'No note',
      })
    const warm = (e) => sequence({ logs: e.warmups ?? [] })
    if (warm(e) !== warm(other)) ramps.push({ id: e.id, before: warm(e), after: warm(other) })
    if (sequence(e) !== sequence(other))
      rows.push({ id: e.id, before: sequence(e), after: sequence(other) })
  })
  for (const g of state.goals || []) {
    if (!rows.some((x) => x.id === g.move)) continue
    const describe = (list) => {
      const { best, status } = historyFor(g, list)
      return status + ' · ' + (best?.matched || 0) + '/' + g.sets + ' sets'
    }
    const from = describe(state.workouts),
      to = describe(history)
    if (from !== to) goals.push({ id: g.move, before: from, after: to })
  }
  const records = []
  const changed = new Set(rows.map((x) => x.id))
  // Compare best repetitions only at identical external loads.
  function bests(list) {
    const perMove = new Map()
    for (const session of list) {
      if (!session.finished || session.template) continue
      for (const row of session.exercises) {
        if (!changed.has(row.id)) continue
        if (!perMove.has(row.id)) perMove.set(row.id, new Map())
        const scores = perMove.get(row.id)
        for (const log of row.logs) scores.set(log.kg, Math.max(log.reps, scores.get(log.kg) ?? 0))
      }
    }
    return perMove
  }
  if (changed.size) {
    const old = bests(state.workouts),
      fresh = bests(history)
    for (const id of changed) {
      const a = old.get(id),
        b = fresh.get(id)
      const peak = (m) => [...m.keys()].reduce((max, n) => Math.max(n, max), 0)
      const weight = (n) => (n ? n + ' kg' : 'No external load')
      const reps = (n) => (n ? n + (n === 1 ? ' rep' : ' reps') : 'No set')
      if (peak(a) !== peak(b))
        records.push({
          id,
          metric: 'Heaviest set',
          before: weight(peak(a)),
          after: weight(peak(b)),
        })
      const loads = new Set([...a.keys(), ...b.keys()])
      for (const kg of loads)
        if (a.get(kg) !== b.get(kg))
          records.push({
            id,
            metric: kg ? kg + ' kg' : 'Bodyweight',
            before: reps(a.get(kg)),
            after: reps(b.get(kg)),
          })
    }
  }
  return { before, after, rows, goals, records, ramps, notes }
}

export async function openCorrection({
  workout,
  state,
  api,
  ex,
  pop,
  esc,
  ic,
  fmt,
  notice,
  recap,
  weighted,
}) {
  const { current: w, previous } = await api('training/revision/' + workout.id)
  const replace = (result) => {
    state.workouts = state.workouts.map((x) => (x.id === result.id ? result : x))
    recap(result)
  }
  if (w.version !== workout.version) {
    replace(w)
    notice('This workout changed. Review the latest version before editing.')
    return
  }
  const draft = draftFor(w)
  pop(
    'Edit workout',
    `<form id="revise">
 <p>${esc(w.title)} · ${fmt(w.updated * 1000)}</p>
 <div data-editor>
 ${previous ? '<button type="button" class="link" data-undo>' + ic('reset') + ' Undo last edit</button>' : ''}
 <small>Enter total kg. Use 0 for bodyweight. Reps in reserve (RIR) are optional.</small>
 <div data-lifts></div>
 <label>Session effort<select name="effort">${['', 'Light', 'Steady', 'Hard'].map((x) => '<option value="' + x + '" ' + (x === draft.effort ? 'selected' : '') + '>' + (x || 'Unrated') + '</option>').join('')}</select></label>
 <label>Workout note<textarea name="note" maxlength="600">${esc(draft.note)}</textarea></label>
 <button class="primary wide" type="submit">Review changes ${ic('next')}</button>
 </div>
 <div data-check hidden></div>
 </form>`,
  )
  const form = document.getElementById('revise')
  const find = (s) => form.querySelector(s),
    editor = find('[data-editor]'),
    check = find('[data-check]'),
    dlg = form.closest('dialog')
  const error = dlg.querySelector('#err')
  const showError = (e) => {
    error.textContent =
      e.message +
      (e.network && !check.hidden ? ' Keep this review open and retry the same change.' : '')
    error.scrollIntoView({ block: 'nearest' })
  }
  const groups = find('[data-lifts]')
  let candidate,
    pending,
    busy = false
  const field = (name, value, min, max, step = '1') =>
    `<input aria-label="${name}" type="number" min="${min}" max="${max}" step="${step}" inputmode="${name.endsWith('kg') ? 'decimal' : 'numeric'}" ${name === 'RIR' ? '' : 'required'} value="${value ?? ''}">`
  function drawBlock(i) {
    const row = w.exercises[i],
      group = groups.children[i],
      block = draft.blocks[i]
    group.innerHTML = `<h3>${esc(ex[row.id][0])}</h3>
  ${block.warmups.length ? '<small>Warm-ups · excluded from totals</small>' : ''}
  ${block.warmups
    .map(
      (s, j) => `<div class="revSet revWarm">
   <b>W${j + 1}</b>${field('Warm-up reps', s.reps, 1, 500)}${field('Warm-up kg', s.kg, weighted(row.id) ? 0.01 : 0, 1500, '.01')}<span></span>
   <button type="button" data-remove-warm="${j}" aria-label="Remove warm-up ${j + 1}">${ic('x')}</button></div>`,
    )
    .join('')}
  <div class="revLabels"><span>Set</span><span>Reps</span><span>Total kg</span><span>RIR</span></div>
  ${block.sets
    .map(
      (s, j) => `<div class="revSet">
   <b>${j + 1}</b>${field('Reps', s.reps, 1, 500)}${field('Total kg', s.kg, weighted(row.id) ? 0.01 : 0, 1500, 'any')}${field('RIR', s.rir, 0, 5)}
   <button type="button" data-drop="${j}" aria-label="Remove set ${j + 1} from ${esc(ex[row.id][0])}" ${flexible(w, row) && block.sets.length === 1 ? 'disabled' : ''}>${ic('x')}</button></div>`,
    )
    .join('')}
  ${
    block.sets.length
      ? `<details class="dsLabels" ${block.sets.some((s) => s.kind && s.kind !== 'normal') ? 'open' : ''}><summary>Set types</summary>
    ${block.sets.map((s, j) => `<label class="dsType">Set ${j + 1}<select aria-label="Set ${j + 1} type" data-kind="${j}">${typeOptions(s)}</select></label>`).join('')}</details>`
      : ''
  }
  <details class="revMemo" ${block.memo ? 'open' : ''}><summary>Exercise note</summary>
  <textarea data-memo maxlength="240" dir="auto" aria-label="${esc(ex[row.id][0])} note" placeholder="Grip, seat or setup">${esc(block.memo)}</textarea></details>
  <div class="actions">${block.sets.length < maxSets(w, row) ? '<button type="button" class="link" data-more>+ Add set</button>' : ''}
  ${block.warmups.length < 15 ? '<button type="button" class="link" data-add-warm>+ Add warm-up</button>' : ''}
  <button type="button" class="link" data-reset hidden>Reset exercise</button></div>`
    mark(i)
  }
  function mark(i) {
    const row = w.exercises[i],
      group = groups.children[i],
      sets = draft.blocks[i].sets
    let changed = sets.length !== row.logs.length
    const edited = draft.blocks[i].memo.trim() !== (row.memo || '')
    group.querySelector('.revMemo').classList.toggle('changed', edited)
    changed ||= edited
    const warm = draft.blocks[i].warmups
    changed ||= warm.length !== (row.warmups?.length ?? 0)
    group.querySelectorAll('.revWarm').forEach((el, j) => {
      const diff = !same(warm[j], row.warmups?.[j])
      changed ||= diff
      el.classList.toggle('modified', diff)
    })
    group.querySelectorAll('.revSet:not(.revWarm)').forEach((el, j) => {
      const change = !same(sets[j], row.logs[j]) || sets[j].original !== j
      changed ||= change
      el.classList.toggle('modified', change)
    })
    group.querySelector('[data-reset]').hidden = !changed
  }
  w.exercises.forEach((_, i) => {
    const group = document.createElement('article')
    group.dataset.index = i
    groups.append(group)
    drawBlock(i)
  })
  function readFields() {
    draft.note = form.elements.namedItem('note').value
    draft.effort = form.elements.namedItem('effort').value
    draft.blocks.forEach((block, i) => {
      block.memo = groups.children[i].querySelector('[data-memo]').value
      groups.children[i].querySelectorAll('.revWarm').forEach((el, j) => {
        const [reps, kg] = el.querySelectorAll('input')
        block.warmups[j] = { kg: kg.valueAsNumber, reps: reps.valueAsNumber }
      })
      groups.children[i].querySelectorAll('.revSet:not(.revWarm)').forEach((el, j) => {
        const [reps, kg, rir] = el.querySelectorAll('input')
        const kind = groups.children[i].querySelector('[data-kind="' + j + '"]').value
        if (kind === 'normal' && !w.exercises[i].logs[block.sets[j].original]?.kind)
          delete block.sets[j].kind
        else block.sets[j].kind = kind
        Object.assign(block.sets[j], {
          reps: reps.valueAsNumber,
          kg: kg.valueAsNumber,
          rir: rir.value === '' ? null : rir.valueAsNumber,
        })
      })
      mark(i)
    })
  }
  form.oninput = readFields
  function preview({ after, edit }) {
    candidate = after
    pending = { id: w.id, version: w.version, edit }
    const data = impact(w, after, state)
    const line = (title, x, y) =>
      `<div class="revChange"><b>${esc(title)}</b><small>${esc(x)}</small><div>${esc(y)}</div></div>`
    check.innerHTML = `<h3>${edit ? 'Review changes' : 'Restore previous workout'}</h3>
  <div class="revMetrics">${['Sets', 'Reps', 'Kg × reps'].map((name, i) => `<div><small>${name}</small>${data.before[i] === data.after[i] ? '' : `<small>${data.before[i]} →</small>`}<strong>${data.after[i]}</strong></div>`).join('')}</div>
  ${data.rows.map((r) => line(ex[r.id][0], r.before, r.after)).join('')}
  ${data.ramps.map((r) => line(ex[r.id][0] + ' warm-ups', r.before, r.after)).join('')}
  ${(w.effort || '') !== (after.effort || '') ? line('Effort', w.effort || 'Unrated', after.effort || 'Unrated') : ''}
  ${(w.note || '') !== (after.note || '') ? line('Workout note', w.note || 'No note', after.note || 'No note') : ''}
  ${data.notes.map((r) => line(ex[r.id][0] + ' · Exercise ' + r.slot + ' note', r.before, r.after)).join('')}
  ${data.goals.map((g) => line(ex[g.id][0] + ' goal', g.before, g.after)).join('')}
  ${data.records.length ? '<details class="revRecords" ' + (data.records.length <= 2 ? 'open' : '') + '><summary>Best sets across your log · ' + data.records.length + '</summary>' + data.records.map((r) => line(ex[r.id][0] + ' · ' + r.metric, r.before, r.after)).join('') + '</details>' : ''}
  <p>${edit ? 'You can undo this edit until you make another.' : 'This restores the previous sets, effort and notes. You cannot undo a restore.'} The date and program schedule stay the same.</p>
  ${w.exercises.some(imported) ? '<small>This workout still belongs to its import. Undoing that import will also remove your corrections.</small>' : ''}
  <button type="button" class="primary wide" data-approve>${edit ? 'Save changes' : 'Restore workout'}</button>
  <button type="button" class="ghost wide" data-revise>Back to editor</button>`
    check.hidden = false
    editor.hidden = true
    dlg.scrollTop = 0
    find('[data-revise]').focus({ preventScroll: true })
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (busy || editor.hidden) return
    error.textContent = ''
    try {
      readFields()
      preview(prepare(w, draft, weighted))
    } catch (e) {
      showError(e)
    }
  }
  form.onclick = async (e) => {
    const btn = e.target.closest('button')
    if (!btn || busy) return
    error.textContent = ''
    const group = btn.closest('article')
    if (group) {
      readFields()
      const i = +group.dataset.index,
        block = draft.blocks[i]
      if (btn.hasAttribute('data-reset')) draft.blocks[i] = draftFor(w).blocks[i]
      if (btn.hasAttribute('data-more'))
        block.sets.push({
          original: null,
          reps: null,
          kg: weighted(w.exercises[i].id) ? null : 0,
          rir: null,
        })
      if (btn.hasAttribute('data-drop')) block.sets.splice(+btn.dataset.drop, 1)
      if (btn.hasAttribute('data-add-warm'))
        block.warmups.push({ kg: weighted(w.exercises[i].id) ? null : 0, reps: null })
      if (btn.hasAttribute('data-remove-warm')) block.warmups.splice(+btn.dataset.removeWarm, 1)
      drawBlock(i)
      if (btn.hasAttribute('data-add-warm'))
        group
          .querySelectorAll('.revWarm input[aria-label="Warm-up reps"]')
          .item(block.warmups.length - 1)
          ?.focus()
      if (btn.hasAttribute('data-more'))
        group
          .querySelectorAll('.revSet input[aria-label=Reps]')
          .item(block.sets.length - 1)
          ?.focus()
    } else if (btn.hasAttribute('data-undo')) {
      preview({ after: previous, edit: null })
    } else if (btn.hasAttribute('data-revise')) {
      check.hidden = true
      editor.hidden = false
      dlg.scrollTop = 0
    } else if (btn.hasAttribute('data-approve')) {
      busy = true
      const cancel = dlg.oncancel
      dlg.oncancel = (e) => e.preventDefault()
      const buttons = [...dlg.querySelectorAll('button:enabled')]
      buttons.forEach((b) => (b.disabled = true))
      const label = btn.textContent
      btn.textContent = 'Saving…'
      try {
        const result = await api('training/correction', pending, 'POST', candidate)
        replace(result)
        notice(pending.edit ? 'Workout updated' : 'Previous workout restored')
      } catch (e) {
        showError(e)
      } finally {
        busy = false
        btn.textContent = label
        buttons.forEach((b) => (b.disabled = false))
        dlg.oncancel = cancel
      }
    }
  }
}
