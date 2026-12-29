import { motionFrame } from './rep-match.mjs'
import { motionReview } from './motion-review.mjs'
import { newCounter, modeFor } from './reps.mjs'

// Seek against the recording's clock. A slower CPU should change processing time, never rep timing.
export async function analyze(video, signal, render, mode = 'squat') {
  const worker = new Worker('/worker.js')
  const matching = mode === 'match',
    counter = matching ? null : newCounter(mode),
    events = [],
    samples = []
  const send = (data, transfer = []) =>
    new Promise((resolve, reject) => {
      signal.throwIfAborted()
      worker.onmessage = (e) =>
        e.data === 'error' ? reject(Error('Pose model failed.')) : resolve(e.data)
      worker.onerror = () => reject(Error('Pose model unavailable.'))
      worker.postMessage(data, transfer)
    })
  const wait = (target, event, fn) =>
    new Promise((resolve, reject) => {
      const clear = () => {
        target.removeEventListener(event, done)
        target.removeEventListener('error', failed)
        signal.removeEventListener('abort', clear)
      }
      const done = () => {
        clear()
        resolve()
      }
      const failed = () => {
        clear()
        reject(Error('Unable to read this clip. Use MP4 or WebM.'))
      }
      signal.addEventListener('abort', clear, { once: true })
      target.addEventListener(event, done)
      target.addEventListener('error', failed)
      fn()
    })
  let stop
  const killed = new Promise((_, reject) => {
    stop = () => {
      worker.terminate()
      reject(Error('Stopped'))
    }
  })
  signal.addEventListener('abort', stop, { once: true })
  const execute = async () => {
    if (video.readyState < 2) await wait(video, 'loadeddata', () => video.load())
    if (!Number.isFinite(video.duration) || video.duration < 1 || video.duration > 90)
      throw Error('Choose a clip between 1 and 90 seconds.')
    if (!video.videoHeight || !video.videoWidth) throw Error('Choose a readable video.')
    const aspect = video.videoWidth / video.videoHeight
    const buffer = document.createElement('canvas')
    buffer.width = Math.max(1, Math.min(900, video.videoWidth, Math.round(1600 * aspect)))
    buffer.height = Math.round(buffer.width / aspect)
    const ctx = buffer.getContext('2d', { alpha: false })
    if ((await send('init')) !== 'ready') throw Error('Could not load movement tracking.')
    let tracked = 0,
      first = null,
      low = null
    for (let frame = 0; frame * 0.1 < video.duration - 0.05; frame++) {
      const t = frame * 0.1 + 0.01
      signal.throwIfAborted()
      if (Math.abs(video.currentTime - t) >= 0.002)
        await wait(video, 'seeked', () => (video.currentTime = t))
      signal.throwIfAborted()
      ctx.drawImage(video, 0, 0, buffer.width, buffer.height)
      const img = await createImageBitmap(buffer)
      if (signal.aborted) {
        img.close()
        signal.throwIfAborted()
      }
      const data = await send({ img, time: frame * 100 + 1 }, [img])
      if (matching) {
        samples.push(motionFrame(data.poses, aspect))
        if (frame % 3 === 0) render({ percent: Math.round((100 * t) / video.duration) })
        continue
      }
      const before = counter.count
      const leg = counter.update(data.poses, data.time, aspect)
      const phase = counter.phase
      if (leg) tracked++
      if (!leg || phase === 'ready') {
        first = null
        low = null
      }
      if (leg && phase === 'down' && first == null) first = t
      if (leg && phase === 'up' && low === null) low = t
      samples.push({
        t,
        leg: leg?.leg?.map((p) => [p.x, p.y]),
        angle: leg ? Math.round(leg.angle) : null,
      })
      if (counter.count > before) {
        const previous = events.at(-1)
        events.push({
          start: Math.max(0, (previous?.end ?? first ?? t) - 0.25),
          end: t,
          low,
          interval: previous ? t - previous.end : null,
        })
        first = t
        low = null
      }
      if (frame % 3 === 0)
        render({
          percent: Math.round((t * 100) / video.duration),
          count: events.length,
          tracked,
          frames: samples.length,
        })
    }
    if (matching) return { frames: samples }
    return { events, samples, tracked, coverage: Math.round((100 * tracked) / samples.length) }
  }
  try {
    return await Promise.race([execute(), killed])
  } finally {
    worker.terminate()
    signal.removeEventListener('abort', stop)
  }
}

