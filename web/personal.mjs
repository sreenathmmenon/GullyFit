// Personal names, equipment and cues are private training records. The built-in library stays unchanged.
const tools = {
  none: ['Bodyweight', 'Bodyweight'],
  db: ['Dumbbells', 'Dumbbells'],
  bar: ['Barbell', 'Barbell'],
  ez: ['EZ bar', 'Barbell'],
  cable: ['Cable & rope', 'Cable'],
  chin: ['Pull-up bar', 'Pull-up bar'],
  bars: ['Parallel bars', 'Parallel bars'],
  chair: ['Chair', 'Chair'],
  pulldown: ['Lat pulldown', 'Machine'],
  seatedRow: ['Cable row', 'Machine'],
  leg: ['Leg press', 'Machine'],
  hack: ['Hack squat', 'Machine'],
  ham: ['Leg curl', 'Machine'],
  chest: ['Chest press', 'Machine'],
  machine: ['Shoulder press machine', 'Machine'],
  adduct: ['Adduction', 'Machine'],
  abduct: ['Abduction', 'Machine'],
  calfm: ['Calf machine', 'Machine'],
  other: ['Other external load', 'Other load'],
}
const extras = {
  flat: 'Flat bench',
  incline: 'Incline bench',
  rack: 'Rack & safeties',
  wall: 'Wall',
  chair: 'Chair',
  support: 'Stable support',
  pad: 'Preacher bench',
}
const records = new Map()
export const personal = (id) => records.get(id)
export const loaded = (row) => !['none', 'chin', 'chair', 'bars'].includes(row.tool)
export const equipmentList = (row) =>
  [tools[row.tool][0], ...row.extras.map((key) => extras[key])].join(' · ')
