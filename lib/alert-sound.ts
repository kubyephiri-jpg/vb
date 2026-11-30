// Plays an audio file; if the file is missing or blocked, falls back to a short beep so the store is still alerted.
export function playAlert(src: string) {
  const beep = () => {
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext
      if (!Ctx) return
      const ctx = new Ctx()
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator(); const g = ctx.createGain()
        o.type = "sine"; o.frequency.value = 880
        g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.35)
        g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + i * 0.35 + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.35 + 0.25)
        o.connect(g); g.connect(ctx.destination)
        o.start(ctx.currentTime + i * 0.35); o.stop(ctx.currentTime + i * 0.35 + 0.3)
      }
    } catch { /* ignore */ }
  }
  try {
    const a = new Audio(src)
    a.addEventListener("error", beep, { once: true })
    void a.play().catch(beep)
  } catch { beep() }
}