// The median resists one unusually long gap. Count only complete finish-to-finish intervals.
export function measuredPace(reps) {
  const spans = reps.slice(1).map((r) => r.interval)
  if (spans.length < 3 || spans.some((v) => !Number.isFinite(v) || v <= 0)) return null
  spans.sort((a, b) => a - b)
  const center = Math.floor(spans.length / 2)
  const median = spans.length % 2 ? spans[center] : (spans[center - 1] + spans[center]) / 2
  return {
    seconds: Math.round(median * 10) / 10,
    min: spans[0],
    max: spans.at(-1),
    count: spans.length,
    eligible: median >= 1.5 && median <= 12,
  }
}

// End times are the source of truth. Recompute intervals and replay boundaries after every edit.
export class Markers {
  constructor(duration, events = []) {
    this.duration = duration
    this.ends = events.map((e) => e.end)
    this.history = []
  }
  get reps() {
    return this.ends.map((end, i) => ({
      end,
      start: this.ends[i - 1] ?? 0,
      interval: i ? end - this.ends[i - 1] : null,
    }))
  }
  mark(end) {
    if (!Number.isFinite(end) || end < 0.25 || end > this.duration)
      return 'Move to the end of a rep first.'
    if (this.ends.some((t) => Math.abs(t - end) < 0.25)) return 'There’s already a marker here.'
    this.history.push(this.ends)
    this.ends = [...this.ends, end].sort((a, b) => a - b)
  }
  remove(i) {
    if (!Number.isInteger(i) || this.ends[i] === undefined) return
    this.history.push(this.ends)
    this.ends = this.ends.filter((_, j) => j !== i)
  }
  undo() {
    if (this.history.length) this.ends = this.history.pop()
  }
}

