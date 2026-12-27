import { addDays, daysBetween, mondayOf, toDate, toIso } from './dates';

describe('dates', () => {
  it('stays on the same calendar day in any time zone', () => {
    expect(toIso(toDate('2026-12-21'))).toBe('2026-12-21');
  });

  it('counts days across a clock change', () => {
    expect(daysBetween('2026-12-21', '2027-05-23')).toBe(153);
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15');
  });

  it('starts weeks on Monday', () => {
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
  });
});
