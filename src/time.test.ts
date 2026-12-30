import { describe, expect, it } from 'vitest'
import { ago } from './time'

const now = Date.parse('2026-12-30T15:00:00Z')

describe('ago', () => {
  it('says how old the counts are', () => {
    expect(ago('2026-12-30T14:59:30Z', now)).toBe('just now')
    expect(ago('2026-12-30T14:20:00Z', now)).toBe('40 minutes ago')
    expect(ago('2026-12-30T14:00:00Z', now)).toBe('1 hour ago')
    expect(ago('2026-12-30T07:30:00Z', now)).toBe('8 hours ago')
    expect(ago('2026-12-29T07:30:00Z', now)).toBe('yesterday')
    expect(ago('2026-12-26T07:30:00Z', now)).toBe('4 days ago')
  })
  it('never goes negative when clocks disagree', () => {
    expect(ago('2026-12-30T15:05:00Z', now)).toBe('just now')
  })
})
