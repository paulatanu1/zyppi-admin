import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';

/** The current Zyppi mark (purple Z, from the app) on a white tile, plus the wordmark. */
@Component({
  selector: 'z-logo',
  imports: [NgOptimizedImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2.5' },
  template: `
    <span class="flex size-10 items-center justify-center rounded-xl bg-white shadow-[0_6px_16px_rgb(30_0_80/0.22)]">
      <img ngSrc="/brand/zyppi_mark.png" width="26" height="25" alt="" priority />
    </span>
    <span class="font-display text-[26px] font-extrabold leading-none tracking-[-0.045em] text-ink">zyppi</span>
  `,
})
export class ZyppiLogo {}
