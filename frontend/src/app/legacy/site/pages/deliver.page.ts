import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-deliver',
  templateUrl: './deliver.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class DeliverPage {
  constructor() {
    inject(LegacyHead).apply('deliver');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
