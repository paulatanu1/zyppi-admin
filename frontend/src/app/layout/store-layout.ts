import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AnalyticsService } from '../core/analytics/analytics.service';
import { AuthStore } from '../core/auth/auth.store';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';
import { DeliveryBanner } from '../shared/delivery-banner';
import { LocationPicker } from '../shared/location-picker';
import { LocationStore } from '../core/location/location.store';

/** Shell of the store pages (Variant A). The silent guest session starts only here. */
@Component({
  selector: 'z-store-layout',
  imports: [RouterOutlet, SiteHeader, SiteFooter, DeliveryBanner, LocationPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <a href="#main" class="absolute -left-[9999px] focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-surface focus:px-3.5 focus:py-2.5">Skip to content</a>
    <z-site-header />
    <z-delivery-banner />
    <main id="main" class="flex-1"><router-outlet /></main>
    <z-site-footer />
    <z-location-picker />
  `,
})
export class StoreLayout {
  protected readonly auth = inject(AuthStore);
  protected readonly location = inject(LocationStore);

  constructor() {
    inject(AnalyticsService).start(inject(Router));
  }
}
