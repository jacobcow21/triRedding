import { Component, computed, input } from '@angular/core';
import { scaleBand, scaleLinear } from 'd3-scale';
import { addDays, formatDay, mondayOf, toDate } from '../core/dates';
import { IsoDate, Sport, SPORT_NAMES, SPORTS, Week } from '../core/models';
import { formatDuration } from '../core/units';
import { column } from './bar-chart';
import { ChartBase } from './chart-base';

const PAGE_WIDTH = 1120;
const DOING: Record<Sport, string> = {
  swim: 'swimming',
  bike: 'riding',
  run: 'running',
  strength: 'lifting',
};

/**
 * The whole build as a pool seen from above. Each sport has a lane, each week is a column, and
 * the far wall is race day, so the empty water is the time that's left.
 */
@Component({
  selector: 'app-pool-lanes',
  host: { style: 'display: block' },
  template: `
    <figure class="chart">
      <svg
        [attr.height]="height()"
        tabindex="0"
        role="img"
        aria-label="Hours trained each week in every sport, up to race day. Use the arrow keys to read each week."
        (keydown)="onKey($event)"
        (blur)="active.set(null)"
        (pointerleave)="active.set(null)"
      >
        <rect class="water" [attr.width]="width()" [attr.height]="lanesHeight()" />
        @for (rope of ropes(); track $index) {
          <line class="rope" x1="0" [attr.x2]="width()" [attr.y1]="rope" [attr.y2]="rope" />
        }

        @if (reading(); as r) {
          <rect
            class="highlight"
            [attr.x]="r.x - 2"
            [attr.width]="r.width + 4"
            [attr.height]="lanesHeight()"
          />
        }

        @for (lane of lanes(); track lane.sport) {
          <text class="lane-name" [attr.x]="gutter()" [attr.y]="lane.top + laneHeight() / 2 - 2">
            {{ lane.name }}
          </text>
          <text [attr.x]="gutter()" [attr.y]="lane.top + laneHeight() / 2 + 16">
            {{ lane.recent }}
          </text>
          <g [attr.data-sport]="lane.sport">
            @for (bar of lane.bars; track bar.week) {
              <path class="bar" [attr.d]="bar.path" />
            }
          </g>
        }

        <line
          class="today"
          [attr.x1]="todayX()"
          [attr.x2]="todayX()"
          y1="0"
          [attr.y2]="lanesHeight() + 8"
        />
        <text class="strong" [attr.x]="todayX()" [attr.y]="lanesHeight() + 24" text-anchor="middle">
          Today
        </text>

        @if (raceDate()) {
          <rect class="wall" [attr.x]="right()" y="0" width="5" [attr.height]="lanesHeight() + 8" />
          <text
            class="strong"
            [attr.x]="right() + 5"
            [attr.y]="lanesHeight() + 24"
            text-anchor="end"
          >
            Race day
          </text>
        }
        @for (month of months(); track month.x) {
          <text [attr.x]="month.x" [attr.y]="lanesHeight() + 24" text-anchor="middle">
            {{ month.label }}
          </text>
        }

        @for (slot of slots(); track slot.week) {
          <rect
            [attr.x]="slot.x"
            [attr.width]="slot.width"
            [attr.height]="lanesHeight()"
            fill="transparent"
            (pointerenter)="active.set($index)"
          />
        }
      </svg>

      @if (reading(); as r) {
        <div class="tooltip" [style]="tooltipStyle(r.x + r.width / 2)">
          <div class="soft">Week of {{ day(r.week) }}</div>
          @for (row of r.rows; track row.sport) {
            <div [attr.data-sport]="row.sport">
              <i style="background: var(--sport)"></i><strong>{{ duration(row.seconds) }}</strong>
              <span class="soft"> {{ names[row.sport].toLowerCase() }}</span>
            </div>
          }
        </div>
      }

      <div class="wrap">
        <p class="soft">
          Each column is one week and its height is time trained.
          @if (tallest(); as t) {
            The tallest is {{ duration(t.duration_s) }} of {{ doing[t.sport] }}.
          }
          Under each name is the last seven days.
        </p>
        <details class="as-table">
          <summary>Show as a table</summary>
          <div tabindex="0" role="region" aria-label="Time trained each week">
            <table>
              <thead>
                <tr>
                  <th>Week of</th>
                  @for (sport of sports; track sport) {
                    <th class="num">{{ names[sport] }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of tableRows(); track row.week) {
                  <tr>
                    <td>{{ day(row.week) }}</td>
                    @for (s of row.seconds; track $index) {
                      <td class="num">{{ duration(s) }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </figure>
  `,
  styles: `
    .water {
      fill: var(--water);
    }
    /* Floats on a lane rope. A picture of a pool, not a gridline. */
    .rope {
      stroke: var(--rope);
      stroke-width: 3;
      stroke-dasharray: 10 3;
    }
    .bar {
      fill: var(--sport);
    }
    .highlight {
      fill: var(--page);
      opacity: 0.55;
    }
    .wall {
      fill: var(--ink);
    }
    .today {
      stroke: var(--ink);
      stroke-width: 1.5;
    }
    .chart text.lane-name {
      fill: var(--ink);
      font: 600 1.25rem var(--font-condensed);
    }
    .chart text.strong {
      fill: var(--ink);
      font-weight: 600;
    }
    .wrap {
      margin-top: 0.75rem;
    }
  `,
})
export class PoolLanes extends ChartBase {
  readonly weeks = input.required<Week[]>();
  readonly today = input.required<IsoDate>();
  readonly raceDate = input<IsoDate | null>(null);
  /** Seconds trained in the last seven days. */
  readonly recent = input.required<Record<Sport, number>>();

