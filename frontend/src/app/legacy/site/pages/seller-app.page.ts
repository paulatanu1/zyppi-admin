import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';
import { initPartnerApp } from '../partner-app.behaviour';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-seller-app',
  templateUrl: './seller-app.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class SellerAppPage {
  constructor() {
    inject(LegacyHead).apply('seller-app');
    afterNextRender(() => {
      initPartnerApp('seller');
      void import('../site.behaviour');
    });
  }
}
