/** Converts the API's metres, seconds and kilograms into what the athlete reads. */
import { EnduranceSport, Units } from './models';

const METRES = { mi: 1609.344, km: 1000, yd: 0.9144, m: 1 };
const KG_PER_LB = 0.45359237;

export function distanceUnit(sport: EnduranceSport, units: Units): keyof typeof METRES {
  if (sport === 'swim') return units === 'imperial' ? 'yd' : 'm';
  return units === 'imperial' ? 'mi' : 'km';
}

export function toDisplayDistance(sport: EnduranceSport, metres: number, units: Units): number {
  return metres / METRES[distanceUnit(sport, units)];
}

export function toMetres(sport: EnduranceSport, value: number, units: Units): number {
  return value * METRES[distanceUnit(sport, units)];
}

/** The number alone, for places that name the unit once. */
export function distanceNumber(sport: EnduranceSport, metres: number, units: Units): string {
  const value = toDisplayDistance(sport, metres, units);
  const digits = sport === 'swim' ? 0 : 1;
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export function formatDistance(sport: EnduranceSport, metres: number, units: Units): string {
  return `${distanceNumber(sport, metres, units)} ${distanceUnit(sport, units)}`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

function formatClock(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export interface Pace {
  name: 'Pace' | 'Speed';
  unit: string;
  /** Pace falls as you get faster, so its charts are drawn upside down. */
  lowerIsFaster: boolean;
  value(metres: number, seconds: number): number;
  format(value: number): string;
}

/** Swimmers use time per 100, cyclists use speed, runners use time per mile or kilometre. */
export function paceFor(sport: EnduranceSport, units: Units): Pace {
  if (sport === 'bike') {
    const unit = units === 'imperial' ? 'mph' : 'km/h';
    const metres = units === 'imperial' ? METRES.mi : METRES.km;
    return {
      name: 'Speed',
      unit,
      lowerIsFaster: false,
      value: (m, s) => m / metres / (s / 3600),
      format: (v) => v.toFixed(1),
    };
  }
  const unit = distanceUnit(sport, units);
  const per = METRES[unit] * (sport === 'swim' ? 100 : 1);
  return {
    name: 'Pace',
    unit: sport === 'swim' ? `per 100 ${unit}` : `per ${unit}`,
    lowerIsFaster: true,
    value: (m, s) => s / (m / per),
    format: formatClock,
  };
}

export function weightUnit(units: Units): string {
  return units === 'imperial' ? 'lb' : 'kg';
}

export function toDisplayWeight(kg: number, units: Units): number {
  const value = units === 'imperial' ? kg / KG_PER_LB : kg;
  return Math.round(value * 2) / 2; // plates come in halves
}

export function toKilograms(value: number, units: Units): number {
  return units === 'imperial' ? value * KG_PER_LB : value;
}
