import { ChangeDetectionStrategy, Component, computed, effect, inject, input, makeStateKey, PLATFORM_ID, signal, TransferState, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { cardPrice, Category, formatPaise, percentOff, Product } from '../../core/catalog/catalog.models';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { CatalogService } from '../../core/catalog/catalog.service';
import { LocationStore } from '../../core/location/location.store';
import { CartStore } from '../../core/cart/cart.store';
import { loadState } from './load-state';
import { productDescription, productJsonLd, SEO_SNAPSHOT, SITE } from '../../core/seo/seo.models';
import { SeoService } from '../../core/seo/seo.service';

interface ProductState {
  product: Product;
  category: Category | null;
}
import { AddToCart } from '../../shared/add-to-cart';

/** /p/:id: photo, pack sizes, the area's price and stock, description. */
@Component({
  selector: 'z-product-page',
  imports: [RouterLink, AddToCart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap py-6">
      @switch (load.status()) {
        @case ('loading') {
          <div class="grid gap-8 md:grid-cols-2" aria-busy="true">
            <div class="aspect-square animate-pulse rounded-card bg-surface2"></div>
            <div class="flex flex-col gap-4"><div class="h-8 w-3/4 animate-pulse rounded bg-surface2"></div><div class="h-6 w-1/3 animate-pulse rounded bg-surface2"></div></div>
          </div>
        }
        @case ('error') {
          <div class="flex flex-col items-start gap-3 py-8" role="alert">
            <p class="text-ink2">We couldn't load this product.</p>
            <button type="button" class="z-btn z-btn--primary" (click)="load.reload()">Try again</button>
          </div>
        }
        @case ('ready') {
          @if (product(); as p) {
            <nav class="mb-4 text-sm font-semibold text-ink3" aria-label="Breadcrumb">
              <a routerLink="/" class="no-underline hover:text-brand-text">Home</a>
              @if (category(); as c) { <span> / </span><a [routerLink]="['/c', c.id]" class="no-underline hover:text-brand-text">{{ c.name }}</a> }
            </nav>
            <div class="grid gap-8 md:grid-cols-2">
              <div class="relative grid aspect-square place-items-center overflow-hidden rounded-card border border-line bg-surface">
                @if (p.image) { <img [src]="p.image" [alt]="p.name" class="size-[86%] object-contain" /> }
                @if (off() > 0) { <span class="absolute left-4 top-4 rounded-badge bg-brand px-2 py-1 text-xs font-extrabold text-on-brand">{{ off() }}% OFF</span> }
              </div>
              <div class="flex flex-col gap-5">
                <h1 class="text-3xl font-extrabold leading-tight">{{ p.name }}</h1>

                @if (price(); as pr) {
                  <div class="flex items-baseline gap-3">
                    <b class="text-3xl font-extrabold">{{ money(pr.pricePaise) }}</b>
                    @if (pr.mrpPaise && pr.mrpPaise > pr.pricePaise) { <s class="text-lg font-semibold text-ink3">MRP {{ money(pr.mrpPaise) }}</s> }
                  </div>
                  <p class="-mt-3 text-xs font-semibold text-ink3">Inclusive of all taxes</p>
                  @if (!pr.inStock) {
                    <p class="z-error">Sold out in your area right now.</p>
                  }
                  @if (pr.sellerName) { <p class="text-sm text-ink2">Sold by <b>{{ pr.sellerName }}</b></p> }
                }

                @if (p.variants.length > 1) {
                  <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
                    <legend class="mb-2 text-sm font-extrabold">Pack size</legend>
                    <div class="flex flex-wrap gap-2">
                      @for (v of p.variants; track v.id) {
                        <button type="button" (click)="variantId.set(v.id)" [attr.aria-pressed]="v.id === variant()?.id"
                                class="cursor-pointer rounded-control border-[1.5px] px-4 py-2.5 text-sm font-bold"
                                [class]="v.id === variant()?.id ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-surface text-ink'">{{ v.label }}</button>
                      }
                    </div>
                  </fieldset>
                } @else if (variant(); as v) {
                  <p class="text-sm font-semibold text-ink2">{{ v.label }}</p>
                }

                @if (!loc.serviceable()) {
                  <p class="rounded-control bg-brand-soft px-4 py-3 text-sm font-semibold text-brand-text">
                    Prices can differ by area.
                    <button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-extrabold text-brand-text underline" (click)="loc.openPicker()">Set your location</button>
                  </p>
                }
                @if (variant(); as v) {
                  <div class="flex max-w-sm flex-col gap-2">
                    <z-add-to-cart [product]="p" [variantId]="v.id" [soldOut]="!price()?.inStock" [large]="true" />
                    @if (cart.count() > 0) {
                      <a routerLink="/cart" class="text-sm font-extrabold text-brand-text">View cart ({{ cart.count() }}) →</a>
                    }
                  </div>
                }

                @if (p.description) {
                  <section class="flex flex-col gap-2 border-t border-line pt-5">
                    <h2 class="text-lg font-extrabold">About this product</h2>
                    <p class="whitespace-pre-line text-ink2">{{ p.description }}</p>
                  </section>
                }
              </div>
            </div>
          } @else {
            <div class="flex flex-col items-start gap-3 py-10">
              <h1 class="text-2xl font-extrabold">This product isn't available</h1>
              <p class="text-ink2">It may have been removed from the shop.</p>
              <a routerLink="/" class="z-btn z-btn--primary">Go to home</a>
            </div>
          }
        }
      }
    </div>
  `,
})
export class ProductPage {
  readonly id = input.required<string>();

  private readonly catalog = inject(CatalogService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  protected readonly loc = inject(LocationStore);
  protected readonly cart = inject(CartStore);

  protected readonly product = signal<Product | null>(null);
  protected readonly category = signal<Category | null>(null);
  protected readonly variantId = signal<string | null>(null);

  protected readonly variant = computed(() => {
    const p = this.product();
    return p?.variants.find((v) => v.id === this.variantId()) ?? p?.variants[0] ?? null;
  });
  protected readonly price = computed(() => {
    const p = this.product();
    const v = this.variant();
    return p && v ? cardPrice(p, v, this.loc.areaId()) : null;
  });
  protected readonly off = computed(() => {
    const pr = this.price();
    return pr ? percentOff(pr) : 0;
  });
  protected readonly money = formatPaise;

  protected readonly load = loadState(async () => {
    const p = await this.catalog.product(this.id());
    this.product.set(p);
    this.variantId.set(null);
    if (!p) return;
    this.applySeo(p);
    const v = p.variants[0];
    if (v) {
      const pr = cardPrice(p, v, this.loc.areaId());
      this.analytics.track({ type: 'view_item', item: { id: p.id, name: p.name, variant: v.label, pricePaise: pr.pricePaise, quantity: 1 }, inStock: pr.inStock });
    }
    const cats = await this.catalog.categories().catch(() => []);
    this.category.set(cats.find((c) => c.id === (p.subcategoryId ?? p.categoryId)) ?? cats.find((c) => c.id === p.categoryId) ?? null);
  });

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    const snapshot = inject(SEO_SNAPSHOT);
    const transfer = inject(TransferState);
    effect(() => {
      const id = this.id();
      untracked(() => {
        const key = makeStateKey<ProductState>(`p:${id}`);
        if (!browser) {
          // Prerender: the build-time snapshot, handed to the browser below.
          const product = snapshot?.products.get(id);
          if (product) {
            const cat = (id: string | null) => (id ? (snapshot!.categories.find((c) => c.id === id) ?? null) : null);
            const state: ProductState = { product, category: cat(product.subcategoryId) ?? cat(product.categoryId) };
            this.show(state);
            transfer.set(key, state);
          }
          return;
        }
        const seeded = transfer.get(key, null);
        if (seeded) {
          // Same first render as the prerendered HTML (hydration), then live data.
          transfer.remove(key);
          this.show(seeded);
          void this.refresh(id);
          return;
        }
        void this.load.reload();
      });
    });
  }

  private show(state: ProductState): void {
    this.product.set(state.product);
    this.category.set(state.category);
    this.variantId.set(null);
    this.load.markReady();
    this.applySeo(state.product);
  }

  /** Live product (area prices, stock) after a prerendered first paint. */
  private async refresh(id: string): Promise<void> {
    try {
      const p = await this.catalog.product(id);
      this.product.set(p);
      if (p) {
        const v = p.variants[0];
        const pr = cardPrice(p, v, this.loc.areaId());
        this.analytics.track({ type: 'view_item', item: { id: p.id, name: p.name, variant: v.label, pricePaise: pr.pricePaise, quantity: 1 }, inStock: pr.inStock });
      }
    } catch {
      /* the prerendered product stays */
    }
  }

  private applySeo(p: Product): void {
    const path = `/p/${p.id}/`; // Hosting serves folder pages at the slash form
    this.seo.set({
      title: `${p.name} · Zyppi`,
      description: productDescription(p),
      path,
      image: p.image,
      type: 'product',
      jsonLd: productJsonLd(p, `${SITE}${path}`),
    });
  }
}