// Only intervals with a known finish on each side are comparable. The first
// marker may include setup time. Both decoders read the same local URL.
export function atFraction(rep, fraction) {
  if (rep.turn > rep.start && rep.turn < rep.end) {
    const f = Math.max(0, Math.min(1, fraction))
    return f <= 0.5
      ? rep.start + 2 * f * (rep.turn - rep.start)
      : rep.turn + 2 * (f - 0.5) * (rep.end - rep.turn)
  }
  return rep.start + (rep.end - rep.start) * Math.max(0, Math.min(1, fraction))
}
function compareIntervals(root, video, reps, signal, button) {
  const phased = reps.every((r) => r.turn > r.start && r.turn < r.end)
  const first = phased ? 0 : 1
  const panel = document.createElement('section')
  panel.className = 'comparison'
  panel.innerHTML = `<div class="between"><h3>Compare reps</h3><button class="link">Back to set</button></div>
 <p>Match two intervals from finish to finish. Rep 1 has no previous marker.</p>
 <div class="compareGrid"></div>
 <div class="between"><label for="phaseCompare">Interval position</label><strong>50%</strong></div>
 <input id="phaseCompare" type="range" min="0" max="100" value="50">
 <div class="phaseSteps"><button>Start</button><button>25%</button><button>Half</button><button>75%</button><button>Finish</button></div>
 <p class="difference"></p><small>Both clips pause at the same percentage of each interval. This includes any rest between reps.</small>`
  if (phased) {
    panel.classList.add('mvComparison')
    panel.querySelector('p').textContent = 'Compare two movements at their start, turn and finish.'
    panel.querySelector('label').textContent = 'Movement'
    panel.querySelector('.phaseSteps').children[2].textContent = 'Turn'
    panel.querySelector('.phaseSteps').children[1].textContent = 'Out'
    panel.querySelector('.phaseSteps').children[3].textContent = 'Back'
    panel.querySelector('small').textContent =
      'Turn is the estimated point furthest from the starting angle. Time between matched reps is excluded.'
  }
  const film = root.querySelector('.film')
  const siblings = Array.from(film.children).filter((el) => !el.hidden)
  const grid = panel.querySelector('.compareGrid'),
    slider = panel.querySelector('input')
  const views = ['Left', 'Right'].map((side, i) => {
    const block = document.createElement('div')
    block.innerHTML =
      '<select aria-label="' +
      side +
      ' rep"></select><video muted playsinline preload="auto"></video><small></small>'
    grid.append(block)
    const select = block.querySelector('select')
    const player = block.querySelector('video')
    player.setAttribute('aria-label', side + ' interval')
    for (let j = first; j < reps.length; j++) select.add(new Option('Rep ' + (j + 1), j))
    select.value = i ? reps.length - 1 : first
    return { select, player, caption: block.querySelector('small') }
  })
  const match = () => {
    const position = +slider.value
    panel.querySelector('strong').textContent = phased
      ? position === 50
        ? 'Turn'
        : position === 0
          ? 'Start'
          : position === 100
            ? 'Finish'
            : position < 50
              ? position * 2 + '% out'
              : (position - 50) * 2 + '% back'
      : position + '%'
    slider.setAttribute('aria-valuetext', panel.querySelector('strong').textContent)
    const span = views.map(({ select, player, caption }, i) => {
      const rep = reps[+select.value]
      const time = atFraction(rep, position / 100)
      if (phased) {
        const toTurn = rep.turn - rep.start,
          back = rep.end - rep.turn
        caption.innerHTML =
          '<b>' +
          rep.interval.toFixed(1) +
          ' s total</b><span class="mvBar"><i style="width:' +
          (100 * toTurn) / rep.interval +
          '%"></i></span>To turn · ' +
          toTurn.toFixed(1) +
          ' s<br>Return · ' +
          back.toFixed(1) +
          ' s'
      } else caption.textContent = rep.interval.toFixed(2) + ' s · ' + time.toFixed(2) + ' s in clip'
      if (player.readyState >= 1) player.currentTime = time
      for (const option of select.options) option.disabled = option.value === views[1 - i].select.value
      return rep.interval
    })
    const delta = span[1] - span[0]
    panel.querySelector('.difference').textContent =
      'Rep ' +
      (+views[1].select.value + 1) +
      (Math.abs(delta) < 0.005
        ? ' took the same time as '
        : ' was ' +
          Math.abs(delta).toFixed(2) +
          ' s ' +
          (delta > 0 ? 'longer' : 'shorter') +
          ' than ') +
      'rep ' +
      (+views[0].select.value + 1) +
      '.'
  }
  const close = () => {
    signal.removeEventListener('abort', close)
    for (const { player } of views) {
      player.onloadedmetadata = null
      player.onerror = null
      player.removeAttribute('src')
      player.load()
    }
    panel.remove()
    for (const sibling of siblings) sibling.hidden = false
    if (!signal.aborted) button.focus({ preventScroll: true })
  }
  signal.addEventListener('abort', close, { once: true })
  panel.querySelector('.link').onclick = close
  slider.oninput = match
  panel.querySelectorAll('.phaseSteps button').forEach(
    (b, i) =>
      (b.onclick = () => {
        slider.value = i * 25
        match()
      }),
  )
  for (const child of siblings) child.hidden = true
  film.append(panel)
  for (const { player, select } of views) {
    select.onchange = match
    player.onloadedmetadata = match
    player.onerror = () =>
      (panel.querySelector('.difference').textContent =
        'Unable to decode two views. Use single rep replay.')
    player.src = video.currentSrc
  }
  match()
  slider.focus({ preventScroll: true })
  panel.scrollIntoView({ block: 'nearest' })
}

