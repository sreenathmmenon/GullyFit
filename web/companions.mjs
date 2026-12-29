// Pairing is local to one server. Never put a code, cookie or profile marker in a URL or browser storage.
const ongoing = ['offering', 'review', 'waiting', 'granted', 'ready']
const date = (stamp) =>
  new Date(stamp * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export async function linkedDevices({ pop, b, ic, esc, online, profile, enabled, live }) {
  pop('Linked devices', `<div id="ldPanel"><p role="status">Checking this browser…</p></div>`)
  const panel = document.getElementById('ldPanel')
  const alert = document.getElementById('err')
  const stage = panel.closest('dialog')
  let current,
    secret,
    until,
    busy = false,
    refreshing = false,
    turn = 0,
    tick
  const active = () => stage.open && panel.isConnected
  const button = (act, label, style = 'ghost', id = '') =>
    `<button type="button" class="${style}" data-ld="${act}" ${id ? 'data-entry="' + id + '"' : ''}>${label}</button>`
  const reload = () =>
    live
      ? '<p>Save and exit the current workout before reloading.</p>'
      : button('refresh', 'Refresh workouts', 'ghost wide')
  const offline = () => b('offlineInfo', ic('offline') + ' Offline training', 'ghost wide')
  const access =
    '<p>Linked browsers can read and edit your training history, program, notes and body measurements. Use only devices you control.</p>'
  const retained =
    '<p>Removing access stops future requests. It cannot erase information already downloaded on another device.</p>'
  const intro = `<details class="ldHow"><summary>How to connect a phone</summary><p>Open this same Mac server on the phone. Use Chrome USB port forwarding on a trusted Android device. Map port 8799 to 127.0.0.1:8799, then open <strong>http://localhost:8799/</strong> on the phone.</p><p>On both screens open Offline training → Linked devices. Create the code on the browser with your log. Enter it on the empty browser. Keep both screens open.</p><p>For use away from your Mac, download and verify the offline copy on the linked device before disconnecting. Reconnect to the same server to sync.</p></details>`
  const hint = (msg) => {
    if (!active()) return
    const ok = msg.startsWith('Connected.') || msg.startsWith('Access removed.')
    alert.classList.toggle('ldSuccess', ok)
    alert.setAttribute('role', ok ? 'status' : 'alert')
    alert.textContent = msg
  }
  const cancel = () => button('cancel', 'Cancel link', 'link wide')
  function remaining() {
    const label = panel.querySelector('#ldTime')
    if (!label) return
    const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000))
    label.textContent = seconds
      ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' left'
      : 'Checking expiry…'
  }
  function view(s) {
    if (!active()) return
    current = s
    hint('')
    const { mode } = s
    const card = (tag, headline, body) =>
      `<div class="ldHead"><div><span>${tag}</span>${ongoing.includes(mode) ? '<small id="ldTime"></small>' : ''}</div><h3>${headline}</h3>${body}</div>`
    const name = esc(s.name || '')
    const own = () =>
      s.devices?.length
        ? `<div class="ldList"><h3>With access · ${s.devices.length}</h3>${s.devices.map((d) => `<div><div><strong>${esc(d.name)}</strong><small>Expires ${date(d.expires)}</small></div>${button('reviewRemove', 'Remove', 'link', d.id)}</div>`).join('')}</div>`
        : ''
    if (mode === 'home') {
      secret = null
      panel.innerHTML =
        card(
          'This browser',
          'Use this log on another device',
          access +
            (s.devices.length < 4
              ? button('create', ic('plus') + ' Create link code', 'primary wide')
              : '<p>Remove a device to add another.</p>'),
        ) +
        own() +
        (s.devices.length
          ? reload()
          : s.empty
            ? enabled()
              ? '<p>Joining another log requires an empty browser with offline storage off. Back up and sync first.</p>' +
                offline()
              : button('join', ic('chain') + ' Enter a code', 'ghost wide')
            : '<small>This browser already has training data. Enter codes in a fresh browser profile.</small>') +
        intro
    } else if (mode === 'join') {
      panel.innerHTML =
        card(
          'New device',
          'Join your existing log',
          `<p>Use the code from your original browser. Both must be connected to the same Mac.</p>
        <label>Device name<input id="ldName" maxlength="36" placeholder="My phone" autocomplete="off"></label><label>Link code<input id="ldCode" maxlength="16" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" autocomplete="off"></label>${button('request', 'Request access', 'primary wide')}`,
        ) + button('back', 'Back', 'link wide')
    } else if (mode === 'offering') {
      panel.innerHTML =
        card(
          'Step 1 of 3',
          'Enter this on your other device',
          secret
            ? `<output class="ldDigits">${secret.slice(0, 5)}<span>${secret.slice(5)}</span></output><p>Open Linked devices → Enter a code on the empty browser. Keep this code private.</p>`
            : '<p>For privacy this code was shown once. Cancel the link to create another code.</p>',
        ) +
        cancel() +
        intro
    } else if (mode === 'review') {
      secret = null
      panel.innerHTML =
        card(
          'Step 2 of 3',
          'Confirm ' + name,
          `<p>Enter the four digits shown on the device you just named. Decline any unexpected request.</p><label>Four digits<input id="ldCheck" inputmode="numeric" maxlength="4" autocomplete="off"></label>${access}${button('approve', 'Allow access for 30 days', 'primary wide')}`,
        ) + button('cancel', 'Decline request', 'link wide')
    } else if (mode === 'waiting') {
      panel.innerHTML =
        card(
          'Step 2 of 3',
          'Confirm on the original browser',
          `<output class="ldDigits">${s.check}</output><p>Enter these digits on the screen where you created the code. Waiting for approval of ${name}.</p>`,
        ) + cancel()
    } else if (mode === 'granted') {
      panel.innerHTML =
        card(
          'Step 3 of 3',
          'Finish on ' + name,
          '<p>Choose Open linked log on the other screen. No training data is available to the new device until it connects.</p>',
        ) + cancel()
    } else if (mode === 'ready') {
      panel.innerHTML =
        card(
          'Step 3 of 3',
          name + ' approved',
          access +
            '<p>Access lasts 30 days unless removed earlier. The log will open here after a reload.</p>' +
            button('connect', 'Open linked log', 'primary wide'),
        ) + cancel()
    } else if (mode === 'linked') {
      panel.innerHTML =
        card(
          'Connected',
          name,
          `<p>This browser uses your linked training log until ${date(s.expires)}. Refresh between devices to see recent changes. Finish syncing before continuing a workout on another screen.</p>${reload()}`,
        ) +
        offline() +
        button('reviewRemove', 'Disconnect this browser', 'link wide', s.id)
    } else if (mode === 'changed') {
      panel.innerHTML = card(
        'Access changed',
        'Check this device',
        enabled()
          ? '<p>Sync stopped. Save a private backup of your workouts, notes and measurements before changing logs. Open Offline training to review the conflict.</p>' +
              b('backupDevice', 'Back up device log', 'primary wide') +
              offline()
          : '<p>This browser’s training access changed. Reload to open its current log.</p>' + reload(),
      )
    }
    stage.scrollTop = 0
    remaining()
  }
  async function get() {
    if (refreshing || busy || !active()) return
    const id = turn
    refreshing = true
    try {
      const next = await online('devices', null, 'GET', profile)
      if (!active() || id !== turn) return
      if (next.expires) until = Date.now() + 1000 * (next.expires - next.stamp)
      if (alert.textContent === 'Waiting for a connection to the Mac.') hint('')
      if (!current || next.mode !== current.mode || next.id !== current.id) {
        const was = current
        if (next.id !== current?.id) secret = null
        view(next)
        if (was && next.mode === 'home' && ongoing.includes(was.mode))
          hint(
            next.devices?.some((d) => d.id === was.id)
              ? 'Connected. Refresh workouts after syncing the other device.'
              : 'This code expired or the request ended.',
          )
      }
    } catch {
      if (!active() || id !== turn) return
      if (!current)
        panel.innerHTML =
          '<p>Connect both devices to this Mac to manage access.</p>' + button('back', 'Try again')
      else hint('Waiting for a connection to the Mac.')
    } finally {
      refreshing = false
    }
  }
  function removeReview(id) {
    const self = current.mode === 'linked'
    const entry = self ? current : current.devices.find((d) => d.id === id)
    if (!entry) return
    current = { mode: 'remove', id, self }
    panel.innerHTML = `<div class="ldHead"><h3>Disconnect ${esc(entry.name)}?</h3>${retained}${self && enabled() ? '<p>Sync or back up your log first, then remove the offline copy from this browser before disconnecting.</p>' + offline() : button('remove', 'Disconnect', 'primary wide', id)}</div>${button('back', 'Keep connected', 'link wide')}`
  }
  panel.onclick = async (e) => {
    const el = e.target.closest('[data-ld]')
    if (!el || busy || !active()) return
    const action = el.dataset.ld
    const read = (id) => panel.querySelector('#ld' + id)?.value.trim() || ''
    hint('')
    turn++
    if (action === 'refresh') return location.reload()
    if (action === 'join') return view({ mode: 'join' })
    if (action === 'back') {
      current = null
      refreshing = false
      return get()
    }
    if (action === 'reviewRemove') return removeReview(el.dataset.entry)
    if (
      (['request', 'connect'].includes(action) || (action === 'remove' && current.self)) &&
      (enabled() || live)
    )
      return hint(
        'Save and exit any workout, sync and remove the offline copy before changing profiles.',
      )
    const payload = { action, profile, id: current.id }
    if (action === 'request') {
      payload.name = read('Name')
      payload.code = read('Code')
      if (!payload.name || payload.code.replace(/[ -]/g, '').length !== 10)
        return hint('Enter a device name and the ten-character code.')
    }
    if (action === 'approve') {
      payload.check = read('Check')
      if (!/^[0-9]{4}$/.test(payload.check))
        return hint('Enter the four digits shown on the other device.')
    }
    busy = true
    stage.inert = true
    try {
      const next = await online('devices', payload, 'POST')
      if (!active()) return
      if (action === 'connect' || (action === 'remove' && current.self)) return location.reload()
      secret = next.code || null
      if (next.expires) until = Date.now() + 1000 * (next.expires - next.stamp)
      view(next)
      if (action === 'remove') hint('Access removed. The training log stays on this Mac.')
    } catch (err) {
      hint(err.message)
    } finally {
      busy = false
      stage.inert = false
    }
  }
  await get()
  let n = 0
  tick = setInterval(() => {
    if (!active()) {
      clearInterval(tick)
      return
    }
    if (ongoing.includes(current?.mode)) {
      remaining()
      if (++n % 2 === 0 && !document.hidden) void get()
    }
  }, 1000)
}
