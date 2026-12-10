import { describe, expect, it } from 'vitest'
import { normalizeCalendarToken } from './calendar-token'

describe('normalizeCalendarToken', () => {
  it('accepts a calendar token with or without the .ics suffix', () => {
    expect(normalizeCalendarToken('abc123')).toBe('abc123')
    expect(normalizeCalendarToken('abc123.ics')).toBe('abc123')
  })

  it('rejects empty, malformed, or oversized route segments', () => {
    expect(normalizeCalendarToken('.ics')).toBeNull()
    expect(normalizeCalendarToken('abc.ics/other')).toBeNull()
    expect(normalizeCalendarToken('x'.repeat(65))).toBeNull()
  })
})
