import { Component, computed, input } from '@angular/core';
import { formatDay } from '../core/dates';
import { EnduranceSport, Goal, Longest, SPORT_NAMES, Units } from '../core/models';
import { distanceNumber, distanceUnit } from '../core/units';

const ENDURANCE: EnduranceSport[] = ['swim', 'bike', 'run'];

/** The longest single session in each sport, measured against the race distance. */
@Component({
  selector: 'app-race-meters',
  template: `
    @for (row of rows(); track row.sport) {
      <div class="row" [attr.data-sport]="row.sport">
        <div class="text">
          <strong>{{ row.name }}</strong>
          <span>{{ row.done }} of {{ row.target }} {{ row.unit }}</span>
        </div>
        <div
          class="track"
          role="meter"
          aria-valuemin="0"
          aria-valuemax="100"
          [attr.aria-valuenow]="row.percent"
          [attr.aria-label]="row.name + ', longest session against race distance'"
          [attr.aria-valuetext]="row.done + ' of ' + row.target + ' ' + row.unit"
        >
          <div class="fill" [style.width.%]="row.percent"></div>
        </div>
        <span class="soft">{{ row.when }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.25rem;
    }
    .text {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-variant-numeric: tabular-nums;
    }
    .track {
      height: 10px;
      margin-block: 0.375rem;
      overflow: hidden;
      border-radius: 5px;
      background: color-mix(in oklab, var(--sport) 20%, var(--page));
    }
    .fill {
      height: 100%;
      border-radius: 0 4px 4px 0;
      background: var(--sport);
    }
  `,
})
export class RaceMeters {
  readonly goal = input.required<Goal>();
  readonly longest = input.required<Longest[]>();
  readonly units = input.required<Units>();

  protected readonly rows = computed(() =>
    ENDURANCE.map((sport) => {
      const target = this.goal()[`${sport}_m`];
      const best = this.longest().find((l) => l.sport === sport);
      return {
        sport,
        name: SPORT_NAMES[sport],
        unit: distanceUnit(sport, this.units()),
        done: distanceNumber(sport, best?.distance_m ?? 0, this.units()),
        target: distanceNumber(sport, target, this.units()),
        percent: Math.min(100, Math.round(((best?.distance_m ?? 0) / target) * 100)),
        when: best ? formatDay(best.date) : 'Nothing logged yet',
      };
    }),
  );
}
