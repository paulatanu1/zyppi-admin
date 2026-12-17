import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LegacyHead } from '../../legacy-head';
import { easespendHead } from '../easespend-head';

/** EaseSpend page ported from Astro; content unchanged. */
@Component({
  selector: 'z-legacy-easespend-home',
  templateUrl: './easespend-home.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class EasespendHomePage {
  constructor() {
    const head = inject(LegacyHead);
    head.apply('easespend-home');
    easespendHead(head);
    afterNextRender(() => void import('../easespend.behaviour'));
  }
}
