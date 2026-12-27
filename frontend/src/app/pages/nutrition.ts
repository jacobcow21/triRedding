import { Component, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Bar, BarChart, BarSeries } from '../charts/bar-chart';
import { Api } from '../core/api';
import { addDays, formatDay, today } from '../core/dates';
import { Fueling, NutritionDay, SPORT_NAMES } from '../core/models';
import { formatDuration } from '../core/units';

const DAYS = 28;
/** Energy per gram, which puts all three on one scale. */
const KCAL = { carbs: 4, protein: 4, fat: 9 };

const MACROS: BarSeries[] = [
  { key: 'carbs', label: 'Carbs', color: 'var(--carbs)' },
  { key: 'protein', label: 'Protein', color: 'var(--protein)' },
  { key: 'fat', label: 'Fat', color: 'var(--fat)' },
];

const FUEL: BarSeries[] = [
  { key: 'bike', label: 'Bike', color: 'var(--bike)' },
  { key: 'run', label: 'Run', color: 'var(--run)' },
  { key: 'swim', label: 'Swim', color: 'var(--swim)' },
];

@Component({
  selector: 'app-nutrition',
  imports: [BarChart, ReactiveFormsModule],
  template: `
    <div class="page wrap">
      <header>
        <h1>Nutrition</h1>
        <p class="lede">
          Two questions: how you eat day to day, and how well you fuel the long sessions.
        </p>
      </header>

      <app-bar-chart
        title="Energy each day"
        subtitle="Last four weeks. Days with nothing logged are blank."
        unit="kcal"
        category="Day"
        [series]="macros"
        [bars]="dayBars()"
        [height]="260"
      />

      <div class="columns">
        @if (fuelBars().length) {
          <app-bar-chart
            title="Carbs per hour in long sessions"
            subtitle="Sessions of 75 minutes or more where you logged carbs."
            unit="g per hour"
            category="Session"
            [series]="fuelSeries()"
            [bars]="fuelBars()"
          />
        } @else if (fueling.ready()) {
          <section>
            <h3>Carbs per hour in long sessions</h3>
            <p class="soft">
              Log a session of 75 minutes or more with the carbs you took, and it shows up here.
            </p>
          </section>
        }

        <section>
          <h2>Log a day</h2>
          <form [formGroup]="form" (ngSubmit)="save()">
            <label class="field wide">
              <span>Day</span>
              <input type="date" formControlName="date" [max]="today" />
            </label>
            <label class="field">
              <span>Carbs (g)</span>
              <input type="number" inputmode="decimal" min="0" formControlName="carbs_g" />
            </label>
            <label class="field">
              <span>Protein (g)</span>
              <input type="number" inputmode="decimal" min="0" formControlName="protein_g" />
            </label>
            <label class="field">
              <span>Fat (g)</span>
              <input type="number" inputmode="decimal" min="0" formControlName="fat_g" />
            </label>
            <div class="wide">
              <button class="button solid" [disabled]="saving()">
                {{ existing() ? 'Replace day' : 'Save day' }}
              </button>
              <p role="status" [class.error]="problem()">{{ message() }}</p>
            </div>
          </form>
        </section>
      </div>
    </div>
  `,
  styles: `
    section {
      display: grid;
      gap: 1rem;
    }
    form {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem;
    }
    .wide {
      grid-column: 1 / -1;
    }
    [role='status'] {
      min-height: 1.5em;
      margin-top: 0.5rem;
    }
  `,
})
export class Nutrition {
  private readonly api = inject(Api);
  protected readonly today = today();
  private readonly start = addDays(this.today, -(DAYS - 1));

  protected readonly macros = MACROS;
  private readonly days = this.api.read<NutritionDay[]>(
    () => `/nutrition/days?start=${this.start}&end=${this.today}`,
    [],
  );
  protected readonly fueling = this.api.read<Fueling[]>(() => '/nutrition/fueling', []);

  protected readonly dayBars = computed<Bar[]>(() => {
    const logged = new Map(this.days.data().map((d) => [d.date, d]));
    return Array.from({ length: DAYS }, (_, i) => {
      const date = addDays(this.start, i);
      const d = logged.get(date);
      const values: Bar['values'] = d
        ? {
            carbs: d.carbs_g * KCAL.carbs,
            protein: d.protein_g * KCAL.protein,
            fat: d.fat_g * KCAL.fat,
          }
        : {};
      return {
        label: formatDay(date),
        values,
        note: d
          ? `${d.carbs_g} g carbs, ${d.protein_g} g protein, ${d.fat_g} g fat`
          : 'Nothing logged',
      };
    });
  });

  private readonly fuelSessions = computed(() => this.fueling.data().slice(-16));
  protected readonly fuelSeries = computed(() =>
    FUEL.filter((s) => this.fuelSessions().some((f) => f.sport === s.key)),
  );
  protected readonly fuelBars = computed<Bar[]>(() =>
    this.fuelSessions().map((f) => ({
      label: formatDay(f.date),
      name: `${SPORT_NAMES[f.sport]}, ${formatDay(f.date)}`,
      values: { [f.sport]: f.carbs_g_per_hour },
      note: `${f.carbs_g} g over ${formatDuration(f.duration_s)}`,
    })),
  );

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly grams = () =>
    this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]);
  protected readonly form = this.fb.group({
    date: [this.today, Validators.required],
    carbs_g: this.grams(),
    protein_g: this.grams(),
    fat_g: this.grams(),
  });

  private readonly chosenDay = signal(this.today);
  /** The day being edited, if it already has numbers. */
  protected readonly existing = computed(() =>
    this.days.data().find((d) => d.date === this.chosenDay()),
  );

  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly problem = signal(false);

  constructor() {
    const { date, ...amounts } = this.form.controls;
    const untouch = () => Object.values(amounts).forEach((control) => control.markAsPristine());

    date.valueChanges.subscribe((day) => {
      untouch();
      this.chosenDay.set(day);
    });
    // Picking a day shows what's logged for it, or clears the last day's numbers. It never
    // overwrites something being typed.
    effect(() => {
      this.chosenDay();
      const day = this.existing();
      if (Object.values(amounts).some((control) => control.dirty)) return;
      amounts.carbs_g.setValue(day?.carbs_g ?? null);
      amounts.protein_g.setValue(day?.protein_g ?? null);
      amounts.fat_g.setValue(day?.fat_g ?? null);
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.say('Fill in the day and all three amounts.', true);
      return;
    }
    const { date, ...macros } = this.form.getRawValue();
    this.saving.set(true);
    try {
      await this.api.write('PUT', `/nutrition/days/${date}`, macros);
      this.say(`Saved ${formatDay(date)}.`);
    } catch {
      this.say("That day wasn't saved. Check the API is running and try again.", true);
    }
    this.saving.set(false);
  }

  private say(text: string, problem = false): void {
    this.message.set(text);
    this.problem.set(problem);
  }
}
