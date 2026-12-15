import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-home',
  templateUrl: './home.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class HomePage {
  constructor() {
    inject(LegacyHead).apply('home');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
