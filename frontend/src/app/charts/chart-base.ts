import { DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/** What every chart shares: its measured width, and which data point is being read. */
@Directive()
export abstract class ChartBase {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly width = signal(600);
  /** Index of the point under the pointer, or picked with the arrow keys. */
  protected readonly active = signal<number | null>(null);

  protected abstract pointCount(): number;

  constructor() {
    if (typeof ResizeObserver === 'undefined') return; // jsdom, in tests
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) this.width.set(entry.contentRect.width);
    });
    observer.observe(this.host);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  protected onKey(event: KeyboardEvent): void {
    const last = this.pointCount() - 1;
    if (last < 0) return;
    const now = this.active();
    const next: Record<string, number | null> = {
      ArrowRight: now === null ? last : Math.min(last, now + 1),
      ArrowLeft: now === null ? last : Math.max(0, now - 1),
      Home: 0,
      End: last,
      Escape: null,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    this.active.set(next[event.key]);
  }

  /** Keeps a tooltip inside the chart by flipping it to the left of the point when needed. */
  protected tooltipStyle(x: number): Record<string, string> {
    return x > this.width() / 2
      ? { right: `${this.width() - x + 12}px`, top: '0' }
      : { left: `${x + 12}px`, top: '0' };
  }
}
