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

/** Two soft marimba notes, C6 then G6. */
export function playCopySound() {
  try {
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
