import { describe, expect, it } from 'vitest'
import { formatDuration } from './duration'

describe('formatDuration', () => {
  it('muotoilee minuutit', () => expect(formatDuration(45)).toBe('45 min'))
  it('muotoilee tunnit', () => expect(formatDuration(120)).toBe('2 h'))
  it('muotoilee tunnit ja minuutit', () => expect(formatDuration(90)).toBe('1 h 30 min'))
})