function playback(root, video, data, signal, use) {
  const { events = [], samples = [], tracked, coverage, mode } = data
  const marks = new Markers(video.duration, events)
  const manual = mode === 'manual',
    joint = data.joint || (mode === 'curl' ? 'Elbow' : 'Knee')
  const get = (id) => root.querySelector('#' + id)
  const canvas = get('trace'),
    metrics = get('metrics'),
    list = get('scrub'),
    timeline = get('timeline')
  const btn = (label, cls, action) => {
    const b = document.createElement('button')
    b.className = cls
    b.textContent = label
    b.onclick = action
    return b
  }
  const x = (t) => (500 * t) / video.duration
  const graph = samples
    .map(({ t, angle }, i) =>
      angle == null
        ? ''
        : (i && samples[i - 1].angle != null ? 'L' : 'M') +
          x(t).toFixed(1) +
          ' ' +
          (5 + (180 - angle) * 0.42).toFixed(1),
    )
    .join(' ')
  const label = manual ? 'Rep markers' : joint + (mode === 'match' ? ' angle' : ' bend over time')
  timeline.innerHTML =
    '<div class="between"><small>' +
    label +
    '</small><small id="playTime"></small></div><div class="plot"><svg viewBox="0 0 500 88" preserveAspectRatio="none" aria-hidden="true"><path d="' +
    graph +
    '" stroke="currentColor" fill="none" stroke-width="2"/><g id="stamps"></g><path id="needle" d="M0 0V88" stroke="white" stroke-width="2"/></svg><input type="range" aria-label="Review position in seconds" min="0" step="0.01" max="' +
    video.duration +
    '"></div><div class="markTools"></div><small id="markStatus" role="status"></small>'
  const seek = timeline.querySelector('input'),
    tools = timeline.querySelector('.markTools')
  let frame,
    stopAt = 0,
    lastIdx = -1,
    priorRate = 1,
    selected
  const cancelReplay = () => {
    if (stopAt) video.playbackRate = priorRate
    stopAt = 0
    selected?.removeAttribute('aria-current')
    selected = null
  }
  const go = (t) => {
    video.pause()
    cancelReplay()
    video.currentTime = Math.min(video.duration, Math.max(0, t))
  }
  seek.oninput = () => go(+seek.value)
  const feedback = get('markStatus')
  const edit = (message, focus) => {
    cancelReplay()
    feedback.textContent = message
    refresh()
    focus?.()
  }
  const undo = btn('Undo', 'link', () => {
    marks.undo()
    edit('Last change undone.')
  })
  const mark = btn('+ Mark rep', 'primary', () => {
    const error = marks.mark(video.currentTime)
    if (error) {
      feedback.textContent = error
      return
    }
    edit('Marked at ' + video.currentTime.toFixed(2) + ' s')
  })
  tools.append(
    btn('−0.1s', 'ghost', () => go(video.currentTime - 0.1)),
    btn('+0.1s', 'ghost', () => go(video.currentTime + 0.1)),
    mark,
    undo,
  )
  const rate = document.createElement('select')
  rate.setAttribute('aria-label', 'Playback speed')
  for (const v of [0.25, 0.5, 0.75, 1]) rate.add(new Option(v + '×', v, false, v === 1))
  rate.onchange = () => {
    cancelReplay()
    video.playbackRate = +rate.value
  }
  tools.append(rate)
  const context = canvas.getContext('2d')
  canvas.width = Math.min(1000, video.videoWidth)
  canvas.height = Math.max(
    1,
    Math.min(1800, Math.round((canvas.width * video.videoHeight) / video.videoWidth)),
  )
  canvas.hidden = manual
  const draw = () => {
    cancelAnimationFrame(frame)
    if (signal.aborted || !video.isConnected) return
    const t = video.currentTime
    get('playTime').textContent = t.toFixed(2) + ' / ' + video.duration.toFixed(2) + ' s'
    get('needle').setAttribute('transform', 'translate(' + x(t) + ',0)')
    seek.value = t
    const idx = Math.min(samples.length - 1, Math.round((t - 0.01) * 10))
    if (!manual && idx !== lastIdx) {
      lastIdx = idx
      context.clearRect(0, 0, canvas.width, canvas.height)
      const points = samples[idx]?.leg
      if (points) {
        context.lineWidth = 5
        context.lineCap = 'round'
        context.strokeStyle = '#bdff4e'
        context.fillStyle = 'white'
        context.beginPath()
        points.forEach(([u, v]) => context.lineTo(u * canvas.width, v * canvas.height))
        context.stroke()
        for (const [u, v] of points) {
          context.beginPath()
          context.arc(u * canvas.width, v * canvas.height, 6, 0, Math.PI * 2)
          context.fill()
        }
      }
    }
    if (stopAt && (t >= stopAt || video.ended)) {
      video.pause()
      cancelReplay()
    }
    if (!video.paused && !video.ended) frame = requestAnimationFrame(draw)
  }
  const refresh = () => {
    const reps = marks.reps,
      n = reps.length
    undo.disabled = marks.history.length === 0
    const mean = n < 2 ? '—' : ((reps.at(-1).end - reps[0].end) / (n - 1)).toFixed(1) + 's'
    const stat = (v, name) => '<div><strong>' + v + '</strong><small>' + name + '</small></div>'
    metrics.innerHTML =
      '<div class="results">' +
      stat(n, 'Reps') +
      (manual ? '' : stat(coverage + '%', 'Tracked')) +
      stat(mean, 'Avg interval') +
      '</div><p>' +
      (manual
        ? 'Mark each rep as it finishes.'
        : tracked +
          ' of ' +
          samples.length +
          ' frames tracked. ' +
          (coverage < 80
            ? 'Limited visibility. Check every rep.'
            : 'Check the markers and fill any gaps.')) +
      '</p>'
    if (n && use) {
      const measured = measuredPace(reps)
      let saveInterval
      if (measured) {
        const area = document.createElement('div')
        area.className = 'videoPace'
        const detail = document.createElement('small')
        detail.textContent =
          measured.count +
          ' intervals · ' +
          measured.min.toFixed(1) +
          '–' +
          measured.max.toFixed(1) +
          ' s including pauses'
        const heading = document.createElement('strong')
        heading.textContent = 'Median · ' + measured.seconds + ' s per rep'
        area.append(heading, detail)
        if (measured.eligible) {
          const label = document.createElement('label')
          label.className = 'reviewCheck'
          saveInterval = document.createElement('input')
          saveInterval.type = 'checkbox'
          label.append(
            saveInterval,
            'Remember this pace for guided sets of this exercise on this device',
          )
          area.append(label)
        } else {
          detail.append(' · Outside the 1.5–12 s timer range.')
        }
        metrics.append(area)
      } else if (n) {
        const note = document.createElement('small')
        note.textContent = 'Four rep markers give you a pace to reuse in guided sets.'
        metrics.append(note)
      }
      const apply = btn('Review ' + n + (n === 1 ? ' rep' : ' reps') + ' in log', 'primary wide', () =>
        use(
          n,
          manual || mode === 'match' || marks.history.length > 0,
          saveInterval?.checked ? measured.seconds : null,
        ),
      )
      if (!manual && coverage < 80) {
        const label = document.createElement('label')
        label.className = 'reviewCheck'
        label.innerHTML = '<input type="checkbox"> I checked each marker'
        const verified = label.querySelector('input')
        apply.disabled = true
        verified.onchange = () => (apply.disabled = !verified.checked)
        metrics.append(label)
      }
      metrics.append(apply)
    }
    get('stamps').innerHTML = reps
      .map(
        ({ end }) =>
          '<path d="M' + x(end) + ' 0v88" stroke="#a29aff" stroke-width="2" stroke-dasharray="4 3"/>',
      )
      .join('')
    list.replaceChildren()
    get('compareReps')?.remove()
    // Manually added finishes have no measured start. Fall back to
    // finish-to-finish intervals until all remaining markers have full traces.
    const matches = mode === 'match' ? reps.map((r) => events.find((e) => e.end === r.end)) : []
    const phased = matches.length > 0 && matches.every((e) => e && e.start < e.turn && e.turn < e.end)
    const replay = phased ? matches.map((e) => ({ ...e, interval: e.end - e.start })) : reps
    if (n >= (phased ? 2 : 3)) {
      const compare = btn('Compare reps', 'ghost wide', () => {
        video.pause()
        cancelReplay()
        compareIntervals(root, video, replay, signal, compare)
      })
      compare.id = 'compareReps'
      timeline.append(compare)
    }
    if (n) {
      const heading = document.createElement('small')
      heading.textContent = phased
        ? 'Half speed · finish time and movement duration'
        : 'Replay at half speed · intervals between finishes'
      list.append(heading)
    }
    replay.forEach(({ start, end, interval }, i) => {
      const row = document.createElement('div')
      const jump = btn('', 'repPlay', async () => {
        go(start)
        video.scrollIntoView({ block: 'nearest' })
        priorRate = video.playbackRate
        selected = jump
        jump.setAttribute('aria-current', 'true')
        stopAt = end
        video.playbackRate = 0.5
        try {
          await video.play()
        } catch {
          if (selected === jump) cancelReplay()
        }
      })
      jump.innerHTML =
        '<b>▶ &nbsp; Rep ' +
        (i + 1) +
        '</b><span>' +
        end.toFixed(2) +
        ' s</span><small>' +
        (interval ? (phased ? '' : '+') + interval.toFixed(2) + ' s' : 'First finish') +
        '</small>'
      const del = btn('×', 'removeRep', () => {
        marks.remove(i)
        edit('Removed rep ' + (i + 1), () => (list.querySelectorAll('.removeRep')[i] || undo).focus())
      })
      del.setAttribute('aria-label', 'Remove rep ' + (i + 1))
      row.append(jump, del)
      list.append(row)
    })
  }
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame)
      cancelReplay()
    },
    { once: true },
  )
  for (const event of ['play', 'pause', 'timeupdate', 'seeked', 'ended'])
    video.addEventListener(event, draw, { signal })
  video.currentTime = 0
  refresh()
  draw()
}

