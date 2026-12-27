import {
  formatDistance,
  formatDuration,
  paceFor,
  toDisplayWeight,
  toKilograms,
  toMetres,
} from './units';

describe('units', () => {
  it('shows swims in yards and rides in miles', () => {
    expect(formatDistance('swim', 1.2 * 1609.344, 'imperial')).toBe('2,112 yd');
    expect(formatDistance('bike', 56 * 1609.344, 'imperial')).toBe('56 mi');
    expect(formatDistance('run', 21097.5, 'metric')).toBe('21.1 km');
  });

  it('gives each sport its own kind of pace', () => {
    const swim = paceFor('swim', 'imperial');
    expect(swim.format(swim.value(toMetres('swim', 1000, 'imperial'), 1050))).toBe('1:45');
    const bike = paceFor('bike', 'imperial');
    expect(bike.format(bike.value(toMetres('bike', 20, 'imperial'), 3600))).toBe('20.0');
    const run = paceFor('run', 'imperial');
    expect(run.format(run.value(toMetres('run', 3, 'imperial'), 3 * 512))).toBe('8:32');
  });

  it('never rounds a pace up to 60 seconds', () => {
    expect(paceFor('run', 'imperial').format(539.7)).toBe('9:00');
  });

  it('gets the same weight back after storing it', () => {
    expect(toDisplayWeight(toKilograms(137.5, 'imperial'), 'imperial')).toBe(137.5);
  });

  it('writes durations in words', () => {
    expect(formatDuration(45 * 60)).toBe('45 min');
    expect(formatDuration(2 * 3600)).toBe('2 h');
    expect(formatDuration(3600 + 59.6 * 60)).toBe('2 h');
  });
});
