import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Product } from '../../core/catalog/catalog.models';
import { ProductCard } from '../../shared/product-card';

/** Responsive grid of product cards, with its loading skeleton. */
@Component({
  selector: 'z-product-grid',
  imports: [ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      @if (loading()) {
        @for (i of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; track i) {
          <div class="h-64 animate-pulse rounded-tile bg-surface2"></div>
        }
      } @else {
        @for (p of products(); track p.id) {
          <z-product-card [product]="p" [areaId]="areaId()" />
        }
      }
    </div>
  `,
})
export class ProductGrid {
  readonly products = input<Product[]>([]);
  readonly areaId = input<string | null>(null);
  readonly loading = input(false);
}
