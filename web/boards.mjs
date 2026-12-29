// Keep each invitation separate. The other browser only sees six booleans.
const caught = (balls) => balls.filter(Boolean).length
function line(label, balls, targets) {
  return (
    '<div class="sideScore"><b>' +
    label +
    '</b>' +
    targets
      .map((cue, i) => {
        const yes = balls?.[i]
        return (
          '<span class="' +
          (yes === undefined ? '' : yes ? 'hit' : 'miss') +
          '" aria-label="Ball ' +
          (i + 1) +
          ' ' +
          (yes === undefined ? 'private' : yes ? 'caught' : 'missed') +
          '">' +
          (yes === undefined ? '·' : yes ? '✓' : '×') +
          '</span>'
        )
      })
      .join('') +
    '<strong>' +
    (balls ? caught(balls) : '–') +
    '</strong></div>'
  )
}
function headline(a, b) {
  if (!a && !b) return 'Play the same over'
  if (!a) return 'Their score is in'
  if (!b) return 'Waiting for their score'
  const diff = caught(a) - caught(b)
  if (diff === 0) return 'Level at ' + caught(a) + ' each'
  return (diff > 0 ? 'You lead by ' : 'They lead by ') + Math.abs(diff)
}

export function scoreboards({ plan, attempt, api, listen, btn, date, notify, showModal, modal }) {
  const el = document.getElementById('boards')
  if (!el) return () => {}
  const path = 'boards/' + plan.id
  const directions = { L: '←', R: '→', H: '↑' }
  let closed = false,
    serial = 0,
    last = '',
    busy = false,
    entries = []
  function draw(rows) {
    entries = rows
    const html = rows
      .map((board) => {
        const a = board.mine?.balls,
          b = board.other,
          id = board.id
        const canOffer = attempt?.kind === 'match' && attempt.ended && board.mine?.run !== attempt.id
        return (
          '<article class="panel duel"><div class="apart"><div class="eyebrow">Private match · ' +
          board.pitch +
          '</div><small>v' +
          plan.rev +
          ' · ' +
          plan.pace / 1000 +
          's</small></div><h2>' +
          headline(a, b) +
          '</h2>' +
          '<div class="sideScore directions"><b>Ball</b>' +
          plan.targets.map((x) => '<span>' + directions[x] + '</span>').join('') +
          '<b>/6</b></div>' +
          line('You', a, plan.targets) +
          line('Them', b, plan.targets) +
          '<div class="row">' +
          (canOffer
            ? btn('offer:' + id, board.mine ? 'Replace with this result' : 'Share this score', 'dark')
            : '') +
          (board.mine ? btn('withdraw:' + id, 'Hide my score') : '') +
          '</div>' +
          '<small>' +
          (a
            ? 'Only these six outcomes are shared.'
            : canOffer
              ? 'Your score stays private until you share it.'
              : 'Share a finished camera match from its result screen.') +
          ' Expires ' +
          date(board.expires) +
          '.</small></article>'
        )
      })
      .join('')
    if (last !== html) el.innerHTML = last = html
  }
  async function load() {
    if (closed || busy || document.hidden) return
    busy = true
    const ticket = ++serial
    try {
      const rows = await api(path)
      if (!closed && ticket === serial) draw(rows)
    } catch {
      if (!closed && ticket === serial) {
        draw([])
        el.textContent = 'Reconnecting to private match…'
        last = null
      }
    } finally {
      busy = false
    }
  }
  async function change(id, run) {
    if (closed) return
    const version = ++serial
    busy = true
    try {
      const rows = await api(path + '/' + id, { run }, 'PUT')
      if (closed || version !== serial) return
      modal.close()
      draw(rows)
      notify(run ? 'Score shared with this player' : 'Your score is hidden')
    } finally {
      busy = false
    }
  }
  listen('offer', (id) => {
    const board = entries.find((x) => x.id === id)
    if (!board || !attempt?.ended || attempt.kind !== 'match') return
    const balls = attempt.events.map((e) => e.result === 'caught')
    showModal(
      '<h2>Share with match ' +
        board.pitch +
        '?</h2><p>Check the match number on the other screen. Only that player can see your six outcomes until ' +
        date(board.expires) +
        '. Notes, camera images and wrist paths stay private.</p>' +
        line('You', balls, plan.targets) +
        btn('confirmScore:' + id, 'Share ' + caught(balls) + ' of 6', 'dark wide'),
    )
  })
  listen('confirmScore', (id) => change(id, attempt.id))
  listen('withdraw', (id) => change(id, null))
  load()
  const timer = setInterval(load, 3000)
  document.addEventListener('visibilitychange', load)
  return () => {
    closed = true
    clearInterval(timer)
    document.removeEventListener('visibilitychange', load)
  }
}
