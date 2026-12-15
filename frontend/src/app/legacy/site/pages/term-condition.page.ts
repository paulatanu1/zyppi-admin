import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-term-condition',
  templateUrl: './term-condition.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class TermConditionPage {
  constructor() {
    inject(LegacyHead).apply('term-condition');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