export function installPersonal(ex, rows = []) {
  for (const id of records.keys()) delete ex[id]
  records.clear()
  for (const row of rows) {
    if (!/^mine[0-9a-f]{32}$/.test(row.id) || !Object.hasOwn(tools, row.tool)) continue
    records.set(row.id, row)
    const move = [
      row.name,
      row.group,
      tools[row.tool][1],
      row.cue || 'Use your own setup and pace.',
    ]
    move.requires = [...(['none', 'other'].includes(row.tool) ? [] : [row.tool]), ...row.extras]
    move.personal = true
    Object.defineProperty(ex, row.id, {
      value: move,
      enumerable: !row.archived,
      configurable: true,
    })
  }
}
// A typographic plate replaces a demonstration for a movement the user defined.
export function personalArt(row) {
  const letters = row.name
    .split(/\s+/)
    .map((part) => Array.from(part)[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
  const color = row.each ? '#a7c6ff' : loaded(row) ? '#c0fa56' : '#ceb7ff'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150"><rect width="200" height="150" fill="#14181b"/><path d="M0 143 L105 0 M32 150 L142 0 M72 150 L182 0 M112 150 L200 30 M152 150 L200 85" stroke="${color}" opacity=".1" stroke-width="7"/><circle cx="100" cy="75" r="61" fill="#1b2023" stroke="${color}" stroke-width="3"/><circle cx="100" cy="75" r="51" fill="none" stroke="${color}" opacity=".3"/><text x="100" y="94" fill="${color}" font-family="system-ui,sans-serif" font-size="53" font-weight="800" text-anchor="middle">${letters || '+'}</text></svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replaceAll("'", '%27')
}
export function personalMedia(row) {
  return `<div class="myLiftMedia"><img alt="" src="${personalArt(row)}"><small>Personal exercise · ${row.each ? 'Each side' : 'Total reps'}</small></div>`
}
export function movementForm(root, { ex, esc, save, done, cancel, row, initial = '' }) {
  const groups = [...new Set(Object.values(ex).map((m) => m[1]))].sort()
  const locked = !!row
  const check = (value) => (value ? 'checked' : '')
  const options = (list, key) =>
    list
      .map(
        ([k, label]) =>
          `<option value="${esc(k)}" ${key === k ? 'selected' : ''}>${esc(label)}</option>`,
      )
      .join('')
  root.innerHTML = `<form class="myLiftForm">
 <label>Exercise name<input id="myName" type="text" maxlength="48" minlength="2" required autocomplete="off" placeholder="e.g. Paused floor press" value="${esc(row?.name ?? initial.slice(0, 48))}"></label>
 <div class="myLiftPair">
 <label>Primary muscle<select id="myGroup" required ${locked ? 'disabled' : ''}>${options([['', 'Choose muscle'], ...groups.map((g) => [g, g])], row?.group || '')}</select></label>
 <label>Equipment<select id="myTool" required ${locked ? 'disabled' : ''}>${options([['', 'Choose equipment'], ...Object.entries(tools).map(([k, a]) => [k, a[0]])], row?.tool || '')}</select></label></div>
 <small id="myLoad"></small>
 <details ${row?.extras.length ? 'open' : ''}><summary>Additional equipment</summary><div class="myLiftChecks">${Object.entries(
   extras,
 )
   .map(
     ([k, t]) =>
       `<label><input type="checkbox" value="${k}" ${check(row?.extras.includes(k))} ${locked ? 'disabled' : ''}>${t}</label>`,
   )
   .join('')}</div></details>
 <label class="myEach"><input type="checkbox" id="myEach" ${check(row?.each)} ${locked ? 'disabled' : ''}>Count reps per side</label>
 <label>My cue <small>Optional</small><textarea maxlength="220" id="myCue" rows="2" placeholder="A reminder for your next set">${esc(row?.cue || '')}</textarea></label>
 <small>${locked ? 'Renaming updates your history. Create a separate variation for different equipment, muscles or counting.' : 'Stored in your private library. Use a separate name for each variation. You can edit the name and cue later.'}</small>
 <p role="alert" class="myError"></p>
 <div class="myLiftActions"><button type="submit" id="mySave" class="primary">${locked ? 'Save changes' : 'Add exercise'}</button>${cancel ? '<button type="button" class="ghost" id="myCancel">Cancel</button>' : ''}
 ${locked ? `<button class="link" type="button" id="myArchive">${row.archived ? 'Restore exercise' : 'Archive'}</button>` : ''}</div>
 ${locked ? '<small>Archiving hides the exercise from new selections. Existing workouts and saved plans keep it.</small>' : ''}
 </form>`
  const get = (s) => root.querySelector(s),
    form = get('form')
  const tool = get('#myTool'),
    error = get('.myError')
  function update() {
    const chair = get('input[value=chair]')
    if (!locked) {
      chair.disabled = tool.value === 'chair'
      if (chair.disabled) chair.checked = false
    }
    get('#myLoad').textContent = !tool.value
      ? 'Choose how to track each set.'
      : tool.value === 'other'
        ? 'Enter total kg. Add this lift manually or pin it to a session.'
        : loaded({ tool: tool.value })
          ? 'Enter total external kg for each set.'
          : 'Log reps only or add external weight in kg.'
  }
  update()
  tool.onchange = update
  if (cancel) get('#myCancel').onclick = cancel
  if (locked) get('#myArchive').onclick = () => persist({ ...row, archived: !row.archived })
  form.onsubmit = (e) => {
    e.preventDefault()
    const name = get('#myName').value.trim().normalize('NFC').replace(/\s+/g, ' ')
    if (/^[+-]/u.test(name)) {
      error.textContent = 'Start the exercise name with a letter or number.'
      return
    }
    if (name.length < 2 || !/[\p{L}]/u.test(name) || /[^\p{L}\p{M}\p{N} ._()+’/-]/u.test(name)) {
      error.textContent = 'Use letters, numbers, spaces, dots, brackets, slashes, + or a hyphen.'
      return
    }
    const data = {
      ...row,
      name,
      group: get('#myGroup').value,
      tool: tool.value,
      cue: get('#myCue').value.trim(),
      each: get('#myEach').checked,
      extras: [...form.querySelectorAll('.myLiftChecks input:checked')].map((el) => el.value),
    }
    void persist(data)
  }
  async function persist(data) {
    if (form.inert) return
    form.inert = true
    error.textContent = ''
    try {
      const result = await save(data)
      if (form.isConnected) done(result)
    } catch (e) {
      error.textContent = e.message
    } finally {
      form.inert = false
    }
  }
  get('#myName').focus({ preventScroll: true })
}
