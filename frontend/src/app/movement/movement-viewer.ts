import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LineChart, LineSeries } from '../charts/line-chart';
import { Movement } from '../core/models';
import { MovementStage, View } from './movement-stage';

const SPEEDS = [
  { label: 'Full speed', value: 1 },
  { label: 'Half', value: 0.5 },
  { label: 'Quarter', value: 0.25 },
];

/** Plays a movement, explains each phase, and charts the joint angles in step with it. */
@Component({
  selector: 'app-movement-viewer',
  imports: [MovementStage, LineChart, RouterLink],
  host: { '[attr.data-sport]': 'movement().sport' },
  template: `
    <div class="layout">
      <div>
        <app-movement-stage
          [movement]="movement()"
          [phase]="phase()"
          [view]="view()"
          [angle]="angle()"
        />

        <div class="controls">
          <button class="button solid" type="button" (click)="toggle()">
            {{ playing() ? 'Pause' : 'Play' }}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.005"
            aria-label="Position in the cycle"
            [attr.aria-valuetext]="percent() + '%, ' + current().name"
            [value]="phase()"
            (input)="scrub($event)"
          />
        </div>

        <ol class="phases">
          @for (p of movement().phases; track p.name) {
            <li [style.flex-grow]="p.end - p.start">
              <button type="button" [attr.aria-pressed]="p === current()" (click)="jump(p.start)">
                {{ p.name }}
              </button>
            </li>
          }
        </ol>
        @if (!compact()) {
          <p class="cue">{{ current().cue }}</p>
        }
      </div>

      @if (compact()) {
        <div>
          <dl>
            @for (p of movement().phases; track p.name) {
              <div [class.now]="p === current()">
                <dt>{{ p.name }}</dt>
                <dd>{{ p.cue }}</dd>
              </div>
            }
          </dl>
          <p>
            <a [routerLink]="['/movement', movement().id]">See joint angles and the front view</a>
          </p>
        </div>
      } @else {
        <div class="side">
          <div class="options">
            <div class="choices" role="group" aria-label="View">
              @for (v of views; track v) {
                <button type="button" [attr.aria-pressed]="view() === v" (click)="view.set(v)">
                  {{ v === 'side' ? 'Side' : 'Front' }}
                </button>
              }
            </div>
            <div class="choices" role="group" aria-label="Speed">
              @for (s of speeds; track s.value) {
                <button
                  type="button"
                  [attr.aria-pressed]="speed() === s.value"
                  (click)="speed.set(s.value)"
                >
                  {{ s.label }}
                </button>
              }
            </div>
          </div>

          <div class="choices" role="group" aria-label="Angle to show">
            @for (a of movement().angles; track a.key) {
              <button
                type="button"
                [attr.aria-pressed]="angle() === a.key"
                (click)="chosenAngle.set(a.key)"
              >
                {{ a.label }}
              </button>
            }
          </div>

          @if (measured(); as m) {
            <div>
              <p class="reading">{{ m.now }}°</p>
              <p class="soft">
                {{ m.label }} right now. Over the cycle it goes from {{ m.low }}° to {{ m.high }}°.
              </p>
            </div>
            <app-line-chart
              [title]="m.label + ' through the cycle'"
              [subtitle]="m.description"
              [series]="m.series"
              [time]="false"
              [xFormat]="asPercent"
              [yFormat]="asDegrees"
              [playhead]="phase()"
              [endDots]="false"
              category="Point in cycle"
              [height]="190"
            />
          }
        </div>
      }
    </div>
    @if (!compact()) {
      <p class="soft note">{{ movement().source_note }}</p>
    }
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: 2rem 3rem;
      align-items: start;
    }
    dl {
      display: grid;
      gap: 1rem;
      margin: 0 0 1.5rem;
    }
    dl > div {
      padding-left: 1rem;
      border-left: 4px solid var(--line);
    }
    dl > .now {
      border-color: var(--sport);
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
      max-width: 52ch;
      color: var(--ink-soft);
    }
    .controls {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-top: 1rem;
    }
    .controls .button {
      min-width: 5.5rem;
      justify-content: center;
    }
    input[type='range'] {
      flex: 1;
      min-width: 0;
      height: 2rem;
      accent-color: var(--sport);
    }
    .phases {
      display: flex;
      gap: 2px;
      margin-top: 0.75rem;
      list-style: none;
    }
    .phases li {
      flex-basis: 3.75rem;
      min-width: 0;
    }
    .phases button {
      width: 100%;
      padding: 0.375rem 0 0;
      border: 0;
      border-top: 4px solid var(--line);
      background: none;
      color: var(--ink-soft);
      font-size: 0.9375rem;
      text-align: left;
      cursor: pointer;
    }
    .phases button[aria-pressed='true'] {
      border-color: var(--sport);
      color: var(--ink);
      font-weight: 600;
    }
    .cue {
      min-height: 3em;
      margin-top: 0.625rem;
      max-width: 60ch;
    }
    .side {
      display: grid;
      gap: 1.5rem;
    }
    .options {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
    }
    .reading {
      font-size: 3rem;
      font-weight: 600;
      line-height: 1.1;
    }
    .note {
      max-width: 75ch;
      margin-top: 1.5rem;
    }
    @media (max-width: 860px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class MovementViewer {
  readonly movement = input.required<Movement>();
  /** The figure and its cues, without the angles. Starts paused. */
  readonly compact = input(false);

  protected readonly views: View[] = ['side', 'front'];
  protected readonly speeds = SPEEDS;
  protected readonly asPercent = (x: number) => `${Math.round(x * 100)}%`;
  protected readonly asDegrees = (y: number) => `${Math.round(y)}°`;

  protected readonly phase = signal(0);
  protected readonly playing = signal(false);
  protected readonly speed = signal(0.25);
  protected readonly view = signal<View>('side');
  protected readonly chosenAngle = signal<string | null>(null);

  protected readonly percent = computed(() => Math.round(this.phase() * 100));
  protected readonly current = computed(() => {
    const phases = this.movement().phases;
    return phases.find((p) => this.phase() < p.end) ?? phases[phases.length - 1];
  });

  protected readonly angle = computed(() => {
    const angles = this.movement().angles;
    return (angles.find((a) => a.key === this.chosenAngle()) ?? angles[0]).key;
  });

  private readonly curve = computed(() => {
    const { angles, sport } = this.movement();
    const { label, description, values } = angles.find((a) => a.key === this.angle())!;
    const points = [...values, values[0]].map((y, i) => ({ x: i / values.length, y }));
    const series: LineSeries[] = [{ label, color: `var(--${sport})`, points }];
    return {
      label,
      description,
      values,
      series,
      low: Math.round(Math.min(...values)),
      high: Math.round(Math.max(...values)),
    };
  });

  protected readonly measured = computed(() => {
    const curve = this.curve();
    const index = Math.round(this.phase() * curve.values.length) % curve.values.length;
    return { ...curve, now: Math.round(curve.values[index]) };
  });

  private frame = 0;

  constructor() {
    // A new movement starts from the top, and plays unless the athlete prefers less motion.
    effect(() => {
      const slow = this.movement().cycle_seconds > 1;
      untracked(() => {
        this.phase.set(0);
        this.speed.set(slow ? 0.5 : 0.25);
        const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
        this.playing.set(!this.compact() && !calm);
      });
    });
    effect(() => {
      cancelAnimationFrame(this.frame);
      if (this.playing()) this.run();
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private run(): void {
    let last: number | null = null;
    const step = (now: number) => {
      const seconds = last === null ? 0 : (now - last) / 1000;
      last = now;
      this.phase.update((p) => (p + (seconds * this.speed()) / this.movement().cycle_seconds) % 1);
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  protected toggle(): void {
    this.playing.update((on) => !on);
  }

  protected scrub(event: Event): void {
    this.playing.set(false);
    this.phase.set(Math.min(0.999, Number((event.target as HTMLInputElement).value)));
  }

  protected jump(phase: number): void {
    this.playing.set(false);
    this.phase.set(phase);
  }
}
