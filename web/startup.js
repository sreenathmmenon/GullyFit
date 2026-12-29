// Initialize theme synchronously before first paint (Silk Gallery Daylight default, Refined Evening Slate opt-in).
;(() => {
  try {
    const saved = localStorage.getItem('gfThemeV3')
    const theme = saved === 'dark' ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    if (localStorage.getItem('gfSimpleMode') === '1') {
      document.documentElement.dataset.simple = '1'
    }
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0c0f14' : '#fbfbfa')
  } catch {
    document.documentElement.dataset.theme = 'light'
  }
})()
// A cancelled module download can prevent the training UI from running at all.
// Retry once per navigation, before the user can have edited any workout data.
;(() => {
  const view = document.getElementById('openingLog')
  if (!view) return
  const key = 'gfStartupRetry'
  function reset() {
    if (!history.state?.[key]) return
    const state = { ...history.state }
    delete state[key]
    try {
      history.replaceState(state, '')
    } catch {}
  }
  view.querySelector('a').onclick = (e) => {
    e.preventDefault()
    reset()
    location.reload()
  }
  let interrupted = false
  function failed() {
    interrupted = true
    if (!view.isConnected) return
    try {
      if (!history.state?.[key]) {
        history.replaceState({ ...history.state, [key]: true }, '')
        location.reload()
        return
      }
    } catch {}
    const shell = document.getElementById('bootShell')
    if (shell) shell.hidden = true
    view.hidden = false
    view.querySelector('h2').textContent = 'Could not load GullyFit'
    view.querySelector('p').textContent =
      'Check your connection and try again. Your saved sets stay on this device.'
    view.querySelector('a').textContent = 'Try again'
  }
  const isEntry = (e) => e.target?.id === 'trainingEntry'
  window.addEventListener(
    'error',
    (e) => {
      if (isEntry(e)) failed()
    },
    true,
  )
  window.addEventListener(
    'load',
    () => {
      if (!interrupted) reset()
    },
    { once: true },
  )
})()
