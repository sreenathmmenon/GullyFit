import { suffix } from './set-types.mjs'
import { displayNumber as num, displayDay } from './report-data.mjs'
const ink = '#11191a',
  muted = '#516160',
  lime = '#c0fa56',
  paper = '#f7f8f4',
  teal = '#135a4c'
const pad = (n) => String(n).padStart(2, '0')
const weight = (k) => (k === 0 ? 'BW' : num(k) + ' kg')
const trial = (m) => weight(m.kg) + '   ' + m.first + ' → ' + m.last
export function setText(s, reserve) {
  return (
    (s.kg === undefined ? s.reps + ' reps' : weight(s.kg) + ' × ' + s.reps) +
    (reserve ? '  /  ' + (s.rir ?? '–') + suffix(s) : '')
  )
}
export function describeSheet(r, page) {
  const header =
    page.kind === 'overview'
      ? 'Training summary. ' +
        r.count +
        ' sessions, ' +
        r.days +
        ' training days, ' +
        r.sets +
        ' sets, ' +
        r.reps +
        ' reps' +
        (r.volume === undefined ? '' : ', ' + num(r.volume) + ' kg lifted') +
        '. ' +
        (r.range?.length > 1 ? r.range[0] + ' to ' + r.range.at(-1) : r.range?.[0] || '') +
        (r.sessions && page.lifts.length <= 6 && r.count > 1 && r.count <= 30
          ? ' Sets by session in order. ' +
            r.sessions.map((s) => s.lifts.reduce((n, l) => n + l.logged.length, 0)).join(', ') +
            '.'
          : '')
      : 'Session ' +
        page.number +
        '. ' +
        (page.day ? displayDay(page.day) : '') +
        (r.reserve ? ' Reps in reserve after slash.' : '')
  return (
    header +
    ' ' +
    page.lifts
      .map(
        (g) =>
          g.name +
          '. ' +
          (g.logged
            ? g.logged.map((s) => setText(s, r.reserve)).join(', ')
            : g.sets +
              ' sets, ' +
              g.reps +
              ' reps' +
              (g.compare
                ? ', best reps at ' +
                  trial(g.compare) +
                  ' in sessions ' +
                  g.compare.from +
                  ' and ' +
                  g.compare.to
                : '')),
      )
      .join('. ')
  )
}

