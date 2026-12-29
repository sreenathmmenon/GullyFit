// Keep the training file cache independent of the workout queue and spoken cues.
let promptEvent
function installed() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
}
function showInstall() {
  const button = document.getElementById('addApp')
  if (button) button.hidden = !promptEvent || installed()
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event
    showInstall()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    showInstall()
    const note = document.getElementById('appHelp')
    if (note)
      note.textContent = 'GullyFit installed. Use the same browser profile when reconnecting.'
  })
}
export async function checkFiles(mode = 'quick', progress = () => {}) {
  const reg = await navigator.serviceWorker?.getRegistration('/')
  const worker = reg?.active
  if (!worker || worker.scriptURL !== location.origin + '/gym-offline.js')
    throw Error('No active download')
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    let timeout
    function finish(data) {
      clearTimeout(timeout)
      channel.port1.close()
      if (data?.done === data?.total && data?.total > 0) resolve(data)
      else reject(Error('Could not check training files. Reconnect and refresh the download.'))
    }
    function watch() {
      clearTimeout(timeout)
      timeout = setTimeout(() => finish(null), mode === 'quick' ? 5000 : 60000)
    }
    channel.port1.onmessage = ({ data }) => {
      if (data.running) {
        watch()
        progress(data)
      } else finish(data)
    }
    watch()
    try {
      worker.postMessage({ type: 'gf-training-files', mode }, [channel.port2])
    } catch {
      finish(null)
    }
  })
}
export const devicePanel = `<section class="deviceFiles" aria-label="Training files">
<div class="dfTop"><strong id="dfTitle" role="status">Checking files…</strong><button type="button" class="ghost" id="dfAction" disabled>Verify files</button></div>
<progress id="dfProgress" aria-label="Training files checked"></progress>
<small id="dfNote"></small>
<details><summary>Home screen &amp; storage</summary>
<p id="appHelp"></p><button type="button" id="addApp" class="ghost" hidden>Install GullyFit</button>
<p id="dfProtection">Keep your browser data until sync finishes.</p>
<button type="button" class="ghost" id="dfPersist" hidden>Request persistent storage</button>
</details></section>`
function storageOptions(section) {
  const prompt = section.querySelector('#addApp'),
    help = section.querySelector('#appHelp')
  help.textContent = installed()
    ? 'Running as an app. Use this same profile to sync.'
    : 'Use Install app or Add to Home Screen in your browser if available. Open the app while connected and check this download there before leaving.'
  showInstall()
  prompt.onclick = async () => {
    if (!promptEvent) return
    const evt = promptEvent
    promptEvent = null
    showInstall()
    try {
      await evt.prompt()
      await evt.userChoice
    } catch {
      help.textContent = 'Open your browser menu to install GullyFit if available.'
    }
  }
  const status = section.querySelector('#dfProtection'),
    save = section.querySelector('#dfPersist')
  function describe(allowed) {
    save.hidden = allowed || !navigator.storage?.persist
    status.textContent = allowed
      ? 'Persistent storage granted. Clearing browser data still removes unsynced workouts.'
      : 'Your browser can free up this space. Request persistence to reduce that risk. Keep a backup.'
  }
  navigator.storage
    ?.persisted?.()
    .then(describe)
    .catch(() => {})
  save.onclick = async () => {
    save.disabled = true
    try {
      if (await navigator.storage.persist()) describe(true)
      else status.textContent = 'Persistence was declined. Sync to your Mac and keep a backup.'
    } catch {
      status.textContent = 'Persistence unavailable. Sync to your Mac and keep a backup.'
    } finally {
      save.disabled = false
    }
  }
}
export function fileMonitor(onChange, refresh) {
  let last = null,
    epoch = 0
  function remember(data) {
    last = data
    try {
      if (data?.damaged) localStorage.setItem('gf.recheck', '1')
      else if (data) localStorage.removeItem('gf.recheck')
    } catch {}
    onChange(last)
  }
  function modeForOpen() {
    return last?.damaged || localStorage.getItem('gf.recheck') ? 'verify' : 'quick'
  }
  function panel() {
    const section = document.querySelector('.deviceFiles')
    if (!section) return
    const get = (id) => section.querySelector('#' + id)
    const title = get('dfTitle'),
      note = get('dfNote'),
      meter = get('dfProgress'),
      action = get('dfAction')
    storageOptions(section)
    function draw(data, mode) {
      meter.hidden = true
      action.disabled = false
      section.classList.toggle('needsRepair', !data || !!(data.missing + data.damaged))
      if (!data) {
        title.textContent = 'Download unavailable'
        action.textContent = 'Refresh files'
        note.textContent =
          'Connect to your Mac and refresh the training files. Your log stays on this device.'
        return
      }
      const bad = data.missing + data.damaged
      title.textContent = bad
        ? `${bad} ${bad === 1 ? 'file needs' : 'files need'} repair`
        : mode === 'quick'
          ? `${data.total} files on device`
          : `${data.total} files verified`
      action.textContent = bad ? 'Repair files' : 'Verify files'
      note.textContent = bad
        ? [data.missing && data.missing + ' missing', data.damaged && data.damaged + ' damaged']
            .filter(Boolean)
            .join(' · ') + '. Connect to your Mac to repair.'
        : mode === 'quick'
          ? 'Check videos, guides and app files without going online.'
          : (data.repaired ? `Repaired ${data.repaired}. ` : '') +
            'All training files match the downloaded version.'
      const size = document.getElementById('dfSize')
      if (size) size.textContent = Math.ceil(data.size / 1048576) + ' MiB of files'
    }
    function progress(data) {
      meter.max = data.total
      meter.value = data.done
    }
    async function run(mode) {
      const id = ++epoch
      action.disabled = true
      meter.hidden = false
      meter.removeAttribute('value')
      note.textContent = ''
      title.textContent =
        mode === 'repair'
          ? 'Repairing files…'
          : mode === 'refresh'
            ? 'Refreshing files…'
            : 'Checking files…'
      try {
        const data = mode === 'refresh' ? await refresh() : await checkFiles(mode, progress)
        if (id !== epoch) return
        remember(data)
        draw(last, mode === 'refresh' ? 'verify' : mode)
      } catch {
        if (id !== epoch) return
        last = null
        onChange(null)
        draw(null)
      }
    }
    action.onclick = () =>
      run(!last ? 'refresh' : last.missing + last.damaged ? 'repair' : 'verify')
    void run(modeForOpen())
  }
  async function start() {
    const id = ++epoch
    const data = await checkFiles(modeForOpen()).catch(() => null)
    if (id !== epoch) return
    remember(data)
  }
  function changed() {
    if (document.querySelector('dialog[open] .deviceFiles')) {
      if (!document.getElementById('dfAction').disabled) panel()
    } else void start()
  }
  return { panel, start, changed }
}
