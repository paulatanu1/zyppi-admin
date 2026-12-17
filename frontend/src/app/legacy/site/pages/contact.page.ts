import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';

/** zyppi.in page ported from Astro; text (EN + BN) is unchanged. */
@Component({
  selector: 'z-legacy-contact',
  templateUrl: './contact.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class ContactPage {
  constructor() {
    inject(LegacyHead).apply('contact');
    afterNextRender(() => {
      void import('../site.behaviour');
    });
  }
}
