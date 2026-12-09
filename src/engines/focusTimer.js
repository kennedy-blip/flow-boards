export const FOCUS_PHASES = { WORK: 'work', BREAK: 'break', LONG_BREAK: 'long-break' }

export function formatFocusTime(seconds) {
  const safe = Math.max(0, Math.ceil(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export class FocusTimer {
  constructor(preferences = {}, callbacks = {}) {
    this.preferences = {
      workMinutes: 25, breakMinutes: 5, longBreakMinutes: 15, cyclesBeforeLongBreak: 4,
      ...preferences
    }
    this.callbacks = callbacks
    this.state = {
      phase: FOCUS_PHASES.WORK,
      remaining: this.preferences.workMinutes * 60,
      duration: this.preferences.workMinutes * 60,
      cycle: 0,
      running: false,
      completedWorkSessions: 0,
      totalWorkSeconds: 0,
      loggedSeconds: 0
    }
  }

  start() { this.state.running = true; this.callbacks.onState?.(this.state); return this.state }
  pause() { this.state.running = false; this.callbacks.onState?.(this.state); return this.state }
  toggle() { return this.state.running ? this.pause() : this.start() }

  tick(amount = 1) {
    if (!this.state.running) return this.state
    const elapsed = Math.min(amount, this.state.remaining)
    this.state.remaining = Math.max(0, this.state.remaining - elapsed)
    if (this.state.phase === FOCUS_PHASES.WORK) this.state.totalWorkSeconds += elapsed
    this.callbacks.onTick?.(this.state)
    if (this.state.remaining <= 0) this.completePhase()
    return this.state
  }

  completePhase() {
    if (this.state.phase === FOCUS_PHASES.WORK) {
      const minutes = Math.round(this.state.duration / 60)
      this.state.completedWorkSessions += 1
      this.state.cycle += 1
      this.callbacks.onWorkComplete?.({ minutes, phase: this.state.phase, completedAt: new Date().toISOString() })
      const long = this.state.cycle % this.preferences.cyclesBeforeLongBreak === 0
      this.setPhase(long ? FOCUS_PHASES.LONG_BREAK : FOCUS_PHASES.BREAK)
    } else {
      this.setPhase(FOCUS_PHASES.WORK)
    }
    this.callbacks.onPhaseChange?.(this.state)
  }

  setPhase(phase) {
    this.state.phase = phase
    this.state.duration = (phase === FOCUS_PHASES.WORK ? this.preferences.workMinutes : phase === FOCUS_PHASES.LONG_BREAK ? this.preferences.longBreakMinutes : this.preferences.breakMinutes) * 60
    this.state.remaining = this.state.duration
  }

  skip() {
    if (this.state.phase === FOCUS_PHASES.WORK) {
      this.setPhase(FOCUS_PHASES.BREAK)
      this.callbacks.onPhaseChange?.(this.state)
    } else this.completePhase()
    return this.state
  }
  reset() {
    this.state.running = false; this.state.cycle = 0; this.state.completedWorkSessions = 0; this.state.totalWorkSeconds = 0; this.state.loggedSeconds = 0
    this.setPhase(FOCUS_PHASES.WORK)
    this.callbacks.onState?.(this.state)
    return this.state
  }

  unloggedSeconds() { return Math.max(0, this.state.totalWorkSeconds - this.state.loggedSeconds) }
  markLogged(seconds) { this.state.loggedSeconds += seconds }
}
