import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { formatPaise } from '../core/catalog/catalog.models';
import { Bill } from '../core/cart/cart.models';

/** The bill, as the app's bill details: items, delivery, handling, wallet and what's left to pay. */
@Component({
  selector: 'z-bill-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let b = bill();
    <section class="flex flex-col gap-2.5 rounded-card border border-line bg-surface p-5" aria-label="Bill details">
      <h2 class="mb-1 text-lg font-extrabold">Bill details</h2>
      @if (b.freeDeliveryShortPaise > 0) {
        <p class="rounded-control bg-ok-soft px-3 py-2 text-sm font-bold text-ok">Add {{ money(b.freeDeliveryShortPaise) }} more for free delivery</p>
      }
      <div class="flex justify-between text-sm"><span class="text-ink2">Items total</span><span class="font-bold">{{ money(b.itemTotalPaise) }}</span></div>
      @if (b.savingsPaise > 0) {
        <div class="flex justify-between text-sm"><span class="text-ink2">You save</span><span class="font-bold text-ok">−{{ money(b.savingsPaise) }}</span></div>
      }
      <div class="flex justify-between text-sm"><span class="text-ink2">Delivery fee</span><span class="font-bold">{{ b.deliveryFeePaise ? money(b.deliveryFeePaise) : 'Free' }}</span></div>
      <div class="flex justify-between text-sm"><span class="text-ink2">Handling fee</span><span class="font-bold">{{ money(b.handlingFeePaise) }}</span></div>
      <div class="mt-1 flex justify-between border-t border-line pt-3 text-base"><span class="font-extrabold">Total</span><span class="font-extrabold">{{ money(b.totalPaise) }}</span></div>
      @if (walletPaise() > 0) {
        <div class="flex justify-between text-sm"><span class="text-ink2">Paid from wallet</span><span class="font-bold text-ok">−{{ money(walletPaise()) }}</span></div>
        <div class="flex justify-between text-base"><span class="font-extrabold">{{ walletPaise() >= b.totalPaise ? 'To pay' : 'To pay on delivery' }}</span><span class="font-extrabold">{{ money(b.totalPaise - walletPaise()) }}</span></div>
      }
    </section>
  `,
})
export class BillSummary {
  readonly bill = input.required<Bill>();
  /** Part of the total the wallet pays (checkout only). */
  readonly walletPaise = input(0);
  protected readonly money = formatPaise;
}
