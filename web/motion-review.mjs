import { motionTracks, frameTime, matchReps } from './rep-match.mjs'

const time = (i) => frameTime(i).toFixed(2) + ' s'
const label = (n) => n + ' marker' + (n === 1 ? '' : 's')
function points(values, width, height) {
  return values
    .map((v, i) =>
      v == null
        ? ''
        : (i && values[i - 1] != null ? 'L' : 'M') +
          ((i * width) / (values.length - 1)).toFixed(2) +
          ' ' +
          (4 + (height - 8) * (1 - v / 180)).toFixed(2),
    )
    .join('')
}
export function motionReview({ root, video, frames, signal, accept, manual, movement }) {
  const get = (id) => root.querySelector('#' + id)
  const options = motionTracks(frames, movement).filter((t) => t.coverage >= 60)
  const metrics = get('metrics'),
    timeline = get('timeline'),
    overlay = get('trace')
  const crowded = frames.some((f) => f.multiple)
  if (!options.length) {
    metrics.innerHTML =
      '<div class="mvEmpty"><h3>Too little movement visible</h3><p>None of the eight joints stayed visible in 60% of the frames. ' +
      (crowded ? 'The camera picked up more than one person in places. ' : '') +
      'Use a steady view of one person or mark the finishes yourself.</p><button class="ghost wide">Mark finishes by hand</button></div>'
    metrics.querySelector('button').onclick = manual
    video.currentTime = 0
    metrics.scrollIntoView({ block: 'nearest' })
    return
  }
  const n = frames.length
  const x = (i) => (500 * i) / (n - 1)
  const nearest = () => Math.max(0, Math.min(n - 1, Math.round((video.currentTime - 0.01) * 10)))
  let track,
    a,
    b,
    events = [],
    stopAt = null,
    active = null,
    raf
  video.pause()
  root.classList.add('mvActive')
  timeline.innerHTML = `<section class="mvEdit">
   <div class="mvHead"><b>Match one rep</b><span id="mvReadout"></span></div>
   <label class="mvSelect">Follow<select id="mvAxis"></select></label>
   <div class="mvGraph"><svg viewBox="0 0 500 96" preserveAspectRatio="none" aria-hidden="true">
    <g id="mvRegions"></g><path d="M0 24H500M0 48H500M0 72H500" stroke="#ffffff14"/>
    <path id="mvCurve" stroke="currentColor" fill="none" stroke-width="2.5"/>
    <path id="mvHead" d="M0 0V96" stroke="#fff" stroke-width="2"/>
   </svg><input id="mvSeek" type="range" aria-label="Video frame" min="0" max="${n - 1}" step="1"></div>
   <div class="mvLegend"><span>Example</span><span>Similar movement</span><span>Gaps in tracking</span></div>
   <div class="mvBounds">${['Start', 'Finish'].map((name) => `<label>${name}<output id="mv${name}Time"></output><input type="range" min="0" max="${n - 1}" step="1" id="mv${name}" aria-label="Example ${name.toLowerCase()}"></label>`).join('')}</div>
   <div class="mvButtons"><button id="mvPlay" class="ghost">▶ Play example</button><button id="mvReset" class="link">Reset</button></div>
   <small>Set both ends at the same point in the movement. Include one complete rep, 0.7–12 seconds.</small>
  </section>`
  metrics.innerHTML = `<section class="mvMatches"><div class="mvHead"><b>Review matches</b><span id="mvCount"></span></div>
  <p id="mvInfo" role="status"></p><div id="mvRows"></div>
  <button class="primary wide" id="mvUse"></button>
  <button class="link wide" id="mvManual">Mark finishes by hand</button><button class="link wide" id="mvFile">Choose another video</button></section>`
  const start = get('mvStart'),
    end = get('mvFinish'),
    rows = get('mvRows'),
    use = get('mvUse'),
    axis = get('mvAxis'),
    seek = get('mvSeek')
  options.forEach((t, i) => axis.add(new Option(t.label + ' · ' + t.coverage + '% tracked', i)))
  const context = overlay.getContext('2d')
  overlay.width = Math.min(1100, video.videoWidth)
  overlay.height = Math.round((overlay.width * video.videoHeight) / video.videoWidth)
  overlay.hidden = false
  const stop = () => {
    if (active) active.removeAttribute('aria-pressed')
    active = null
    stopAt = null
    video.playbackRate = 1
  }
  const draw = () => {
    cancelAnimationFrame(raf)
    if (signal.aborted) return
    const i = nearest(),
      s = frames[i].tracks[track.axis]
    seek.value = i
    seek.setAttribute('aria-valuetext', time(i))
    get('mvHead').setAttribute('transform', 'translate(' + x(i) + ',0)')
    get('mvReadout').textContent = time(i) + ' · ' + (s ? Math.round(s.angle) + '°' : 'No track')
    context.clearRect(0, 0, overlay.width, overlay.height)
    if (s) {
      const pts = s.leg.map(([u, v]) => [u * overlay.width, v * overlay.height])
      context.beginPath()
      context.lineCap = 'round'
      context.lineJoin = 'round'
      pts.forEach((p) => context.lineTo(...p))
      context.lineWidth = 9
      context.strokeStyle = '#06090abb'
      context.stroke()
      context.lineWidth = 5
      context.strokeStyle = '#c0fa56'
      context.stroke()
      for (const [j, p] of pts.entries()) {
        context.beginPath()
        context.arc(...p, j === 1 ? 10 : 6, 0, Math.PI * 2)
        context.fillStyle = j === 1 ? '#c0fa56' : '#fff'
        context.fill()
        context.lineWidth = 2
        context.strokeStyle = '#141514'
        context.stroke()
      }
    }
    if (stopAt != null && (video.currentTime >= stopAt || video.ended)) {
      video.pause()
      stop()
    }
    if (!video.paused && !video.ended) raf = requestAnimationFrame(draw)
  }
  const go = (i) => {
    stop()
    video.pause()
    video.currentTime = frameTime(i)
    draw()
  }
  const replay = async (event, button) => {
    if (active === button) {
      video.pause()
      stop()
      return
    }
    go(event.a)
    video.scrollIntoView({ block: 'nearest' })
    video.playbackRate = 0.5
    stopAt = frameTime(event.b)
    active = button
    active.setAttribute('aria-pressed', 'true')
    try {
      await video.play()
    } catch {
      if (active === button) stop()
    }
  }
  const selected = () => {
    const choices = rows.querySelectorAll('input')
    return events.filter((_, i) => choices[i].checked)
  }
  const count = () => {
    const kept = selected()
    get('mvCount').textContent = kept.length + ' of ' + events.length
    use.disabled = !kept.length
    use.textContent = kept.length ? 'Review ' + label(kept.length) : 'Select a rep'
    use.hidden = !events.length
    get('mvRegions').innerHTML = [{ a, b, reference: true }, ...kept.filter((e) => !e.reference)]
      .map((e) =>
        e.b <= e.a
          ? ''
          : `<rect x="${x(e.a)}" width="${x(e.b) - x(e.a)}" height="96" fill="${e.reference ? '#c0fa56' : '#b09cff'}" opacity=".22"/>`,
      )
      .join('')
  }
  const update = (choose = false) => {
    for (const [name, i] of [
      ['Start', a],
      ['Finish', b],
    ]) {
      get('mv' + name).value = i
      get('mv' + name).setAttribute('aria-valuetext', time(i))
      get('mv' + name + 'Time').textContent = time(i)
    }
    get('mvPlay').disabled = a >= b
    rows.replaceChildren()
    const info = get('mvInfo')
    events = []
    try {
      if (choose)
        throw Error(
          'No clear repeated movement. Select a joint and adjust the start and finish of one rep, or mark it by hand.',
        )
      events = matchReps(track.values, a, b)
      info.textContent =
        (events.length === 1 ? 'No other matches. ' : '') +
        'Play each suggestion at half speed. Uncheck any that do not belong.' +
        (track.coverage < 90 ? ' Check gaps for missed reps.' : '') +
        (crowded ? ' More than one person detected in some frames.' : '')
    } catch (e) {
      info.textContent = e.message
    }
    events.forEach((ev, i) => {
      const row = document.createElement('div')
      const name = ev.reference ? 'Example' : 'Rep ' + (i + 1)
      row.innerHTML = `<label><input type="checkbox" checked aria-label="Keep ${name}"></label><button aria-label="Play ${name}"><span><b>${name}</b><small>${time(ev.a)} – ${time(ev.b)}</small></span><svg viewBox="0 0 84 38" aria-hidden="true"><path d="${points(track.values.slice(ev.a, ev.b + 1), 84, 38)}" fill="none" stroke="currentColor" stroke-width="2.3"/></svg><span>▶</span></button>`
      row.className = 'mvRow' + (ev.reference ? ' mvExample' : '')
      row.querySelector('input').onchange = count
      const play = row.querySelector('button')
      play.onclick = () => replay(ev, play)
      rows.append(row)
    })
    count()
  }
  const reset = () => {
    track = options[+axis.value]
    const hint = track.hints[0]
    a = hint?.a ?? 0
    b = hint?.b ?? Math.min(24, n - 1)
    get('mvCurve').setAttribute('d', points(track.values, 500, 96))
    update(!hint)
    go(hint?.peak ?? a)
  }
  get('mvPlay').onclick = (e) => replay({ a, b }, e.currentTarget)
  get('mvReset').onclick = axis.onchange = reset
  start.oninput = () => {
    a = +start.value
    go(a)
    update()
  }
  end.oninput = () => {
    b = +end.value
    go(b)
    update()
  }
  seek.oninput = () => go(+seek.value)
  get('mvManual').onclick = manual
  get('mvFile').onclick = () => get('footage').click()
  use.onclick = () => {
    const checked = selected()
    if (!checked.length) return
    accept({
      mode: 'match',
      joint: track.label,
      events: checked.map((e) => ({
        start: frameTime(e.a),
        turn: frameTime(e.peak),
        end: frameTime(e.b),
      })),
      tracked: track.tracked,
      coverage: track.coverage,
      samples: frames.map((f, i) => ({
        t: frameTime(i),
        leg: f.tracks[track.axis]?.leg,
        angle: track.values[i],
      })),
    })
  }
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf)
      stop()
      root.classList.remove('mvActive')
    },
    { once: true },
  )
  for (const event of ['play', 'pause', 'timeupdate', 'seeked', 'ended'])
    video.addEventListener(event, draw, { signal })
  reset()
  const dialog = root.closest('dialog')
  if (dialog) dialog.scrollTop = 0
  else video.scrollIntoView({ block: 'nearest' })
}