  protected readonly sports = SPORTS;
  protected readonly names = SPORT_NAMES;
  protected readonly doing = DOING;
  protected readonly duration = formatDuration;
  protected readonly day = (iso: IsoDate) => formatDay(iso);

  private readonly narrow = computed(() => this.width() < 640);
  protected readonly laneHeight = computed(() => (this.narrow() ? 58 : 72));
  protected readonly lanesHeight = computed(() => this.laneHeight() * SPORTS.length);
  protected readonly height = computed(() => this.lanesHeight() + 34);
  protected readonly gutter = computed(() => Math.max(20, (this.width() - PAGE_WIDTH) / 2));
  protected readonly right = computed(() => this.width() - this.gutter() - 5);
  protected readonly ropes = computed(() =>
    SPORTS.slice(1).map((_, i) => (i + 1) * this.laneHeight()),
  );

  private readonly weekStarts = computed(() => {
    const starts = [...new Set(this.weeks().map((w) => w.week_start))].sort();
    if (!starts.length) starts.push(mondayOf(this.today()));
    const end = mondayOf(this.raceDate() ?? this.today());
    while (starts[starts.length - 1] < end) starts.push(addDays(starts[starts.length - 1], 7));
    return starts;
  });

  private readonly x = computed(() =>
    scaleBand<IsoDate>()
      .domain(this.weekStarts())
      .range([this.gutter() + (this.narrow() ? 78 : 116), this.right()])
      .paddingInner(0.3)
      .paddingOuter(0.4),
  );

  protected readonly tallest = computed(() => {
    const [first, ...rest] = this.weeks();
    const most = rest.reduce((a, b) => (b.duration_s > a.duration_s ? b : a), first);
    return most?.duration_s ? most : null;
  });

  protected readonly lanes = computed(() => {
    const x = this.x();
    const lane = this.laneHeight();
    // One scale for all four lanes, so their columns can be compared.
    const h = scaleLinear()
      .domain([0, this.tallest()?.duration_s ?? 1])
      .range([0, lane - 14]);
    const width = Math.min(24, x.bandwidth());
    return SPORTS.map((sport, i) => {
      const top = i * lane;
      const recent = this.recent()[sport];
      return {
        sport,
        top,
        name: SPORT_NAMES[sport],
        recent: recent ? formatDuration(recent) : 'None',
        bars: this.weeks()
          .filter((w) => w.sport === sport && w.duration_s > 0)
          .map((w) => {
            const tall = Math.max(2, h(w.duration_s));
            const left = x(w.week_start)! + (x.bandwidth() - width) / 2;
            const base = top + lane - 2;
            const radius = Math.min(4, tall, width / 2);
            return { week: w.week_start, path: column(left, base - tall, width, tall, radius) };
          }),
      };
    });
  });

  protected readonly slots = computed(() => {
    const x = this.x();
    return this.weekStarts().map((week) => ({ week, x: x(week)!, width: x.bandwidth() }));
  });

  protected readonly todayX = computed(() => {
    const x = this.x();
    const start = x(mondayOf(this.today())) ?? this.gutter();
    const weekday = (toDate(this.today()).getDay() + 6) % 7;
    return start + (weekday / 7) * x.bandwidth();
  });

  protected readonly months = computed(() => {
    const x = this.x();
    const placed: { x: number; label: string }[] = [];
    const taken = [this.todayX(), ...(this.raceDate() ? [this.right() - 24] : [])];
    this.weekStarts().forEach((week, i, all) => {
      if (i > 0 && all[i - 1].slice(0, 7) === week.slice(0, 7)) return;
      const at = x(week)! + x.bandwidth() / 2;
      if ([...taken, ...placed.map((m) => m.x)].some((other) => Math.abs(other - at) < 46)) return;
      placed.push({ x: at, label: formatDay(week, { month: 'short' }) });
    });
    return placed;
  });

  protected readonly tableRows = computed(() => {
    const seconds = new Map(this.weeks().map((w) => [w.week_start + w.sport, w.duration_s]));
    return [...new Set(this.weeks().map((w) => w.week_start))].map((week) => ({
      week,
      seconds: SPORTS.map((sport) => seconds.get(week + sport) ?? 0),
    }));
  });

  protected readonly reading = computed(() => {
    const index = this.active();
    const slot = index === null ? undefined : this.slots()[index];
    if (!slot) return null;
    const rows = SPORTS.map((sport) => ({
      sport,
      seconds:
        this.weeks().find((w) => w.week_start === slot.week && w.sport === sport)?.duration_s ?? 0,
    }));
    return { ...slot, rows };
  });

  protected override pointCount(): number {
    return this.slots().length;
  }
}
