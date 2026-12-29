import { liftLabel, liftAliases, canonical, units } from './lift-languages.mjs'
import { digits } from './spoken.mjs'

// Suggestions are buttons, never data. Keep the exercise blank until a selection.
export function suggestions(text, ex) {
  const key = (s) => canonical(s).replace(/[\s-]+/gu, '')
  const target = key(text)
  if (target.length < 4 || target.length > 88) return []
  function cost(word) {
    const n = Math.max(word.length, target.length)
    if (Math.abs(word.length - target.length) > n * 0.32) return 1
    let row = Array.from({ length: target.length + 1 }, (_, i) => i)
    for (let i = 1; i <= word.length; i++) {
      const next = [i]
      for (let j = 1; j <= target.length; j++)
        next.push(
          Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (target[j - 1] === word[i - 1] ? 0 : 1)),
        )
      row = next
    }
    return row.at(-1) / n
  }
  return Object.keys(ex)
    .filter((id) => !ex[id].personal)
    .map((id) => [id, Math.min(...[ex[id][0], ...liftAliases(id)].map((name) => cost(key(name))))])
    .filter(([, distance]) => distance <= 0.32)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3)
    .map(([id]) => id)
}

// Only unambiguous total kilograms can populate a target. "10 each",
// pounds, ranges or missing units stay attached to the source for review.
export function printedKg(text) {
  const match = canonical(digits(String(text ?? ''))).match(/^(\d{1,4}(?:\.\d{1,2})?)\s*(\S+)$/u)
  if (!match || !['kg', 'kgs', 'kilogram', 'kilograms', ...Object.values(units)].includes(match[2]))
    return ''
  return +match[1] <= 1500 ? String(+match[1]) : ''
}
export function checkRow(row, ex) {
  if (row.skip) return { skipped: true }
  if (!Object.hasOwn(ex, row.move) || ex[row.move].personal) return { error: 'Choose an exercise' }
  if (!/^[1-9]\d?$/.test(row.sets) || +row.sets > 15) return { error: 'Use 1–15 sets' }
  if (!/^[1-9]\d{0,2}$/.test(row.reps) || +row.reps > 500) return { error: 'Use 1–500 reps' }
  const line = [row.move, +row.sets, +row.reps]
  if (row.ignore) return { line }
  if (row.kg === '') return row.load ? { error: 'Check the load or leave it open' } : { line }
  if (!/^\d{1,4}(?:\.\d{1,2})?$/.test(row.kg) || +row.kg > 1500)
    return { error: 'Check total kg and decimals' }
  if (!+row.kg && !['Bodyweight', 'Chair', 'Pull-up bar', 'Parallel bars'].includes(ex[row.move][2]))
    return { error: 'Use a positive weight or leave it open' }
  line.push({ steps: Array.from({ length: +row.sets }, () => ({ kg: +row.kg, reps: +row.reps })) })
  return { line }
}
export function sheetReview({ image, rows, ex, lang, pop, esc, ic, editPlan, scanned }) {
  const choices = Object.keys(ex)
    .filter((id) => !ex[id].personal)
    .sort((a, b) => ex[a][0].localeCompare(ex[b][0]))
  const option = (id) => ex[id][0] + (liftLabel(id, lang) ? ' · ' + liftLabel(id, lang) : '')
  const data = []
  pop(
    'Check the sheet',
    `<section id="ps">
 <div class="psPicture"><button id="psZoom" aria-expanded="false" aria-label="Enlarge sheet"><img alt="Original workout sheet"></button>
 <small>${scanned ? 'Read by Document AI' : 'On this device'} · <button id="psToggle" class="link">Enlarge</button></small></div>
 <div class="psEditor"><p>${scanned ? 'Names and numbers can be misread. Check the photo. ' : ''}Enter total kg per set or leave it open.</p><div id="psRows"></div>
 <button id="psAdd" class="ghost wide">${ic('plus')} Add missing row</button>
 <label class="psConfirm"><input type="checkbox" id="psChecked">I checked the exercises, counts and weights against the sheet.</label></div>
 <div class="psFooter"><small id="psStatus" role="status"></small><button id="psContinue" class="primary wide" disabled>Review workout ${ic('next')}</button></div>
 </section>`,
  )
  const $ = (key) => document.getElementById('ps' + key)
  const root = $(''),
    container = $('Rows'),
    approve = $('Checked')
  $('Zoom').querySelector('img').src = image
  $('Toggle').onclick = $('Zoom').onclick = () => {
    const on = root.classList.toggle('expanded')
    $('Zoom').setAttribute('aria-expanded', String(on))
    $('Zoom').setAttribute('aria-label', on ? 'Shrink sheet' : 'Enlarge sheet')
    $('Toggle').textContent = on ? 'Shrink' : 'Enlarge'
    if (on) $('Zoom').scrollIntoView({ block: 'nearest' })
  }
  const evaluate = () => {
    const checked = data.map((r) => checkRow(r, ex)),
      lines = checked.filter((x) => x.line).map((x) => x.line)
    let issues = 0,
      skipped = 0
    checked.forEach((c, i) => {
      const slot = container.children[i]
      if (c.error) issues++
      if (c.skipped) skipped++
      slot.classList.toggle('psSkipped', !!c.skipped)
      slot.querySelector('fieldset').hidden = !!c.skipped
      slot.querySelector('.psSkip').textContent = c.skipped ? 'Restore' : 'Exclude'
      const msg = slot.querySelector('.psMsg')
      msg.textContent = c.skipped ? 'Excluded' : c.error || ''
      msg.classList.toggle('psBad', !!c.error)
    })
    $('Status').textContent =
      (issues
        ? issues + ' to check'
        : lines.length +
          (lines.length === 1 ? ' exercise · ' : ' exercises · ') +
          lines.reduce((sum, x) => sum + x[1], 0) +
          (lines.length === 1 && lines[0][1] === 1 ? ' set' : ' sets')) +
      (skipped ? ' · ' + skipped + ' excluded' : '')
    approve.disabled = !!issues || !lines.length
    $('Continue').disabled = approve.disabled || !approve.checked
    $('Add').disabled = data.length >= 20
    for (const [i, el] of [...container.children].entries()) {
      el.querySelector('.psSource b').textContent = String(i + 1).padStart(2, '0')
      el.querySelector('select').setAttribute('aria-label', 'Exercise ' + (i + 1))
      el.querySelector('.psUp').hidden = !i
    }
    return lines
  }
  function append(item = {}) {
    const index = data.length
    if (index >= 20) return
    const row = {
      move: choices.includes(item.move) ? item.move : '',
      sets: item.sets ?? '',
      reps: item.reps ?? '',
      load: String(item.load || ''),
      kg: printedKg(item.load),
      skip: false,
      ignore: false,
    }
    data.push(row)
    const slot = document.createElement('div')
    slot.className = 'psLine'
    const source = [item.name, item.sets && item.reps ? item.sets + ' × ' + item.reps : '', row.load]
      .filter(Boolean)
      .join(' · ')
    const similar = !row.move && item.name ? suggestions(item.name, ex) : []
    slot.innerHTML = `<div class="psSource"><b>${String(index + 1).padStart(2, '0')}</b><span>${esc(source || (scanned && index < rows.length ? 'Unclear row' : 'Manual row'))}</span><button class="link psUp" aria-label="Move up one row">↑</button><button class="link psSkip">Exclude</button></div>
 <fieldset>${similar.length ? `<div class="psSimilar"><small>Possible matches</small>${similar.map((id) => `<button data-pick="${esc(id)}">${esc(ex[id][0])}</button>`).join('')}</div>` : ''}<select aria-label="Exercise ${index + 1}" data-ps="move"><option value="">Choose exercise…</option>${choices.map((id) => `<option value="${esc(id)}">${esc(option(id))}</option>`).join('')}</select>
 <div class="psValues">${[
   ['sets', 'Sets'],
   ['reps', 'Reps'],
   ['kg', 'Total kg'],
 ]
   .map(
     ([key, label]) =>
       `<label>${label}<input data-ps="${key}" type="text" inputmode="${key === 'kg' ? 'decimal' : 'numeric'}" autocomplete="off" placeholder="–"></label>`,
   )
   .join('')}</div>
 ${row.load ? '<label class="psOpen"><input data-ps="ignore" type="checkbox">Leave weight open</label>' : ''}</fieldset><small class="psMsg"></small>`
    container.append(slot)
    const change = () => {
      approve.checked = false
      evaluate()
    }
    for (const hint of slot.querySelectorAll('[data-pick]'))
      hint.onclick = () => {
        const select = slot.querySelector('select')
        select.value = hint.dataset.pick
        select.dispatchEvent(new Event('input'))
        select.focus({ preventScroll: true })
      }
    for (const input of slot.querySelectorAll('[data-ps]')) {
      const key = input.dataset.ps
      if (key !== 'ignore') input.value = row[key]
      input.oninput = () => {
        row[key] = key === 'ignore' ? input.checked : digits(input.value.trim())
        if (key === 'move' && similar.length) slot.querySelector('.psSimilar').hidden = !!row.move
        if (key === 'ignore') slot.querySelector('[data-ps=kg]').disabled = input.checked
        change()
      }
    }
    slot.querySelector('.psUp').onclick = () => {
      const i = data.indexOf(row)
      if (i < 1) return
      data.splice(i, 1)
      data.splice(i - 1, 0, row)
      container.insertBefore(slot, slot.previousElementSibling)
      change()
      slot.scrollIntoView({ block: 'nearest' })
    }
    slot.querySelector('.psSkip').onclick = () => {
      row.skip = !row.skip
      change()
    }
  }
  for (const r of rows) append(r)
  $('Add').onclick = () => {
    if (data.length >= 20) return
    append()
    approve.checked = false
    evaluate()
    container.lastElementChild.querySelector('select').focus()
  }
  approve.onchange = evaluate
  $('Continue').onclick = () => {
    const lines = evaluate()
    if (!root.isConnected || $('Continue').disabled) return
    editPlan({ id: 'paper', title: 'Imported workout', rest: 60, lines })
  }
  evaluate()
}
export function openSheet({ pop, ex, esc, ic, api, editPlan, lang }) {
  pop(
    'Import a workout',
    `<section id="psImport"><p>Choose a printed workout with one exercise per row, sets and reps. Include total kg if listed. Crop out personal details.</p>
 <details><summary>65 exercises · English and 10 Indian languages</summary><ul>${Object.keys(ex)
   .filter((id) => !ex[id].personal)
   .map(
     (id) =>
       '<li>' +
       esc(ex[id][0]) +
       (liftLabel(id, lang) ? ' · ' + esc(liftLabel(id, lang)) : '') +
       '</li>',
   )
   .join('')}</ul></details>
 <label>Photo under 8 MB<input type="file" id="file" accept="image/jpeg,image/png"></label>
 <img id="psPreview" hidden alt="Selected workout sheet">
 <small id="psNote" role="status">Only Send to Document AI uploads the photo to Sarvam. You can also copy it by hand offline.</small>
 <button class="primary wide" id="read" disabled>Send to Document AI</button>
 <button class="ghost wide" id="psManual" disabled>Copy by hand</button></section>`,
  )
  const $ = (id) => document.getElementById(id)
  const input = $('file'),
    img = $('psPreview'),
    read = $('read'),
    manual = $('psManual'),
    note = $('psNote')
  let blob = null
  const review = (rows, scanned) =>
    sheetReview({ image: img.src, rows, ex, lang, pop, esc, ic, editPlan, scanned })
  input.onchange = async () => {
    read.disabled = manual.disabled = true
    img.hidden = true
    blob = null
    const file = input.files[0]
    if (!file) return
    let bitmap
    try {
      if (file.size >= 8000000 || !['image/jpeg', 'image/png'].includes(file.type)) throw Error()
      bitmap = await createImageBitmap(file)
      const c = document.createElement('canvas'),
        scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
      c.width = Math.round(bitmap.width * scale)
      c.height = Math.round(bitmap.height * scale)
      const ctx = c.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(bitmap, 0, 0, c.width, c.height)
      const data = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.92))
      if (!input.isConnected || input.files[0] !== file) return
      if (!data || data.size >= 3000000 || data.size <= 100) throw Error()
      blob = data
      img.src = c.toDataURL('image/jpeg', 0.92)
      img.hidden = false
      read.disabled = manual.disabled = false
      note.textContent =
        'Check the photo first. Send it to Sarvam for reading or copy it here without uploading.'
    } catch {
      if (input.isConnected && input.files[0] === file)
        note.textContent = 'Choose a readable PNG or JPEG under 8 MB.'
    } finally {
      bitmap?.close()
    }
  }
  manual.onclick = () => {
    if (blob && input.isConnected) review([{}], false)
  }
  read.onclick = async () => {
    if (!blob || read.disabled || !input.isConnected) return
    input.disabled = read.disabled = manual.disabled = true
    note.textContent = 'Reading with Sarvam Document AI…'
    try {
      const result = await api('training/scan?review=true', blob)
      if (input.isConnected) review(result.rows, true)
    } catch (e) {
      if (input.isConnected) {
        note.textContent = e.message + ' You can still copy the sheet by hand.'
        input.disabled = read.disabled = manual.disabled = false
      }
    }
  }
}
