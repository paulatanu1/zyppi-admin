import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatPaise } from '../../core/catalog/catalog.models';
import { MAX_QTY_PER_ITEM } from '../../core/cart/cart.models';
import { CartStore } from '../../core/cart/cart.store';
import { LocationStore } from '../../core/location/location.store';
import { BillSummary } from '../../shared/bill-summary';

/** /cart: lines with current prices in the shopper's area, the bill, and the way to checkout. */
@Component({
  selector: 'z-cart-page',
  imports: [RouterLink, BillSummary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap py-6">
      <h1 class="mb-5 text-3xl font-extrabold">Your cart</h1>

      @if (cart.lines().length === 0) {
        <div class="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-8">
          <p class="text-lg font-bold">Your cart is empty.</p>
          <p class="text-ink2">Add groceries from shops near you.</p>
          <a routerLink="/" class="z-btn z-btn--primary">Start shopping</a>
        </div>
      } @else {
        <div class="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
          <section aria-label="Items" class="flex flex-col gap-3">
            @if (!loc.serviceable()) {
              <p class="rounded-control bg-warn-soft px-4 py-3 text-sm font-semibold text-warn">
                @if (loc.status() === 'unserviceable') { We don't deliver to {{ loc.place()?.source === 'gps' ? 'your location' : loc.place()?.label }} yet. }
                @else { Choose your delivery location to see prices and stock for your area. }
                <button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-extrabold text-warn underline" (click)="loc.openPicker()">Change location</button>
              </p>
            }
            @if (cart.syncError()) {
              <p class="z-error" role="status">Couldn't save your cart to your account. We'll keep trying.</p>
            }

            <ul class="m-0 flex list-none flex-col divide-y divide-line rounded-card border border-line bg-surface p-0">
              @for (i of cart.items(); track i.key) {
                <li class="flex gap-4 p-4">
                  <a [routerLink]="['/p', i.productId]" class="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface2">
                    @if (i.image) { <img [src]="i.image" [alt]="i.name" class="size-[85%] object-contain" loading="lazy" /> }
                  </a>
                  <div class="flex min-w-0 flex-1 flex-col gap-1">
                    <a [routerLink]="['/p', i.productId]" class="line-clamp-2 font-bold text-ink no-underline">{{ i.name }}</a>
                    <p class="text-xs font-semibold text-ink3">{{ i.unit }}@if (i.sellerName) { · {{ i.sellerName }} }</p>
                    @switch (i.status) {
                      @case ('gone') { <p class="text-sm font-bold text-danger">No longer available. Remove it to continue.</p> }
                      @case ('sold-out') { <p class="text-sm font-bold text-danger">Sold out in your area. Remove it to continue.</p> }
                      @case ('loading') { <p class="h-4 w-24 animate-pulse rounded bg-surface2"></p> }
                    }
                    <div class="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
                      @if (i.status === 'gone') {
                        <span></span>
                      } @else {
                        <p class="flex items-baseline gap-1.5">
                          <b class="font-extrabold">{{ money(i.pricePaise * i.quantity) }}</b>
                          @if (i.mrpPaise > i.pricePaise) { <s class="text-xs font-semibold text-ink3">{{ money(i.mrpPaise * i.quantity) }}</s> }
                        </p>
                      }
                      <div class="flex items-center gap-2">
                        @if (i.status !== 'gone') {
                          <div class="flex min-h-10 items-center rounded-control bg-brand text-on-brand" role="group" [attr.aria-label]="i.name + ' quantity'">
                            <button type="button" (click)="cart.setQuantity(i.key, i.quantity - 1)" class="min-h-10 min-w-10 cursor-pointer border-0 bg-transparent text-lg font-extrabold text-on-brand" aria-label="Remove one">−</button>
                            <span class="min-w-6 text-center font-extrabold" aria-live="polite">{{ i.quantity }}</span>
                            <button type="button" (click)="cart.setQuantity(i.key, i.quantity + 1)" [disabled]="cart.quantityOf(i.productId, i.variantId) >= max"
                                    class="min-h-10 min-w-10 cursor-pointer border-0 bg-transparent text-lg font-extrabold text-on-brand disabled:cursor-not-allowed disabled:opacity-50" aria-label="Add one more">+</button>
                          </div>
                        }
                        <button type="button" (click)="cart.remove(i.key)" class="cursor-pointer border-0 bg-transparent px-2 py-2 text-sm font-bold text-ink3 underline hover:text-danger">Remove</button>
                      </div>
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>

          <aside class="flex flex-col gap-4 lg:sticky lg:top-40">
            <z-bill-summary [bill]="cart.bill()" />
            @if (blocker(); as why) {
              <p class="text-sm font-bold text-ink2" role="status">{{ why }}</p>
            }
            <a routerLink="/checkout" class="z-btn z-btn--primary z-btn--block" [class.pointer-events-none]="!!blocker()" [class.opacity-50]="!!blocker()"
               [attr.aria-disabled]="!!blocker()" [attr.tabindex]="blocker() ? -1 : null">Checkout · {{ money(cart.bill().totalPaise) }}</a>
            @if (loadError()) { <p class="z-error">Couldn't refresh prices. Check your connection.</p> }
          </aside>
        </div>
      }
    </div>
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  protected readonly loc = inject(LocationStore);
  protected readonly money = formatPaise;
  protected readonly max = MAX_QTY_PER_ITEM;
  protected readonly loadError = signal(false);

  /** Why checkout is not possible yet, in plain words (null = go). */
  protected readonly blocker = computed(() => {
    const problems = this.cart.problems();
    if (problems.some((p) => p.status === 'loading')) return 'Checking prices…';
    if (problems.length) return 'Remove the items that are not available to continue.';
    const short = this.cart.bill().minOrderShortPaise;
    if (short > 0) return `Add ${formatPaise(short)} more to reach the minimum order.`;
    return null;
  });

  constructor() {
    afterNextRender(() => {
      Promise.all([this.cart.loadProducts(true), this.cart.loadDelivery()]).catch(() => this.loadError.set(true));
    });
  }
}
