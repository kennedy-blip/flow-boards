import { describe, expect, it } from 'vitest'
import { buildGantt, dayIndex, rescheduleTask } from '../../src/engines/ganttEngine.js'
import * as calendar from '../../src/engines/calendarEngine.js'
import { useSpringPhysics } from '../../src/composables/useSpringPhysics.js'

const cards = [
  { id: 'a', title: 'A', startDate: '2026-01-01', dueDate: '2026-01-02' },
  { id: 'b', title: 'B', startDate: '2026-01-03', dueDate: '2026-01-05', dependencies: ['a'] },
  { id: 'c', title: 'C', startDate: '2026-01-02', dueDate: '2026-01-02', dependencies: ['a'] }
]

describe('Phase 3 · synchronized view engines', () => {
  it('builds a Gantt with correct durations and critical chain', () => {
    const result = buildGantt(cards, { origin: '2026-01-01' })
    expect(result.tasks.find((task) => task.id === 'a').duration).toBe(2)
    expect(result.tasks.find((task) => task.id === 'b').duration).toBe(3)
    expect(result.cpm.valid).toBe(true)
    expect(result.cpm.criticalPath).toEqual(['a', 'b'])
    expect(result.criticalIds.has('a')).toBe(true)
    expect(result.criticalIds.has('c')).toBe(false)
  })

  it('reschedules a card while preserving duration', () => {
    const result = rescheduleTask(cards[1], 8, '2026-01-01')
    expect(result).toEqual({ startDate: '2026-01-09', dueDate: '2026-01-11' })
    expect(dayIndex(result.dueDate, '2026-01-01') - dayIndex(result.startDate, '2026-01-01')).toBe(2)
  })

  it('creates a stable six-week month matrix', () => {
    const matrix = calendar.monthMatrix(new Date(2026, 0, 15), 1)
    expect(matrix).toHaveLength(42)
    expect(matrix[0].date.getDay()).toBe(1)
    expect(matrix.filter((day) => day.inMonth)).toHaveLength(31)
    expect(new Set(matrix.map((day) => day.key)).size).toBe(42)
  })

  it('maps cards to due dates and shifts periods', () => {
    const map = calendar.cardsByDate(cards)
    expect(map.get('2026-01-05')).toHaveLength(1)
    expect(calendar.shiftMonth(new Date(2026, 0, 15), 1).getMonth()).toBe(1)
    expect(calendar.shiftWeek(new Date(2026, 0, 15), 1).getDate()).toBe(22)
  })

  it('exposes the custom spring integrator contract', () => {
    const spring = useSpringPhysics({ stiffness: 170, damping: 14, mass: 1, initial: 0 })
    expect(spring.value.value).toBe(0)
    spring.setTarget(10, true)
    expect(spring.value.value).toBe(10)
    expect(spring.resting).toBe(true)
  })
})
