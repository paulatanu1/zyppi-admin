import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../core/auth/auth.store';
import { Category } from '../core/catalog/catalog.models';
import { CatalogService } from '../core/catalog/catalog.service';
import { LocationStore } from '../core/location/location.store';
import { CartStore } from '../core/cart/cart.store';
import { ZyppiLogo } from '../shared/zyppi-logo';

/** Variant A header: logo, location, search, account and cart, plus category pills. */
@Component({
  selector: 'z-site-header',
  imports: [RouterLink, RouterLinkActive, ZyppiLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sticky top-0 z-20 block border-b border-line bg-surface' },
  template: `
    <div class="z-wrap flex flex-wrap items-center gap-4 py-3">
      <a routerLink="/" class="flex no-underline" aria-label="Zyppi home"><z-logo /></a>

      <button type="button" (click)="loc.openPicker()" aria-haspopup="dialog"
              class="flex max-w-[220px] cursor-pointer flex-col items-start gap-1 border-0 bg-transparent px-1.5 py-1 text-left">
        <span class="rounded-full px-3 py-1.5 text-[13px] font-extrabold leading-none"
              [class]="loc.serviceable() ? 'bg-deal text-deal-ink' : 'bg-surface2 text-ink2'">{{ badge() }}</span>
        <span class="flex max-w-full items-center gap-1 truncate text-sm font-bold leading-tight text-ink">
          <span class="truncate">{{ loc.place()?.label ?? 'Choose location' }}</span> <span aria-hidden="true">▾</span>
        </span>
      </button>

      <form role="search" (submit)="search($event, q.value)"
            class="flex min-h-[52px] flex-[1_1_340px] items-center gap-3 rounded-2xl border border-line bg-surface2 px-4 text-ink3">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input #q type="search" name="q" aria-label="Search products" placeholder="Search “paneer”, “atta”, “milk”…"
               class="min-w-0 flex-1 border-0 bg-transparent text-base font-semibold text-ink outline-none" />
      </form>

      @if (auth.hasAccount()) {
        <a routerLink="/account" class="flex min-h-12 items-center rounded-full bg-surface2 px-4 text-[15px] font-bold no-underline">Account</a>
      } @else {
        <a routerLink="/login" class="flex min-h-12 items-center rounded-full bg-surface2 px-4 text-[15px] font-bold no-underline">Login</a>
      }
      <a routerLink="/cart" class="flex min-h-12 items-center gap-2 rounded-full bg-brand px-5 text-[15px] font-extrabold text-on-brand no-underline shadow-brand"
         [attr.aria-label]="cart.count() ? 'Cart, ' + cart.count() + ' items' : 'Cart'">
        Cart
        @if (cart.count() > 0) {
          <span class="grid min-w-6 place-items-center rounded-full bg-on-brand px-1.5 text-xs font-extrabold leading-6 text-brand-text">{{ cart.count() }}</span>
        }
      </a>
    </div>
    <nav aria-label="Categories" class="border-t border-line">
      <div class="z-wrap flex gap-1 overflow-x-auto py-2">
        @for (c of categories(); track c.id) {
          <a [routerLink]="['/c', c.id]" routerLinkActive="bg-brand-soft !text-brand-text"
             class="whitespace-nowrap rounded-full px-3.5 py-2.5 text-sm font-bold leading-none text-ink2 no-underline">{{ c.name }}</a>
        }
      </div>
    </nav>
  `,
})
export class SiteHeader {
  protected readonly auth = inject(AuthStore);
  protected readonly cart = inject(CartStore);
  private readonly router = inject(Router);

  protected readonly loc = inject(LocationStore);
  private readonly catalog = inject(CatalogService);
  /** Top-level categories (read once per session). */
  protected readonly categories = signal<Category[]>([]);

  protected readonly badge = computed(() => {
    switch (this.loc.status()) {
      case 'serviceable': return `Delivering · ${this.loc.area()?.name}`;
      case 'unserviceable': return 'Not delivering here yet';
      case 'resolving': return 'Checking…';
      default: return 'Set delivery area';
    }
  });

  constructor() {
    afterNextRender(() => {
      this.catalog.categories().then((all) => this.categories.set(all.filter((c) => !c.parentId))).catch(() => undefined);
    });
  }

  protected search(event: Event, q: string): void {
    event.preventDefault();
    const term = q.trim();
    if (term) void this.router.navigate(['/search'], { queryParams: { q: term } });
  }
}
