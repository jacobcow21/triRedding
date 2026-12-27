import { Component, computed, inject } from '@angular/core';
import { Bar, BarChart } from '../charts/bar-chart';
import { LineChart } from '../charts/line-chart';
import { Api } from '../core/api';
import { Athlete } from '../core/athlete';
import { addDays, formatDay, mondayOf, toDate, today, toIso } from '../core/dates';
import { LiftPoint, Movement, Workout } from '../core/models';
import { formatDuration, toDisplayWeight, weightUnit } from '../core/units';
import { MovementViewer } from '../movement/movement-viewer';
import { SessionTable } from '../shared/session-table';

const WEEKS = 12;

@Component({
  selector: 'app-strength',
  imports: [BarChart, LineChart, MovementViewer, SessionTable],
  template: `
    <div class="page wrap">
      <header>
        <h1>Strength</h1>
        <p class="lede">The heaviest set of each lift, every time you did it.</p>
      </header>

      @if (lifts().length) {
        <section class="lifts" aria-label="Lifts">
          @for (lift of lifts(); track lift.name) {
            <app-line-chart
              [title]="lift.name"
              [subtitle]="lift.latest"
              [unit]="unit()"
              [series]="lift.series"
              [xFormat]="formatX"
              [height]="150"
            />
          }
        </section>
      }

      <div class="columns">
        <app-bar-chart
          title="Sets each week"
          unit="sets"
          [whole]="true"
          [series]="[{ key: 'sets', label: 'Sets', color: 'var(--strength)' }]"
          [bars]="bars()"
        />
        <section>
          <h2>Recent sessions</h2>
          <app-session-table [sessions]="recent()" />
        </section>
      </div>

      @if (movement.data(); as m) {
        <section>
          <h2>{{ m.name }}</h2>
          <app-movement-viewer [movement]="m" [compact]="true" />
        </section>
      }
    </div>
  `,
  styles: `
    section {
      display: grid;
      gap: 1rem;
      min-width: 0;
    }
    .lifts {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
      gap: 2.5rem 3rem;
    }
    .lifts > * {
      min-width: 0;
    }
  `,
})
export class Strength {
  private readonly api = inject(Api);
  private readonly units = inject(Athlete).units;
  private readonly today = today();
  private readonly firstWeek = mondayOf(addDays(this.today, -7 * (WEEKS - 1)));

  private readonly points = this.api.read<LiftPoint[]>(() => '/progress/lifts', []);
  private readonly sessions = this.api.read<Workout[]>(
    () => `/workouts?sport=strength&start=${this.firstWeek}&limit=200`,
    [],
  );
  protected readonly movement = this.api.read<Movement | null>(() => '/movements/back-squat', null);

  protected readonly unit = computed(() => weightUnit(this.units()));
  protected readonly recent = computed(() => this.sessions.data().slice(0, 4));
  protected readonly formatX = (x: number) => formatDay(toIso(new Date(x)));

  protected readonly lifts = computed(() =>
    [...Map.groupBy(this.points.data(), (p) => p.exercise)].map(([name, points]) => {
      const last = points[points.length - 1];
      const line = points.map((p) => ({
        x: toDate(p.date).getTime(),
        y: toDisplayWeight(p.weight_kg, this.units()),
      }));
      return {
        name,
        latest: `${toDisplayWeight(last.weight_kg, this.units())} ${this.unit()} for ${last.reps} on ${formatDay(last.date)}`,
        series: [{ label: 'Top set', color: 'var(--strength)', points: line }],
      };
    }),
  );

  protected readonly bars = computed<Bar[]>(() => {
    const byWeek = Map.groupBy(this.sessions.data(), (w) => mondayOf(w.date));
    return Array.from({ length: WEEKS }, (_, i) => {
      const week = addDays(this.firstWeek, 7 * i);
      const sessions = byWeek.get(week) ?? [];
      const seconds = sessions.reduce((sum, w) => sum + w.duration_s, 0);
      return {
        label: formatDay(week),
        name: `Week of ${formatDay(week)}`,
        values: { sets: sessions.reduce((sum, w) => sum + w.sets.length, 0) },
        note: seconds ? `${formatDuration(seconds)} in total` : 'No sessions',
      };
    });
  });
}
