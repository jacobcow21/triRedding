import { Component, computed, input } from '@angular/core';
import { scaleBand, scaleLinear } from 'd3-scale';
import { ChartBase } from './chart-base';

export interface BarSeries {
  key: string;
  label: string;
  /** A CSS color, normally a token such as var(--swim). */
  color: string;
}

export interface Bar {
  /** Short text for the axis. */
  label: string;
  /** Full text for the tooltip and the table. Defaults to `label`. */
  name?: string;
  /** Leave a key out when there is no value. Zero is drawn and read as a real zero. */
  values: Record<string, number>;
  /** Extra line in the tooltip. */
  note?: string;
}

const MARGIN = { top: 12, right: 0, bottom: 26, left: 44 };

/** Vertical bars over time. More than one series stacks. */
@Component({
  selector: 'app-bar-chart',
  template: `
    <figure class="chart">
      <figcaption>
        <h3>{{ title() }}</h3>
        @if (subtitle()) {
          <p class="soft">{{ subtitle() }}</p>
        }
        @if (series().length > 1) {
          <div class="legend">
            @for (s of series(); track s.key) {
              <span><i [style.background]="s.color"></i>{{ s.label }}</span>
            }
          </div>
        }
      </figcaption>

      <svg
        [attr.height]="height()"
        tabindex="0"
        role="img"
        [attr.aria-label]="title() + '. Use the arrow keys to read each bar.'"
        (keydown)="onKey($event)"
        (blur)="active.set(null)"
        (pointerleave)="active.set(null)"
      >
        @for (tick of ticks(); track $index) {
          <line
            class="grid"
            [attr.x1]="left"
            [attr.x2]="width()"
            [attr.y1]="y()(tick)"
            [attr.y2]="y()(tick)"
          />
          <text [attr.x]="left - 8" [attr.y]="y()(tick)" dy="0.32em" text-anchor="end">
            {{ format()(tick) }}
          </text>
        }
        @for (column of columns(); track $index) {
          <g [style.opacity]="active() === null || active() === $index ? 1 : 0.45">
            @for (part of column.parts; track part.key) {
              <path [attr.d]="part.path" [style.fill]="part.color" />
            }
          </g>
          @if ($index % labelEvery() === 0) {
            <text [attr.x]="column.middle" [attr.y]="height() - 6" text-anchor="middle">
              {{ column.bar.label }}
            </text>
          }
          <rect
            [attr.x]="column.slot"
            [attr.y]="0"
            [attr.width]="column.slotWidth"
            [attr.height]="height()"
            fill="transparent"
            (pointerenter)="active.set($index)"
          />
        }
      </svg>

      @if (reading(); as r) {
        <div class="tooltip" [style]="tooltipStyle(r.middle)">
          <div class="soft">{{ r.bar.name ?? r.bar.label }}</div>
          @for (s of present(r.bar); track s.key) {
            <div>
              <i [style.background]="s.color"></i
              ><strong>{{ format()(r.bar.values[s.key]) }}</strong> {{ unit() }}
              @if (series().length > 1) {
                <span class="soft">{{ s.label.toLowerCase() }}</span>
              }
            </div>
          }
          @if (r.bar.note) {
            <div class="soft">{{ r.bar.note }}</div>
          }
        </div>
      }

      <details class="as-table">
        <summary>Show as a table</summary>
        <div tabindex="0" role="region" [attr.aria-label]="title()">
          <table>
            <thead>
              <tr>
                <th>{{ category() }}</th>
                @for (s of series(); track s.key) {
                  <th class="num">{{ s.label }} ({{ unit() }})</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (bar of bars(); track $index) {
                <tr>
                  <td>{{ bar.name ?? bar.label }}</td>
                  @for (s of series(); track s.key) {
                    <td class="num">
                      {{ s.key in bar.values ? format()(bar.values[s.key]) : '' }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  `,
})
export class BarChart extends ChartBase {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly unit = input.required<string>();
  /** Heading for the first column of the table. */
  readonly category = input('Week');
  readonly series = input.required<BarSeries[]>();
  readonly bars = input.required<Bar[]>();
  readonly format = input<(value: number) => string>((v) => v.toLocaleString('en-US'));
  /** For counts, where an axis label of 1.5 would make no sense. */
  readonly whole = input(false);
  readonly height = input(220);

  protected readonly left = MARGIN.left;

  private readonly x = computed(() =>
    scaleBand<number>()
      .domain(this.bars().map((_, i) => i))
      .range([MARGIN.left, this.width() - MARGIN.right])
      .paddingInner(0.25)
      .paddingOuter(0.1),
  );

  protected readonly y = computed(() => {
    const totals = this.bars().map((bar) =>
      this.series().reduce((sum, s) => sum + (bar.values[s.key] ?? 0), 0),
    );
    return scaleLinear()
      .domain([0, Math.max(...totals, 0) || 1])
      .nice(4)
      .range([this.height() - MARGIN.bottom, MARGIN.top]);
  });

  protected readonly ticks = computed(() => {
    const empty = !this.columns().some((c) => c.parts.length);
    if (empty) return [0];
    const ticks = this.y().ticks(4);
    return this.whole() ? ticks.filter(Number.isInteger) : ticks;
  });

  protected readonly labelEvery = computed(() => {
    const longest = Math.max(...this.bars().map((bar) => bar.label.length), 1);
    return Math.max(1, Math.ceil((longest * 7 + 12) / this.x().step()));
  });

  protected readonly columns = computed(() => {
    const [x, y] = [this.x(), this.y()];
    const barWidth = Math.min(24, x.bandwidth());
    return this.bars().map((bar, i) => {
      const middle = x(i)! + x.bandwidth() / 2;
      const drawn = this.series().filter((s) => (bar.values[s.key] ?? 0) > 0);
      let total = 0;
      const parts = drawn.map((s, order) => {
        const bottom = y(total);
        total += bar.values[s.key];
        const isTop = order === drawn.length - 1;
        // Stacked parts sit 2px apart. Only the end of the bar is rounded.
        const top = Math.min(y(total) + (isTop ? 0 : 2), bottom - 0.5);
        const radius = isTop ? Math.min(4, bottom - top, barWidth / 2) : 0;
        return {
          key: s.key,
          color: s.color,
          path: column(middle - barWidth / 2, top, barWidth, bottom - top, radius),
        };
      });
      return {
        bar,
        middle,
        parts,
        slot: middle - x.step() / 2,
        slotWidth: x.step(),
      };
    });
  });

  protected readonly reading = computed(() => {
    const index = this.active();
    return index === null ? null : (this.columns()[index] ?? null);
  });

  protected present(bar: Bar): BarSeries[] {
    return this.series().filter((s) => s.key in bar.values);
  }

  protected override pointCount(): number {
    return this.bars().length;
  }
}

/** A rectangle with only its top corners rounded. */
export function column(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x},${y + h}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`;
}
