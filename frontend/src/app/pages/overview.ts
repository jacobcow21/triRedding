import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PoolLanes } from '../charts/pool-lanes';
import { RaceMeters } from '../charts/race-meters';
import { Api } from '../core/api';
import { Athlete } from '../core/athlete';
import { addDays, daysBetween, formatDay, today } from '../core/dates';
import { Longest, Sport, SPORT_NAMES, Week, Workout } from '../core/models';
import { formatDistance, formatDuration } from '../core/units';

/** A build longer than this would squeeze the columns too thin to read. */
const MAX_WEEKS = 40;

@Component({
  selector: 'app-overview',
  imports: [PoolLanes, RaceMeters, RouterLink],
  template: `
    <div class="page">
      <header class="wrap">
        <h1>{{ headline() }}</h1>
        @if (goal(); as g) {
          <p class="lede">{{ g.name }} in {{ g.location }} on {{ raceDay() }}.</p>
        }
      </header>

      <app-pool-lanes
        [weeks]="weekly.data()"
        [today]="today"
        [raceDate]="ahead() ? goal()!.date : null"
        [recent]="recent()"
      />

      <div class="wrap columns">
        @if (goal(); as g) {
          <section>
            <h2>Longest session against race distance</h2>
            <app-race-meters [goal]="g" [longest]="longest.data()" [units]="athlete.units()" />
          </section>
        }
        <section>
          <h2>Last seven days</h2>
          @if (days().length) {
            <ol class="days">
              @for (d of days(); track d.date) {
                <li>
                  <span class="soft">{{ d.name }}</span>
                  <ul>
                    @for (s of d.sessions; track s.id) {
                      <li [attr.data-sport]="s.sport">
                        <a [routerLink]="'/' + s.sport"><i></i>{{ s.name }}</a> {{ s.amount }}
                      </li>
                    }
                  </ul>
                </li>
              }
            </ol>
          } @else if (sessions.ready()) {
            <p class="soft">Nothing in the last week. <a routerLink="/log">Log a session</a>.</p>
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    section {
      display: grid;
      gap: 1.25rem;
    }
    .days,
    .days ul {
      list-style: none;
    }
    .days > li {
      display: grid;
      grid-template-columns: 6.5rem 1fr;
      padding-block: 0.5rem;
      border-bottom: 1px solid var(--line);
    }
    .days i {
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 0.5rem;
      border-radius: 2px;
      background: var(--sport);
    }
    .days a {
      font-weight: 500;
      text-decoration: none;
    }
    .days a:hover {
      text-decoration: underline;
    }
  `,
})
export class Overview {
  private readonly api = inject(Api);
  protected readonly athlete = inject(Athlete);
  protected readonly goal = this.athlete.goal;
  protected readonly today = today();
  private readonly weekAgo = addDays(this.today, -6);

  protected readonly weekly = this.api.read<Week[]>(() => {
    if (!this.athlete.ready()) return undefined;
    const earliest = addDays(this.today, -7 * MAX_WEEKS);
    const since = this.athlete.trainingSince() ?? this.today;
    return `/progress/weekly?start=${since > earliest ? since : earliest}&end=${this.today}`;
  }, []);
  protected readonly longest = this.api.read<Longest[]>(() => '/progress/longest', []);
  protected readonly sessions = this.api.read<Workout[]>(
    () => `/workouts?start=${this.weekAgo}&end=${this.today}`,
    [],
  );

  private readonly daysToGo = computed(() => {
    const goal = this.goal();
    return goal ? daysBetween(this.today, goal.date) : -1;
  });
  protected readonly ahead = computed(() => this.daysToGo() >= 0);
  protected readonly raceDay = computed(() =>
    formatDay(this.goal()!.date, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
  );

  protected readonly headline = computed(() => {
    const days = this.daysToGo();
    if (days < 0) return 'Your training';
    const place = this.goal()!.location.split(',')[0] || 'race day';
    if (days === 0) return `Race day in ${place}`;
    if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} to ${place}`;
    return `${Math.round(days / 7)} weeks to ${place}`;
  });

  protected readonly recent = computed(() => {
    const seconds: Record<Sport, number> = { swim: 0, bike: 0, run: 0, strength: 0 };
    for (const w of this.sessions.data()) seconds[w.sport] += w.duration_s;
    return seconds;
  });

  protected readonly days = computed(() =>
    [...Map.groupBy(this.sessions.data(), (w) => w.date)].map(([date, sessions]) => ({
      date,
      name: date === this.today ? 'Today' : formatDay(date, { weekday: 'long' }),
      sessions: sessions.map((w) => ({
        id: w.id,
        sport: w.sport,
        name: SPORT_NAMES[w.sport],
        amount:
          w.sport !== 'strength' && w.distance_m
            ? `${formatDistance(w.sport, w.distance_m, this.athlete.units())} in ${formatDuration(w.duration_s)}`
            : formatDuration(w.duration_s),
      })),
    })),
  );
}
