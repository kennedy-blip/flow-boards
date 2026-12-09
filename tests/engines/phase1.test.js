import { describe, expect, it } from 'vitest'
import vectors from '../fixtures/golden-vectors.json'
import { computeCriticalPath } from '../../src/engines/criticalPathMirror.js'
import { parseTaskNl } from '../../src/engines/taskIntelligenceMirror.js'
import { rebalanceWorkload } from '../../src/engines/workloadMirror.js'
import { runAutomations } from '../../src/engines/automationMirror.js'
import { CRDT, createCRDTFromDocument } from '../../src/engines/crdtSync.js'
import { createStarterDocument } from '../../src/engines/boardModel.js'

describe('Phase 1 · PM math parity contracts', () => {
  it('computes hand-verified CPM values and critical chain', () => {
    const result = computeCriticalPath(vectors.criticalPath.input)
    expect(result.valid).toBe(true)
    expect(result.duration).toBe(vectors.criticalPath.expected.duration)
    expect(result.criticalPath).toEqual(vectors.criticalPath.expected.criticalPath)
    for (const [id, timing] of Object.entries(vectors.criticalPath.expected.tasks)) {
      expect(result.taskMap[id]).toMatchObject(timing)
    }
  })

  it('flags dependency cycles', () => {
    const result = computeCriticalPath([
      { id: 'a', duration: 1, dependencies: ['b'] },
      { id: 'b', duration: 1, dependencies: ['a'] }
    ])
    expect(result.valid).toBe(false)
    expect(result.error).toMatch(/cycle/i)
  })

  it('supports generalized SS/FF/SF relationships and lags', () => {
    const result = computeCriticalPath([
      { id: 'a', duration: 3 },
      { id: 'b', duration: 2, dependencies: [{ id: 'a', type: 'SS', lag: 1 }] },
      { id: 'c', duration: 1, dependencies: [{ id: 'b', type: 'FF', lag: 2 }] }
    ])
    expect(result.valid).toBe(true)
    expect(result.taskMap.b.ES).toBe(1)
    expect(result.taskMap.c.EF).toBe(5)
  })

  it('parses natural language into a complete card draft', () => {
    const result = parseTaskNl(vectors.naturalLanguage.input, { baseDate: vectors.naturalLanguage.baseDate })
    expect(result).toMatchObject({
      title: vectors.naturalLanguage.expected.title,
      assignee: vectors.naturalLanguage.expected.assignee,
      dueDate: vectors.naturalLanguage.expected.dueDate,
      estimateHours: vectors.naturalLanguage.expected.estimateHours
    })
    expect(result.labels.map((label) => label.name)).toContain(vectors.naturalLanguage.expected.label)
  })

  it('understands recurrence, relative dates, priority and working-day estimates', () => {
    const result = parseTaskNl('@Maya Plan launch in 3 days 2d !urgent every Monday #ops', { baseDate: '2026-01-07' })
    expect(result.assignee).toBe('Maya')
    expect(result.dueDate).toBe('2026-01-10')
    expect(result.estimateHours).toBe(16)
    expect(result.priority).toBe('urgent')
    expect(result.recurrence).toEqual({ frequency: 'weekly', interval: 1, weekday: 1 })
  })

  it('reduces workload variance without moving a critical task into the past', () => {
    const result = rebalanceWorkload(vectors.workload.input, { today: vectors.workload.today })
    expect(result.moves.length).toBeGreaterThanOrEqual(vectors.workload.expected.movesAtLeast)
    expect(result.variance).toBeLessThan(result.originalVariance)
    for (const move of result.moves) {
      if (move.float === 0) expect(move.startDate >= vectors.workload.expected.criticalStartsNotBefore).toBe(true)
    }
  })

  it('never assigns a task to an unqualified member', () => {
    const result = rebalanceWorkload({
      members: [{ id: 'a', capacityPerDay: 4, skills: ['design'] }, { id: 'b', capacityPerDay: 4, skills: ['code'] }],
      tasks: [{ id: 't', assignee: 'a', estimateHours: 20, requiredSkills: ['design'], float: 2 }]
    }, { today: '2026-01-07' })
    expect(result.moves).toHaveLength(0)
  })

  it('executes automations and emits a truthful run log', () => {
    const result = runAutomations([vectors.automation.rule], {
      card: vectors.automation.card, event: vectors.automation.event, now: new Date('2026-01-07T10:00:00Z')
    })
    expect(result.card.listId).toBe(vectors.automation.expected.listId)
    expect(result.card.labels).toEqual(vectors.automation.expected.labels)
    expect(result.logs).toHaveLength(vectors.automation.expected.logs)
  })
})

describe('Phase 1 · CRDT convergence', () => {
  it('merges concurrent edits with zero loss and deterministic convergence', () => {
    const base = createCRDTFromDocument('base', createStarterDocument(new Date('2026-01-07T00:00:00Z')))
    const a = CRDT.fromSnapshot(base.snapshot(), 'device-a')
    const b = CRDT.fromSnapshot(base.snapshot(), 'device-b')
    a.setField('cards', 'card_onboarding', 'title', 'Edited on device A')
    b.setField('cards', 'card_components', 'description', 'Edited on device B')
    a.merge(b)
    b.merge(a)
    expect(a.state).toEqual(b.state)
    expect(a.getCard('card_onboarding').title).toBe('Edited on device A')
    expect(a.getCard('card_components').description).toBe('Edited on device B')
  })

  it('resolves concurrent same-field edits deterministically', () => {
    const base = createCRDTFromDocument('base', createStarterDocument(new Date('2026-01-07T00:00:00Z')))
    const a = CRDT.fromSnapshot(base.snapshot(), 'device-a')
    const b = CRDT.fromSnapshot(base.snapshot(), 'device-b')
    a.setField('cards', 'card_onboarding', 'title', 'A wins by actor tie-break')
    b.setField('cards', 'card_onboarding', 'title', 'B edit')
    a.merge(b)
    b.merge(a)
    expect(a.state).toEqual(b.state)
  })

  it('preserves ordered inserts and moves across replicas', () => {
    const doc = createStarterDocument(new Date('2026-01-07T00:00:00Z'))
    const base = createCRDTFromDocument('base', doc)
    const a = CRDT.fromSnapshot(base.snapshot(), 'a')
    const b = CRDT.fromSnapshot(base.snapshot(), 'b')
    a.createCard('list_todo', { id: 'new-a', title: 'A card' }, 'card_onboarding')
    b.createCard('list_todo', { id: 'new-b', title: 'B card' }, 'card_onboarding')
    a.moveCard('card_components', 'list_todo', 'new-a')
    a.merge(b)
    b.merge(a)
    expect(a.cardIds('list_todo')).toEqual(b.cardIds('list_todo'))
    expect(a.getCard('card_components').listId).toBe('list_todo')
  })
})
