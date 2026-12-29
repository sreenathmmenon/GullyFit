import { digits } from './spoken.mjs'

// An explicit unit distinguishes total weight from set-count notation such as 3x10.
export const looksLikeSets = (text) =>
  /(?:^|\s)(?:[\p{Nd}.,]+\s*(?:kg|lb[s]?)?|bw)\s*[x×]/iu.test(text)
export function typedSets(text, weighted, capacity) {
  if (!looksLikeSets(text)) return null
  const rows = []
  for (const group of digits(text.trim()).split(/[;\n]/u)) {
    const match = /^\s*(?:(\d{1,4}(?:[.,]\d{1,2})?)\s*kg|bw)\s*[x×]\s*(.+)$/iu.exec(group)
    if (!match)
      throw Error('Use total kg × reps, for example 40 kg × 8. Separate weights with a semicolon.')
    const kg = match[1] == null ? 0 : Number(match[1].replace(',', '.'))
    if (kg > 1500 || (weighted && kg === 0)) throw Error('Check the total weight in kg.')
    for (const count of match[2].split(',')) {
      const value = /^(\d{1,3})(?:\s*@\s*([0-5]))?$/.exec(count.trim())
      if (!value || Number(value[1]) < 1 || Number(value[1]) > 500)
        throw Error('Enter 1–500 reps and optional reps left, such as 8@2.')
      rows.push({ kg, reps: Number(value[1]), effort: value[2] })
    }
  }
  if (rows.length > Math.min(6, capacity))
    throw Error('More sets than available. Check the remaining sets.')
  return rows
}

// Word positions are from the original recording, never inferred by searching an edited transcript.
export function fragments(words, duration) {
  if (!Array.isArray(words) || !Number.isFinite(duration) || duration <= 0) return []
  const spans = []
  let last = -1
  for (const mark of words.slice(0, 100)) {
    if (!mark || typeof mark.text !== 'string') continue
    const { start, end } = mark
    const text = mark.text.trim()
    if (
      !text ||
      text.length > 120 ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      start >= duration ||
      start >= end ||
      end > duration + 0.35 ||
      start < last
    )
      continue
    last = start
    spans.push({
      text,
      from: Math.max(0, start - 0.35),
      to: Math.min(duration, end + 0.4),
      number: /\p{Nd}/u.test(text),
    })
  }
  return spans
}

// Never hide words the speech service omitted from its timing list.
export function completeAlignment(spans, text) {
  const plain = (value) => value.normalize('NFC').replace(/\s/gu, '')
  return spans.length > 0 && plain(spans.map((s) => s.text).join('')) === plain(text)
}

export function restAfterReview(seconds, stopped, now) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  const start = Number.isSafeInteger(stopped) && stopped > 0 && stopped <= now ? stopped : now
  const until = start + seconds * 1000
  return until > now ? until : 0
}

export function previewRest(rows, slot, count, follow, freestyle, seconds) {
  if (!rows[slot] || count < 1 || count > rows[slot].sets - rows[slot].logs.length) return 0
  const sample = rows.slice()
  const row = sample[slot]
  sample[slot] = { ...row, logs: [...row.logs, ...Array(count)] }
  const next = follow(sample, slot)
  return next.transition || (next.index < 0 && !freestyle) ? 0 : (row.rest ?? seconds)
}

export function voicePlayback(root, on, status) {
  const container = root.querySelector('#vsSnippets')
  const audio = root.querySelector('#vsClip audio')
  const disclosure = root.querySelector('#vsClip details')
  let buffer,
    context,
    player,
    current,
    spans = []
  function stop() {
    if (player) {
      player.onended = null
      try {
        player.stop()
      } catch {}
      player.disconnect()
      player = null
    }
    current?.setAttribute('aria-pressed', 'false')
    current = null
  }
  function reset() {
    stop()
    if (context) void context.close().catch(() => {})
    context = null
    buffer = null
    spans = []
    container.replaceChildren()
    disclosure.open = false
  }
  on(audio, 'play', stop)
  on(disclosure, 'toggle', () => {
    if (!disclosure.open) audio.pause()
  })
  on(container, 'click', async (e) => {
    const button = e.target.closest('button[data-fragment]')
    if (!button || !buffer) return
    const item = spans[Number(button.dataset.fragment)]
    if (!item) return
    const toggle = button === current
    stop()
    audio.pause()
    if (toggle) return
    current = button
    button.setAttribute('aria-pressed', 'true')
    try {
      context ??= new AudioContext()
      const source = context.createBufferSource()
      player = source
      source.buffer = buffer
      source.connect(context.destination)
      if (context.state === 'suspended') await context.resume()
      if (player !== source) return
      source.onended = () => {
        if (player !== source) return
        source.disconnect()
        player = null
        current.setAttribute('aria-pressed', 'false')
        current = null
      }
      source.start(0, item.from, item.to - item.from)
    } catch {
      if (current !== button) return
      stop()
      disclosure.open = true
      status('Open the full recording to check this word.', true)
    }
  })
  function draw(words, decoded, lang) {
    spans = fragments(words, decoded.duration)
    if (!spans.length) {
      disclosure.open = true
      return
    }
    buffer = decoded
    const label = document.createElement('small')
    label.textContent = 'Tap a word to replay it'
    const bar = document.createElement('div')
    bar.lang = lang
    for (const [i, span] of spans.entries()) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = span.text
      b.dataset.fragment = i
      b.setAttribute(
        'aria-label',
        'Replay ' + span.text + ' at ' + span.from.toFixed(1) + ' seconds',
      )
      b.setAttribute('aria-pressed', 'false')
      if (span.number) b.className = 'vsDigit'
      bar.append(b)
    }
    container.replaceChildren(label, bar)
  }
  return {
    draw,
    reset,
    stop,
    hasWords: () => spans.length > 0,
    covers: (text) => completeAlignment(spans, text),
  }
}
