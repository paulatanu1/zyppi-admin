import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-privacy-policy',
  templateUrl: './privacy-policy.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class PrivacyPolicyPage {
  constructor() {
    inject(LegacyHead).apply('privacy-policy');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
