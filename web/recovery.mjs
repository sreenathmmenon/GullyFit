import { suffix } from './set-types.mjs'
// Keep unconfirmed changes in the open tab. Never put private notes or sets in a service worker cache.
const interrupted = () =>
  Object.assign(Error('The connection ended before the Mac confirmed the save.'), { network: true })
export async function readReply(r, path, method, warning) {
  const training =
    path === 'training' ||
    path === 'training/sync' ||
    path === 'training/timed' ||
    path === 'training/measurements' ||
    path === 'training/correction' ||
    path.startsWith('training/revision/')
  const marker = r.headers.get('X-Log-Storage')
  if (training && warning && marker) warning.hidden = marker !== 'low' && r.status !== 507
  if (!r.ok) {
    const detail = (await r.json().catch(() => ({})))?.detail
    const fallback =
      r.status === 507
        ? 'Storage full. Free space on the Mac and retry.'
        : r.status >= 500
          ? 'The server could not confirm this change. Check the Mac and retry.'
          : 'Check your entry and try again.'
    throw Object.assign(Error(typeof detail === 'string' ? detail : fallback), {
      status: r.status,
      storage: training && (r.status === 507 || r.status === 503) ? 'mac' : undefined,
      network: training && r.status >= 500 && r.status !== 507 && r.status !== 503,
    })
  }
  if (r.headers.get('content-type')?.includes('audio/')) return r.blob()
  let data
  try {
    data = await r.json()
  } catch (e) {
    if (training) throw interrupted()
    throw e
  }
  if (path === 'training' && method === 'GET')
    return { ...data, profile: r.headers.get('X-Training-Profile') }
  return data
}
export function recoveryFile(body, created, now) {
  const start = created ?? now
  // A standalone copy has no scheduling dependencies on other workouts.
  const entry = {
    ...body,
    created: start,
    updated: Math.max(start, now),
    program: null,
    slot: null,
    version: Math.max(1, body.version + 1),
  }
  delete entry.follow_up
  return JSON.stringify({ format: 'GullyFit-1', workouts: [entry], program: null, goals: [] })
}
const transient = (e) => !!(e.storage || e.network || e.name === 'QuotaExceededError')
export async function recoverWrite(body, created, write, ex, recordedAt) {
  const original = structuredClone(body)
  const stamp = recordedAt ?? Math.floor(Date.now() / 1000)
  async function send() {
    const value = await write(structuredClone(original))
    if (!value || value.id !== original.id || value.version !== original.version + 1)
      throw interrupted()
    return value
  }
  let failure
  try {
    return await send()
  } catch (e) {
    if (!transient(e)) throw e
    failure = e
  }
  const dialog = document.createElement('dialog')
  dialog.className = 'gfRecovery'
  dialog.setAttribute('aria-labelledby', 'saveHeadline')
  dialog.innerHTML = `<small>WORKOUT LOG</small>
 <h2 id="saveHeadline">Save unconfirmed</h2>
 <p role="alert"></p>
 <section><strong></strong><small></small><div class="rescueSets"></div></section>
 <p class="rescueHint">Keep this tab open. Retry sends the same change. Check the log before re-entering sets.</p>
 <button class="primary wide" type="button" data-retry>Retry save</button>
 <details><summary>Keep a private copy</summary>
 <small>This unencrypted JSON includes this workout, notes and the pending change. It can be restored separately in an empty profile without the program schedule. Choose a drive with enough space and verify the file before closing this tab.</small>
 <button class="ghost wide" type="button" data-export>Download workout</button></details>
 <button class="link" type="button" data-back>Return without retrying</button>`
  const el = (s) => dialog.querySelector(s)
  const retry = el('[data-retry]'),
    back = el('[data-back]')
  const count = original.exercises.reduce((n, e) => n + e.logs.length, 0)
  el('section strong').textContent = original.title
  el('section small').textContent = original.template
    ? 'Routine'
    : (original.finished ? 'Finish workout' : 'In progress') +
      ' · ' +
      count +
      (count === 1 ? ' set' : ' sets')
  for (const move of original.exercises) {
    if (!move.logs.length && !move.warmups?.length) continue
    const row = document.createElement('div')
    const name = document.createElement('b')
    name.textContent = ex[move.id][0]
    row.append(
      name,
      document.createTextNode(
        [
          ...(move.warmups ?? []).map(
            (x) => 'Warm-up ' + x.reps + ' × ' + (x.kg ? x.kg + ' kg' : 'BW'),
          ),
          ...move.logs.map((x) => x.reps + ' × ' + (x.kg ? x.kg + ' kg' : 'BW') + suffix(x)),
        ].join(' · '),
      ),
    )
    el('.rescueSets').append(row)
  }
  el('[data-export]').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([recoveryFile(original, created, stamp)], { type: 'application/json' }),
    )
    link.download =
      'GullyFit-recovery-' + new Date(stamp * 1000).toISOString().slice(0, 10) + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }
  function showError() {
    el('[role=alert]').textContent =
      failure.name === 'QuotaExceededError'
        ? 'Browser storage is full. Free space on this device.'
        : failure.message
    retry.disabled = !transient(failure)
    retry.textContent = 'Retry save'
    back.disabled = false
    if (retry.disabled)
      el('.rescueHint').textContent =
        'Keep a copy, then check the saved workout before making any other changes.'
  }
  const protect = (e) => {
    e.preventDefault()
    e.returnValue = true
  }
  dialog.oncancel = (e) => e.preventDefault()
  document.body.append(dialog)
  try {
    showError()
    dialog.showModal()
    window.addEventListener('beforeunload', protect)
    return await new Promise((resolve, reject) => {
      back.onclick = () => reject(failure)
      retry.onclick = async () => {
        if (retry.disabled) return
        retry.disabled = back.disabled = true
        retry.textContent = 'Checking save…'
        try {
          resolve(await send())
        } catch (e) {
          failure = e
          showError()
        }
      }
    })
  } finally {
    window.removeEventListener('beforeunload', protect)
    dialog.close()
    dialog.remove()
  }
}
