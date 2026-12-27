import { Component, computed, input } from '@angular/core';
import { scaleLinear, scaleTime } from 'd3-scale';
import { curveLinear, curveMonotoneX, line } from 'd3-shape';
import { ChartBase } from './chart-base';

export interface LinePoint {
  /** A timestamp when `time` is on, otherwise any number. */
  x: number;
  y: number;
}

export interface LineSeries {
  label: string;
  color: string;
  points: LinePoint[];
}

const MARGIN = { top: 12, right: 18, bottom: 26, left: 44 };

/** One or more lines on a single shared scale. */
@Component({
  selector: 'app-line-chart',
  template: `
    <figure class="chart">
      <figcaption>
        <h3>{{ title() }}</h3>
        @if (subtitle()) {
          <p class="soft">{{ subtitle() }}</p>
        }
        @if (series().length > 1) {
          <div class="legend">
            @for (s of series(); track s.label) {
              <span><i [style.background]="s.color"></i>{{ s.label }}</span>
            }
          </div>
        }
      </figcaption>

      <svg
        [attr.height]="height()"
        tabindex="0"
        role="img"
        [attr.aria-label]="title() + '. Use the arrow keys to read each point.'"
        (keydown)="onKey($event)"
        (blur)="active.set(null)"
        (pointermove)="onMove($event)"
        (pointerleave)="active.set(null)"
      >
        <rect [attr.width]="width()" [attr.height]="height()" fill="transparent" />
        @for (tick of yTicks(); track $index) {
          <line
            class="grid"
            [attr.x1]="left"
            [attr.x2]="width()"
            [attr.y1]="y()(tick)"
            [attr.y2]="y()(tick)"
          />
          <text [attr.x]="left - 8" [attr.y]="y()(tick)" dy="0.32em" text-anchor="end">
            {{ yFormat()(tick) }}
          </text>
        }
        @for (tick of xTicks(); track $index) {
          <text [attr.x]="x()(tick)" [attr.y]="height() - 6" text-anchor="middle">
            {{ xFormat()(tick) }}
          </text>
        }
        @if (reading(); as r) {
          <line
            class="cross"
            [attr.x1]="r.at"
            [attr.x2]="r.at"
            [attr.y1]="top"
            [attr.y2]="bottom()"
          />
        }
        @if (playhead() !== null) {
          <line
            class="playhead"
            [attr.x1]="x()(playhead()!)"
            [attr.x2]="x()(playhead()!)"
            [attr.y1]="top"
            [attr.y2]="bottom()"
          />
        }
        @for (s of drawn(); track s.label) {
          <path class="line" [attr.d]="s.path" [style.stroke]="s.color" />
          @if (s.end; as end) {
            <circle
              class="dot"
              r="5"
              [attr.cx]="end.cx"
              [attr.cy]="end.cy"
              [style.fill]="s.color"
            />
          }
        }
        @if (reading(); as r) {
          @for (row of r.rows; track row.label) {
            <circle
              class="dot"
              r="5"
              [attr.cx]="r.at"
              [attr.cy]="row.cy"
              [style.fill]="row.color"
            />
          }
        }
      </svg>

      @if (reading(); as r) {
        <div class="tooltip" [style]="tooltipStyle(r.at)">
          <div class="soft">{{ xFormat()(r.x) }}</div>
          @for (row of r.rows; track row.label) {
            <div>
              <i [style.background]="row.color"></i><strong>{{ yFormat()(row.y) }}</strong>
              {{ unit() }}
              @if (series().length > 1) {
                <span class="soft">{{ row.label.toLowerCase() }}</span>
              }
            </div>
          }
        </div>
      }

      @if (table()) {
        <details class="as-table">
          <summary>Show as a table</summary>
          <div tabindex="0" role="region" [attr.aria-label]="title()">
            <table>
              <thead>
                <tr>
                  <th>{{ category() }}</th>
                  @for (s of series(); track s.label) {
                    <th class="num">{{ s.label }}{{ unit() ? ' (' + unit() + ')' : '' }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of tableRows(); track row.x) {
                  <tr>
                    <td>{{ xFormat()(row.x) }}</td>
                    @for (y of row.ys; track $index) {
                      <td class="num">{{ y === undefined ? '' : yFormat()(y) }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </details>
      }
    </figure>
  `,
  styles: `
    .line {
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .dot {
      stroke: var(--page);
      stroke-width: 2;
    }
    .cross {
      stroke: var(--ink-faint);
    }
    .playhead {
      stroke: var(--ink);
      stroke-width: 1.5;
    }
  `,
})
export class LineChart extends ChartBase {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly unit = input('');
  /** Heading for the first column of the table. */
  readonly category = input('Date');
  readonly series = input.required<LineSeries[]>();
  readonly xFormat = input<(x: number) => string>(String);
  readonly yFormat = input<(y: number) => string>((v) => v.toLocaleString('en-US'));
  /** Treat x as dates, so ticks land on whole days, weeks or months. */
  readonly time = input(true);
  /** Draw small values at the top. Used for pace, where lower is faster. */
  readonly flipped = input(false);
  /** Draws a vertical marker, such as the current moment of an animation. */
  readonly playhead = input<number | null>(null);
  readonly endDots = input(true);
  readonly table = input(true);
  readonly height = input(220);

