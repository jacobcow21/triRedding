import { computed, inject, Injectable } from '@angular/core';
import { Api } from './api';
import { Me } from './models';

/** Who is signed in, their units and their race. Shared by every page. */
@Injectable({ providedIn: 'root' })
export class Athlete {
  private readonly api = inject(Api);
  private readonly me = this.api.read<Me | null>(() => '/me', null);

  readonly ready = this.me.ready;
  readonly failed = this.me.failed;
  readonly units = computed(() => this.me.data()?.units ?? 'imperial');
  readonly goal = computed(() => this.me.data()?.goal ?? null);
  readonly trainingSince = computed(() => this.me.data()?.training_since ?? null);
  readonly hasSampleData = computed(() => this.me.data()?.has_sample_data ?? false);

  clearSampleData(): Promise<void> {
    return this.api.write('DELETE', '/sample-data');
  }
}
