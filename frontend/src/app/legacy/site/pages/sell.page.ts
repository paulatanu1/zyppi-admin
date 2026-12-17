import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-sell',
  templateUrl: './sell.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class SellPage {
  constructor() {
    inject(LegacyHead).apply('sell');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
