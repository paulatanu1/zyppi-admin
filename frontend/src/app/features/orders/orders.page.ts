import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatPaise } from '../../core/catalog/catalog.models';
import { isOpen, Order, STATUS_LABEL } from '../../core/orders/order.models';
import { ORDERS_LIMIT, OrderService } from '../../core/orders/order.service';

/** /orders: the newest 50 orders, read once (no live list listener). */
@Component({
  selector: 'z-orders-page',
  imports: [RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap max-w-3xl py-6">
      <h1 class="mb-5 text-3xl font-extrabold">Your orders</h1>
      @switch (status()) {
        @case ('loading') {
          @for (n of [1, 2, 3]; track n) { <div class="mb-3 h-24 animate-pulse rounded-card bg-surface2"></div> }
        }
        @case ('error') {
          <div class="flex flex-col items-start gap-3" role="alert">
            <p class="text-ink2">We couldn't load your orders.</p>
            <button type="button" class="z-btn z-btn--primary" (click)="load()">Try again</button>
          </div>
        }
        @default {
          <ul class="m-0 flex list-none flex-col gap-3 p-0">
            @for (o of orders(); track o.id) {
              <li>
                <a [routerLink]="['/orders', o.id]" class="flex flex-col gap-2 rounded-card border border-line bg-surface p-4 no-underline transition hover:shadow-card">
                  <div class="flex items-center justify-between gap-3">
                    <span class="rounded-full px-3 py-1 text-xs font-extrabold"
                          [class]="o.status === 'cancelled' ? 'bg-danger-soft text-danger' : o.status === 'delivered' ? 'bg-ok-soft text-ok' : 'bg-brand-soft text-brand-text'">{{ label[o.status] }}</span>
                    <b>{{ money(o.totalPaise) }}</b>
                  </div>
                  <p class="line-clamp-1 text-sm text-ink2">{{ summary(o) }}</p>
                  <p class="text-xs font-semibold text-ink3">
                    {{ o.placedAt ? (o.placedAt | date: 'd MMM y, h:mm a') : 'Just now' }} · #{{ o.id.slice(0, 8) }}
                    @if (open(o)) { · <span class="text-brand-text">Track →</span> }
                  </p>
                </a>
              </li>
            } @empty {
              <li class="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-8">
                <p class="text-lg font-bold">No orders yet.</p>
                <a routerLink="/" class="z-btn z-btn--primary">Start shopping</a>
              </li>
            }
          </ul>
          @if (orders().length >= max) { <p class="mt-4 text-sm text-ink3">Showing your latest {{ max }} orders.</p> }
        }
      }
    </div>
  `,
})
export class OrdersPage {
  private readonly service = inject(OrderService);
  protected readonly orders = signal<Order[]>([]);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly label = STATUS_LABEL;
  protected readonly money = formatPaise;
  protected readonly open = isOpen;
  protected readonly max = ORDERS_LIMIT;

  constructor() {
    afterNextRender(() => void this.load());
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.orders.set(await this.service.myOrders());
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  protected summary(o: Order): string {
    const names = o.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name));
    return names.join(', ') || `${o.items.length} items`;
  }
}
