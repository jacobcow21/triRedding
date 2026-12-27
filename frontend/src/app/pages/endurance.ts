import { Component, computed, inject, input } from '@angular/core';
import { Bar, BarChart } from '../charts/bar-chart';
import { LineChart, LineSeries } from '../charts/line-chart';
import { Api } from '../core/api';
import { Athlete } from '../core/athlete';
import { addDays, formatDay, toDate, today, toIso } from '../core/dates';
import { EnduranceSport, Longest, Movement, SPORT_NAMES, Week, Workout } from '../core/models';
import {
  distanceUnit,
  formatDistance,
  formatDuration,
  paceFor,
  toDisplayDistance,
} from '../core/units';
import { MovementViewer } from '../movement/movement-viewer';
import { SessionTable } from '../shared/session-table';

const WEEKS = 12;
const MOVEMENT: Record<EnduranceSport, string> = {
  swim: 'freestyle',
  bike: 'pedal-stroke',
  run: 'running-stride',
};

/** Swim, bike and run share this page. The route's data says which one it is. */
@Component({
  selector: 'app-endurance',
  imports: [BarChart, LineChart, MovementViewer, SessionTable],
  template: `
    <div class="page wrap">
      <header>
        <h1>{{ name() }}</h1>
        <p class="lede">{{ intro() }}</p>
      </header>

      <div class="columns">
        <app-bar-chart
          title="Distance each week"
          [unit]="unit()"
          [series]="[{ key: 'distance', label: 'Distance', color: color() }]"
          [bars]="bars()"
          [format]="formatDistance"
        />
        @if (paceLine()[0].points.length > 1) {
          <app-line-chart
            [title]="pace().name + ' by session'"
            [subtitle]="paceHint()"
            [unit]="pace().unit"
            [series]="paceLine()"
            [flipped]="pace().lowerIsFaster"
            [xFormat]="formatX"
            [yFormat]="pace().format"
          />
        }
      </div>

      <section>
        <h2>Recent sessions</h2>
        <app-session-table [sessions]="recent()" [endurance]="sport()" />
      </section>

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
  `,
})
export class Endurance {
  /** Bound from the route's data. */
  readonly sport = input.required<EnduranceSport>();

  private readonly api = inject(Api);
  private readonly athlete = inject(Athlete);
  private readonly today = today();

  private readonly weeks = this.api.read<Week[]>(
    () => `/progress/weekly?start=${addDays(this.today, -7 * (WEEKS - 1))}&end=${this.today}`,
    [],
  );
  private readonly sessions = this.api.read<Workout[]>(
    () => `/workouts?sport=${this.sport()}&start=${addDays(this.today, -7 * WEEKS)}&limit=200`,
    [],
  );
  private readonly longest = this.api.read<Longest[]>(() => '/progress/longest', []);
  protected readonly movement = this.api.read<Movement | null>(
    () => `/movements/${MOVEMENT[this.sport()]}`,
    null,
  );

  protected readonly name = computed(() => SPORT_NAMES[this.sport()]);
  protected readonly color = computed(() => `var(--${this.sport()})`);
  protected readonly unit = computed(() => distanceUnit(this.sport(), this.athlete.units()));
  protected readonly pace = computed(() => paceFor(this.sport(), this.athlete.units()));
  protected readonly recent = computed(() => this.sessions.data().slice(0, 8));

  protected readonly formatX = (x: number) => formatDay(toIso(new Date(x)));
  protected readonly formatDistance = (value: number) =>
    value.toLocaleString('en-US', { maximumFractionDigits: this.sport() === 'swim' ? 0 : 1 });

  protected readonly paceHint = computed(() =>
    this.pace().lowerIsFaster
      ? `Time ${this.pace().unit}, with faster at the top`
      : 'Average over the whole session',
  );

  protected readonly intro = computed(() => {
    const [sport, units] = [this.sport(), this.athlete.units()];
    const best = this.longest.data().find((l) => l.sport === sport);
    const goal = this.athlete.goal();
    const race = goal ? ` The race is ${formatDistance(sport, goal[`${sport}_m`], units)}.` : '';
    if (!best) return `No distance logged yet.${race}`;
    return `Your longest so far is ${formatDistance(sport, best.distance_m, units)} on ${formatDay(best.date)}.${race}`;
  });

  protected readonly bars = computed<Bar[]>(() =>
    this.weeks
      .data()
      .filter((w) => w.sport === this.sport())
      .map((w) => ({
        label: formatDay(w.week_start),
        name: `Week of ${formatDay(w.week_start)}`,
        values: { distance: toDisplayDistance(this.sport(), w.distance_m, this.athlete.units()) },
        note: w.sessions
          ? `${w.sessions} ${w.sessions === 1 ? 'session' : 'sessions'}, ${formatDuration(w.duration_s)}`
          : 'No sessions',
      })),
  );

  protected readonly paceLine = computed<LineSeries[]>(() => {
    // Two sessions on one day count as one point, so the line never doubles back.
    const byDay = Map.groupBy(
      this.sessions.data().filter((w) => w.distance_m),
      (w) => w.date,
    );
    const points = [...byDay].reverse().map(([date, list]) => {
      const metres = list.reduce((sum, w) => sum + w.distance_m!, 0);
      const seconds = list.reduce((sum, w) => sum + w.duration_s, 0);
      return { x: toDate(date).getTime(), y: this.pace().value(metres, seconds) };
    });
    return [{ label: this.pace().name, color: this.color(), points }];
  });
}
