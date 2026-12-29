import { personal, personalMedia } from './personal.mjs'
import { following, open } from './lifting.mjs'
import { activeRows } from './time-plan.mjs'
import { Pace, reviewedSet, speaker } from './pace.mjs'
import { modelHTML, mountModel, oneSide, still } from './kinetics/player.mjs'

const fmt = (t) => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
const intervals = [1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 12]
const choices = (list, pick, suffix = '') =>
  list
    .map((x) => `<option value="${x}" ${pick === x ? 'selected' : ''}>${x}${suffix}</option>`)
    .join('')
export function sequence(work, index, coach = {}, first = {}) {
  const rows = activeRows(work).map((row) => ({ ...row, logs: row.logs.slice() })),
    queue = []
  while (index >= 0 && rows[index] && open(rows[index])) {
    const row = rows[index],
      offset = row.logs.length,
      step = row.steps?.[offset]
    const seconds = coach[row.id]?.seconds
    const goal = (!queue.length && first.reps) || step?.reps || row.target
    const kg = !queue.length && first.kg != null ? first.kg : (step?.kg ?? '')
    const item = {
      slot: index,
      id: row.id,
      offset,
      sets: row.sets,
      seconds: intervals.includes(seconds) ? seconds : 3,
      goal,
      kg: String(kg),
      both: oneSide(row.id),
    }
    row.logs.push({})
    const after = following(rows, index)
    item.rest =
      after.transition || (after.index < 0 && work.plan !== 'freestyle')
        ? 0
        : (row.rest ?? work.rest)
    queue.push(item)
    index = after.index
  }
  return queue
}

// Segments have fixed targets. Neither a beat nor the end of a segment constitutes a recorded rep.
export function segments(queue, lead) {
  const list = []
  queue.forEach(({ goal, seconds, both, rest }, i) => {
    const add = (kind, ms, side = 0) => list.push({ i, kind, ms, side })
    add('ready', lead * 1000)
    const duration = new Pace(goal, seconds, 0).total
    add('work', duration)
    if (both) {
      add('switch', lead * 1000, 1)
      add('work', duration, 1)
    }
    if (rest && i < queue.length - 1) add('rest', rest * 1000)
  })
  return list
}
export function through(list, n) {
  const part = list[n]
  if (!part) return list.at(-1).i + 1
  return part.i + Number(part.kind === 'rest')
}
export function confirmed(queue, entries, weighted) {
  const skipped = new Set(),
    result = []
  entries.forEach(({ kg, reps, rir }, i) => {
    const item = queue[i]
    if (reps === '') {
      skipped.add(item.slot)
      return
    }
    if (skipped.has(item.slot)) throw Error('Fill earlier sets of the same exercise first.')
    result.push({
      ...item,
      set: reviewedSet(kg || (!weighted(item.id) ? '0' : ''), reps, rir, weighted(item.id)),
    })
  })
  if (!result.length) throw Error('Enter at least one completed set.')
  return result
}
export function readDraft(raw, queue, version, now) {
  if (
    !raw ||
    raw.version !== version ||
    !Number.isFinite(raw.at) ||
    now < raw.at ||
    now - raw.at > 43200000 ||
    raw.ids !== queue.map((x) => [x.id, x.slot, x.offset].join(':')).join(',') ||
    !['voice', 'tones', 'off'].includes(raw.sound) ||
    ![3, 5, 8, 10, 15, 20, 30].includes(raw.lead) ||
    !Number.isInteger(raw.count) ||
    raw.count < 1 ||
    raw.count > queue.length ||
    typeof raw.review !== 'boolean' ||
    !Array.isArray(raw.options) ||
    raw.options.length !== raw.count
  )
    return
  const numeric = (v) =>
    typeof v === 'string' && v.length <= 24 && (v === '' || Number.isFinite(Number(v)))
  if (
    !raw.options.every(
      (x) =>
        x &&
        intervals.includes(x.seconds) &&
        Number.isInteger(x.goal) &&
        x.goal >= 1 &&
        x.goal <= 500 &&
        numeric(x.kg),
    )
  )
    return
  const items = raw.options.map(({ seconds, goal, kg }, i) => ({ ...queue[i], seconds, goal, kg }))
  const parts = segments(items, raw.lead)
  const part = parts[raw.n]
  if (
    !Number.isInteger(raw.n) ||
    (!part && !(raw.review && raw.n === parts.length)) ||
    !Number.isFinite(raw.elapsed) ||
    raw.elapsed < 0 ||
    (part ? raw.elapsed >= part.ms : raw.elapsed !== 0)
  )
    return
  const expected =
    through(parts, raw.n) +
    Number(
      part?.kind === 'work' || part?.kind === 'switch' || (!raw.review && part?.kind === 'ready'),
    )
  if (
    (raw.review || raw.entries) &&
    (!expected ||
      !Array.isArray(raw.entries) ||
      raw.entries.length > expected ||
      (raw.review && raw.entries.length !== expected) ||
      !raw.entries.every(
        (x) =>
          x &&
          numeric(x.kg) &&
          numeric(x.reps) &&
          typeof x.rir === 'string' &&
          /^[0-5]?$/.test(x.rir),
      ))
  )
    return
  return { items, parts }
}

