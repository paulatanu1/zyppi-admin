import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-delete-account',
  templateUrl: './delete-account.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class DeleteAccountPage {
  constructor() {
    inject(LegacyHead).apply('delete-account');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
