import { ChangeDetectionStrategy, Component, effect, inject, input, PLATFORM_ID, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Product } from '../../core/catalog/catalog.models';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { CatalogService } from '../../core/catalog/catalog.service';
import { LocationStore } from '../../core/location/location.store';
import { loadState } from './load-state';
import { ProductGrid } from './product-grid';

/** /search?q=…: the app's keyword search; each search is counted (logSearch). */
@Component({
  selector: 'z-search-page',
  imports: [ProductGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap flex flex-col gap-5 py-6">
      <h1 class="text-2xl font-extrabold">
        @if (q()) { Results for “{{ q() }}” } @else { Search }
      </h1>
      @if (!q()) {
        <p class="text-ink2">Type what you need in the search box above: “paneer”, “atta”, “milk”…</p>
      } @else {
        @switch (load.status()) {
          @case ('error') {
            <div class="flex flex-col items-start gap-3" role="alert">
              <p class="text-ink2">Search isn't working right now.</p>
              <button type="button" class="z-btn z-btn--primary" (click)="load.reload()">Try again</button>
            </div>
          }
          @default {
            @if (load.status() === 'ready' && !results().length) {
              <p class="text-ink2">No products match “{{ q() }}”. Try a shorter or different word.</p>
            } @else {
              @if (load.status() === 'ready') { <p class="text-sm font-semibold text-ink3" role="status">{{ results().length }} found</p> }
              <z-product-grid [products]="results()" [areaId]="loc.areaId()" [loading]="load.status() === 'loading'" />
            }
          }
        }
      }
    </div>
  `,
})
export class SearchPage {
  /** ?q= (component input binding). */
  readonly q = input<string>('');

  private readonly catalog = inject(CatalogService);
  private readonly analytics = inject(AnalyticsService);
  protected readonly loc = inject(LocationStore);
  protected readonly results = signal<Product[]>([]);

  protected readonly load = loadState(async () => {
    const term = this.q().trim();
    this.results.set([]);
    if (!term) return;
    const hits = await this.catalog.search(term);
    this.results.set(hits);
    this.catalog.logSearch(term.slice(0, 60), hits.length);
    this.analytics.track({ type: 'search', term, results: hits.length });
  });

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    effect(() => {
      this.q();
      if (browser) untracked(() => void this.load.reload());
    });
  }
}