export function openReview({
  page,
  pop,
  b,
  ic,
  esc,
  attach,
  add,
  session = false,
  movement,
  ex,
  hearGuidance,
  silence,
  language,
}) {
  const heading = session
    ? ''
    : '<div class="heading"><h1>Set review</h1>' + b('today', ic('back') + ' Today', 'link') + '</div>'
  const body = `<div class="reviewGrid">
 <section class="box film"><div class="screen"><video id="playback" playsinline muted controls preload="metadata"></video><canvas id="trace" hidden></canvas></div><div class="between"><small id="originClip"></small><a id="credits" target="_blank" rel="noopener">Credit</a></div><div id="timeline"></div><div id="scrub"></div></section>
 <section class="box analyze"><span class="eyebrow">${ic('lock')} On this device</span>
 ${session ? '<h2>' + esc(ex[movement][0]) + '</h2>' : '<label>Movement<select id="movement"><option value="front">Squats</option><option value="curl">Dumbbell curls</option><option value="dbench">Dumbbell bench press</option><option value="side">Lateral raise</option><option value="lat">Lat pulldown</option><option value="bench">Other · mark reps</option></select></label>'}
 <p id="viewHint"></p>
 <label class="pickFile">Your recording · up to 90 seconds<input id="footage" type="file" accept="video/mp4,video/webm,video/quicktime"></label><small role="status" id="fileWarning"></small>
 <div id="matchOffer" hidden><button class="ghost wide" id="findReps">Find similar reps</button><small>Use one full rep to find others in this clip. Film one person with the moving joint in view.</small></div>
 <button class="primary wide" id="measure"></button><button class="link wide" id="byHand">Mark reps manually</button><div id="metrics" aria-live="polite"></div>
 <small>Video stays here. Counts are estimates. Your log can use the count. Remembering the pace is optional. No technique or injury assessment.</small>
 <div id="reviewGuide"><button class="ghost wide" id="hearReview">${ic('bars')} Hear cue · <span id="reviewLang">${esc(language)}</span></button><div id="reviewSpeech"></div><small role="status" id="cueWarning"></small></div></section></div>`
  if (session) pop('Review recording', body)
  else page('review', heading + body)
  const root = document.getElementById('playback').closest('.reviewGrid')
  const get = (id) => root.querySelector('#' + id)
  const video = get('playback'),
    file = get('footage'),
    scan = get('measure'),
    find = get('findReps'),
    manual = get('byHand'),
    metrics = get('metrics'),
    select = get('movement')
  let current = movement || 'front',
    fileURL = '',
    analysis,
    overlay,
    valid = false
  const reset = () => {
    overlay?.abort()
    overlay = null
    scan.hidden = false
    video.pause()
    video.playbackRate = 1
    get('trace').hidden = true
    get('timeline').replaceChildren()
    get('scrub').replaceChildren()
    metrics.replaceChildren()
  }
  const release = () => {
    if (fileURL) URL.revokeObjectURL(fileURL)
    fileURL = ''
    video.removeAttribute('poster')
    video.removeAttribute('src')
  }
  attach(() => {
    analysis?.abort()
    reset()
    release()
    video.load()
  })
  const controls = () => {
    const hand = modeFor(current) === 'manual'
    scan.textContent = analysis
      ? 'Stop analysis'
      : hand
        ? 'Start marking'
        : fileURL
          ? 'Analyse my set'
          : 'Analyse demonstration'
    scan.disabled = !valid && !analysis
    get('matchOffer').hidden = !valid || !!analysis || !!overlay
    find.textContent = fileURL ? 'Find similar reps' : 'Find reps in demonstration'
    find.className = (hand ? 'primary' : 'ghost') + ' wide'
    scan.className = (hand && !analysis ? 'ghost' : 'primary') + ' wide'
    manual.hidden = hand || !valid || !!analysis || !!overlay
    if (select) select.disabled = !!analysis
    file.disabled = !!analysis
    video.controls = !analysis
  }
  const choose = () => {
    reset()
    silence()
    get('reviewSpeech').replaceWith(
      Object.assign(document.createElement('div'), { id: 'reviewSpeech' }),
    )
    get('cueWarning').textContent = ''
    current = select?.value || movement
    const mode = modeFor(current)
    get('reviewGuide').hidden = !!ex[current].personal || (!session && mode === 'manual')
    get('viewHint').textContent =
      mode === 'manual'
        ? 'Find repeated movements or mark each finish yourself.'
        : mode === 'curl'
          ? 'Film one person from the side, shoulder to wrist. Start with arms down and curl both dumbbells together.'
          : 'Film one person from the side, hips to ankles. Start and finish standing.'
    if (!fileURL) {
      const demo = ex[current][4]
      get('originClip').textContent = demo
        ? ex[current][0] + ' · demonstration'
        : 'Choose a recording to begin.'
      get('credits').hidden = !demo
      get('credits').href = '/credits.html#' + current
      valid = false
      if (demo) {
        video.poster = '/demos/' + current + '.jpg'
        video.src = '/demos/' + current + '.mp4'
      }
    }
    controls()
  }
  if (select) select.onchange = choose
  get('hearReview').onclick = async () => {
    const dest = get('reviewSpeech')
    get('cueWarning').textContent = ''
    try {
      await hearGuidance(current, dest)
    } catch (e) {
      if (dest.isConnected) get('cueWarning').textContent = e.message
    }
  }
  video.onloadedmetadata = () => {
    valid =
      Number.isFinite(video.duration) &&
      video.duration >= 1 &&
      video.duration <= 90 &&
      video.videoWidth > 0
    if (!valid) metrics.textContent = 'Choose a readable clip from 1 to 90 seconds.'
    controls()
  }
  video.onerror = () => {
    if (!video.hasAttribute('src')) return
    valid = false
    analysis?.abort()
    reset()
    metrics.textContent = 'Could not decode this recording. Try MP4 or WebM.'
    controls()
  }
  file.onchange = () => {
    const input = file.files[0]
    if (!input) return
    if (input.size > 250000000) {
      file.value = ''
      get('fileWarning').textContent = 'File unchanged. Choose a file under 250 MB.'
      return
    }
    reset()
    release()
    get('fileWarning').textContent = ''
    valid = false
    get('cueWarning').textContent = ''
    fileURL = URL.createObjectURL(input)
    video.src = fileURL
    get('originClip').textContent = 'Private recording · ' + input.name
    get('credits').hidden = true
    controls()
  }
  const show = (data) => {
    overlay = new AbortController()
    playback(root, video, data, overlay.signal, session && fileURL ? add : null)
    controls()
    video.scrollIntoView({ block: 'nearest' })
    scan.hidden = true
    manual.hidden = true
  }
  manual.onclick = () => {
    reset()
    show({ mode: 'manual' })
  }
  const propose = (frames) => {
    overlay = new AbortController()
    motionReview({
      root,
      video,
      frames,
      movement: !session && current === 'bench' ? null : current,
      signal: overlay.signal,
      manual: () => manual.onclick(),
      accept: (data) => {
        reset()
        show(data)
      },
    })
    scan.hidden = true
    manual.hidden = true
  }
  find.onclick = () => run('match')
  scan.onclick = () => run(modeFor(current))
  async function run(mode) {
    if (analysis) {
      analysis.abort()
      return
    }
    if (mode === 'manual') return manual.onclick()
    reset()
    const token = new AbortController()
    analysis = token
    controls()
    metrics.innerHTML =
      '<p id="scanLabel">Loading the on-device model…</p><progress max="100" id="scanProgress"></progress>'
    const timeout = setTimeout(() => token.abort(), 240000)
    try {
      const data = await analyze(
        video,
        token.signal,
        (r) => {
          if (!token.signal.aborted && video.isConnected) {
            get('scanLabel').textContent =
              mode === 'match'
                ? r.percent + '% · Tracking movement on this device'
                : r.percent + '% · ' + r.count + ' counted · ' + r.tracked + ' frames tracked'
            get('scanProgress').value = r.percent
          }
        },
        mode,
      )
      if (!token.signal.aborted && video.isConnected) {
        if (mode === 'match') propose(data.frames)
        else show({ ...data, mode })
      }
    } catch (e) {
      if (video.isConnected && valid)
        metrics.textContent = token.signal.aborted ? 'Analysis stopped.' : e.message
    } finally {
      clearTimeout(timeout)
      analysis = null
      controls()
    }
  }
  choose()
}
