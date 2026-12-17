import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';
import { initPartnerApp } from '../partner-app.behaviour';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-delivery-app',
  templateUrl: './delivery-app.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class DeliveryAppPage {
  constructor() {
    inject(LegacyHead).apply('delivery-app');
    afterNextRender(() => {
      initPartnerApp('rider');
      void import('../site.behaviour');
    });
  }
}
