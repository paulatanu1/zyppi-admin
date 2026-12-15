import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cardPrice, formatPaise, percentOff, Product } from '../core/catalog/catalog.models';
import { AddToCart } from './add-to-cart';

/** Variant A product card: photo, % off, name, pack size, area price and MRP, and Add / − n +. */
@Component({
  selector: 'z-product-card',
  imports: [RouterLink, AddToCart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let p = product();
    <div class="flex h-full flex-col gap-2 rounded-tile border border-line bg-surface p-3 transition hover:shadow-card">
    <a [routerLink]="['/p', p.id]" class="group flex flex-1 flex-col gap-2 no-underline">
      <div class="relative aspect-square overflow-hidden rounded-xl bg-surface2">
        @if (p.image) {
          <img [src]="p.image" [alt]="p.name" loading="lazy" decoding="async" class="size-full object-contain transition group-hover:scale-[1.03]" />
        }
        @if (off() > 0) {
          <span class="absolute left-2 top-2 rounded-badge bg-brand px-1.5 py-1 text-[11px] font-extrabold leading-none text-on-brand">{{ off() }}% OFF</span>
        }
        @if (!price()?.inStock) {
          <span class="absolute inset-x-2 bottom-2 rounded-lg bg-ink/80 py-1 text-center text-xs font-bold text-bg">Sold out</span>
        }
      </div>
      <p class="line-clamp-2 min-h-[2.6em] text-sm font-bold leading-snug text-ink">{{ p.name }}</p>
      @if (variant(); as v) {
        <p class="text-xs font-semibold text-ink3">{{ v.label }}</p>
      }
      @if (price(); as pr) {
        <p class="mt-auto flex items-baseline gap-1.5">
          <b class="text-base font-extrabold text-ink">{{ money(pr.pricePaise) }}</b>
          @if (pr.mrpPaise && pr.mrpPaise > pr.pricePaise) {
            <s class="text-xs font-semibold text-ink3">{{ money(pr.mrpPaise) }}</s>
          }
        </p>
      }
    </a>
    @if (variant(); as v) {
      <z-add-to-cart [product]="p" [variantId]="v.id" [soldOut]="!price()?.inStock" />
    }
    </div>
  `,
})
export class ProductCard {
  readonly product = input.required<Product>();
  readonly areaId = input<string | null>(null);

  protected readonly variant = computed(() => this.product().variants[0] ?? null);
  protected readonly price = computed(() => {
    const v = this.variant();
    return v ? cardPrice(this.product(), v, this.areaId()) : null;
  });
  protected readonly off = computed(() => {
    const p = this.price();
    return p ? percentOff(p) : 0;
  });
  protected readonly money = formatPaise;
}
