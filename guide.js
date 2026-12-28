(() => {
  // GullyFit between-set guide
  const tracks = __TRACKS__
  class SetGuide extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) this.shadowRoot.replaceChildren()
      const root = this.shadowRoot || this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>
        :host{display:block;margin:14px 0;color:inherit;min-width:0;font:inherit}
        details{border:1px solid currentColor;border-color:color-mix(in srgb,currentColor 22%,transparent);border-radius:15px;padding:0 15px}
        summary{padding:15px 0;font-weight:650;cursor:pointer;line-height:1.35}
        label{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:.9em}
        select{font:inherit;color:inherit;background:transparent;border:1px solid;border-radius:10px;padding:9px}
        option{color:#111;background:#fff}
        audio{width:100%;margin:14px 0 0;display:block;height:44px}
        p{margin:12px 0 16px;line-height:1.6;font-size:.96em;overflow-wrap:anywhere}
        span.on{background:#d2f580;color:#142108;box-decoration-break:clone;-webkit-box-decoration-break:clone}
      </style>
      <details><summary>How to log a shorter set</summary>
      <label>Listen offline<select aria-label="Guide language"></select></label>
      <audio controls preload="metadata" aria-label="Between sets"></audio>
      <p></p><small role="status"></small></details>`
      const find = name => root.querySelector(name)
      const audio = this.audio = find('audio')
      const choice = find('select')
      const transcript = find('p')
      for (const [code, track] of Object.entries(tracks)) choice.add(new Option(track.name, code))
      const preferred = this.getAttribute('language') || document.documentElement.lang
      choice.value = Object.hasOwn(tracks, preferred) ? preferred : 'en-IN'
      const load = () => {
        audio.pause()
        this.release()
        const track = tracks[choice.value]
        find('small').textContent = ''
        transcript.lang = choice.value
        transcript.replaceChildren()
        const spans = track.lines.map(([start, end, words]) => {
          const el = document.createElement('span')
          el.textContent = words
          transcript.append(el, ' ')
          return {start, end, el}
        })
        audio.ontimeupdate = audio.onpause = audio.onplay = () => {
          for (const {start, end, el} of spans)
            el.classList.toggle('on', !audio.paused && audio.currentTime >= start && audio.currentTime < end)
        }
        audio.onerror = () => { find('small').textContent = 'Audio unavailable. Read the cue above.' }
        if (this.hasAttribute('inline')) audio.src = 'data:audio/mpeg;base64,' + track.mp3
        else {
          const bytes = Uint8Array.from(atob(track.mp3), c => c.charCodeAt(0))
          this.url = URL.createObjectURL(new Blob([bytes], {type:'audio/mpeg'}))
          audio.src = this.url
        }
      }
      choice.onchange = load
      find('details').ontoggle = e => {
        if (!e.target.open) audio.pause()
        else if (!audio.hasAttribute('src')) load()
      }
      this.dialog = this.closest('dialog')
      this.stop = () => audio.pause()
      this.dialog?.addEventListener('close', this.stop)
      document.addEventListener('visibilitychange', this.stop)
      if (this.hasAttribute('inline')) {
        this.observer = new MutationObserver(() => {
          if (document.body.dataset.live === 'true') audio.pause()
        })
        this.observer.observe(document.body, {attributes:true,attributeFilter:['data-live']})
      }
    }
    release() {
      if (this.url) URL.revokeObjectURL(this.url)
      this.url = null
    }
    disconnectedCallback() {
      this.audio.pause()
      this.observer?.disconnect()
      this.dialog?.removeEventListener('close', this.stop)
      document.removeEventListener('visibilitychange', this.stop)
      this.release()
    }
  }
  if (!customElements.get('gf-set-guide')) customElements.define('gf-set-guide', SetGuide)
})()