export function follow({
  work,
  slot,
  profile,
  coach,
  sound,
  lang,
  names,
  first,
  ex,
  esc,
  weighted,
  pop,
  attach,
  commit,
  close,
  refresh,
  checkpoint,
}) {
  const queue = sequence(work, slot, coach, first)
  if (!queue.length) return
  const key = 'gf.follow.' + profile + '.' + work.id,
    ids = queue.map((x) => [x.id, x.slot, x.offset].join(':')).join(',')
  const ctrl = new AbortController(),
    signal = ctrl.signal
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let lead = 5,
    items = queue,
    parts,
    n = 0,
    elapsed = 0,
    playing = false,
    raf,
    prev,
    lock,
    model,
    video,
    mediaKey,
    spoken,
    entries = null,
    saving = false,
    discard = false
  let language = lang,
    output,
    warning = '',
    motion = !reduced,
    speakCues = true
  let coachAudio = null,
    coachUrl = null,
    lastAnnounced = ''
  function stopCoachCue() {
    if (coachAudio) {
      coachAudio.pause()
      coachAudio = null
    }
    if (coachUrl) {
      URL.revokeObjectURL(coachUrl)
      coachUrl = null
    }
  }
  async function announceMoveCue(moveId, code) {
    const keyTag = moveId + ':' + code + ':' + n
    if (keyTag === lastAnnounced || !playing || signal.aborted) return
    lastAnnounced = keyTag
    stopCoachCue()
    try {
      let blob = null
      if ('caches' in window) {
        const cache = await caches.open('gf-cues-v1')
        const keys = await cache.keys()
        const hit = keys.find((req) =>
          new URL(req.url).pathname === `/saved-cue/${code}/${moveId}`,
        )
        if (hit) {
          const cached = await cache.match(hit)
          if (cached) blob = await cached.blob()
        }
      }
      if (!blob && navigator.onLine) {
        const resp = await fetch('/api/training/audio', {
          method: 'POST',
          headers: { 'X-Gullyfit': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ move: moveId, lang: code }),
          signal,
        })
        if (resp.ok) blob = await resp.blob()
      }
      if (!blob || !playing || signal.aborted) return
      coachUrl = URL.createObjectURL(blob)
      coachAudio = new Audio(coachUrl)
      coachAudio.volume = 0.9
      await coachAudio.play().catch(() => {})
    } catch {}
  }
  const name = (item) => esc(ex[item.id][0])
  const target = (item) =>
    (+item.kg ? esc(item.kg) + ' kg × ' : '') +
    item.goal +
    (item.goal === 1 ? ' rep' : ' reps') +
    (item.both ? ' per side' : '')
  const thumb = (item) => (ex[item.id][4] ? '/demos/' + item.id + '.jpg' : still(item.id))
  const status = (t) => {
    warning = t
    const el = document.getElementById('flAlert')
    if (el) el.textContent = t
  }
  const languageOptions = () =>
    Object.entries(names)
      .map(
        ([k, v]) => `<option value="${k}" ${k === language ? 'selected' : ''}>${esc(v)}</option>`,
      )
      .join('')
  const audio = () => speaker(language, status)
  if (!['voice', 'tones', 'off'].includes(sound)) sound = 'voice'
  pop('Follow workout', '<div id="follow"></div>')
  const root = document.getElementById('follow'),
    dlg = root.closest('dialog'),
    get = (id) => root.querySelector('#' + id)
  function screen(phase, html) {
    root.dataset.phase = phase
    root.innerHTML = html + '<small id="flAlert" role="status"></small>'
    status(warning)
    dlg.scrollTop = 0
  }
  function persist() {
    if (!parts || discard) return
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          version: work.version,
          at: Date.now(),
          ids,
          n,
          elapsed,
          review: !!entries,
          entries: entries ?? previousEntries,
          lead,
          language,
          sound,
          count: items.length,
          options: items.map(({ kg, goal, seconds }) => ({ kg, goal, seconds })),
        }),
      )
      checkpoint?.()
    } catch {
      status('Keep this window open. Draft recovery is unavailable.')
    }
  }
  function clear() {
    discard = true
    try {
      sessionStorage.removeItem(key)
      checkpoint?.()
    } catch {}
  }
  let generation = 0
  function stop() {
    generation++
    playing = false
    cancelAnimationFrame(raf)
    output?.stop()
    stopCoachCue()
    video?.pause()
    lock?.release().catch(() => {})
    lock = null
  }
  function cleanup() {
    video?.pause()
    if (video) video.onended = null
    video = null
    model?.dispose()
    model = null
    mediaKey = null
  }
  function hide() {
    if (playing) {
      stop()
      draw()
      persist()
    }
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) hide()
    },
    { signal },
  )
  dlg.addEventListener(
    'cancel',
    (e) => {
      if (saving) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { capture: true, signal },
  )
  attach(() => {
    stop()
    cleanup()
    output?.close()
    ctrl.abort()
    persist()
    refresh()
  })
  const askReset = () => {
    clear()
    close()
  }
  function setup() {
    const moves = [...new Map(queue.map((x) => [x.id, x])).values()]
    screen(
      'setup',
      `<div class="flIntro"><h3>${esc(work.title)}</h3><span id="flEstimate"></span></div>
 <div class="flSettings"><label>Follow<select id="flRange">${queue.map((_, i) => `<option value="${i + 1}" ${i === queue.length - 1 ? 'selected' : ''}>${i === queue.length - 1 ? 'All ' : ''}${i + 1} set${i ? 's' : ''}</option>`).join('')}</select></label>
 <label>Get ready<select id="flLead">${choices([3, 5, 8, 10, 15, 20, 30], lead, ' sec')}</select></label>
 <label>Countdown<select id="flSound"><option value="voice">Voice + cues</option><option value="tones">Tones</option><option value="off">Silent</option></select></label>
 <label>Voice<select id="flLanguage">${languageOptions()}</select></label></div>
 <label class="cpTick"><input type="checkbox" id="flSpeakCues" checked>Speak form cues between exercises (LADDER-style)</label>
 <div class="flMoves">${moves.map((item, j) => `<div class="flMove"><img alt="" src="${thumb(item)}"><div><b>${name(item)}</b><small></small></div><label>Per rep<select data-move="${j}" aria-label="Seconds per rep for ${name(item)}">${choices(intervals, item.seconds, 's')}</select></label></div>`).join('')}</div>
 <p>Each set starts with a countdown after your planned rest. Check your actual reps and weights together at the end.</p>
 <div class="flActions"><button id="flSample" class="ghost">Hear count</button><button id="flStart" class="primary">Start workout</button></div>`,
    )
    get('flSound').value = sound
    function edit() {
      lead = +get('flLead').value
      sound = get('flSound').value
      language = get('flLanguage').value
      speakCues = get('flSpeakCues')?.checked ?? true
      output?.close()
      output = null
      status('')
      get('flLanguage').disabled = sound !== 'voice'
      if (get('flSpeakCues')) get('flSpeakCues').disabled = sound !== 'voice'
      get('flSample').disabled = sound === 'off'
      items = queue.slice(0, +get('flRange').value)
      root.querySelectorAll('.flMove').forEach((node, j) => {
        const selected = items.filter((i) => i.id === moves[j].id)
        node.hidden = !selected.length
        selected.forEach((i) => (i.seconds = +node.querySelector('select').value))
        node.querySelector('small').textContent =
          selected.map((i) => (+i.kg ? i.kg + ' kg × ' : '') + i.goal).join(' · ') +
          (selected.length === 1 && selected[0].goal === 1 ? ' rep' : ' reps') +
          (moves[j].both ? ' per side' : '')
      })
      const duration = segments(items, lead).reduce((sum, p) => sum + p.ms, 0)
      get('flEstimate').textContent = fmt(Math.ceil(duration / 1000)) + ' planned'
      get('flStart').textContent = 'Start ' + items.length + (items.length === 1 ? ' set' : ' sets')
    }
    root.onchange = edit
    edit()
    get('flSample').onclick = async () => {
      const sample = (output ??= audio())
      await sample.prime(sound)
      if (output === sample) sample.play(sound, 3)
    }
    get('flStart').onclick = () => {
      root.onchange = null
      output?.close()
      output = audio()
      parts = segments(items, lead)
      player()
      start()
    }
  }

  function player() {
    screen(
      'player',
      `<div class="flIntro"><h3 id="flTitle"></h3><span id="flIndex"></span></div>
 <div class="flGrid"><div class="flDemo"><div id="flMedia"></div><div class="flCredit"><small id="flCaption"></small><button id="flMotion" class="link"></button></div></div>
 <div class="flClock"><b id="flPhase" role="status"></b><div id="flDigits"></div><div id="flTarget"></div><progress id="flProgress" max="1" value="0" aria-label="Current interval"></progress><p id="flCue"></p></div></div>
 <div class="flNext" id="flNext"></div>
 <div class="flActions"><button class="primary" id="flToggle">Resume</button><button class="ghost" id="flSkip">Skip rest</button><button class="ghost" id="flBack">Restart set</button><button class="ghost" id="flReview">Review</button></div>`,
    )
    get('flMotion').onclick = () => {
      motion = !motion
      cleanup()
      draw()
    }
    get('flToggle').onclick = () => (playing ? hide() : start())
    get('flSkip').onclick = () => {
      if (parts[n]?.kind === 'rest') {
        stopCoachCue()
        elapsed = 0
        n++
        draw()
        persist()
      }
    }
    get('flBack').onclick = () => {
      stop()
      const index = parts[n].i
      n = parts.findIndex((p) => p.i === index)
      elapsed = 0
      spoken = null
      draw()
      persist()
    }
    get('flReview').onclick = (e) => {
      if (parts[n].i || parts[n].kind !== 'ready') return review()
      if (e.currentTarget.dataset.reset) return askReset()
      hide()
      e.currentTarget.dataset.reset = '1'
      e.currentTarget.textContent = 'Confirm reset'
    }
    draw()
  }
  function showMedia(item) {
    if (mediaKey === item.id) return
    cleanup()
    mediaKey = item.id
    const box = get('flMedia'),
      film = ex[item.id][4]
    get('flMotion').hidden = !!personal(item.id)
    if (personal(item.id)) {
      box.innerHTML = personalMedia(personal(item.id))
      get('flCaption').textContent = 'Personal exercise'
      return
    }
    get('flMotion').textContent = motion ? 'Still image' : 'Show motion'
    get('flCaption').textContent = motion
      ? film
        ? 'Demo at its own pace'
        : 'Movement guide · 3D'
      : 'Movement guide'
    if (!motion) {
      box.innerHTML = `<img alt="${name(item)}" src="${thumb(item)}">`
      return
    }
    if (film) {
      box.innerHTML = `<video muted playsinline loop poster="${thumb(item)}" src="/demos/${item.id}.mp4" aria-label="${name(item)}"></video>`
      video = box.querySelector('video')
      video.muted = true
      // Skip camera setup at the start of these demonstrations, including on each loop.
      const from = { bench: 1.65, incline: 4.2, walk: 6.6 }[item.id]
      if (from) {
        const clip = video
        clip.loop = false
        clip.currentTime = from
        clip.onended = () => {
          if (clip === video) {
            clip.currentTime = from
            if (playing) playVideo()
          }
        }
      }
      if (playing) playVideo()
    } else {
      box.innerHTML = modelHTML(item.id)
      model = mountModel(box.firstElementChild, item.id, {
        onLoss: () => {
          if (mediaKey === item.id && get('flCaption'))
            get('flCaption').textContent = 'Movement guide · Still image'
        },
      })
    }
  }
  function playVideo() {
    const current = video
    current?.play().catch(() => {
      if (current === video && playing)
        get('flCaption').textContent = 'Use the still image for this set'
    })
  }
  function draw() {
    const part = parts[n],
      { i, side, kind } = part
    const work = kind === 'work',
      rest = kind === 'rest',
      row = rest ? i + 1 : i,
      item = items[row]
    const beat = item.seconds * 1000,
      rep = Math.floor(elapsed / beat) + 1,
      left = Math.ceil((part.ms - elapsed) / 1000)
    const counter = work ? rep : left,
      step = n + ':' + counter
    const phase = work ? 'Rep' : rest ? 'Rest' : kind === 'switch' ? 'Switch sides' : 'Get ready'
    root.dataset.kind = kind
    root.dataset.running = String(playing)
    showMedia(item)
    get('flTitle').textContent = ex[item.id][0]
    get('flIndex').textContent = 'Set ' + (row + 1) + ' / ' + items.length
    get('flPhase').textContent =
      (playing ? '' : 'Paused · ') +
      phase +
      (item.both && !rest ? (side ? ' · Other side' : ' · First side') : '')
    get('flDigits').textContent = work ? String(rep) : rest ? fmt(left) : String(left)
    get('flTarget').innerHTML = target(item) + ' · ' + item.seconds + 's each'
    get('flCue').textContent = ex[item.id][3]
    const after = items[i + 1]
    get('flNext').innerHTML = rest
      ? 'Up next · ' + name(item) + ' · ' + target(item)
      : item.both && !side
        ? 'Next · Change sides · Same movement'
        : after
          ? `${item.rest ? item.rest + 's rest · ' : ''}Next · ${name(after)} · ${target(after)}`
          : 'Next · Review your sets'
    get('flToggle').textContent = playing ? 'Pause' : 'Resume'
    get('flSkip').hidden = !rest
    get('flBack').hidden = rest
    get('flReview').textContent = !i && kind === 'ready' ? 'Reset' : 'Review'
    if ((playing || kind !== 'ready') && get('flReview').dataset.reset)
      delete get('flReview').dataset.reset
    if (playing && step !== spoken) {
      spoken = step
      if (
        sound === 'voice' &&
        speakCues &&
        !personal(item.id) &&
        ((kind === 'rest' && left === Math.ceil(part.ms / 1000) && left >= 6) ||
          (kind === 'ready' && left === Math.ceil(part.ms / 1000) && left >= 5))
      ) {
        void announceMoveCue(item.id, language)
      }
      if (work || !rest || left === Math.ceil(part.ms / 1000)) {
        if (!rest && left <= 3) stopCoachCue()
        output.play(
          sound,
          work
            ? item.goal - rep < 5
              ? item.goal - rep + 1
              : null
            : !rest && left <= 3
              ? left
              : null,
          rest,
        )
      }
      persist()
    }
    paint()
  }
  function paint() {
    const part = parts[n],
      work = part.kind === 'work'
    get('flProgress').value = elapsed / part.ms
    model?.sync(
      work ? (elapsed % (items[part.i].seconds * 1000)) / (items[part.i].seconds * 1000) : 0,
    )
  }
  function frame(now) {
    if (!playing) return
    if (document.hidden || now - prev > 1800) {
      hide()
      return
    }
    elapsed += Math.max(0, now - prev)
    prev = now
    if (elapsed >= parts[n].ms) {
      n++
      elapsed = 0
      if (n === parts.length) {
        review(true)
        return
      }
    }
    const part = parts[n]
    const counter =
      part.kind === 'work'
        ? Math.floor(elapsed / (items[part.i].seconds * 1000)) + 1
        : Math.ceil((part.ms - elapsed) / 1000)
    if (spoken !== n + ':' + counter) draw()
    else paint()
    raf = requestAnimationFrame(frame)
  }
  async function start() {
    if (playing || document.hidden) return
    playing = true
    output ??= audio()
    const token = ++generation
    get('flToggle').textContent = 'Pause'
    // Give the local voice pack a chance to decode before announcing the first beat.
    await Promise.race([output.prime(sound), new Promise((resolve) => setTimeout(resolve, 750))])
    if (!playing || token !== generation || signal.aborted) return
    if (document.hidden) {
      hide()
      return
    }
    navigator.wakeLock
      ?.request('screen')
      .then((value) => {
        if (!playing || lock) value.release().catch(() => {})
        else lock = value
      })
      .catch(() => {})
    prev = performance.now()
    playVideo()
    draw()
    raf = requestAnimationFrame(frame)
  }
  function review(end = false) {
    stop()
    cleanup()
    if (end) output.play(sound, null, true)
    const timed = through(parts, n)
    const count = timed + Number(['work', 'switch'].includes(parts[n]?.kind))
    entries ??= items
      .slice(0, count)
      .map(({ kg }, i) => previousEntries?.[i] ?? { kg, reps: '', rir: '' })
    screen(
      'review',
      `<div class="flIntro"><h3>What did you finish?</h3></div>
 <p>Enter actual reps. Leave missed sets blank. Use total weight for a pair. Reps in reserve (RIR) are optional.</p>
 ${timed ? `<button id="flFill" class="link">Use targets for ${timed} timed set${timed === 1 ? '' : 's'}</button>` : ''}
 <div class="flRows">${entries
   .map((values, j) => {
     const item = items[j]
     return `<div class="flRow"><div><b>${name(item)}</b><small>Set ${item.offset + 1} · ${target(item)}${j >= timed ? ' · Stopped early' : ''}</small></div>
 <label>Total kg<input data-field="kg" type="number" inputmode="decimal" min="0" step=".01" max="1500" value="${esc(values.kg)}" placeholder="${weighted(item.id) ? 'kg' : '0'}"></label>
 <label>${item.both ? 'Per side' : 'Reps'}<input data-field="reps" type="number" inputmode="numeric" min="1" max="500" step="1" placeholder="—" value="${esc(values.reps)}"></label>
 <label>RIR<select data-field="rir"><option value="">—</option>${choices([0, 1, 2, 3, 4, 5], values.rir === '' ? null : +values.rir)}</select></label></div>`
   })
   .join('')}</div>
 <div class="flActions"><button id="flDiscard" class="link">Discard</button>${parts[n] ? '<button id="flContinue" class="ghost">Back to timer</button>' : ''}<button id="flSave" class="primary">Log sets</button></div>`,
    )
    const rows = [...root.querySelectorAll('.flRow')]
    function edit() {
      rows.forEach((row, i) =>
        row
          .querySelectorAll('[data-field]')
          .forEach((el) => (entries[i][el.dataset.field] = el.value)),
      )
      const total = entries.filter((e) => e.reps !== '').length
      get('flSave').textContent = total
        ? 'Log ' + total + (total === 1 ? ' set' : ' sets')
        : 'Log sets'
      get('flSave').disabled = !total
      get('flDiscard').textContent = 'Discard'
      persist()
    }
    rows.forEach((row) => (row.oninput = edit))
    if (timed)
      get('flFill').onclick = () => {
        rows.slice(0, timed).forEach((row, j) => {
          const field = row.querySelector('[data-field=reps]')
          if (!field.value) field.value = items[j].goal
        })
        edit()
      }
    if (parts[n])
      get('flContinue').onclick = () => {
        entries.forEach((x, j) => {
          items[j].kg = x.kg
        })
        previousEntries = entries
        entries = null
        player()
        persist()
      }
    get('flDiscard').onclick = (e) => {
      if (e.target.textContent === 'Discard') e.target.textContent = 'Confirm discard'
      else askReset()
    }
    get('flSave').onclick = async () => {
      if (saving) return
      const buttons = dlg.querySelectorAll('button,select,input')
      try {
        const invalid = rows
          .flatMap((row) => [...row.querySelectorAll('input')])
          .find((x) => x.validity.badInput)
        if (invalid) {
          invalid.focus()
          throw Error('Check the highlighted number.')
        }
        const logs = confirmed(items, entries, weighted)
        saving = true
        buttons.forEach((b) => (b.disabled = true))
        await commit(logs, clear)
      } catch (error) {
        saving = false
        buttons.forEach((b) => (b.disabled = false))
        status(error.message)
        get('flAlert').scrollIntoView({ block: 'nearest' })
      }
    }
    edit()
  }
  let previousEntries
  let draft
  try {
    draft = JSON.parse(sessionStorage.getItem(key))
  } catch {}
  const restored = readDraft(draft, queue, work.version, Date.now())
  if (restored) {
    ;({ items, parts } = restored)
    ;({ n, elapsed, sound, lead } = draft)
    if (Object.hasOwn(names, draft.language)) language = draft.language
    if (draft.review) {
      entries = draft.entries
      review()
    } else {
      previousEntries = draft.entries
      player()
    }
  } else setup()
}
