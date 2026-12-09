import { describe, expect, it } from 'vitest'
import { computeCriticalPath } from '../../src/engines/criticalPathMirror.js'
import { parseTaskNl } from '../../src/engines/taskIntelligenceMirror.js'

describe('Performance budgets', () => {
  it('computes CPM for 1,000 tasks well under the 100 ms budget in the JS fallback', () => {
    const tasks = Array.from({ length: 1000 }, (_, index) => ({ id: `t${index}`, duration: 1, dependencies: index ? [{ id: `t${index - 1}`, type: 'FS', lag: 0 }] : [] }))
    const started = performance.now()
    const result = computeCriticalPath(tasks)
    const elapsed = performance.now() - started
    expect(result.valid).toBe(true)
    expect(result.duration).toBe(1000)
    expect(elapsed).toBeLessThan(100)
  })

  it('parses natural language in under 10 ms', () => {
    const started = performance.now()
    for (let index = 0; index < 100; index += 1) parseTaskNl('Design login with Maya next Friday 3h #urgent', { baseDate: '2026-01-07' })
    expect((performance.now() - started) / 100).toBeLessThan(10)
  })
})
