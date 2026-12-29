import { mediaHelp, audioFormat } from './media-access.mjs'
import { looksLikeSets, typedSets, restAfterReview, voicePlayback } from './voice-review.mjs'

// Short-window contrast is a capture-quality heuristic, never a transcription confidence score.
export function signalCheck(samples, rate) {
  if (!Number.isFinite(rate) || rate < 8000 || samples.length < 0.55 * rate) return 'short'
  const window = Math.round(0.02 * rate),
    levels = []
  let clipped = 0
  for (let start = 0; start + window <= samples.length; start += window) {
    let power = 0
    for (let i = start; i < start + window; i++) {
      const x = samples[i]
      if (!Number.isFinite(x)) return 'invalid'
      if (Math.abs(x) >= 0.995) clipped++
      power += x * x
    }
    levels.push(10 * Math.log10(1e-10 + power / window))
  }
  if (clipped / samples.length > 0.012) return 'clipped'
  // Ignore leading and trailing silence before comparing the upper and lower deciles.
  const threshold = Math.max(-62, Math.max(...levels) - 35)
  const left = levels.findIndex((x) => x > threshold)
  if (left < 0) return 'quiet'
  let right = levels.length - 1
  while (right > left && levels[right] <= threshold) right--
  const active = levels.slice(left, right + 1).sort((a, b) => a - b)
  if (active.length < 20 || active[Math.floor(0.9 * active.length)] < -42) return 'quiet'
  if (active[Math.floor(0.9 * active.length)] - active[Math.floor(0.1 * active.length)] < 12)
    return 'flat'
  return 'pass'
}

const problems = {
  short: 'That recording was too short.',
  quiet: 'Very little sound came through.',
  flat: 'Too much background sound.',
  clipped: 'The microphone overloaded.',
  invalid: 'This browser could not check the recording.',
}

export function comparisons(exercise, prior, ordinal, values, proposed = false) {
  const step = exercise.steps?.[ordinal]
  const last =
    exercise.logs[ordinal] ?? exercise.logs.at(-1) ?? prior?.logs?.[ordinal] ?? prior?.logs?.at(-1)
  const kg = step?.kg ?? last?.kg
  const reps = step?.reps ?? exercise.target
  const alert = []
  if (
    Number.isFinite(values.kg) &&
    ((proposed && values.kg > 0 && kg == null) ||
      (kg != null && Math.abs(values.kg - kg) > Math.max(2.49, kg * 0.2)))
  )
    alert.push('weight')
  if (Number.isFinite(values.reps) && Math.abs(values.reps - reps) > Math.max(2, reps * 0.4))
    alert.push('reps')
  return { kg, reps, last, alert }
}

