import { describe, expect, it } from 'vitest';
import { createScanGate } from '@/core/scanGate';

describe('scan gate', () => {
  it('accepts a code with a valid check digit at once', () => {
    expect(createScanGate()('7290000066318')).toBe('7290000066318');
  });

  it('reads a short code twice, because it can be a part of a long one', () => {
    const gate = createScanGate();
    expect(gate('96385074')).toBeNull();
    expect(gate('96385074')).toBe('96385074');
  });

  it('needs two equal reads in a row for anything it cannot verify', () => {
    const gate = createScanGate();
    expect(gate('7290000066319')).toBeNull();
    expect(gate('1234567')).toBeNull();
    expect(gate('7290000066319')).toBeNull();
    expect(gate('7290000066319')).toBe('7290000066319');
    expect(gate('')).toBeNull();
  });

  it('wants a code from a bad picture twice', () => {
    const gate = createScanGate();
    expect(gate('7017157655543', false)).toBeNull();
    expect(gate('7298157655546', false)).toBeNull();
    expect(gate('7298157655546', false)).toBe('7298157655546');
  });
});
