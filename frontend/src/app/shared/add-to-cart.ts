import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Product } from '../core/catalog/catalog.models';
import { MAX_QTY_PER_ITEM } from '../core/cart/cart.models';
import { CartStore } from '../core/cart/cart.store';

/** "Add", then − n + (up to 5 of a variant, the server's limit). */
@Component({
  selector: 'z-add-to-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (qty() === 0) {
      <button type="button" (click)="add()" [disabled]="soldOut()"
              [class]="(large() ? 'min-h-12 px-6 text-base ' : 'min-h-10 px-4 text-sm ') + (soldOut() ? 'cursor-not-allowed border-line bg-surface2 text-ink3' : 'cursor-pointer border-brand bg-brand-soft text-brand-text hover:bg-brand hover:text-on-brand')"
              class="w-full rounded-control border-[1.5px] font-extrabold transition"
              [attr.aria-label]="soldOut() ? product().name + ' is sold out' : 'Add ' + product().name + ' to cart'">
        {{ soldOut() ? 'Sold out' : 'Add' }}
      </button>
    } @else {
      <div class="flex w-full items-center justify-between rounded-control bg-brand text-on-brand"
           [class]="large() ? 'min-h-12' : 'min-h-10'" role="group" [attr.aria-label]="product().name + ' in cart'">
        <button type="button" (click)="cart.removeOne(product().id, variantId())" class="h-full min-w-10 cursor-pointer border-0 bg-transparent px-3 text-lg font-extrabold text-on-brand" aria-label="Remove one">−</button>
        <span class="font-extrabold" aria-live="polite">{{ qty() }}</span>
        <button type="button" (click)="add()" [disabled]="qty() >= max" class="h-full min-w-10 cursor-pointer border-0 bg-transparent px-3 text-lg font-extrabold text-on-brand disabled:cursor-not-allowed disabled:opacity-50"
                [attr.aria-label]="qty() >= max ? 'Up to ' + max + ' per item' : 'Add one more'" [title]="qty() >= max ? 'Up to ' + max + ' per item' : ''">+</button>
      </div>
    }
  `,
})
export class AddToCart {
  readonly product = input.required<Product>();
  readonly variantId = input.required<string>();
  /** Sold out in the shopper's area (from cardPrice). */
  readonly soldOut = input(false);
  readonly large = input(false);

  protected readonly cart = inject(CartStore);
  protected readonly max = MAX_QTY_PER_ITEM;
  protected readonly qty = computed(() => {
    this.cart.lines();
    return this.cart.quantityOf(this.product().id, this.variantId());
  });

  protected add(): void {
    this.cart.add(this.product(), this.variantId());
  }
}
