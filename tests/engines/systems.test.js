import { describe, expect, it } from 'vitest'
import { createBootstrapApkBytes } from '../../src/engines/apkStreamGenerator.js'
import { buildCardsCsv, buildCardsIcs } from '../../src/db/exporter.js'
import { SCHEMA, DB_NAME } from '../../src/db/schema.js'
import { sha256 } from '../../src/engines/sha256.js'
import { createStarterDocument } from '../../src/engines/boardModel.js'

const document = createStarterDocument(new Date('2026-01-07T00:00:00Z'))
const cards = Object.values(document.cards)
const lists = Object.values(document.lists)

describe('Offline vault and portable systems', () => {
  it('declares exactly five IndexedDB object stores in the required database', () => {
    expect(DB_NAME).toBe('flow_boards_db_v1')
    expect(SCHEMA.map((store) => store.name)).toEqual(['member_profile', 'boards_data', 'automations_rules', 'focus_sessions', 'offline_sync_queue'])
  })

  it('hashes Blob downloads for APK verification', async () => {
    expect(await sha256(new Blob(['abc']))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('generates a valid ZIP-structured bootstrap with honest install notes', () => {
    const bytes = createBootstrapApkBytes({ appUrl: 'https://flow-boards.example' })
    expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b)
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('README-INSTALL.txt')
    expect(text).toContain('not an installable Android APK')
    expect(text).toContain('checksum-manifest.json')
  })

  it('exports valid CSV with escaped fields', () => {
    const csv = buildCardsCsv([{ ...cards[0], title: 'Ship, "safely"' }], lists)
    expect(csv).toContain('"Ship, ""safely"""')
    expect(csv.split('\r\n')).toHaveLength(2)
    expect(csv).toContain('Estimate Hours')
  })

  it('exports valid iCalendar with CRLF records and all-day events', () => {
    const ics = buildCardsIcs(cards, new Date('2026-01-07T10:00:00Z'))
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(ics).toContain('DTSTART;VALUE=DATE:20260107')
    expect(ics).toContain('\r\n')
  })
})
