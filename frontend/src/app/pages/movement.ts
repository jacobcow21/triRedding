import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Movement, MovementSummary } from '../core/models';
import { MovementViewer } from '../movement/movement-viewer';

@Component({
  selector: 'app-movement-page',
  imports: [MovementViewer, RouterLink],
  template: `
    <div class="page wrap">
      <header>
        <h1>Movement</h1>
        <p class="lede">
          What each joint is doing, moment by moment. Pause anywhere, or pick a phase to jump to it.
        </p>
      </header>

      <div>
        <nav class="tabs" aria-label="Movements">
          @for (m of library.data(); track m.id) {
            <a
              [routerLink]="['/movement', m.id]"
              [attr.data-sport]="m.sport"
              [attr.aria-current]="m.id === current() ? 'page' : null"
              >{{ m.name }}</a
            >
          }
        </nav>
        @if (movement.data(); as m) {
          <p class="soft summary">{{ m.summary }}</p>
          <app-movement-viewer [movement]="m" />
        } @else if (movement.failed()) {
          <p class="error" role="alert">That movement isn't in the library. Pick one above.</p>
        }
      </div>
    </div>
  `,
  styles: `
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0 2rem;
      border-bottom: 1px solid var(--line);
    }
    .tabs a {
      margin-bottom: -1px;
      padding: 0.625rem 0;
      border-bottom: 4px solid transparent;
      color: var(--ink-soft);
      font: 600 1.25rem var(--font-condensed);
      text-decoration: none;
    }
    .tabs a:hover {
      color: var(--ink);
    }
    .tabs a[aria-current] {
      border-color: var(--sport);
      color: var(--ink);
    }
    .summary {
      margin-block: 1.25rem;
    }
  `,
})
export class MovementPage {
  /** Bound from the route. */
  readonly id = input<string>();

  private readonly api = inject(Api);
  protected readonly library = this.api.read<MovementSummary[]>(() => '/movements', []);
  protected readonly current = computed(() => this.id() ?? 'freestyle');
  protected readonly movement = this.api.read<Movement | null>(
    () => `/movements/${this.current()}`,
    null,
  );
}
