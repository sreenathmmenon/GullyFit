import { clock, emptyRow, secondsFrom } from './timed-data.mjs'

const presets = [
  { work: '20', rest: '10', rounds: '8', prepare: '5' },
  { work: '40', rest: '20', rounds: '6', prepare: '5' },
  { work: '60', rest: '60', rounds: '5', prepare: '10' },
]
const labels = { work: 'Work', rest: 'Rest', prepare: 'Get ready' }
export const newSequence = () => ({ fields: { ...presets[0] }, ms: null, cuts: [] })

export function buildSequence(fields, cuts = []) {
  const read = (key, optional = false) => {
    const value = fields[key].trim()
    const seconds = optional && /^(0|0{1,2}:00)$/.test(value) ? 0 : secondsFrom(value)
    if (seconds == null)
      throw Error(
        labels[key] + ' needs whole seconds or mm:ss.' + (optional ? ' Use 0 to skip.' : ''),
      )
    return seconds * 1000
  }
  if (!/^\d{1,2}$/.test(fields.rounds.trim()) || +fields.rounds < 1 || +fields.rounds > 50)
    throw Error('Choose 1 to 50 rounds.')
  const rounds = Number(fields.rounds),
    prepare = read('prepare', true),
    work = read('work'),
    rest = read('rest', true)
  if (prepare + rounds * work + (rounds - 1) * rest > 86400000)
    throw Error('Keep the full timer within 24 hours.')
  if (!Array.isArray(cuts) || cuts.length >= rounds) throw Error('Check the rest periods.')
  let end = 0
  const phases = []
  function push(key, round, len) {
    if (len > 0) phases.push({ key, round, start: end, end: end + len })
    end += len
  }
  push('prepare', 1, prepare)
  for (let n = 1; n <= rounds; n++) {
    push('work', n, work)
    const len = cuts[n - 1] === undefined || cuts[n - 1] === null ? rest : cuts[n - 1]
    if (!Number.isSafeInteger(len) || len < 0 || len > rest) throw Error('Check the rest periods.')
    if (n < rounds) push('rest', n, len)
  }
  return { phases, rounds, work, rest, prepare, end }
}

export function validSequence(s) {
  if (
    !s ||
    !s.fields ||
    !Object.keys(presets[0]).every(
      (k) => typeof s.fields[k] === 'string' && s.fields[k].length <= 8,
    ) ||
    !Array.isArray(s.cuts)
  )
    return false
  if (s.ms === null) return !s.cuts.length
  try {
    const plan = buildSequence(s.fields, s.cuts)
    return (
      Number.isSafeInteger(s.ms) &&
      s.ms >= 0 &&
      s.ms <= plan.end &&
      plan.phases.every(
        (p) =>
          p.key !== 'work' || s.cuts[p.round - 1] == null || s.ms >= p.end + s.cuts[p.round - 1],
      )
    )
  } catch {
    return false
  }
}

// All boundaries are absolute offsets. A delayed frame can cross any number of phases.
export function atTime(plan, ms) {
  const i = plan.phases.findIndex((p) => p.end > ms)
  const phase = i < 0 ? null : plan.phases[i]
  let active = 0
  for (const p of plan.phases) {
    if (p.start >= ms) break
    if (p.key === 'work') active += Math.min(ms, p.end) - p.start
  }
  return {
    phase,
    i,
    next: phase ? plan.phases[i + 1] : null,
    active,
    left: phase ? Math.ceil((phase.end - ms) / 1000) : 0,
  }
}
export function loggedRounds(plan, ms) {
  return plan.phases
    .filter((p) => p.key === 'work' && ms - p.start >= 1000)
    .map((p) => ({
      ...emptyRow(),
      time: clock(Math.floor((Math.min(ms, p.end) - p.start) / 1000)),
    }))
}
export function trimRest(s, ms) {
  const { phase: p } = atTime(buildSequence(s.fields, s.cuts), ms)
  if (p?.key !== 'rest') return false
  s.cuts[p.round - 1] = ms - p.start
  return true
}

export function switcher(on) {
  return `<div class="ivMode" role="group" aria-label="Timer mode">
 <button type="button" id="tmOpen" aria-pressed="${!on}">Stopwatch</button>
 <button type="button" id="tmAuto" aria-pressed="${on}">Intervals</button></div>`
}

