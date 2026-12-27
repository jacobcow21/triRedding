import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Athlete } from '../core/athlete';
import { formatDay } from '../core/dates';
import { EnduranceSport, Workout } from '../core/models';
import {
  formatDistance,
  formatDuration,
  paceFor,
  toDisplayWeight,
  weightUnit,
} from '../core/units';

/** Recent sessions in one sport, with a way to remove a mistake. */
@Component({
  selector: 'app-session-table',
  imports: [RouterLink],
  template: `
    @if (sessions().length) {
      <div class="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Session</th>
              @if (endurance()) {
                <th class="num">Distance</th>
                <th class="num">{{ paceName() }}</th>
              }
              <th class="num">Time</th>
              <th class="num">Effort</th>
              <th><span class="hidden">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            @for (w of sessions(); track w.id) {
              <tr>
                <td class="date">{{ day(w.date) }}</td>
                <td class="what">
                  {{ w.notes || 'No notes' }}
                  @for (line of lifts(w); track $index) {
                    <div class="soft">{{ line }}</div>
                  }
                </td>
                @if (endurance()) {
                  <td class="num">{{ distance(w) }}</td>
                  <td class="num">{{ pace(w) }}</td>
                }
                <td class="num">{{ duration(w.duration_s) }}</td>
                <td class="num">{{ w.effort ? w.effort + ' of 10' : '' }}</td>
                <td class="num">
                  @if (confirming() === w.id) {
                    <button class="text-button error" type="button" (click)="remove(w)">
                      Delete for good
                    </button>
                  } @else {
                    <button
                      class="text-button"
                      type="button"
                      [attr.aria-label]="'Delete the session on ' + day(w.date)"
                      (click)="confirming.set(w.id)"
                    >
                      Delete
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (failed()) {
        <p class="error" role="alert">
          That session wasn't deleted. Check the API is running and try again.
        </p>
      }
    } @else {
      <p class="soft">Nothing logged yet. <a routerLink="/log">Log your first session</a>.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    td .text-button {
      padding: 0;
    }
    .date {
      white-space: nowrap;
    }
    .what {
      min-width: 12rem;
    }
    .hidden {
      position: absolute;
      clip-path: inset(50%);
    }
  `,
})
export class SessionTable {
  private readonly api = inject(Api);
  private readonly units = inject(Athlete).units;

  readonly sessions = input.required<Workout[]>();
  /** The sport, when it has a distance. Leave out for strength. */
  readonly endurance = input<EnduranceSport | null>(null);

  protected readonly confirming = signal<number | null>(null);
  protected readonly failed = signal(false);
  protected readonly day = (iso: string) => formatDay(iso);
  protected readonly duration = formatDuration;

  protected paceName(): string {
    const pace = paceFor(this.endurance()!, this.units());
    return `${pace.name} (${pace.unit})`;
  }

  protected distance(w: Workout): string {
    return w.distance_m ? formatDistance(this.endurance()!, w.distance_m, this.units()) : '';
  }

  protected pace(w: Workout): string {
    if (!w.distance_m) return '';
    const pace = paceFor(this.endurance()!, this.units());
    return pace.format(pace.value(w.distance_m, w.duration_s));
  }

  /** One line per exercise, such as "Back squat 190, 210, 220 lb for 5". */
  protected lifts(w: Workout): string[] {
    const units = this.units();
    const byExercise = Map.groupBy(w.sets, (s) => `${s.exercise}|${s.reps}`);
    return [...byExercise.values()].map((sets) => {
      const weights = sets.map((s) => toDisplayWeight(s.weight_kg, units)).join(', ');
      return `${sets[0].exercise} ${weights} ${weightUnit(units)} for ${sets[0].reps}`;
    });
  }

  protected async remove(w: Workout): Promise<void> {
    this.failed.set(false);
    try {
      await this.api.write('DELETE', `/workouts/${w.id}`);
    } catch {
      this.failed.set(true);
    }
    this.confirming.set(null);
  }
}