// All measurements are in the coordinate space of a 3:4 sheet, including the PDF.
export function paint(canvas, r, pages, position, scale = 1) {
  canvas.width = 1080 * scale
  canvas.height = 1440 * scale
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw Error('Unable to open a drawing surface on this device.')
  c.scale(scale, scale)
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function txt(value, x, y, size, color = ink, align = 'left', max = 960, display = false) {
    c.fillStyle = color
    c.textAlign = align
    c.font = display
      ? 'italic 800 ' + size + 'px Barlow, sans-serif'
      : '800 ' + size + 'px Manrope, system-ui, sans-serif'
    c.fillText(String(value), x, y, max)
  }
  const page = pages[position],
    cover = page.kind === 'overview'
  rect(0, 0, 1080, 1440, paper)
  rect(0, 0, 1080, cover ? 377 : 265, ink)
  c.save()
  c.translate(61, 48)
  c.fillStyle = lime
  c.fill(new Path2D('M12 1h25l-5 8H17l-9 16H0zM17 14h24L29 35H4l5-8h15l3-5H13z'))
  c.restore()
  txt('GullyFit', 118, 80, 38, 'white', 'left', 200, true)
  txt(cover ? 'STRENGTH   /   REPORT' : 'STRENGTH   /   WORK SETS', 1020, 76, 22, lime, 'right')
  txt(
    cover ? 'TRAINING SUMMARY' : 'SESSION ' + pad(page.number),
    60,
    185,
    96,
    'white',
    'left',
    950,
    true,
  )
  const range = r.range?.length > 1 ? r.range[0] + '  –  ' + r.range.at(-1) : r.range?.[0]
  const sub = cover
    ? (range ? range + '     /     ' : '') +
      r.days +
      (r.days === 1 ? ' training day' : ' training days') +
      '    ·    ' +
      r.count +
      (r.count === 1 ? ' session' : ' sessions')
    : (page.day ? displayDay(page.day) + '   ·   ' : '') +
      (page.part > 1 ? 'Continued   ·   ' : '') +
      page.lifts.length +
      (page.lifts.length === 1 ? ' exercise' : ' exercises') +
      ' on this page'
  txt(sub, 63, 232, 28, '#d1d9d8')
  if (cover) {
    const figures = [
      [r.sets, 'WORK SETS'],
      [r.reps, 'REPS'],
    ]
    if (r.volume !== undefined) figures.push([r.volume, 'KG LIFTED'])
    else figures.push([r.summary.length, 'EXERCISES'])
    figures.forEach(([n, k], i) => {
      const x = 62 + i * 315
      txt(num(n), x, 319, 68, lime, 'left', 295, true)
      txt(k, x, 354, 22, '#e2e7df')
    })
    const compare = r.volume !== undefined && r.count > 1
    txt('EXERCISE', 60, 441, 22, muted)
    txt('SETS', 520, 441, 22, muted, 'right')
    txt('REPS', 657, 441, 22, muted, 'right')
    txt(compare ? 'SAME LOAD  /  BEST REPS' : 'SHARE OF SETS', 1020, 441, 22, muted, 'right')
    rect(60, 461, 960, 3, ink)
    page.lifts.forEach((g, i) => {
      const y = 514 + i * 97
      txt(g.name, 60, y, 32, ink, 'left', 408)
      txt(num(g.sets), 520, y, 31, ink, 'right', 85)
      txt(num(g.reps), 657, y, 31, ink, 'right', 125)
      const m = g.compare
      if (compare && m) {
        txt(trial(m), 1020, y, 30, teal, 'right', 333)
        txt('Sessions ' + pad(m.from) + ' → ' + pad(m.to), 1020, y + 31, 21, muted, 'right')
      } else if (compare) txt('No repeated load', 1020, y, 24, muted, 'right')
      else txt(Math.round((100 * g.sets) / r.sets) + '%', 1020, y, 30, teal, 'right')
      rect(60, y + 18, 380, 7, '#dae2dc')
      rect(60, y + 18, (380 * g.sets) / r.summary[0].sets, 7, teal)
      rect(60, y + 47, 960, 1, '#becdc6')
    })
    if (page.offset === 0 && page.lifts.length <= 6 && r.sessions && r.count > 1 && r.count <= 30) {
      const counts = r.sessions.map((s) => s.lifts.reduce((n, l) => n + l.logged.length, 0))
      const high = Math.max(...counts)
      const step = 880 / counts.length
      rect(60, 1060, 960, 168, '#e6eee8')
      txt('WORK SETS BY SESSION', 86, 1100, 21, teal)
      txt('01  →  ' + pad(counts.length), 994, 1100, 21, teal, 'right')
      counts.forEach((n, i) => {
        const h = (n / high) * 53
        const width = Math.min(140, step * 0.82),
          center = 100 + step * (i + 0.5)
        rect(center - width / 2, 1205 - h, width, h, teal)
        txt(num(n), center, 1193 - h, 23, ink, 'center', step - 3)
      })
    }
    txt(
      compare
        ? 'Best reps in the first and last selected sessions at the same load.'
        : 'Bars show work sets relative to the most trained exercise.',
      60,
      1283,
      24,
      muted,
    )
    txt(
      compare
        ? 'Most frequent load first, heavier load breaks ties. BW means no added weight.'
        : r.volume !== undefined
          ? 'Volume uses added kg × logged reps. Warm-ups are excluded.'
          : 'Loads and warm-ups are excluded.',
      60,
      1322,
      24,
      muted,
    )
  } else {
    txt('COMPLETED SETS   /   IN LOG ORDER', 60, 326, 23, muted)
    txt(
      (r.volume !== undefined ? 'LOAD × REPS' : 'REPS') + (r.reserve ? '   /   RIR' : ''),
      1020,
      326,
      23,
      muted,
      'right',
    )
    const entries = page.lifts.flatMap((g) => g.logged)
    const room = page.lifts.length + entries.length <= 12
    let y = 351
    for (const g of page.lifts) {
      rect(60, y, 960, 2, '#becdc6')
      txt(g.name, 60, y + 44, 34, ink, 'left', 720)
      txt(
        g.logged.length + (g.logged.length === 1 ? ' set' : ' sets'),
        1020,
        y + 44,
        25,
        muted,
        'right',
      )
      y += 61
      g.logged.forEach((s, i) => {
        if (room) {
          rect(60, y, 960, 50, i % 2 === 0 ? '#e7eee8' : '#f0f3ee')
          txt('SET ' + pad(i + 1) + suffix(s), 80, y + 34, 22, teal, 'left', 225)
          if (s.kg !== undefined)
            txt(weight(s.kg) + '   ×   ' + s.reps + ' reps', 319, y + 35, 27, ink, 'left', 445)
          else txt(s.reps + ' reps', 319, y + 35, 27, ink)
          if (r.reserve) txt(s.rir != null ? s.rir + ' RIR' : '–', 996, y + 35, 26, teal, 'right')
          y += 60
          return
        }
        const x = 60 + (i % 3) * 326
        rect(x, y, 308, 51, '#e7eee8')
        txt(pad(i + 1), x + 11, y + 34, 20, teal)
        txt(setText(s, r.reserve), x + 56, y + 35, 26, ink, 'left', 243)
        if (i % 3 === 2 || i === g.logged.length - 1) y += 61
      })
    }
    if (y <= 1100) {
      const reps = entries.reduce((n, s) => n + s.reps, 0)
      const kg = entries.reduce((n, s) => n + Math.round((s.kg || 0) * 100) * s.reps, 0) / 100
      rect(60, 1120, 960, 113, ink)
      txt('THIS PAGE', 88, 1188, 26, lime)
      txt(
        entries.length +
          (entries.length === 1 ? ' set' : ' sets') +
          '    /    ' +
          num(reps) +
          ' reps' +
          (r.volume !== undefined ? '    /    ' + num(kg) + ' kg lifted' : ''),
        990,
        1189,
        31,
        'white',
        'right',
        700,
      )
    }
    txt(
      r.reserve
        ? 'RIR = reps in reserve. A dash means no rating was recorded.'
        : 'Only completed working sets are shown. Warm-ups are excluded.',
      60,
      1297,
      24,
      muted,
    )
    if (r.volume !== undefined)
      txt('BW = no added weight. Dumbbell loads use combined kg.', 60, 1332, 24, muted)
  }
  rect(60, 1357, 960, 2, ink)
  txt('GULLYFIT     /     TRAINING LOG', 60, 1403, 22, teal)
  txt(pad(position + 1) + '  /  ' + pad(pages.length), 1020, 1403, 24, ink, 'right')
  canvas.setAttribute('aria-label', describeSheet(r, page))
}
