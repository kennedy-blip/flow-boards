import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createShareCode, parseShareCode, crc32, remapSharedDocument } from '../../src/engines/shareCodes.js'
import { encodeQrMatrix } from '../../src/engines/qrEncoder.js'
import { FocusTimer, formatFocusTime } from '../../src/engines/focusTimer.js'
import { dashboardData, throughput, cycleTime } from '../../src/engines/dashboards.js'
import { createStarterDocument } from '../../src/engines/boardModel.js'

const document = createStarterDocument(new Date('2026-01-07T00:00:00Z'))
const board = document.boards.board_my_project

describe('Phase 5 · share codes and QR', () => {
  it('round-trips a checksummed board share code', () => {
    const code = createShareCode(board, document)
    expect(code.startsWith('FLOW-BOARD://v1:')).toBe(true)
    const parsed = parseShareCode(code)
    expect(parsed.board.id).toBe(board.id)
    expect(parsed.lists).toHaveLength(3)
    expect(parsed.cards).toHaveLength(3)
  })

  it('serializes reactive Vue snapshots without DataCloneError', () => {
    const code = createShareCode(reactive(board), reactive(document))
    expect(parseShareCode(code).board.title).toBe('My Project')
  })

  it('rejects corrupted share payloads', () => {
    const code = createShareCode(board, document)
    const corrupted = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')
    expect(() => parseShareCode(corrupted)).toThrow(/checksum/i)
    expect(crc32('123456789')).toBe(0xcbf43926)
  })

  it('remaps imported IDs and dependency links', () => {
    const payload = parseShareCode(createShareCode(board, document))
    payload.cards[1].dependencies = [payload.cards[0].id]
    const remapped = remapSharedDocument(payload)
    const importedCards = Object.values(remapped.cards)
    expect(Object.keys(remapped.boards)).toHaveLength(1)
    expect(importedCards[1].dependencies[0]).toBe(importedCards[0].id)
    expect(importedCards[1].id).not.toBe(payload.cards[1].id)
  })

  it('generates a real byte-mode EC-M QR matrix', () => {
    const qr = encodeQrMatrix('FLOW-BOARD://v1:test')
    expect(qr.mode).toBe('byte')
    expect(qr.errorCorrection).toBe('M')
    expect(qr.version).toBeGreaterThanOrEqual(1)
    expect(qr.cells.length).toBeGreaterThan(100)
  })
})

describe('Phase 5 · Do-Mode and analytics', () => {
  it('logs only actual focused time and enters a break', () => {
    const onWorkComplete = vi.fn()
    const timer = new FocusTimer({ workMinutes: 0.05, breakMinutes: 0.05 }, { onWorkComplete })
    timer.start()
    timer.tick(2)
    expect(onWorkComplete).not.toHaveBeenCalled()
    timer.tick(2)
    expect(onWorkComplete).toHaveBeenCalledWith(expect.objectContaining({ minutes: 0 }))
    expect(timer.state.phase).toBe('break')
    expect(timer.state.totalWorkSeconds).toBe(3)
    expect(formatFocusTime(65)).toBe('01:05')
  })

  it('does not award a full session when skipped', () => {
    const onWorkComplete = vi.fn()
    const timer = new FocusTimer({ workMinutes: 25 }, { onWorkComplete })
    timer.start(); timer.tick(10); timer.skip()
    expect(onWorkComplete).not.toHaveBeenCalled()
    expect(timer.state.phase).toBe('break')
    expect(timer.unloggedSeconds()).toBe(10)
  })

  it('takes a long break every fourth work cycle', () => {
    const timer = new FocusTimer({ workMinutes: 0.02, breakMinutes: 0.01, longBreakMinutes: 0.02, cyclesBeforeLongBreak: 4 })
    for (let cycle = 0; cycle < 4; cycle += 1) { timer.start(); timer.tick(2); if (cycle < 3) timer.skip() }
    expect(timer.state.cycle).toBe(4)
    expect(timer.state.phase).toBe('long-break')
  })

  it('computes live dashboard metrics from cards', () => {
    const cards = Object.values(document.cards)
    const data = dashboardData(board, Object.values(document.lists), cards, new Date('2026-01-07T00:00:00Z'))
    expect(data.metrics.total).toBe(3)
    expect(data.metrics.completion).toBe(33)
    expect(data.byList).toHaveLength(3)
    expect(data.throughput.buckets).toHaveLength(14)
    expect(cycleTime(cards).samples).toBe(1)
    expect(throughput(cards, 7).buckets).toHaveLength(7)
  })
})