export function voiceSheet({
  pop,
  attach,
  exercise,
  prior,
  editing,
  name,
  gear,
  weighted,
  api,
  ic,
  esc,
  lang,
  language,
  reserve,
  restFor,
  commit,
}) {
  const first = editing ?? exercise.logs.length
  const capacity = editing == null ? Math.min(6, exercise.sets - first) : 1
  const example = weighted ? 'I did eight reps at twenty kilos total.' : 'I did twelve reps.'
  const instructions = weighted
    ? gear === 'Dumbbells'
      ? 'Use the combined weight of both dumbbells.'
      : 'Give reps and total weight in kg.'
    : 'Give your completed reps. Use 0 kg for bodyweight.'
  pop(
    'Voice log',
    `<section id="voiceSheet">
 <div class="vsTitle"><div><small>${esc(language)} · ${editing == null ? 'Set' : 'Editing set'} ${first + 1} of ${exercise.sets}</small><h3>${esc(name)}</h3></div>${ic('mic')}</div>
 <div id="vsEntry">
 ${capacity > 1 ? '<div class="modes"><button id="vsSingle" aria-pressed="true">One set</button><button id="vsMulti" aria-pressed="false">Multiple sets</button></div>' : ''}
 <p id="vsPrompt"></p>
 <div class="vsRecording">
 <div id="vsLive" hidden><canvas aria-hidden="true" width="420" height="64"></canvas><strong id="vsSeconds"></strong></div>
 <button class="primary" id="vsRecord">${ic('mic')} Record set</button>
 <button class="link" id="vsCancel" hidden>Discard recording</button>
 <small id="vsPrivacy">Speak close to the mic. After 15 seconds or on stop, audio that passes a local check goes to Sarvam. Nearby voices may be included.</small>
 </div>
 </div>
 <section id="vsClip" hidden><div id="vsSnippets"></div><details><summary>Full recording</summary><audio controls preload="metadata" aria-label="Replay your recording"></audio></details></section>
 <p id="vsStatus" role="status"></p>
 <div id="vsTyping"><label>Or type what you did<textarea id="vsText" maxlength="280" lang="${esc(lang)}"></textarea></label>
 <small id="vsWhere"></small>
 <div class="vsButtons"><button class="ghost" id="vsManual">Enter numbers</button><button class="primary" id="vsReview" disabled>Review</button></div>
 </div>
 <div id="vsResults" hidden>
 <small id="vsChanged" hidden>Edited text</small><blockquote id="spokenReport"></blockquote><div id="vsRows"></div>
 <small class="vsLegend">RIR = reps left in reserve · optional</small><div id="vsCount" hidden><button class="link" id="vsRemove">Remove last</button><button class="link" id="vsAdd">Add set</button></div>
 <div id="vsWarning" hidden><label><input id="vsConfirm" type="checkbox"><span></span></label></div>
 <section id="vsRest" hidden><span>Rest <strong id="vsRemaining"></strong></span><select id="vsAnchor" aria-label="Start rest"><option value="recording">From recording end</option><option value="save">When I save</option></select></section>
 <div class="vsButtons"><button class="ghost" id="vsRevise">Edit text</button><button class="primary" id="vsSave"></button></div>
 </div></section>`,
  )
  const root = document.getElementById('voiceSheet'),
    get = (n) => root.querySelector('#vs' + n)
  const input = get('Text'),
    record = get('Record'),
    audio = get('Clip').querySelector('audio')
  const scope = new AbortController()
  const on = (el, event, fn) => el?.addEventListener(event, fn, { signal: scope.signal })
  const title = root.querySelector('.vsTitle small')
  const firstLabel = title.textContent
  const replay = voicePlayback(root, on, status)
  let stopped = null,
    ticker,
    restSeconds = 0
  function tickRest() {
    const now = Date.now()
    const anchor = get('Anchor').value === 'recording' ? stopped : null
    const left = Math.max(0, Math.ceil((restAfterReview(restSeconds, anchor, now) - now) / 1000))
    const label = left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'done'
    if (get('Remaining').textContent !== label) get('Remaining').textContent = label
    if (!left) clearInterval(ticker)
  }
  function syncRest(count) {
    clearInterval(ticker)
    restSeconds = stopped && editing == null && count ? restFor(count) : 0
    get('Rest').hidden = !restSeconds
    if (!restSeconds) return
    if (get('Anchor').value === 'recording') ticker = setInterval(tickRest, 250)
    tickRest()
  }
  on(get('Anchor'), 'change', () => syncRest(rows().length))
  let many = false,
    serial = 0,
    capture,
    url,
    proposals = [],
    manual = false,
    busy = false,
    heard = ''
  const alive = (k) => root.isConnected && !scope.signal.aborted && serial === k
  function status(text, warning = false) {
    get('Status').textContent = text
    get('Status').classList.toggle('warn', warning)
  }
  function release(c) {
    if (!c) return
    if (capture === c) capture = null
    clearTimeout(c.timeout)
    cancelAnimationFrame(c.frame)
    c.stream?.getTracks().forEach((t) => t.stop())
    if (c.ctx && c.ctx.state !== 'closed') void c.ctx.close().catch(() => {})
  }
  function clearClip() {
    replay.reset()
    stopped = null
    syncRest(0)
    get('Anchor').value = 'recording'
    root.classList.remove('vsHasClip')
    audio.pause()
    if (url) {
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(url)
      url = null
    }
    get('Clip').hidden = true
    heard = ''
  }
  function cancel() {
    ++serial
    const c = capture
    if (c?.r) {
      c.r.onstop = null
      c.r.ondataavailable = null
      c.r.onerror = null
      if (c.r.state === 'recording') c.r.stop()
    }
    release(c)
  }
  attach(() => {
    scope.abort()
    cancel()
    clearClip()
  })
  function lock(value) {
    for (const button of get('Results').querySelectorAll('input,button,select'))
      button.disabled = value
    busy = value
    if (!value) adjustControls()
    for (const k of ['Single', 'Multi', 'Manual', 'Text', 'Review', 'Record', 'Save', 'Revise'])
      if (get(k)) get(k).disabled = value
    if (!value) route()
  }
  function controls(live) {
    get('Live').hidden = get('Cancel').hidden = !live
    root.classList.toggle('vsHasClip', !!url && !live)
    get('Typing').hidden = live || !get('Results').hidden
    record.classList.toggle('active', live)
    record.innerHTML = live
      ? ic('pause') + ' Stop & review'
      : ic('mic') + (url ? ' Record again' : many ? ' Record sets' : ' Record set')
    if (live) record.disabled = false
  }
  function setMode(next) {
    if (busy) return
    many = next
    get('Single')?.setAttribute('aria-pressed', String(!many))
    get('Multi')?.setAttribute('aria-pressed', String(many))
    get('Prompt').textContent =
      (many ? 'Report ' + (capacity === 2 ? 'two' : '2–' + capacity) + ' sets in order. ' : '') +
      instructions
    input.placeholder = many
      ? weighted
        ? 'Two sets at twenty kilos total, ten reps then eight.'
        : 'I did ten reps, then eight.'
      : example
    controls(false)
    route()
  }
  on(get('Single'), 'click', () => setMode(false))
  on(get('Multi'), 'click', () => setMode(true))
  function route() {
    if (busy) return
    const offline = !navigator.onLine,
      typed = looksLikeSets(input.value.trim())
    const sample = (weighted ? '40 kg' : 'BW') + ' × ' + (many ? '10,8' : '8')
    record.disabled = offline
    get('Review').disabled = !input.value.trim() || (offline && !typed)
    get('Review').textContent = typed || offline ? 'Review locally' : 'Review'
    get('Where').textContent = typed
      ? 'On this device · @2 means two reps left in reserve.'
      : offline
        ? 'Offline · type ' + sample + ' or enter numbers below.'
        : 'Try ' + sample + ' locally. Other text and the exercise go to Sarvam on Review.'
    get('Where').classList.toggle('vsLocal', typed || offline)
    root.classList.toggle('vsOffline', offline)
  }
  on(input, 'input', route)
  on(window, 'online', route)
  on(window, 'offline', () => {
    if (capture && (!capture.r || capture.r.state === 'recording'))
      fail(serial, 'Offline. Recording discarded. Nothing sent.')
    route()
  })
  const rows = () => [...get('Rows').querySelectorAll('.vsRow')]
  function numbers(row) {
    const [kg, reps] = row.querySelectorAll('input')
    return { kg: kg.valueAsNumber, reps: reps.valueAsNumber }
  }
  function adjustControls() {
    for (const row of rows()) {
      const input = row.querySelector('input[aria-label$=" reps"]')
      for (const button of row.querySelectorAll('[data-adjust]')) {
        const count = input.valueAsNumber + Number(button.dataset.adjust)
        button.disabled = busy || !Number.isInteger(count) || count < 1 || count > 500
      }
    }
  }
  on(get('Rows'), 'click', (e) => {
    const button = e.target.closest('[data-adjust]')
    if (!button || busy || button.disabled) return
    const input = button.closest('.vsRow').querySelector('input[aria-label$=" reps"]')
    input.value = String(input.valueAsNumber + Number(button.dataset.adjust))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  function warnings() {
    adjustControls()
    let changed = 0
    rows().forEach((row, i) => {
      const { alert: diff, kg } = comparisons(exercise, prior, first + i, numbers(row), !manual)
      row.classList.toggle('vsOutlier', !!diff.length)
      row.querySelector('.vsDiff').textContent = diff.length
        ? (kg == null && diff.includes('weight') ? 'New load · ' : '') +
          'Check ' +
          diff.join(' and ')
        : ''
      if (diff.length) changed++
      const changedValue = row.querySelector('.vsOriginal')
      const actual = numbers(row)
      const proposed = proposals[i]
      changedValue.hidden =
        manual ||
        !Number.isFinite(actual.kg) ||
        !Number.isFinite(actual.reps) ||
        (proposed.kg === actual.kg && proposed.reps === actual.reps)
      if (!changedValue.hidden)
        changedValue.textContent =
          'Before edit · ' + (proposed.kg ? proposed.kg + ' kg × ' : '') + proposed.reps + ' reps'
    })
    get('Warning').hidden = !changed
    get('Confirm').checked = false
    get('Warning').querySelector('span').textContent =
      'I checked the highlighted numbers against my workout.'
  }
  function show(items, isManual = false, local = false) {
    manual = isManual
    proposals = items
    title.textContent =
      items.length > 1
        ? language +
          ' · Sets ' +
          (first + 1) +
          '–' +
          (first + items.length) +
          ' of ' +
          exercise.sets
        : firstLabel
    get('Entry').hidden = get('Typing').hidden = true
    get('Results').hidden = false
    const report = root.querySelector('blockquote')
    const revised = !!heard && input.value.trim() !== heard
    get('Changed').hidden = !revised || !input.value.trim()
    report.hidden = !input.value.trim() || (replay.covers(heard) && !revised)
    root.classList.add('vsReviewing')
    get('Clip').querySelector('details').open = !!url && !replay.hasWords()
    report.textContent = input.value.trim()
    report.lang = lang
    get('Count').hidden = !isManual || !many || local
    get('Remove').hidden = items.length <= 1
    get('Add').hidden = items.length >= capacity
    get('Rows').innerHTML = items
      .map((item, i) => {
        const number = first + i + 1
        const { last, reps } = comparisons(exercise, prior, first + i, item)
        const planKg = exercise.steps?.[first + i]?.kg
        const ref = 'Plan · ' + (planKg != null ? planKg + ' kg × ' : '') + reps + ' reps'
        const history = last
          ? ' · ' +
            (editing != null ? 'Saved' : exercise.logs.length ? 'Today' : 'Previous') +
            ' ' +
            (last.kg ? last.kg + ' kg × ' : '') +
            last.reps +
            ' reps'
          : ''
        const effort = item.effort ?? (i === 0 ? reserve : '') ?? ''
        const choices = ['', '0', '1', '2', '3', '4', '5']
          .map(
            (v) =>
              `<option value="${v}" ${v === effort ? 'selected' : ''}>${v === '' ? '—' : v === '5' ? '5+' : v}</option>`,
          )
          .join('')
        return `<section class="vsRow"><div class="between"><b>Set ${number}</b><small class="vsDiff"></small></div>
     <div class="vsValues"><label>Total kg<input required type="number" aria-label="Set ${number} total kg" inputmode="decimal" step=".01" min="${weighted ? 0.01 : 0}" max="1500" value="${esc(item.kg)}"></label>
     <div class="vsAdjust"><span>Reps</span><div><button type="button" data-adjust="-1" aria-label="Subtract a rep from set ${number}">−</button><input required type="number" aria-label="Set ${number} reps" inputmode="numeric" min="1" step="1" max="500" value="${esc(item.reps)}"><button type="button" data-adjust="1" aria-label="Add a rep to set ${number}">+</button></div></div>
     <label>RIR<select aria-label="Set ${number} reps in reserve">${choices}</select></label></div>
     <small>${esc(ref + history)}</small><small hidden class="vsOriginal"></small></section>`
      })
      .join('')
    syncRest(items.length)
    warnings()
    status(
      local
        ? 'Read on this device. Check each set.'
        : isManual
          ? 'Enter the numbers you completed.'
          : 'Check every number before saving.',
    )
    get('Revise').textContent = isManual && !local ? 'Back' : 'Edit text'
    get('Save').textContent =
      editing != null
        ? 'Update set'
        : items.length === 1
          ? 'Log set'
          : 'Log ' + items.length + ' sets'
    root.closest('dialog').scrollTop = 0
  }
  on(get('Rows'), 'input', () => {
    warnings()
    status('Check your changes before saving.')
  })
  on(get('Revise'), 'click', () => {
    syncRest(0)
    root.classList.remove('vsReviewing')
    title.textContent = firstLabel
    get('Results').hidden = true
    get('Entry').hidden = get('Typing').hidden = false
    status('')
    if (!manual || input.value) input.focus()
    else record.focus()
  })
  const blank = () => ({ kg: weighted ? '' : 0, reps: '' })
  const values = () =>
    rows().map((row) => {
      const [kg, reps] = row.querySelectorAll('input')
      return { kg: kg.value, reps: reps.value, effort: row.querySelector('select').value }
    })
  on(get('Manual'), 'click', () => show(many ? [blank(), blank()] : [blank()], true))
  on(get('Remove'), 'click', () => {
    const current = values()
    if (manual && current.length > 1) show(current.slice(0, -1), true)
  })
  on(get('Add'), 'click', () => {
    const current = values()
    if (manual && current.length < capacity) {
      show([...current, blank()], true)
      rows().at(-1).querySelector('input').focus()
    }
  })
  on(get('Save'), 'click', async () => {
    if (busy || !alive(serial)) return
    const all = rows()
    for (const row of all)
      for (const field of row.querySelectorAll('input')) if (!field.reportValidity()) return
    if (!get('Warning').hidden && !get('Confirm').checked) {
      get('Confirm').focus()
      status('Confirm the highlighted numbers or correct them.', true)
      return
    }
    const data = all.map((row, i) => {
      const { kg, reps } = numbers(row)
      const effort = row.querySelector('select').value
      return {
        rir: effort === '' ? null : Number(effort),
        kg,
        reps,
        source:
          manual ||
          kg !== proposals[i].kg ||
          reps !== proposals[i].reps ||
          (!!heard && input.value.trim() !== heard)
            ? 'manual'
            : 'voice',
      }
    })
    lock(true)
    replay.stop()
    audio.pause()
    try {
      await commit(data, restSeconds && get('Anchor').value === 'recording' ? stopped : null)
    } catch (e) {
      if (root.isConnected) {
        lock(false)
        status(e.message, true)
      }
    }
  })
  async function interpret(k) {
    const text = input.value.trim()
    if (!alive(k) || !text) return
    lock(true)
    status('Checking numbers…')
    try {
      const payload = { text, exercise: exercise.id }
      const result = many
        ? (await api('training/series', { ...payload, remaining: exercise.sets - first })).sets
        : [await api('training/set', payload)]
      if (!alive(k) || text !== input.value.trim()) return
      if (!result.length || result.length > capacity) throw Error('Check the remaining sets.')
      show(result)
    } catch (e) {
      if (alive(k)) status(e.message, true)
    } finally {
      if (alive(k)) lock(false)
    }
  }
  on(get('Review'), 'click', () => {
    if (busy) return
    try {
      const local = typedSets(input.value, weighted, capacity)
      if (local) {
        if (local.length > 1 && !many)
          throw Error('Choose Multiple sets to review all of these together.')
        show(local, true, true)
      } else if (navigator.onLine) void interpret(++serial)
    } catch (e) {
      status(e.message, true)
    }
  })
  function meter(c) {
    const el = get('Live').querySelector('canvas'),
      pen = el.getContext('2d')
    const bins = new Uint8Array(c.analyser.fftSize),
      h = el.height
    const peaks = []
    let drawn = -Infinity
    const frame = (now) => {
      if (capture !== c) return
      if (now - drawn >= 55) {
        c.analyser.getByteTimeDomainData(bins)
        let level = 0
        for (const sample of bins) level += ((sample - 128) / 128) ** 2
        peaks.push(Math.min(0.97, Math.pow(level / bins.length, 0.26) * 1.8))
        if (peaks.length > 60) peaks.shift()
        pen.clearRect(0, 0, el.width, h)
        pen.fillStyle = '#c3ff4b'
        for (let i = 0; i < 60; i++) {
          const a = Math.max(3, (peaks[i - 60 + peaks.length] || 0) * h)
          pen.fillRect(i * 7, (h - a) / 2, 4, a)
        }
        get('Seconds').textContent = Math.max(0, 15 - Math.floor((now - c.start) / 1000)) + 's'
        drawn = now
      }
      c.frame = requestAnimationFrame(frame)
    }
    c.frame = requestAnimationFrame(frame)
  }
  function fail(k, message) {
    if (!alive(k)) return
    cancel()
    controls(false)
    lock(false)
    status(message, true)
  }
  async function finish(c, k) {
    if (!alive(k)) return
    c.stopped ??= Date.now()
    clearTimeout(c.timeout)
    cancelAnimationFrame(c.frame)
    c.stream.getTracks().forEach((t) => t.stop())
    controls(false)
    lock(true)
    status('Checking sound on this device…')
    let decoded = null
    const blob = new Blob(c.parts, { type: c.type })
    try {
      if (blob.size < 100 || blob.size > 3900000) throw Error()
      url = URL.createObjectURL(blob)
      audio.src = url
      get('Clip').hidden = false
      get('Clip').querySelector('details').open = true
      try {
        decoded = await c.ctx.decodeAudioData(await blob.arrayBuffer())
      } catch {
        // Some mobile browsers record MP4/WebM containers their own AudioContext cannot decode.
        // Fall through cleanly to Sarvam transcription rather than trapping the lifter.
        decoded = null
      }
      if (!alive(k)) return
      if (decoded) {
        const quality = signalCheck(decoded.getChannelData(0), decoded.sampleRate)
        release(c)
        if (quality !== 'pass')
          return fail(k, problems[quality] + ' Nothing sent. Try closer to the mic or enter numbers.')
      } else {
        release(c)
      }
    } catch {
      return fail(k, problems.invalid + ' Nothing was sent. Enter numbers or type your set.')
    }
    try {
      if (!navigator.onLine)
        return fail(k, 'Offline. Nothing sent. Check your clip or enter numbers.')
      status(decoded ? 'Transcribing…' : 'Local sound check unavailable. Transcribing…')
      const result = await api('hear?lang=' + lang + '&words=true', blob)
      if (!alive(k)) return
      heard = result.text.trim()
      if (!heard || heard.length > 280) throw Error('Try a shorter recording.')
      if (decoded) replay.draw(result.words, decoded, lang)
      if (replay.hasWords()) get('Clip').querySelector('details').open = false
      stopped = c.stopped ?? Date.now()
      input.value = heard
      await interpret(k)
    } catch (e) {
      if (alive(k)) status(e.message, true)
    } finally {
      if (alive(k)) {
        lock(false)
        controls(false)
      }
    }
  }
  async function start() {
    if (busy || !alive(serial) || !navigator.onLine) return
    const k = ++serial
    lock(true)
    audio.pause()
    replay.stop()
    status('Waiting for microphone…')
    const c = { parts: [] }
    capture = c
    try {
      c.type = audioFormat()
      if (!c.type) throw Error()
      c.ctx = new AudioContext()
      await c.ctx.resume()
      if (!alive(k)) return
      // Automatic gain and noise suppression can mask a constant noise floor.
      // Request unprocessed mono audio for the local contrast check.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          autoGainControl: false,
          echoCancellation: false,
          noiseSuppression: false,
        },
      })
      if (!alive(k)) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      c.stream = stream
      c.r = new MediaRecorder(stream, { mimeType: c.type })
      c.analyser = c.ctx.createAnalyser()
      c.ctx.createMediaStreamSource(stream).connect(c.analyser)
      c.r.ondataavailable = (e) => c.parts.push(e.data)
      c.r.onstop = () => void finish(c, k)
      c.r.onerror = () => fail(k, 'Recording stopped. Enter numbers instead.')
      c.r.start()
      c.start = performance.now()
      clearClip()
      input.value = ''
      status('')
      controls(true)
      meter(c)
      c.timeout = setTimeout(() => {
        if (c.r.state === 'recording') {
          c.timedOut = true
          fail(k, 'Stopped at 15s (mic off). Nothing was sent. Tap Record for a shorter clip.')
        }
      }, 15000)
    } catch (error) {
      fail(k, mediaHelp(error) + ' Type your set or enter numbers.')
    }
  }
  on(record, 'click', () => {
    if (capture?.r?.state === 'recording') {
      record.disabled = true
      capture.stopped = Date.now()
      capture.r.stop()
    } else if (!busy) void start()
  })
  on(get('Cancel'), 'click', () => fail(serial, 'Discarded. Nothing was sent.'))
  on(document, 'visibilitychange', () => {
    if (!document.hidden) return
    replay.stop()
    audio.pause()
    if (capture && (!capture.r || capture.r.state === 'recording'))
      fail(serial, 'Recording cancelled. Nothing sent.')
  })
  setMode(false)
}
