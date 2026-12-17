import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { ItemInput } from '../../core/analytics/analytics.events';
import { formatPaise, ServiceArea } from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { walletToApply } from '../../core/cart/cart.models';
import { CartStore } from '../../core/cart/cart.store';
import { nearestServiceableArea } from '../../core/location/geo';
import { LocationStore } from '../../core/location/location.store';
import { Address, addressLine, COD, DeliverySlot, isPriceChanged, orderErrorMessage, WALLET } from '../../core/orders/order.models';
import { OrderService } from '../../core/orders/order.service';
import { AddressForm } from '../../shared/address-form';
import { BillSummary } from '../../shared/bill-summary';

/**
 * /checkout (account + phone, requireAccountGuard): address → delivery time
 * → payment (cash on delivery, wallet, or both) → place order with the
 * placeOrder callable. The server prices users/{uid}/cart, so the cart is
 * re-priced for the address's area and saved before the call, and the
 * total shown is sent as expectedTotalPaise (a different server total is
 * refused, never charged).
 */
@Component({
  selector: 'z-checkout-page',
  imports: [RouterLink, AddressForm, BillSummary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap py-6">
      <h1 class="mb-5 text-3xl font-extrabold">Checkout</h1>

      @if (cart.lines().length === 0) {
        <div class="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-8">
          <p class="text-lg font-bold">Your cart is empty.</p>
          <a routerLink="/" class="z-btn z-btn--primary">Start shopping</a>
        </div>
      } @else if (loadError()) {
        <div class="flex flex-col items-start gap-3 py-6" role="alert">
          <p class="text-ink2">We couldn't load checkout.</p>
          <button type="button" class="z-btn z-btn--primary" (click)="load()">Try again</button>
        </div>
      } @else {
        <div class="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
          <div class="flex flex-col gap-5">
            <!-- 1. Address -->
            <section class="rounded-card border border-line bg-surface p-5" aria-labelledby="h-address">
              <h2 id="h-address" class="mb-4 text-lg font-extrabold">1. Delivery address</h2>
              @if (loading()) {
                <div class="h-16 animate-pulse rounded-control bg-surface2"></div>
              } @else if (adding() || !addresses().length) {
                <z-address-form [others]="addresses()" (saved)="addressSaved($event)" (cancelled)="adding.set(false)" />
              } @else {
                <div class="flex flex-col gap-2" role="radiogroup" aria-label="Delivery address">
                  @for (a of addresses(); track a.id) {
                    @let ok = !!areaOf(a);
                    <label class="flex cursor-pointer items-start gap-3 rounded-control border-[1.5px] p-3"
                           [class]="a.id === addressId() ? 'border-brand bg-brand-soft' : 'border-line'">
                      <input type="radio" name="address" class="mt-1 accent-brand" [checked]="a.id === addressId()" (change)="pickAddress(a)" />
                      <span class="flex flex-col gap-0.5">
                        <b class="text-sm">{{ a.label }}@if (a.isDefault) { <span class="ml-2 text-xs font-bold text-ink3">Default</span> }</b>
                        <span class="text-sm text-ink2">{{ line(a) }}</span>
                        @if (!ok) { <span class="text-xs font-bold text-danger">We don't deliver here yet</span> }
                      </span>
                    </label>
                  }
                </div>
                <button type="button" class="mt-3 cursor-pointer border-0 bg-transparent p-0 text-sm font-extrabold text-brand-text" (click)="adding.set(true)">+ Add a new address</button>
              }
            </section>

            <!-- 2. Slot -->
            <section class="rounded-card border border-line bg-surface p-5" aria-labelledby="h-slot">
              <h2 id="h-slot" class="mb-4 text-lg font-extrabold">2. Delivery time</h2>
              <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Delivery time">
                @for (s of slots(); track s.id) {
                  <button type="button" role="radio" [attr.aria-checked]="s.id === slotId()" (click)="slotId.set(s.id)"
                          class="cursor-pointer rounded-control border-[1.5px] px-4 py-2.5 text-sm font-bold"
                          [class]="s.id === slotId() ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-surface text-ink'">
                    @if (s.isExpress) { ⚡ } {{ s.label }}
                  </button>
                } @empty {
                  @if (!loading()) { <p class="text-sm text-ink2">No delivery times are open right now.</p> }
                }
              </div>
            </section>

            <!-- 3. Payment -->
            <section class="rounded-card border border-line bg-surface p-5" aria-labelledby="h-pay">
              <h2 id="h-pay" class="mb-4 text-lg font-extrabold">3. Payment</h2>
              @if (auth.walletPaise() > 0) {
                <label class="mb-3 flex cursor-pointer items-center gap-3 rounded-control border-[1.5px] border-line p-3">
                  <input type="checkbox" class="size-4 accent-brand" [checked]="useWallet()" (change)="useWallet.set(!useWallet())" />
                  <span class="text-sm font-bold">Use Zyppi wallet <span class="font-semibold text-ink2">(balance {{ money(auth.walletPaise()) }})</span></span>
                </label>
              }
              @if (walletCoversAll()) {
                <p class="text-sm font-bold text-ok">Your wallet pays for the whole order.</p>
              } @else {
                <div class="flex items-center gap-3 rounded-control border-[1.5px] border-brand bg-brand-soft p-3">
                  <span aria-hidden="true">💵</span>
                  <span class="text-sm font-bold">Cash on delivery@if (walletApplied() > 0) { · pay {{ money(cart.bill().totalPaise - walletApplied()) }} at the door }</span>
                </div>
                <p class="mt-2 text-xs font-semibold text-ink3">UPI and card payments on the web are coming soon.</p>
              }
            </section>
          </div>

          <aside class="flex flex-col gap-4 lg:sticky lg:top-40">
            <section class="rounded-card border border-line bg-surface p-5" aria-label="Items">
              <h2 class="mb-3 text-lg font-extrabold">{{ cart.count() }} item{{ cart.count() === 1 ? '' : 's' }}</h2>
              <ul class="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                @for (i of cart.items(); track i.key) {
                  <li class="flex justify-between gap-3">
                    <span class="min-w-0 truncate" [class.text-danger]="i.status !== 'ok'">{{ i.quantity }} × {{ i.name }} <span class="text-ink3">{{ i.unit }}</span></span>
                    <b>{{ i.status === 'gone' ? '—' : money(i.pricePaise * i.quantity) }}</b>
                  </li>
                }
              </ul>
              <a routerLink="/cart" class="mt-3 inline-block text-sm font-extrabold text-brand-text">Edit cart</a>
            </section>
            <z-bill-summary [bill]="cart.bill()" [walletPaise]="walletApplied()" />
            @if (blocker(); as why) { <p class="text-sm font-bold text-ink2" role="status">{{ why }}</p> }
            @if (error()) { <p class="z-error" role="alert">{{ error() }}</p> }
            <button type="button" class="z-btn z-btn--primary z-btn--block" [disabled]="!!blocker() || placing()" (click)="place()">
              {{ placing() ? 'Placing order…' : 'Place order · ' + money(cart.bill().totalPaise) }}
            </button>
          </aside>
        </div>
      }
    </div>
  `,
})
export class CheckoutPage {
  protected readonly cart = inject(CartStore);
  protected readonly auth = inject(AuthStore);
  private readonly loc = inject(LocationStore);
  private readonly orders = inject(OrderService);
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  private checkoutReported = false;

  protected readonly money = formatPaise;
  protected readonly line = addressLine;

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly addresses = signal<Address[]>([]);
  protected readonly areas = signal<ServiceArea[]>([]);
  protected readonly slots = signal<DeliverySlot[]>([]);
  protected readonly addressId = signal<string | null>(null);
  protected readonly slotId = signal<string | null>(null);
  protected readonly adding = signal(false);
  protected readonly useWallet = signal(true);
  protected readonly placing = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly address = computed(() => this.addresses().find((a) => a.id === this.addressId()) ?? null);
  protected readonly walletApplied = computed(() => walletToApply(this.auth.walletPaise(), this.cart.bill().totalPaise, this.useWallet()));
  protected readonly walletCoversAll = computed(() => this.walletApplied() > 0 && this.walletApplied() >= this.cart.bill().totalPaise);

  /** Why the order can't be placed yet (null = ready). */
  protected readonly blocker = computed(() => {
    if (this.loading()) return 'Loading…';
    const a = this.address();
    if (!a) return 'Add a delivery address.';
    if (!this.areaOf(a)) return 'We don\'t deliver to this address yet. Choose another address.';
    if (!this.slotId()) return 'Pick a delivery time.';
    const problems = this.cart.problems();
    if (problems.some((p) => p.status === 'loading')) return 'Checking prices…';
    if (problems.length) return 'Some items are not available. Remove them in your cart.';
    const short = this.cart.bill().minOrderShortPaise;
    if (short > 0) return `Add ${formatPaise(short)} more to reach the minimum order.`;
    return null;
  });

  constructor() {
    afterNextRender(() => void this.load());
  }

  private gaItems(): ItemInput[] {
    return this.cart.items().map((i) => ({ id: i.productId, name: i.name, variant: i.unit, pricePaise: i.pricePaise, quantity: i.quantity }));
  }

  protected areaOf(a: Address): ServiceArea | null {
    return nearestServiceableArea(this.areas(), a.lat, a.lng);
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const [addresses, slots, areas] = await Promise.all([
        this.orders.addresses(),
        this.orders.slots(),
        this.catalog.serviceAreas(),
        this.cart.loadDelivery(),
        this.cart.loadProducts(true),
      ]);
      this.areas.set(areas);
      this.addresses.set(addresses);
      this.slots.set(slots);
      if (!this.slotId() && slots.length) this.slotId.set(slots[0].id);
      const first = addresses.find((a) => a.isDefault && this.areaOf(a)) ?? addresses.find((a) => this.areaOf(a)) ?? addresses[0];
      if (first && !this.addressId()) this.pickAddress(first);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
    // begin_checkout once, when the cart can actually be ordered.
    if (!this.checkoutReported && !this.cart.problems().length && this.cart.lines().length) {
      this.checkoutReported = true;
      this.analytics.track({ type: 'begin_checkout', items: this.gaItems(), valuePaise: this.cart.bill().totalPaise });
    }
  }

  /** The delivery address is also where the shopper shops: prices follow it (BUG-001). */
  protected pickAddress(a: Address): void {
    this.addressId.set(a.id);
    this.error.set(null);
    void this.loc.choose({ source: 'address', lat: a.lat, lng: a.lng, label: a.label });
  }

  protected async addressSaved(id: string): Promise<void> {
    this.adding.set(false);
    const list = await this.orders.addresses().catch(() => this.addresses());
    this.addresses.set(list);
    const a = list.find((x) => x.id === id);
    if (a) this.pickAddress(a);
  }

  protected async place(): Promise<void> {
    const a = this.address();
    const area = a ? this.areaOf(a) : null;
    const slotId = this.slotId();
    if (!a || !area || !slotId || this.blocker()) return;
    this.placing.set(true);
    this.error.set(null);
    try {
      await this.cart.prepare(area.id);
      if (this.blocker()) return; // repricing found a problem: the page now says what
      const total = this.cart.bill().totalPaise;
      const wallet = walletToApply(this.auth.walletPaise(), total, this.useWallet());
      const items = this.gaItems();
      const orderId = await this.orders.placeOrder({
        addressId: a.id,
        deliverySlotId: slotId,
        paymentMethod: wallet > 0 && wallet >= total ? WALLET : COD,
        useWallet: wallet > 0,
        walletBalancePaise: wallet > 0 ? this.auth.walletPaise() : null,
        expectedTotalPaise: total,
      });
      const paymentMethod = wallet > 0 && wallet >= total ? WALLET : wallet > 0 ? `${COD} + ${WALLET}` : COD;
      this.analytics.track({ type: 'purchase', orderId, items, valuePaise: total, paymentMethod });
      this.cart.clearAfterOrder();
      await this.router.navigate(['/orders', orderId], { queryParams: { placed: 1 } });
    } catch (e) {
      if (e instanceof Error && e.message === 'CART_NOT_SYNCED') {
        this.error.set('Couldn\'t save your cart. Check your connection and try again.');
      } else {
        if (isPriceChanged(e)) await this.cart.loadProducts(true).catch(() => undefined);
        this.error.set(orderErrorMessage(e));
      }
    } finally {
      this.placing.set(false);
    }
  }
}