  protected readonly left = MARGIN.left;
  protected readonly top = MARGIN.top;
  protected readonly bottom = computed(() => this.height() - MARGIN.bottom);

  private readonly xs = computed(() =>
    [...new Set(this.series().flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b),
  );

  protected readonly x = computed(() => {
    const xs = this.xs();
    const domain = xs.length ? [xs[0], xs[xs.length - 1]] : [0, 1];
    const range = [MARGIN.left, this.width() - MARGIN.right];
    const scale = this.time()
      ? scaleTime().domain(domain).range(range)
      : scaleLinear().domain(domain).range(range);
    return (value: number) => scale(value);
  });

  protected readonly xTicks = computed(() => {
    const xs = this.xs();
    if (!xs.length) return [];
    if (xs.length === 1) return xs;
    const domain = [xs[0], xs[xs.length - 1]];
    const count = Math.max(2, Math.floor(this.width() / 110));
    const ticks = this.time()
      ? scaleTime().domain(domain).ticks(count).map(Number)
      : scaleLinear().domain(domain).ticks(count);
    // Over a few days, d3 steps by hours and would print the same date twice.
    const label = this.xFormat();
    return ticks.filter((tick, i) => i === 0 || label(tick) !== label(ticks[i - 1]));
  });

  protected readonly y = computed(() => {
    const ys = this.series().flatMap((s) => s.points.map((p) => p.y));
    const [low, high] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 1];
    const room = (high - low || Math.abs(high) || 1) * 0.1;
    const floor = low >= 0 ? Math.max(0, low - room) : low - room;
    const domain = [floor, high + room];
    return scaleLinear()
      .domain(this.flipped() ? domain.reverse() : domain)
      .nice(4)
      .range([this.bottom(), MARGIN.top]);
  });

  protected readonly yTicks = computed(() => this.y().ticks(4));

  protected readonly drawn = computed(() => {
    const [x, y] = [this.x(), this.y()];
    const draw = line<LinePoint>(
      (p) => x(p.x),
      (p) => y(p.y),
    ).curve(this.time() ? curveLinear : curveMonotoneX);
    return this.series().map((s) => {
      const last = s.points.at(-1);
      return {
        label: s.label,
        color: s.color,
        path: draw(s.points) ?? '',
        end: last && this.endDots() ? { cx: x(last.x), cy: y(last.y) } : null,
      };
    });
  });

  protected readonly tableRows = computed(() => {
    const lookups = this.series().map((s) => new Map(s.points.map((p) => [p.x, p.y])));
    return this.xs().map((x) => ({ x, ys: lookups.map((lookup) => lookup.get(x)) }));
  });

  protected readonly reading = computed(() => {
    const index = this.active();
    const x = index === null ? undefined : this.xs()[index];
    if (x === undefined) return null;
    const rows = this.series().flatMap((s) => {
      const point = s.points.find((p) => p.x === x);
      return point ? [{ label: s.label, color: s.color, y: point.y, cy: this.y()(point.y) }] : [];
    });
    return { x, at: this.x()(x), rows };
  });

  protected override pointCount(): number {
    return this.xs().length;
  }

  protected onMove(event: PointerEvent): void {
    const pointer = event.clientX - (event.currentTarget as Element).getBoundingClientRect().left;
    const x = this.x();
    let best: number | null = null;
    let bestGap = Infinity;
    this.xs().forEach((value, i) => {
      const gap = Math.abs(x(value) - pointer);
      if (gap < bestGap) [best, bestGap] = [i, gap];
    });
    this.active.set(best);
  }
}
