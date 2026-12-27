/** What the API sends and accepts. Mirrors backend/app/schemas.py and app/biomech/types.py. */

export const SPORTS = ['swim', 'bike', 'run', 'strength'] as const;
export type Sport = (typeof SPORTS)[number];
export type EnduranceSport = Exclude<Sport, 'strength'>;
export type Units = 'imperial' | 'metric';

export const SPORT_NAMES: Record<Sport, string> = {
  swim: 'Swim',
  bike: 'Bike',
  run: 'Run',
  strength: 'Strength',
};

/** Dates travel as YYYY-MM-DD strings. Use core/dates.ts to work with them. */
export type IsoDate = string;

export interface Goal {
  name: string;
  location: string;
  date: IsoDate;
  swim_m: number;
  bike_m: number;
  run_m: number;
}

export interface Me {
  name: string;
  units: Units;
  goal: Goal | null;
  training_since: IsoDate | null;
  has_sample_data: boolean;
}

export interface StrengthSet {
  exercise: string;
  reps: number;
  weight_kg: number;
}

export interface NewWorkout {
  sport: Sport;
  date: IsoDate;
  duration_s: number;
  distance_m: number | null;
  effort: number | null;
  carbs_g: number | null;
  notes: string;
  sets: StrengthSet[];
}

export interface Workout extends NewWorkout {
  id: number;
  is_sample: boolean;
}

export interface Week {
  week_start: IsoDate;
  sport: Sport;
  sessions: number;
  duration_s: number;
  distance_m: number;
}

export interface Longest {
  sport: EnduranceSport;
  date: IsoDate;
  distance_m: number;
}

export interface LiftPoint {
  date: IsoDate;
  exercise: string;
  weight_kg: number;
  reps: number;
}

export interface Macros {
  carbs_g: number;
  protein_g: number;
  fat_g: number;
}

export interface NutritionDay extends Macros {
  date: IsoDate;
  is_sample: boolean;
}

export interface Fueling {
  workout_id: number;
  date: IsoDate;
  sport: EnduranceSport;
  duration_s: number;
  carbs_g: number;
  carbs_g_per_hour: number;
}

/** x forward, y up, z to the athlete's right, in fractions of body height. */
export type Point3 = [number, number, number];
export type Frame = Record<string, Point3>;

export interface Phase {
  name: string;
  start: number;
  end: number;
  cue: string;
}

export interface AngleSeries {
  key: string;
  label: string;
  description: string;
  values: number[];
}

export interface Scene {
  ground_y: number | null;
  water_y: number | null;
  crank_center: [number, number] | null;
  crank_radius: number | null;
  saddle: [number, number] | null;
  handlebar: [number, number] | null;
  barbell: boolean;
}

export interface MovementSummary {
  id: string;
  sport: Sport;
  name: string;
}

export interface Movement extends MovementSummary {
  summary: string;
  cycle_seconds: number;
  source: 'model' | 'capture';
  source_note: string;
  phases: Phase[];
  angles: AngleSeries[];
  frames: Frame[];
  scene: Scene;
  trace: string;
}
