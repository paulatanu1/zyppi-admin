import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { QueryDocumentSnapshot } from 'firebase/firestore';
import { AuthStore } from '../../core/auth/auth.store';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { formatPaise } from '../../core/catalog/catalog.models';
import { Address, addressLine, WalletEntry } from '../../core/orders/order.models';
import { OrderService } from '../../core/orders/order.service';
import { AddressForm } from '../../shared/address-form';

/** /account: profile, wallet (balance + history, 20 at a time), saved addresses, log out. */
@Component({
  selector: 'z-account-page',
  imports: [RouterLink, DatePipe, AddressForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="z-wrap flex max-w-3xl flex-col gap-5 py-6">
      <h1 class="text-3xl font-extrabold">Your account</h1>

      <section class="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface p-5">
        <div class="text-sm">
          <p class="text-lg font-extrabold">{{ auth.user()?.displayName || 'Zyppi customer' }}</p>
          <p class="text-ink2">{{ auth.user()?.email }}</p>
          @if (auth.phone()) { <p class="text-ink2">{{ auth.phone() }}</p> }
        </div>
        <div class="flex flex-wrap gap-3">
          <a routerLink="/orders" class="z-btn z-btn--primary">Your orders</a>
          <button type="button" class="z-btn z-btn--line" (click)="logout()">Log out</button>
        </div>
      </section>

      <section class="rounded-card border border-line bg-surface p-5" aria-labelledby="h-wallet">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="h-wallet" class="text-lg font-extrabold">Zyppi wallet</h2>
          <b class="text-2xl font-extrabold">{{ money(auth.walletPaise()) }}</b>
        </div>
        <p class="mb-3 text-sm text-ink3">Refunds and approved claims land here. Use it at checkout.</p>
        @if (walletError()) { <p class="z-error" role="alert">Couldn't load wallet history.</p> }
        <ul class="m-0 flex list-none flex-col divide-y divide-line p-0">
          @for (w of wallet(); track w.id) {
            <li class="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span class="min-w-0">
                <b class="line-clamp-1">{{ w.reason || w.type }}</b>
                <span class="text-xs text-ink3">{{ w.at ? (w.at | date: 'd MMM y') : '' }}@if (w.status === 'held') { · on hold }
                  @if (w.orderId) { · <a [routerLink]="['/orders', w.orderId]" class="text-brand-text">order</a> }</span>
              </span>
              <b [class]="w.amountPaise > 0 ? 'text-ok' : 'text-ink'">{{ w.amountPaise > 0 ? '+' : '−' }}{{ money(abs(w.amountPaise)) }}</b>
            </li>
          } @empty {
            @if (!walletLoading()) { <li class="py-2 text-sm text-ink3">No wallet activity yet.</li> }
          }
        </ul>
        @if (walletMore()) {
          <button type="button" class="z-btn z-btn--line mt-3" [disabled]="walletLoading()" (click)="loadWallet()">{{ walletLoading() ? 'Loading…' : 'Load more' }}</button>
        }
      </section>

      <section class="rounded-card border border-line bg-surface p-5" aria-labelledby="h-addr">
        <h2 id="h-addr" class="mb-3 text-lg font-extrabold">Saved addresses</h2>
        @if (editing() !== undefined) {
          <z-address-form [address]="editing() ?? null" [others]="addresses()" (saved)="afterSave()" (cancelled)="editing.set(undefined)" />
        } @else {
          @if (addrError()) { <p class="z-error mb-3" role="alert">{{ addrError() }}</p> }
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            @for (a of addresses(); track a.id) {
              <li class="flex flex-wrap items-start justify-between gap-3 rounded-control border border-line p-3">
                <span class="min-w-0 text-sm">
                  <b>{{ a.label }}</b>@if (a.isDefault) { <span class="ml-2 text-xs font-bold text-ink3">Default</span> }<br />
                  <span class="text-ink2">{{ line(a) }}</span>
                </span>
                <span class="flex gap-3 text-sm font-bold">
                  <button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-brand-text" (click)="editing.set(a)">Edit</button>
                  <button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-ink3 hover:text-danger" (click)="remove(a)">Delete</button>
                </span>
              </li>
            } @empty {
              <li class="text-sm text-ink3">No saved addresses yet.</li>
            }
          </ul>
          <button type="button" class="z-btn z-btn--line mt-3" (click)="editing.set(null)">+ Add address</button>
        }
      </section>

      <p class="text-sm text-ink3">Want to delete your account? <a href="/delete-account/" class="font-bold text-ink2">How to delete your account</a></p>
    </div>
  `,
})
export class AccountPage {
  protected readonly auth = inject(AuthStore);
  private readonly service = inject(OrderService);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);

  protected readonly money = formatPaise;
  protected readonly line = addressLine;
  protected readonly abs = Math.abs;

  protected readonly wallet = signal<WalletEntry[]>([]);
  protected readonly walletMore = signal(false);
  protected readonly walletLoading = signal(false);
  protected readonly walletError = signal(false);
  private walletCursor: QueryDocumentSnapshot | null = null;

  protected readonly addresses = signal<Address[]>([]);
  protected readonly addrError = signal<string | null>(null);
  /** undefined = list; null = adding; an address = editing it. */
  protected readonly editing = signal<Address | null | undefined>(undefined);

  constructor() {
    afterNextRender(() => {
      void this.loadWallet();
      void this.loadAddresses();
      this.analytics.track({ type: 'wallet_viewed', balancePaise: this.auth.walletPaise() });
    });
  }

  protected async loadWallet(): Promise<void> {
    this.walletLoading.set(true);
    this.walletError.set(false);
    try {
      const page = await this.service.walletPage(this.walletCursor);
      this.wallet.update((w) => [...w, ...page.entries]);
      this.walletCursor = page.last;
      this.walletMore.set(page.more);
    } catch {
      this.walletError.set(true);
    } finally {
      this.walletLoading.set(false);
    }
  }

  private async loadAddresses(): Promise<void> {
    try {
      this.addresses.set(await this.service.addresses());
    } catch {
      this.addrError.set('Couldn\'t load your addresses.');
    }
  }

  protected async afterSave(): Promise<void> {
    this.editing.set(undefined);
    await this.loadAddresses();
  }

  protected async remove(a: Address): Promise<void> {
    this.addrError.set(null);
    try {
      await this.service.deleteAddress(a.id);
      this.addresses.update((list) => list.filter((x) => x.id !== a.id));
    } catch {
      this.addrError.set('Couldn\'t delete the address. Please try again.');
    }
  }

  protected async logout(): Promise<void> {
    if (await this.auth.logout()) await this.router.navigateByUrl('/');
  }
}
