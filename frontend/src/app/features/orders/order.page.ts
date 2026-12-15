import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, PLATFORM_ID, signal, untracked } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatPaise } from '../../core/catalog/catalog.models';
import { CANCEL_REASONS, cancelErrorMessage, isOpen, Order, STATUS_LABEL, TIMELINE, WALLET } from '../../core/orders/order.models';
import { OrderService } from '../../core/orders/order.service';

/**
 * /orders/:id: one order, live (a listener on that document only, closed
 * when the page closes). Status timeline, rider and ETA when assigned, the
 * bill, and cancel while the shop hasn't packed it (cancelMyOrder decides).
 */
@Component({
  selector: 'z-order-page',
  imports: [RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap max-w-3xl py-6">
      <a routerLink="/orders" class="mb-4 inline-block text-sm font-bold text-ink3 no-underline hover:text-brand-text">← All orders</a>
      @if (error()) {
        <div class="flex flex-col items-start gap-3" role="alert">
          <p class="text-ink2">We couldn't load this order.</p>
          <a routerLink="/orders" class="z-btn z-btn--primary">Back to orders</a>
        </div>
      } @else if (order() === undefined) {
        <div class="h-40 animate-pulse rounded-card bg-surface2" aria-busy="true"></div>
      } @else if (order() === null) {
        <p class="text-ink2">Order not found.</p>
      } @else {
        @let o = order()!;
        @if (placed() && o.status !== 'cancelled') {
          <p class="mb-4 rounded-card bg-ok-soft p-4 font-bold text-ok" role="status">🎉 Order placed! We'll keep this page updated.</p>
        }
        <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 class="text-3xl font-extrabold">{{ label[o.status] }}</h1>
            <p class="text-sm font-semibold text-ink3">#{{ o.id.slice(0, 8) }} · {{ o.placedAt ? (o.placedAt | date: 'd MMM y, h:mm a') : 'Just now' }}</p>
          </div>
          @if (open(o) && o.etaMinutes) { <p class="rounded-full bg-brand-soft px-4 py-2 text-sm font-extrabold text-brand-text">Arriving in ~{{ o.etaMinutes }} min</p> }
        </div>

        @if (o.status === 'cancelled') {
          <p class="mb-5 rounded-card bg-danger-soft p-4 text-sm font-bold text-danger">
            This order was cancelled.@if (o.refundedPaise) { {{ money(o.refundedPaise) }} has been refunded. }
          </p>
        } @else {
          <ol class="mb-5 grid list-none grid-cols-4 gap-2 p-0" aria-label="Order progress">
            @for (s of timeline; track s; let i = $index) {
              <li class="flex flex-col gap-2">
                <span class="h-1.5 rounded-full" [class]="i <= step() ? 'bg-brand' : 'bg-surface2'"></span>
                <span class="text-xs font-bold" [class]="i <= step() ? 'text-ink' : 'text-ink3'" [attr.aria-current]="i === step() ? 'step' : null">{{ label[s] }}</span>
              </li>
            }
          </ol>
        }

        @if (o.riderName && open(o)) {
          <section class="mb-5 flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-4">
            <p class="text-sm"><span class="text-ink3">Your delivery partner</span><br /><b>{{ o.riderName }}</b></p>
            @if (o.riderPhone) { <a [href]="'tel:' + o.riderPhone" class="z-btn z-btn--line">Call</a> }
          </section>
        }

        <section class="mb-5 rounded-card border border-line bg-surface p-5">
          <h2 class="mb-3 text-lg font-extrabold">Items</h2>
          <ul class="m-0 flex list-none flex-col gap-3 p-0">
            @for (i of o.items; track $index) {
              <li class="flex items-center gap-3">
                <span class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface2">
                  @if (i.image) { <img [src]="i.image" [alt]="i.name" class="size-[85%] object-contain" loading="lazy" /> }
                </span>
                <span class="min-w-0 flex-1 text-sm"><b class="line-clamp-1">{{ i.name }}</b><span class="text-ink3">{{ i.unit }} · {{ i.quantity }} × {{ money(i.pricePaise) }}</span></span>
                <b class="text-sm">{{ money(i.pricePaise * i.quantity) }}</b>
              </li>
            }
          </ul>
        </section>

        <section class="mb-5 flex flex-col gap-2 rounded-card border border-line bg-surface p-5 text-sm">
          <h2 class="mb-1 text-lg font-extrabold">Bill</h2>
          <div class="flex justify-between"><span class="text-ink2">Items total</span><b>{{ money(o.itemTotalPaise) }}</b></div>
          <div class="flex justify-between"><span class="text-ink2">Delivery fee</span><b>{{ o.deliveryFeePaise ? money(o.deliveryFeePaise) : 'Free' }}</b></div>
          <div class="flex justify-between"><span class="text-ink2">Handling fee</span><b>{{ money(o.handlingFeePaise) }}</b></div>
          @if (o.tipPaise) { <div class="flex justify-between"><span class="text-ink2">Tip</span><b>{{ money(o.tipPaise) }}</b></div> }
          @if (o.discountPaise) { <div class="flex justify-between"><span class="text-ink2">Discount</span><b class="text-ok">−{{ money(o.discountPaise) }}</b></div> }
          <div class="flex justify-between border-t border-line pt-2 text-base"><span class="font-extrabold">Total</span><b>{{ money(o.totalPaise) }}</b></div>
          @if (o.walletPaise) { <div class="flex justify-between"><span class="text-ink2">Paid from wallet</span><b class="text-ok">−{{ money(o.walletPaise) }}</b></div> }
          <p class="text-ink3">Payment: {{ o.paymentMethod === wallet ? 'Zyppi wallet' : o.paymentMethod }}@if (o.walletPaise && o.paymentMethod !== wallet) { + wallet }</p>
          @if (o.addressText) { <p class="text-ink3">Deliver to: <b class="text-ink2">{{ o.addressLabel }}</b> · {{ o.addressText }}</p> }
        </section>

        @if (o.status === 'placed') {
          <section class="rounded-card border border-line bg-surface p-5">
            @if (!cancelling()) {
              <button type="button" class="z-btn z-btn--line" (click)="cancelling.set(true)">Cancel order</button>
            } @else {
              <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
                <legend class="mb-2 font-extrabold">Why are you cancelling?</legend>
                @for (r of reasons; track r.id) {
                  <label class="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input type="radio" name="reason" class="accent-brand" [checked]="reason() === r.id" (change)="reason.set(r.id)" /> {{ r.label }}
                  </label>
                }
              </fieldset>
              @if (cancelError()) { <p class="z-error mt-3" role="alert">{{ cancelError() }}</p> }
              <div class="mt-4 flex flex-wrap gap-3">
                <button type="button" class="z-btn bg-danger text-white" [disabled]="!reason() || busy()" (click)="cancel(o)">{{ busy() ? 'Cancelling…' : 'Cancel this order' }}</button>
                <button type="button" class="z-btn z-btn--line" (click)="cancelling.set(false)">Keep order</button>
              </div>
            }
          </section>
        }
      }
    </div>
  `,
})
export class OrderPage {
  readonly id = input.required<string>();
  /** ?placed=1 right after checkout. */
  readonly placedParam = input<string | undefined>(undefined, { alias: 'placed' });

  private readonly service = inject(OrderService);

  /** undefined while loading, null when missing. */
  protected readonly order = signal<Order | null | undefined>(undefined);
  protected readonly error = signal(false);
  protected readonly placed = computed(() => this.placedParam() === '1');
  protected readonly step = computed(() => TIMELINE.indexOf(this.order()?.status ?? 'placed'));
  protected readonly cancelling = signal(false);
  protected readonly reason = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly cancelError = signal<string | null>(null);

  protected readonly label = STATUS_LABEL;
  protected readonly timeline = TIMELINE;
  protected readonly reasons = CANCEL_REASONS;
  protected readonly money = formatPaise;
  protected readonly open = isOpen;
  protected readonly wallet = WALLET;

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    let stop: (() => void) | null = null;
    inject(DestroyRef).onDestroy(() => stop?.());
    effect(() => {
      const id = this.id();
      if (!browser) return;
      untracked(() => {
        stop?.();
        this.order.set(undefined);
        this.error.set(false);
        stop = this.service.watchOrder(
          id,
          (o) => this.order.set(o),
          () => this.error.set(true),
        );
      });
    });
  }

  protected async cancel(o: Order): Promise<void> {
    const reason = this.reason();
    if (!reason) return;
    this.busy.set(true);
    this.cancelError.set(null);
    try {
      await this.service.cancelOrder(o.id, reason);
      this.cancelling.set(false); // the live listener shows "Cancelled"
    } catch (e) {
      this.cancelError.set(cancelErrorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
