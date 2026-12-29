import { changeBar, readRack } from './warmup.mjs'
import { plateRoute, pendingLoads, totalOnBar } from './plate-route.mjs'
import { still } from './kinetics/player.mjs'

const format = (s) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
const weights = (arr) => arr.join(' + ') || 'Bare bar'
const operations = (n) => n + (n === 1 ? ' move' : ' moves')
export function secondsLeft(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}
export function restDeadline(previous, now, seconds, replace = false) {
  if (!Number.isInteger(seconds) || seconds < -3600 || seconds > 3600)
    throw Error('Use whole seconds up to one hour.')
  if (!seconds) return 0
  const base = replace ? now : Math.max(previous, now)
  const result = Math.min(now + 3600000, base + seconds * 1000)
  return result > now ? result : 0
}

function diagram(row) {
  const discs = row.each
    .map(
      (kg, i) =>
        `<i class="${i < row.keep.length ? 'rcKeep' : 'rcAdd'}" style="--size:${30 + Math.round(kg * 2.3)}px"><b>${kg}</b></i>`,
    )
    .join('')
  return `<div class="rcBar" aria-hidden="true"><span></span>${discs}</div>`
}
function plates(node, { row, kg, b, ic }) {
  const targets = pendingLoads(row, kg)
  if (!targets.length) return
  const rack = readRack()
  if (!rack) {
    node.innerHTML = b('plates', ic('dumb') + ' Set up bar and plates', 'ghost wide')
    return
  }
  const previous = row.logs.at(-1) || row.warmups?.at(-1)
  const estimate = previous?.kg && changeBar(rack, previous.kg)
  const last = estimate?.exact ? estimate.each : null
  const first = row.logs.length + 1
  const title = `<div class="rcCaption"><b>Plate changes</b><span>${rack.bar} kg bar · per side</span></div>`
  function choose() {
    node.innerHTML =
      title +
      `<p>What’s on each side now?</p>${last?.length ? `<button class="ghost wide" id="rcPrior">${previous.kg} kg · ${weights(last)} per side</button>` : ''}
  <div class="rcChoice"><button class="ghost" id="rcEmpty">Bare bar</button><button class="ghost" id="rcOther">Choose plates</button></div>
  <small>Check both sides. The last load may have used a different arrangement.</small>`
    if (node.querySelector('#rcPrior')) node.querySelector('#rcPrior').onclick = () => draw(last)
    node.querySelector('#rcEmpty').onclick = () => draw([])
    node.querySelector('#rcOther').onclick = custom
  }
  function custom() {
    const options = rack.stock.filter(([, count]) => count > 0)
    node.innerHTML =
      title +
      `<p>Enter the number on one side, largest plates first from the centre.</p><div class="rcInventory">${options.map(([mass, n]) => `<label>${mass} kg<select aria-label="${mass} kg plates per side">${Array.from({ length: n + 1 }, (_, i) => `<option>${i}</option>`).join('')}</select></label>`).join('')}</div>
   <div class="rcChoice"><button id="rcCancel" class="ghost">Cancel</button><button class="primary" id="rcApply"></button></div>`
    const apply = node.querySelector('#rcApply')
    function read() {
      return [...node.querySelectorAll('select')].flatMap((select, i) =>
        Array(+select.value).fill(options[i][0]),
      )
    }
    const refresh = () => {
      apply.textContent = 'Use ' + totalOnBar(rack.bar, read()) + ' kg'
    }
    refresh()
    for (const select of node.querySelectorAll('select')) select.onchange = refresh
    node.querySelector('#rcCancel').onclick = choose
    apply.onclick = () => draw(read())
  }
  function draw(start) {
    const route = plateRoute(rack, targets, start)
    const head = route?.rows[0]
    const load = totalOnBar(rack.bar, start)
    const instructions = (r) =>
      [
        r.remove.length ? 'Remove ' + weights(r.remove) : '',
        r.add.length ? 'Add ' + weights(r.add) : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'Keep the same plates'
    node.innerHTML =
      title +
      `<button id="rcReset" class="link">From ${load} kg · ${start.length ? weights(start) + ' per side' : 'Bare bar'} ${ic('pencil')}</button>
   ${
     head
       ? `<div class="rcResult"><div><b>${head.kg} kg</b><small>${head.each.length ? 'Centre → outside' : 'Bare bar'}</small></div>
   ${diagram(head)}
   <strong>${instructions(head)}</strong><small>Each side · ${weights(head.each)}</small></div>`
       : ''
   }
   ${
     (route?.rows.length || 0) > 1
       ? `<details class="rcLineup"><summary>${operations(route.operations)} per side over ${route.rows.length} sets</summary>${route.rows.map((r, i) => `<div><b>Set ${first + i} · ${r.kg} kg</b><span>${instructions(r)}</span><small>${weights(r.each)} per side</small></div>`).join('')}
   <small>${route.minimum ? 'Fewest moves for this sequence, largest plates inside.' : 'Large inventory. Changes calculated one set at a time.'} One move adds or removes one plate. Check the starting stack each time.</small></details>`
       : ''
   }
   ${route?.blocked != null ? `<p class="rcWarning">${route.blocked} kg is unavailable with this rack. Check your target or inventory.</p>` : ''}
   ${b('plates', 'Open plate calculator', 'link')}`
    node.querySelector('#rcReset').onclick = choose
  }
  if (previous) choose()
  else draw([])
}

export function openRestClock({
  pop,
  close,
  b,
  ic,
  esc,
  attach,
  deadline,
  adjust,
  budget,
  forecast,
  alertOn,
  toggleAlert,
  voice,
  row,
  move,
  kg,
  reps,
  available,
  prior,
}) {
  const ordinal = row.logs.length + 1
  const picture = move[4] ? '/demos/' + row.id + '.jpg' : still(row.id)
  const info = [kg > 0 ? kg + ' kg' : kg === 0 ? 'Bodyweight' : '', reps > 0 ? reps + ' reps' : '']
    .filter(Boolean)
    .join(' × ')
  const description = available
    ? `<div class="rcNext"><img alt="" src="${picture}"><div><small>Current entry · Set ${ordinal} of ${row.sets}</small><b>${esc(move[0])}</b><strong>${info || 'Enter a weight and reps'}</strong>
 ${prior ? `<small>Previous session · ${prior.kg ? prior.kg + ' kg × ' : ''}${prior.reps} reps</small>` : ''}</div></div>`
    : ''
  const floating = 'documentPictureInPicture' in window
  const awake = 'wakeLock' in navigator
  const controls = (mini = false) => `<div class="rcButtons">
 <button data-rc="-15" aria-label="Subtract 15 seconds">−15s</button>
 <button data-rc="0" aria-label="Skip rest">Skip</button>
 <button data-rc="15" aria-label="Add 15 seconds">+15s</button></div>
 ${mini ? '<button class="rcReturn">Return to workout</button>' : ''}`
  pop(
    'Rest clock',
    `<div id="restClock"><div class="rcStation">
 <div class="rcFace"><div class="rcDial"><small id="rcPhase"></small><strong id="rcTime" role="timer"></strong><button id="rcSound" type="button">${ic('bars')}<span></span></button></div></div>
 ${controls()}
 <div class="rcStart"><div class="rcStartTitle"><span>Start a new rest</span><button id="rcCustom" aria-controls="rcExact" aria-expanded="false">Custom</button></div>
 <form id="rcExact" hidden><label>Seconds<input type="number" min="1" max="3600" id="rcSeconds" step="1" inputmode="numeric" required></label><button class="primary" type="submit">Start timer</button></form><div>${[30, 60, 90, 120, 180].map((n) => `<button data-reset="${n}">${format(n).slice(1)}</button>`).join('')}</div></div>
 <div class="rcModes">
 ${awake ? `<button id="rcAwake" aria-pressed="false">Keep screen on</button>` : ''}
 ${floating ? `<button id="rcFloat">${ic('up')} Float timer</button>` : ''}</div>
 <div class="rcNotice" role="status"></div>
 ${forecast?.order.length ? '<div id="rcBudget"></div>' : ''}
 </div><div class="rcSide">${description}<div id="rcPlates"></div>
 <small class="rcHelp">Changes apply to this rest only. The clock never records a set.</small>
 <button class="primary wide" id="rcBack">Back to workout</button></div></div>`,
  )
  const root = document.getElementById('restClock')
  const el = (id) => root.querySelector('#' + id)
  const dlg = root.closest('dialog')
  const controller = new AbortController(),
    { signal } = controller
  let busy = false,
    pip = null,
    awakeRequested = false,
    lock = null,
    requesting = false
  let span = Math.max(1, secondsLeft(deadline(), Date.now())),
    current = -1,
    lastSecond = -1,
    wasActive = deadline() > Date.now()
  const announce = (msg) => {
    root.querySelector('.rcNotice').textContent = msg
  }
  if (available && move[2] === 'Barbell') plates(el('rcPlates'), { row, kg, b, ic })
  function sound() {
    el('rcSound').setAttribute('aria-pressed', String(alertOn()))
    el('rcSound').querySelector('span').textContent = alertOn() ? voice + ' on' : 'Alerts off'
  }
  sound()
  el('rcSound').onclick = () => {
    toggleAlert()
    sound()
  }
  const refresh = (force = false) => {
    const value = secondsLeft(deadline(), Date.now())
    const second = Math.floor(Date.now() / 1000)
    if (!force && current === value && (!forecast || value > 0 || lastSecond === second)) return
    lastSecond = second
    current = value
    if (value) wasActive = true
    const phase = value ? 'Resting' : wasActive ? 'Rest complete' : 'Ready'
    const progress = Math.min(100, (100 * value) / span) + '%'
    el('rcTime').textContent = format(value)
    el('rcPhase').textContent = phase
    root.style.setProperty('--rc-value', progress)
    root.dataset.ready = String(!value)
    if (el('rcBudget')) {
      const now = Date.now()
      const end = Math.max(now, deadline()) + 1000 * forecast.seconds
      const difference = Math.round((budget - end) / 1000)
      const label = difference >= 0 ? ' ahead' : ' over'
      const stamp = new Date(budget).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
      const remaining = forecast.order.length
      el('rcBudget').dataset.late = String(difference < 0)
      el('rcBudget').textContent =
        'Finish by ' +
        stamp +
        ' · ' +
        remaining +
        (remaining === 1 ? ' planned set' : ' planned sets') +
        ' · Est. ' +
        format(Math.abs(difference)) +
        label
    }
    const mini = pip?.document?.body
    if (mini?.querySelector('strong')) {
      mini.querySelector('strong').textContent = format(value)
      mini.querySelector('small').textContent = phase
      mini.style.setProperty('--rc-value', progress)
    }
    for (const container of [root, mini]) {
      if (!container) continue
      for (const button of container.querySelectorAll('[data-rc],[data-reset]')) {
        button.disabled =
          busy || (!value && button.hasAttribute('data-rc') && +button.dataset.rc <= 0)
      }
    }
  }
  async function apply(value, replace) {
    if (busy || signal.aborted) return
    busy = true
    announce('')
    if (pip && !pip.closed) pip.document.querySelector('.rcMiniNote').textContent = ''
    refresh(true)
    const closer = dlg.querySelector('[data-do=close]')
    closer.disabled = el('rcBack').disabled = true
    try {
      await adjust(value, replace)
      if (signal.aborted) return
      span = Math.max(1, secondsLeft(deadline(), Date.now()))
      if (replace) {
        el('rcExact').hidden = true
        el('rcCustom').setAttribute('aria-expanded', 'false')
        el('rcCustom').textContent = 'Custom'
      }
      announce('')
    } catch (e) {
      announce(e.message)
      if (pip && !pip.closed)
        pip.document.querySelector('.rcMiniNote').textContent = 'Check the workout tab.'
    } finally {
      busy = false
      closer.disabled = el('rcBack').disabled = false
      if (!signal.aborted) refresh(true)
    }
  }
  function bind(scope) {
    for (const btn of scope.querySelectorAll('[data-rc]'))
      btn.onclick = () => apply(+btn.dataset.rc, false)
    for (const btn of scope.querySelectorAll('[data-reset]'))
      btn.onclick = () => apply(+btn.dataset.reset, true)
  }
  bind(root)
  el('rcCustom').onclick = () => {
    const box = el('rcExact')
    box.hidden = !box.hidden
    el('rcCustom').textContent = box.hidden ? 'Custom' : 'Cancel'
    el('rcCustom').setAttribute('aria-expanded', String(!box.hidden))
    if (!box.hidden) {
      el('rcSeconds').focus()
      el('rcSeconds').select()
    }
  }
  el('rcExact').onsubmit = (e) => {
    e.preventDefault()
    const field = el('rcSeconds')
    if (field.reportValidity()) void apply(field.valueAsNumber, true)
  }
  el('rcBack').onclick = close
  dlg.addEventListener(
    'cancel',
    (e) => {
      if (busy) {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
    },
    { capture: true, signal },
  )
  async function screen() {
    if (!awake || signal.aborted || requesting || lock || !awakeRequested || document.hidden) return
    requesting = true
    try {
      const token = await navigator.wakeLock.request('screen')
      if (signal.aborted || !awakeRequested || document.hidden) {
        await token.release()
        return
      }
      lock = token
      token.addEventListener(
        'release',
        () => {
          if (signal.aborted || lock !== token) return
          lock = null
          el('rcAwake').textContent = 'Keep screen on'
          el('rcAwake').setAttribute('aria-pressed', 'false')
          if (!document.hidden) {
            awakeRequested = false
            announce('Screen lock released by the device.')
          }
        },
        { once: true },
      )
      el('rcAwake').setAttribute('aria-pressed', 'true')
      el('rcAwake').textContent = 'Screen on'
    } catch {
      awakeRequested = false
      if (!signal.aborted) announce('Screen lock unavailable. The clock still runs.')
    } finally {
      requesting = false
    }
  }
  if (awake)
    el('rcAwake').onclick = () => {
      if (!awakeRequested) {
        awakeRequested = true
        void screen()
        return
      }
      awakeRequested = false
      const token = lock
      lock = null
      void token?.release().catch(() => {})
      el('rcAwake').setAttribute('aria-pressed', 'false')
      el('rcAwake').textContent = 'Keep screen on'
    }
  document.addEventListener(
    'visibilitychange',
    () => {
      refresh(true)
      if (!document.hidden) void screen()
    },
    { signal },
  )
  if (floating)
    el('rcFloat').onclick = async () => {
      if (pip && !pip.closed) {
        pip.close()
        return
      }
      el('rcFloat').disabled = true
      try {
        const child = await window.documentPictureInPicture.requestWindow({
          width: 348,
          height: 260,
        })
        if (signal.aborted) {
          child.close()
          return
        }
        pip = child
        const doc = child.document
        doc.title = 'GullyFit · Rest clock'
        const sheet = doc.createElement('link')
        sheet.rel = 'stylesheet'
        sheet.href = new URL('/rest-clock.css', location.href).href
        doc.head.append(sheet)
        doc.body.className = 'rcMini'
        doc.body.innerHTML = `<small></small><strong role="timer"></strong><div class="rcLine"></div>${controls(true)}<div class="rcMiniNote" role="status"></div>`
        bind(doc.body)
        doc.querySelector('.rcReturn').onclick = () => {
          if (busy) return
          window.focus()
          close()
        }
        el('rcFloat').textContent = 'Close floating timer'
        const ticker = child.setInterval(() => refresh(), 250)
        child.addEventListener(
          'pagehide',
          () => {
            child.clearInterval(ticker)
            if (pip === child) pip = null
            if (!signal.aborted) el('rcFloat').textContent = 'Float timer'
          },
          { once: true },
        )
        refresh(true)
      } catch {
        pip?.close()
        pip = null
        announce('Floating window unavailable. The in-app timer is still running.')
      } finally {
        if (!signal.aborted) el('rcFloat').disabled = false
      }
    }
  attach(() => {
    controller.abort()
    clearInterval(timer)
    void lock?.release().catch(() => {})
    pip?.close()
    pip = null
  })
  refresh(true)
  const timer = setInterval(refresh, 250)
}
