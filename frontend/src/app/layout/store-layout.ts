import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '../core/auth/auth.store';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';

/** Shell of the store pages (Variant A). The silent guest session starts only here. */
@Component({
  selector: 'z-store-layout',
  imports: [RouterOutlet, SiteHeader, SiteFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <a href="#main" class="absolute -left-[9999px] focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-surface focus:px-3.5 focus:py-2.5">Skip to content</a>
    <z-site-header />
    <main id="main" class="flex-1"><router-outlet /></main>
    <z-site-footer />
  `,
})
export class StoreLayout {
  protected readonly auth = inject(AuthStore);
}
