import { ChangeDetectionStrategy, Component, computed, effect, inject, input, PLATFORM_ID, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Category, Product } from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { LocationStore } from '../../core/location/location.store';
import { loadState } from './load-state';
import { ProductGrid } from './product-grid';

/**
 * /c/:slug (a category id). A top-level category reads its products once
 * (limit 100) and filters by subcategory on the page; opening a
 * subcategory reads its parent's products and keeps that subcategory.
 */
@Component({
  selector: 'z-category-page',
  imports: [RouterLink, ProductGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap flex flex-col gap-5 py-6">
      <nav class="text-sm font-semibold text-ink3" aria-label="Breadcrumb">
        <a routerLink="/" class="no-underline hover:text-brand-text">Home</a>
        @if (parent(); as p) { <span> / </span><a [routerLink]="['/c', p.id]" class="no-underline hover:text-brand-text">{{ p.name }}</a> }
      </nav>
      <h1 class="text-3xl font-extrabold">{{ category()?.name ?? (load.status() === 'loading' ? '' : 'Category') }}</h1>

      @if (children().length) {
        <div class="-mx-5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Subcategories">
          <a [routerLink]="['/c', top()?.id]" class="whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold no-underline"
             [class]="!category()?.parentId ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-surface'">All</a>
          @for (c of children(); track c.id) {
            <a [routerLink]="['/c', c.id]" class="whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold no-underline"
               [class]="c.id === category()?.id ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-surface'">{{ c.name }}</a>
          }
        </div>
      }

      @switch (load.status()) {
        @case ('error') {
          <div class="flex flex-col items-start gap-3 py-8" role="alert">
            <p class="text-ink2">We couldn't load this category.</p>
            <button type="button" class="z-btn z-btn--primary" (click)="load.reload()">Try again</button>
          </div>
        }
        @default {
          @if (load.status() === 'ready' && !category()) {
            <p class="py-8 text-ink2">This category isn't available. <a routerLink="/" class="font-bold text-brand-text">Go to home</a></p>
          } @else if (load.status() === 'ready' && !shown().length) {
            <p class="py-8 text-ink2">Nothing here yet. Check back soon.</p>
          } @else {
            <z-product-grid [products]="shown()" [areaId]="loc.areaId()" [loading]="load.status() === 'loading'" />
          }
        }
      }
    </div>
  `,
})
export class CategoryPage {
  /** Route param (component input binding). */
  readonly slug = input.required<string>();

  private readonly catalog = inject(CatalogService);
  private readonly title = inject(Title);
  protected readonly loc = inject(LocationStore);

  private readonly all = signal<Category[]>([]);
  private readonly products = signal<Product[]>([]);

  protected readonly category = computed(() => this.all().find((c) => c.id === this.slug()) ?? null);
  protected readonly parent = computed(() => {
    const pid = this.category()?.parentId;
    return pid ? (this.all().find((c) => c.id === pid) ?? null) : null;
  });
  protected readonly top = computed(() => this.parent() ?? this.category());
  protected readonly children = computed(() => this.all().filter((c) => c.parentId && c.parentId === this.top()?.id));
  protected readonly shown = computed(() => {
    const c = this.category();
    return c?.parentId ? this.products().filter((p) => p.subcategoryId === c.id) : this.products();
  });

  private loadedTop: string | null = null;
  protected readonly load = loadState(async () => {
    this.all.set(await this.catalog.categories());
    const top = this.top();
    if (!top) return;
    if (top.id !== this.loadedTop) {
      this.products.set([]);
      this.products.set(await this.catalog.productsByCategory(top.id));
      this.loadedTop = top.id;
    }
    this.title.setTitle(`${this.category()?.name} · Zyppi`);
  });

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    // Reload when the slug changes (subcategory chips reuse this page).
    effect(() => {
      this.slug();
      if (browser) untracked(() => void this.load.reload());
    });
  }
}
