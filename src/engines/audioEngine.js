export class AudioEngine {
  constructor() {
    this.context = null
    this.source = null
    this.filter = null
    this.gain = null
    this.oscillators = []
    this.type = null
  }

  async start(type = 'rain', volume = 0.35) {
    this.stop()
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return false
    this.context = new AudioContext()
    await this.context.resume()
    this.type = type
    const seconds = 3
    const buffer = this.context.createBuffer(1, this.context.sampleRate * seconds, this.context.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let index = 0; index < data.length; index += 1) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[index] = type === 'rain' ? white * 0.35 + last * 2.2 : last * 3.2
    }
    this.source = this.context.createBufferSource()
    this.source.buffer = buffer
    this.source.loop = true
    this.filter = this.context.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = type === 'rain' ? 3200 : 720
    this.gain = this.context.createGain()
    this.gain.gain.value = volume
    this.source.connect(this.filter).connect(this.gain).connect(this.context.destination)
    this.source.start()

    if (type === 'lofi') {
      for (const [frequency, detune] of [[130.81, -4], [164.81, 3], [196, -2]]) {
        const oscillator = this.context.createOscillator()
        const oscillatorGain = this.context.createGain()
        oscillator.type = 'sine'; oscillator.frequency.value = frequency; oscillator.detune.value = detune
        oscillatorGain.gain.value = 0.025
        oscillator.connect(oscillatorGain).connect(this.gain)
        oscillator.start()
        this.oscillators.push(oscillator)
      }
    }
    return true
  }

  setVolume(volume) {
    if (this.gain && this.context) this.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), this.context.currentTime, 0.08)
  }

  stop() {
    for (const oscillator of this.oscillators) { try { oscillator.stop() } catch { /* already stopped */ } }
    this.oscillators = []
    try { this.source?.stop() } catch { /* already stopped */ }
    this.source = null
    if (this.context) this.context.close().catch(() => {})
    this.context = null
  }
}
