import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Stand-in for screens built in later batches (route data: title, batch). */
@Component({
  selector: 'z-placeholder-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="z-wrap flex flex-col gap-2.5 py-12">
      <h1 class="text-3xl font-extrabold">{{ data['title'] }}</h1>
      <p class="text-ink2">This page is built in {{ data['batch'] }}.</p>
    </section>
  `,
})
export class PlaceholderPage {
  protected readonly data = inject(ActivatedRoute).snapshot.data;
}
