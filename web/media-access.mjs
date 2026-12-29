// Keep permission requests inside the user gesture. A browser can reject without prompting.
export function appleMobile(nav = navigator) {
  return /iPhone|iPad|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}

export function audioFormat(Recorder = globalThis.MediaRecorder, nav = navigator) {
  if (!Recorder?.isTypeSupported) return undefined
  const types = appleMobile(nav)
    ? ['audio/mp4', 'audio/webm', 'audio/ogg']
    : ['audio/webm', 'audio/mp4', 'audio/ogg']
  return types.find(type => Recorder.isTypeSupported?.(type))
}

export function mediaHelp(error, device = 'Microphone', nav = navigator) {
  const kind = device.toLowerCase()
  const name = error?.name
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    if (appleMobile(nav)) {
      if (/CriOS/.test(nav.userAgent))
        return device + ' blocked. In Settings → Apps → Chrome, turn on ' + device +
          '. In Chrome, check the permission beside the address bar. Return here and try again.'
      if (/Safari/.test(nav.userAgent) && !/FxiOS|EdgiOS/.test(nav.userAgent))
        return device + ' blocked. In Safari, open the page menu → Website Settings → ' +
          device + ' and choose Allow. Then try again.'
      return 'Open this page in Safari or Chrome and allow ' + kind + ' access when asked.'
    }
    if (/Android/.test(nav.userAgent) && /Chrome/.test(nav.userAgent))
      return device + ' blocked. Tap site info beside the address → Permissions → ' + device +
        '. Also check Settings → Apps → Chrome → Permissions.'
    return device + ' blocked. Allow ' + kind + ' access in site settings and your device settings, then try again.'
  }
  if (['NotReadableError', 'AbortError', 'TrackStartError'].includes(name))
    return device + ' interrupted. Stop other recordings or calls and try again.'
  if (['NotFoundError', 'DevicesNotFoundError'].includes(name))
    return 'No ' + kind + ' found. Check your device and try again.'
  return device + ' unavailable. Open this page directly in a browser and try again.'
}
