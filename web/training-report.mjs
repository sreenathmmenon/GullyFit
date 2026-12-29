import { iso } from './program.mjs'
import {
  periodRows,
  availableReports,
  reportData,
  reportPages,
  displayDay,
} from './report-data.mjs'
import { paint, describeSheet } from './report-paper.mjs'
import { encodeCanvas, paperPDF } from './report-file.mjs'

const option = (id, label, on = false) =>
  `<label class="rpTick"><input type="checkbox" id="rp${id}" ${on ? 'checked' : ''}>${label}</label>`
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export function trainingReport({ page, history, ex, esc, ic, lang, names, single, back }) {
  const today = iso(Date.now()),
    all = availableReports(history)
  const end = all.length ? iso(all.at(-1).updated * 1000) : today
  const selectedDay = end > today ? today : end
  page(
    'progress',
    `<div id="rp">
 <button class="link" id="rpBack">${ic('back')} ${single ? 'Back to workout' : 'Back to progress'}</button>
 <div class="rpTitle"><h1>Training report</h1><small>${ic('lock')} Created on this device</small></div>
 <button class="ghost" id="rpEdit" aria-controls="rpSetup" aria-expanded="false"></button>
 <div class="rpGrid">
 <fieldset id="rpSetup"><legend>Choose what to include</legend>
 ${
   single
     ? ''
     : `<div class="rpDates">
 <label>Period<select id="rpDays">${[7, 14, 28, 56].map((d) => `<option value="${d}">${d} days</option>`).join('')}</select></label>
 <label>Ending<input type="date" id="rpEnd" min="1990-01-01" max="${today}" value="${selectedDay}"></label></div>`
 }
 <details id="rpPicker" ${single ? 'open' : ''}><summary id="rpCount"></summary>
 <div id="rpRows"></div>
 </details>
 <div class="rpOptions">
 ${option('Details', 'Every work set', true)}
 ${option('Loads', 'Weights & volume', true)}
 ${option('Dates', 'Session dates')}
 ${option('Reserve', 'Reps in reserve and set types')}
 ${option('Personal', 'Personal exercise names')}
 </div>
 <label class="rpLang">Exercise labels<select id="rpLocale">${Object.entries(names)
   .map(([k, n]) => `<option value="${k}" ${lang === k ? 'selected' : ''}>${esc(n)}</option>`)
   .join('')}</select></label>
 <small>Names use English where a translation is unavailable. Personal exercises use numbers unless you include their names.</small>
 <small class="rpNote">Workout titles, notes, measurements and media stay out of the file. Check each page before sharing a copy.</small>
 </fieldset>
 <section class="rpPreview">
 <div class="rpPager"><button id="rpPrev" aria-label="Previous report page">${ic('back')}</button>
 <label><select id="rpPage" aria-label="Report page"></select></label>
 <button id="rpNext" aria-label="Next report page">${ic('next')}</button></div>
 <div class="rpFrame" id="rpFrame"><button id="rpZoom" aria-label="Enlarge page" aria-pressed="false"><canvas id="rpPaper" role="img"></canvas></button><p id="rpEmpty" hidden></p></div>
 <div class="rpActions"><button class="primary" id="rpPdf">Download PDF</button><button class="ghost" id="rpPng">Save page as PNG</button></div>
 <span id="rpMessage" role="status" aria-live="polite"></span>
 <button id="rpCancel" class="link" hidden>Cancel export</button>
 <details id="rpAccessible"><summary>Read this page as text</summary><p id="rpAlt"></p></details>
 </section></div></div>`,
  )
  const $ = (id) => document.getElementById('rp' + id)
  const root = $(''),
    paper = $('Paper')
  let rows = [],
    report,
    pages = [],
    current = 0,
    operation = null,
    fontsReady = false
  const excluded = new Set()
  const compact = matchMedia('(max-width:735px)')
  const toggle = (open) => {
    $('Setup').hidden = !open && compact.matches
    $('Edit').setAttribute('aria-expanded', String(!$('Setup').hidden))
    $('Edit').textContent = $('Setup').hidden ? 'Choose sessions & details' : 'Show report'
  }
  const resize = () => toggle(!compact.matches)
  compact.addEventListener('change', resize)
  $('Edit').onclick = () => toggle($('Setup').hidden)
  resize()
  $('Back').onclick = back
  const picked = () =>
    single
      ? rows
      : [...$('Rows').querySelectorAll('input:checked')].map((input) => rows[+input.value])
  function lock(busy) {
    $('Setup').disabled = busy
    $('Cancel').hidden = !busy
    $('Prev').disabled = busy || !current
    $('Next').disabled = busy || current >= pages.length - 1
    $('Page').disabled = busy || !pages.length
    $('Png').disabled = busy || !pages.length || !fontsReady
    $('Pdf').disabled = busy || !pages.length || !fontsReady || pages.length > 80
  }
  function zoom(active) {
    $('Zoom').setAttribute('aria-pressed', String(active))
    $('Zoom').setAttribute('aria-label', active ? 'Fit page' : 'Enlarge page')
    $('Frame').scrollTop = 0
    $('Frame').scrollLeft = 0
  }
  $('Zoom').onclick = () => zoom($('Zoom').getAttribute('aria-pressed') !== 'true')
  function draw() {
    zoom(false)
    $('Page').value = current
    $('Message').textContent =
      pages.length > 80
        ? 'PDF supports 80 pages. Choose fewer sessions or turn off set details.'
        : ''
    if (pages.length) {
      paint(paper, report, pages, current)
      $('Alt').textContent = describeSheet(report, pages[current])
    }
    lock(false)
  }
  function preview(error) {
    const workouts = picked()
    const count = workouts.length
    if (!count) toggle(true)
    $('Count').textContent = single
      ? 'This workout'
      : count + ' of ' + rows.length + ' sessions included'
    $('Reserve').disabled = !$('Details').checked
    current = 0
    pages = []
    $('Page').replaceChildren()
    $('Alt').textContent = ''
    try {
      if (error) throw error
      if (!rows.length) throw Error('No completed sessions in these dates. Try another period.')
      report = reportData(workouts, ex, {
        lang: $('Locale').value,
        details: $('Details').checked,
        reserve: $('Reserve').checked,
        loads: $('Loads').checked,
        dates: $('Dates').checked,
        personal: $('Personal').checked,
      })
      pages = reportPages(report)
      pages.forEach((p, i) =>
        $('Page').add(
          new Option(
            (p.kind === 'overview' ? 'Summary' : 'Session ' + p.number) +
              ' · ' +
              (i + 1) +
              ' of ' +
              pages.length,
            i,
          ),
        ),
      )
      draw()
    } catch (e) {
      paper.width = 1
      paper.removeAttribute('aria-label')
      pages = []
      $('Message').textContent = ''
      $('Empty').textContent = e.message
      lock(false)
    }
    $('Zoom').hidden = !pages.length
    paper.hidden = !pages.length
    $('Empty').hidden = !!pages.length
    $('Accessible').hidden = !pages.length
  }
  function selectPeriod() {
    let error
    try {
      rows = single ? [single] : periodRows(all, $('End').value, +$('Days').value)
    } catch (e) {
      error = e
      rows = []
    }
    $('Rows').innerHTML = rows
      .map(
        (w, i) =>
          `<label class="rpTick">${single ? '' : `<input ${excluded.has(w.id) ? '' : 'checked'} type="checkbox" value="${i}">`}<span>${esc(w.title)}<small>${displayDay(iso(w.updated * 1000))} · ${w.exercises.reduce((n, e) => n + e.logs.length, 0)} work sets</small></span></label>`,
      )
      .join('')
    preview(error)
  }
  $('Setup').onchange = (e) => {
    if ($('Rows').contains(e.target)) {
      const id = rows[+e.target.value].id
      if (e.target.checked) excluded.delete(id)
      else excluded.add(id)
    }
    if (['rpEnd', 'rpDays'].includes(e.target.id)) selectPeriod()
    else preview()
  }
  $('Prev').onclick = () => {
    if (current) {
      current--
      draw()
    }
  }
  $('Next').onclick = () => {
    if (current < pages.length - 1) {
      current++
      draw()
    }
  }
  $('Page').onchange = () => {
    current = +$('Page').value
    draw()
  }
  $('Cancel').onclick = () => operation?.abort()
  async function save(pdf) {
    if (operation || !pages.length || !fontsReady) return
    const controller = new AbortController()
    operation = controller
    const signal = controller.signal
    lock(true)
    const temp = document.createElement('canvas')
    try {
      const file = pdf
        ? await paperPDF(
            pages.length,
            async (i) => {
              paint(temp, report, pages, i)
              return {
                width: temp.width,
                height: temp.height,
                blob: await encodeCanvas(temp, 'image/jpeg'),
              }
            },
            signal,
            (n, total) => ($('Message').textContent = 'Creating page ' + n + ' of ' + total + '…'),
          )
        : await encodeCanvas(paper)
      signal.throwIfAborted()
      if (!root.isConnected) return
      download(file, pdf ? 'GullyFit-report.pdf' : 'GullyFit-page-' + (current + 1) + '.png')
      $('Message').textContent = pdf
        ? 'PDF download requested. Keep the file private.'
        : 'Current page download requested.'
    } catch (e) {
      if (root.isConnected)
        $('Message').textContent = signal.aborted ? 'Export cancelled.' : e.message
    } finally {
      temp.width = 1
      operation = null
      if (root.isConnected) lock(false)
    }
  }
  $('Pdf').onclick = () => save(true)
  $('Png').onclick = () => save(false)
  selectPeriod()
  Promise.allSettled([
    document.fonts.load('800 32px Manrope'),
    document.fonts.load('italic 800 96px Barlow'),
  ]).then(() => {
    if (root.isConnected) {
      fontsReady = true
      draw()
    }
  })
  return () => {
    compact.removeEventListener('change', resize)
    operation?.abort()
  }
}
