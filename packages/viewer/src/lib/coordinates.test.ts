import { describe, expect, it } from 'vitest';
import { formatCoordinates } from './coordinates';

describe('formatCoordinates', () => {
  it('carries rounded seconds into the minutes', () => {
    expect(formatCoordinates(0, 10.0833333, 'dms', 4)).toContain('10° 5′ 0″ N');
    expect(formatCoordinates(-56.5, 0, 'dms', 4)).toContain('56° 30′ 0″ W');
  });
});
