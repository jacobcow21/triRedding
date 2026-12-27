import { HttpClient, httpResource } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, Signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Read<T> {
  /** The latest answer, or the starting value until one arrives. */
  data: Signal<T>;
  ready: Signal<boolean>;
  failed: Signal<boolean>;
}

/**
 * The only place that talks to the backend.
 *
 * Read with `api.read()` in a component field. Change things with `api.write()`, which then
 * refreshes every read still on screen, so pages never have to pass updates around.
 */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly onScreen = new Set<{ reload(): boolean }>();

  /** `path` can read signals and is fetched again when they change. Undefined means wait. */
  read<T>(path: () => string | undefined, initial: T): Read<T> {
    const resource = httpResource<T>(() => {
      const url = path();
      return url && `/api${url}`;
    });
    this.onScreen.add(resource);
    inject(DestroyRef).onDestroy(() => this.onScreen.delete(resource));
    return {
      data: computed(() => (resource.hasValue() ? (resource.value() as T) : initial)),
      ready: computed(() => resource.hasValue()),
      failed: computed(() => resource.status() === 'error'),
    };
  }

  async write<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const answer = await firstValueFrom(this.http.request<T>(method, `/api${path}`, { body }));
    for (const resource of this.onScreen) resource.reload();
    return answer;
  }
}