export function intervalPanel({ d, box, esc, keep, finish, prime, play, quiet, error, warn }) {
  const s = d.sequence
  const get = (id) => box.querySelector('#iv' + id)
  let plan,
    start = null,
    anchor = 0,
    lastCue = '',
    previous = -1,
    lock = null,
    token = 0,
    alive = true,
    checkpoint = 0
  let running = () => start !== null
  function release() {
    token++
    const old = lock
    lock = null
    if (old) void old.release().catch(() => {})
  }
  async function awake() {
    const version = ++token
    if (!navigator.wakeLock || document.hidden) return
    try {
      const request = await navigator.wakeLock.request('screen')
      if (version !== token || !alive || !running()) await request.release()
      else lock = request
    } catch {}
  }
  function preview() {
    let p
    try {
      p = buildSequence(s.fields)
    } catch (e) {
      get('Preview').textContent = e.message
      get('Start').disabled = true
      return
    }
    get('Start').disabled = false
    const active = p.work * p.rounds
    get('Preview').innerHTML =
      `<div class="ivBetween"><strong>${clock(p.end / 1000)} total</strong><span>${clock(active / 1000)} work</span></div>
 <div class="ivTrack" aria-hidden="true">${p.phases.map((q) => `<i class="${q.key}" style="flex-grow:${q.end - q.start}"></i>`).join('')}</div>
 <div class="ivBetween"><span>${p.rounds} × ${clock(p.work / 1000)}</span><span>${p.rest && p.rounds > 1 ? clock(p.rest / 1000) + ' between rounds' : 'No rest'}</span></div>`
  }
  function setup() {
    box.innerHTML = `<div class="ivQuick">${presets.map((q, i) => `<button type="button" data-preset="${i}">${q.work} / ${q.rest} × ${q.rounds}</button>`).join('')}</div>
 <div class="ivFields">${[
   ['work', 'Work'],
   ['rest', 'Rest'],
   ['rounds', 'Rounds'],
   ['prepare', 'Get ready'],
 ]
   .map(
     ([k, t]) =>
       `<label>${t}<input autocomplete="off" inputmode="numeric" data-time="${k}" aria-label="${t}${k === 'rounds' ? '' : ' seconds'}" maxlength="${k === 'rounds' ? 2 : 8}" value="${esc(s.fields[k])}"></label>`,
   )
   .join('')}</div>
 <small>Seconds or mm:ss · 0 skips rest or preparation.</small>
 <div id="ivPreview" role="status"></div>
 <label class="ivBetween ivSound">Countdown<select id="tmSound"><option value="off">Silent</option><option value="tone">Tones</option><option value="voice">Spoken</option></select></label>
 <button type="button" class="primary wide" id="ivStart">Start intervals</button>
 <small>Keep this screen open. Only work rounds go to review.</small>`
    box.querySelector('#tmSound').value = d.sound
    for (const el of box.querySelectorAll('[data-preset]'))
      el.onclick = () => {
        s.fields = { ...presets[el.dataset.preset] }
        keep()
        setup()
        box
          .querySelector('[data-preset="' + el.dataset.preset + '"]')
          .focus({ preventScroll: true })
      }
    for (const el of box.querySelectorAll('[data-time]'))
      el.oninput = () => {
        s.fields[el.dataset.time] = el.value
        keep()
        preview()
      }
    preview()
    get('Start').onclick = () => {
      if (document.hidden) return
      try {
        plan = buildSequence(s.fields)
      } catch (e) {
        error(e.message)
        return
      }
      previous = -1
      checkpoint = 0
      warn('')
      s.ms = 0
      showClock()
      resume()
    }
  }
  function showClock() {
    box.closest('#tmEditor').classList.add('ivLive')
    box.innerHTML = `<div class="ivBetween ivName"><strong>${esc(d.name) || 'Intervals'}</strong><span id="ivRound"></span></div>
 <div class="ivStage" id="ivStage">
 <div id="ivLabel" role="status"></div>
 <strong role="timer" id="ivClock"></strong>
 <div class="ivMeter"><i id="ivFill"></i></div>
 <div id="ivNext"></div></div>
 <div class="ivBetween ivStats"><span id="ivActive"></span><span id="ivLeft"></span></div>
 <div class="ivTrack" aria-hidden="true" id="ivTrack"></div>
 <div class="tmMain"><button type="button" id="ivToggle" class="primary">Resume</button><button type="button" id="ivEnd" class="ghost">End</button></div>
 <button type="button" class="link" id="ivSkip" hidden>Skip rest</button>
 <small id="ivHelp"></small>`
    get('Toggle').onclick = () => (running() ? pause() : resume())
    get('Skip').onclick = () => {
      if (!running()) return
      tick()
      if (!alive || !trimRest(s, s.ms)) return
      plan = buildSequence(s.fields, s.cuts)
      keep()
      tick()
    }
    get('End').onclick = () => {
      if (running()) {
        pause()
        return
      }
      complete(false)
    }
    plan = buildSequence(s.fields, s.cuts)
    get('Track').innerHTML = '<i style="flex:1"></i>'.repeat(plan.rounds)
    get('Toggle').focus({ preventScroll: true })
    box.scrollIntoView({ block: 'center' })
    tick()
  }
  function resume() {
    if (!alive || running() || document.hidden) return
    void prime()
    anchor = s.ms
    start = performance.now()
    lastCue = ''
    void awake()
    keep()
    tick()
  }
  function pause(auto = false) {
    if (!running()) return
    tick()
    if (!alive) return
    start = null
    release()
    quiet()
    keep()
    tick()
    if (auto) warn('Intervals paused when you left the timer. Resume when ready.')
  }
  function complete(done) {
    release()
    start = null
    if (done) play(0, true)
    else quiet()
    const rows = loggedRounds(plan, s.ms)
    if (!rows.length) {
      s.ms = null
      s.cuts = []
      box.closest('#tmEditor').classList.remove('ivLive')
      setup()
      keep()
      warn('Stopped before a full second of work. No round added.')
      return
    }
    finish(rows, plan, done)
  }
  function tick() {
    if (!alive || s.ms === null) return
    const active = running()
    if (active) s.ms = Math.min(plan.end, anchor + Math.floor(performance.now() - start))
    const { phase: p, next, i, left, active: work } = atTime(plan, s.ms)
    if (!p) {
      complete(active)
      return
    }
    if (active && (previous !== i || s.ms - checkpoint >= 1000)) {
      checkpoint = s.ms
      keep()
    }
    const key = i + ':' + left
    if (active && lastCue !== key && !document.hidden) {
      if (previous !== i && previous !== -1 && left > 3) play(0, p.key === 'work')
      else if (left <= 3) play(left, false)
      lastCue = key
    }
    if (previous !== i) {
      Array.from(get('Track').children).forEach((el, j) => {
        el.className =
          j + 1 < p.round || (j + 1 === p.round && p.key === 'rest')
            ? 'ivDone'
            : j + 1 === p.round && p.key === 'work'
              ? 'ivNow'
              : ''
      })
    }
    previous = i
    const print = (id, text) => {
      const el = get(id)
      if (el.textContent !== text) el.textContent = text
    }
    print('Round', 'Round ' + p.round + ' / ' + plan.rounds)
    print('Label', (active ? '' : 'Paused · ') + labels[p.key])
    print('Clock', clock(left))
    get('Clock').classList.toggle('ivLong', left >= 3600)
    get('Stage').dataset.phase = p.key
    get('Fill').style.transform = 'scaleX(' + (p.end - s.ms) / (p.end - p.start) + ')'
    print(
      'Next',
      next
        ? 'Next · ' + labels[next.key] + ' ' + clock((next.end - next.start) / 1000)
        : 'Last round',
    )
    print('Active', clock(Math.floor(work / 1000)) + ' work')
    print('Left', clock(Math.ceil((plan.end - s.ms) / 1000)) + ' left')
    print('Toggle', active ? 'Pause' : 'Resume')
    print('End', active ? 'End' : work >= 1000 ? 'Review rounds' : 'Back to setup')
    get('Skip').hidden = !active || p.key !== 'rest'
    print(
      'Help',
      active
        ? 'Leaving this screen pauses intervals.'
        : work >= 1000
          ? 'Check the rounds before saving.'
          : 'No full second of work yet.',
    )
  }
  const hide = () => {
    if (document.hidden) pause(true)
  }
  const leave = () => pause(true)
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('pagehide', leave)
  if (s.ms === null) setup()
  else showClock()
  return {
    tick,
    running,
    dispose() {
      if (running()) {
        s.ms = Math.min(plan.end, anchor + Math.floor(performance.now() - start))
        keep()
      }
      alive = false
      release()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
    },
  }
}
