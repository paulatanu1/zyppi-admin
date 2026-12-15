import { ChangeDetectionStrategy, Component } from '@angular/core';

/** 404. Prerendered to /404.html for Firebase Hosting. */
@Component({
  selector: 'z-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="z-wrap flex flex-col items-start gap-4 py-20">
      <p class="text-sm font-extrabold uppercase tracking-widest text-brand-text">404</p>
      <h1 class="text-4xl font-extrabold sm:text-5xl">This page isn't here</h1>
      <p class="max-w-md text-ink2">The link may be old or mistyped. Groceries, legal pages and the partner apps are one tap away.</p>
      <div class="mt-2 flex flex-wrap gap-3">
        <a href="/" class="z-btn z-btn--primary">Go to Zyppi home</a>
        <a href="/contact" class="z-btn z-btn--line">Contact us</a>
      </div>
    </section>
  `,
})
export class NotFoundPage {}
