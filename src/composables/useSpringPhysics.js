import { getCurrentInstance, onBeforeUnmount, ref } from 'vue'

/**
 * Custom second-order spring integrator.
 * x'' = -(k/m)(x-target) - (c/m)x'
 * Integrated with semi-implicit Euler for stable, tactile UI motion.
 */
export function useSpringPhysics(options = {}) {
  const stiffness = Number(options.stiffness ?? 170)
  const damping = Number(options.damping ?? 14)
  const mass = Math.max(0.01, Number(options.mass ?? 1))
  const initial = Number(options.initial ?? options.value ?? 0)
  const value = ref(initial)
  const target = ref(initial)
  let velocity = 0
  let frame = 0
  let previousTime = 0
  let resting = true
  const restListeners = new Set()

  const emitRest = () => {
    value.value = target.value
    velocity = 0
    resting = true
    for (const listener of restListeners) listener(value.value)
  }

  const tick = (time) => {
    if (!previousTime) previousTime = time
    const dt = Math.min(0.032, Math.max(0.001, (time - previousTime) / 1000))
    previousTime = time
    const displacement = value.value - target.value
    const acceleration = -(stiffness / mass) * displacement - (damping / mass) * velocity
    velocity += acceleration * dt
    value.value += velocity * dt
    if (Math.abs(displacement) < 0.001 && Math.abs(velocity) < 0.001) {
      emitRest()
      frame = 0
      return
    }
    frame = requestAnimationFrame(tick)
  }

  const start = () => {
    if (!frame) {
      resting = false
      previousTime = 0
      frame = requestAnimationFrame(tick)
    }
  }

  const setTarget = (next, immediate = false) => {
    target.value = Number(next)
    if (immediate || options.reducedMotion) {
      globalThis.cancelAnimationFrame?.(frame)
      frame = 0
      emitRest()
    } else start()
  }

  const impulse = (force) => {
    velocity += Number(force)
    start()
  }

  const onRest = (listener) => {
    restListeners.add(listener)
    if (resting) listener(value.value)
    return () => restListeners.delete(listener)
  }

  if (getCurrentInstance()) onBeforeUnmount(() => globalThis.cancelAnimationFrame?.(frame))

  return { value, target, setTarget, impulse, onRest, get velocity() { return velocity }, get resting() { return resting } }
}
