import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Athlete } from './core/athlete';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <header class="bar wrap">
      <a class="brand" routerLink="/">triRedding</a>
      <nav aria-label="Pages">
        @for (page of pages; track page.path) {
          <a
            [routerLink]="page.path"
            routerLinkActive="on"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: page.path === '/' }"
            >{{ page.name }}</a
          >
        }
      </nav>
      <a class="button solid" routerLink="/log">Log session</a>
    </header>

    @if (athlete.hasSampleData()) {
      <div class="notice wrap">
        <p>
          You're looking at made-up training.
          <button class="text-button" type="button" [disabled]="clearing()" (click)="clear()">
            Clear sample data
          </button>
          @if (clearFailed()) {
            <span class="error" role="alert"
              >It wasn't cleared. Check the API is running and try again.</span
            >
          }
        </p>
      </div>
    }

    <main id="main" tabindex="-1">
      @if (athlete.failed()) {
        <div class="page wrap">
          <div>
            <h1>Can't load your training</h1>
            <p class="lede">
              The API isn't answering. Start it on port 8000, then reload this page. The steps are
              in README.md.
            </p>
          </div>
        </div>
      } @else {
        <router-outlet />
      }
    </main>
  `,
  styles: `
    .skip {
      position: absolute;
      left: -999px;
    }
    .skip:focus {
      left: 1rem;
      top: 0.5rem;
      z-index: 3;
      background: var(--page);
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 0.25rem 2rem;
      padding-block: 0.875rem;
      border-bottom: 1px solid var(--line);
    }
    .brand {
      font: 600 1.625rem/1 var(--font-condensed);
      text-decoration: none;
    }
    nav {
      display: flex;
      flex: 1;
      gap: 1.375rem;
    }
    nav a {
      padding-block: 0.5rem;
      color: var(--ink-soft);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    nav a:hover {
      color: var(--ink);
    }
    nav a.on {
      color: var(--ink);
      box-shadow: inset 0 -2px var(--ink);
    }
    .notice {
      padding-block: 0.5rem;
      border-bottom: 1px solid var(--line);
      font-size: 0.9375rem;
    }
    .notice p {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
      align-items: baseline;
    }
    main:focus {
      outline: none;
    }
    @media (max-width: 860px) {
      .bar {
        flex-wrap: wrap;
        justify-content: space-between;
      }
      nav {
        order: 3;
        flex-basis: 100%;
        flex-wrap: wrap;
        gap: 0 1.25rem;
      }
    }
  `,
})
export class App {
  protected readonly athlete = inject(Athlete);
  protected readonly clearing = signal(false);
  protected readonly clearFailed = signal(false);

  protected readonly pages = [
    { path: '/', name: 'Overview' },
    { path: '/swim', name: 'Swim' },
    { path: '/bike', name: 'Bike' },
    { path: '/run', name: 'Run' },
    { path: '/strength', name: 'Strength' },
    { path: '/movement', name: 'Movement' },
    { path: '/nutrition', name: 'Nutrition' },
  ];

  protected async clear(): Promise<void> {
    this.clearing.set(true);
    this.clearFailed.set(false);
    try {
      await this.athlete.clearSampleData();
    } catch {
      this.clearFailed.set(true);
    }
    this.clearing.set(false);
  }
}
