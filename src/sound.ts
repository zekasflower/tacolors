let ctx: AudioContext | null = null

function note(at: number, freq: number) {
  if (!ctx) return
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.38)
  gain.connect(ctx.destination)

  const body = ctx.createOscillator()
  body.type = 'sine'
  body.frequency.value = freq
  body.connect(gain)

  // the short woody knock on top of a marimba bar
  const knockGain = ctx.createGain()
  knockGain.gain.setValueAtTime(0.25, at)
  knockGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06)
  knockGain.connect(gain)
  const knock = ctx.createOscillator()
  knock.type = 'sine'
  knock.frequency.value = freq * 4
  knock.connect(knockGain)

  for (const o of [body, knock]) {
    o.start(at)
    o.stop(at + 0.4)
  }
}

// ───── playing through the iPhone silent switch ─────
// The switch mutes this kind of sound unless the page says its audio is media.
// Android needs nothing: silent mode there leaves media sound alone.
type AudioSession = { type: string }
let silence: HTMLAudioElement | null = null

function isIphone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** Three quarters of a second of nothing, as a WAV file. */
function silentClip() {
  const rate = 8000
  const samples = 6000
  const wav = new Uint8Array(44 + samples).fill(128)
  const view = new DataView(wav.buffer)
  const text = (at: number, word: string) => [...word].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // plain samples
  view.setUint16(22, 1, true) // one channel
  view.setUint32(24, rate, true)
  view.setUint32(28, rate, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true) // 8 bits a sample
  text(36, 'data')
  view.setUint32(40, samples, true)
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
}

function playThroughSilentMode() {
  const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession
  if (session) {
    // newer iPhones: say so directly
    session.type = 'playback'
  } else if (isIphone()) {
    // older iPhones: while a media clip plays, the other sound is let through too
    silence ??= new Audio(silentClip())
    silence.currentTime = 0
    void silence.play().catch(() => {})
  }
}

/** Two soft marimba notes, C6 then G6. */
export function playCopySound() {
  try {
    playThroughSilentMode()
    // older iPhones only have the prefixed name
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx ??= new Context()
    // suspended at first, and "interrupted" on iPhone after a call or a switch of apps
    if (ctx.state !== 'running') void ctx.resume()
    const t = ctx.currentTime + 0.01
    note(t, 1046.5)
    note(t + 0.09, 1567.98)
  } catch {
    // no sound is fine
  }
}
