import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Athlete } from '../core/athlete';
import { today } from '../core/dates';
import { NewWorkout, Sport, SPORT_NAMES, SPORTS } from '../core/models';
import { distanceUnit, toKilograms, toMetres, weightUnit } from '../core/units';

@Component({
  selector: 'app-log-session',
  imports: [ReactiveFormsModule],
  template: `
    <div class="page wrap">
      <h1>Log a session</h1>

      <form [formGroup]="form" (ngSubmit)="save()" [attr.data-sport]="sport()">
        <div class="choices" role="group" aria-label="Sport">
          @for (s of sports; track s) {
            <button
              type="button"
              [attr.aria-pressed]="sport() === s"
              (click)="form.controls.sport.setValue(s)"
            >
              {{ names[s] }}
            </button>
          }
        </div>

        <div class="row">
          <label class="field">
            <span>Date</span>
            <input type="date" formControlName="date" [max]="today" />
          </label>
          <fieldset class="field">
            <legend>Time</legend>
            <div class="time">
              <input
                type="number"
                inputmode="numeric"
                min="0"
                max="23"
                placeholder="h"
                aria-label="Hours"
                formControlName="hours"
              />
              <input
                type="number"
                inputmode="numeric"
                min="0"
                max="59"
                placeholder="min"
                aria-label="Minutes"
                formControlName="minutes"
              />
              <input
                type="number"
                inputmode="numeric"
                min="0"
                max="59"
                placeholder="s"
                aria-label="Seconds"
                formControlName="seconds"
              />
            </div>
          </fieldset>
          @if (endurance(); as e) {
            <label class="field">
              <span>Distance ({{ e.unit }})</span>
              <input
                type="number"
                inputmode="decimal"
                min="0"
                step="any"
                formControlName="distance"
              />
            </label>
          }
          <label class="field">
            <span>Effort, 1 to 10</span>
            <input type="number" inputmode="numeric" min="1" max="10" formControlName="effort" />
          </label>
          @if (endurance()) {
            <label class="field">
              <span>Carbs during (g)</span>
              <input type="number" inputmode="decimal" min="0" formControlName="carbs" />
              <small>Gels, drink and food you took while moving</small>
            </label>
          }
        </div>

        @if (sport() === 'strength') {
          <div class="sets" formArrayName="sets">
            @for (set of form.controls.sets.controls; track set; let i = $index) {
              <div
                class="set"
                [formGroupName]="i"
                role="group"
                [attr.aria-label]="'Set ' + (i + 1)"
              >
                <label class="field">
                  <span>Exercise</span>
                  <input formControlName="exercise" list="exercises" autocomplete="off" />
                </label>
                <label class="field">
                  <span>Weight ({{ weight() }})</span>
                  <input
                    type="number"
                    inputmode="decimal"
                    min="0"
                    step="any"
                    formControlName="weight"
                  />
                </label>
                <label class="field">
                  <span>Reps</span>
                  <input type="number" inputmode="numeric" min="1" formControlName="reps" />
                </label>
                <button class="text-button" type="button" (click)="form.controls.sets.removeAt(i)">
                  Remove
                </button>
              </div>
            }
            <datalist id="exercises">
              @for (name of exercises(); track name) {
                <option [value]="name"></option>
              }
            </datalist>
            <button class="button" type="button" (click)="addSet()">Add a set</button>
          </div>
        }

        <label class="field">
          <span>Notes</span>
          <textarea rows="3" maxlength="2000" formControlName="notes"></textarea>
        </label>

        <div>
          <button class="button solid" [disabled]="saving()">Save session</button>
          @if (problem()) {
            <p class="error" role="alert">{{ problem() }}</p>
          }
        </div>
      </form>
    </div>
  `,
  styles: `
    form {
      display: grid;
      gap: 1.75rem;
      max-width: 760px;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      margin-bottom: 0.25rem;
      font-weight: 500;
    }
    .row {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 1.25rem;
    }
    .time {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.375rem;
    }
    .sets {
      display: grid;
      gap: 1rem;
      justify-items: start;
    }
    .set {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
      width: 100%;
    }
    .set .text-button {
      min-height: 2.5rem;
    }
    .error {
      margin-top: 0.5rem;
    }
    @media (max-width: 560px) {
      .set {
        grid-template-columns: 1fr 1fr auto;
      }
      .set .field:first-child {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class LogSession {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly units = inject(Athlete).units;
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly sports = SPORTS;
  protected readonly names = SPORT_NAMES;
  protected readonly today = today();

  private readonly number = (min: number, max = Infinity) =>
    this.fb.control<number | null>(null, [Validators.min(min), Validators.max(max)]);

  private readonly newSet = (
    exercise = '',
    weight: number | null = null,
    reps: number | null = null,
  ) =>
    this.fb.group({
      exercise: [exercise, [Validators.required, Validators.maxLength(80)]],
      weight: this.fb.control<number | null>(weight, [Validators.required, Validators.min(0)]),
      reps: this.fb.control<number | null>(reps, [Validators.required, Validators.min(1)]),
    });

  protected readonly form = this.fb.group({
    sport: this.fb.control<Sport>('swim'),
    date: [this.today, Validators.required],
    hours: this.number(0, 23),
    minutes: this.number(0, 59),
    seconds: this.number(0, 59),
    distance: this.number(0),
    effort: this.number(1, 10),
    carbs: this.number(0),
    notes: '',
    sets: this.fb.array<ReturnType<typeof this.newSet>>([]),
  });

  protected readonly sport = toSignal(this.form.controls.sport.valueChanges, {
    initialValue: 'swim',
  });
  protected readonly endurance = computed(() => {
    const sport = this.sport();
    return sport === 'strength' ? null : { unit: distanceUnit(sport, this.units()) };
  });
  protected readonly weight = computed(() => weightUnit(this.units()));

  /** Names already used, so one lift doesn't end up under two spellings. */
  private readonly past = this.api.read<{ exercise: string }[]>(() => '/progress/lifts', []);
  protected readonly exercises = computed(() => [
    ...new Set(this.past.data().map((p) => p.exercise)),
  ]);

  protected readonly saving = signal(false);
  protected readonly problem = signal('');

  /** Copies the last set, since most sets repeat the one before. */
  protected addSet(): void {
    const last = this.form.controls.sets.controls.at(-1)?.getRawValue();
    this.form.controls.sets.push(this.newSet(last?.exercise, last?.weight, last?.reps));
  }

  protected async save(): Promise<void> {
    const f = this.form.getRawValue();
    const seconds = (f.hours ?? 0) * 3600 + (f.minutes ?? 0) * 60 + (f.seconds ?? 0);
    if (!seconds) return this.problem.set('Add how long the session took.');
    if (f.sport === 'strength' && this.form.controls.sets.invalid) {
      return this.problem.set('Every set needs an exercise, a weight and reps.');
    }
    const { sets, ...others } = this.form.controls;
    if (Object.values(others).some((control) => control.invalid)) {
      return this.problem.set('Check the date, and that every number is in range.');
    }

    const workout: NewWorkout = {
      sport: f.sport,
      date: f.date,
      duration_s: seconds,
      distance_m:
        f.sport !== 'strength' && f.distance ? toMetres(f.sport, f.distance, this.units()) : null,
      effort: f.effort,
      carbs_g: f.sport === 'strength' ? null : f.carbs,
      notes: f.notes.trim(),
      sets:
        f.sport === 'strength'
          ? f.sets.map((s) => ({
              exercise: s.exercise.trim(),
              reps: s.reps!,
              weight_kg: toKilograms(s.weight!, this.units()),
            }))
          : [],
    };

    this.saving.set(true);
    this.problem.set('');
    try {
      await this.api.write('POST', '/workouts', workout);
      await this.router.navigate(['/', f.sport]);
    } catch {
      this.problem.set("The session wasn't saved. Check the API is running and try again.");
    }
    this.saving.set(false);
  }
}
