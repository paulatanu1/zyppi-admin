import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DEFAULT_SHARE_IMAGE, SITE } from './seo.models';

export interface PageSeo {
  title: string;
  description: string;
  /** Path on zyppi.in as Hosting serves it, e.g. /p/abc/ (prerendered folder pages get a slash). */
  path: string;
  image?: string | null;
  type?: 'website' | 'product';
  jsonLd?: Record<string, unknown> | null;
}

/**
 * A store page's <head>: title, description, canonical link, Open Graph and
 * Twitter tags (WhatsApp / Facebook / X previews) and JSON-LD. Runs during
 * prerender, so the static HTML carries them, and again in the browser.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  set(page: PageSeo): void {
    const url = `${SITE}${page.path}`;
    const image = page.image || DEFAULT_SHARE_IMAGE;
    this.title.setTitle(page.title);
    const tags: { key: 'name' | 'property'; id: string; content: string }[] = [
      { key: 'name', id: 'description', content: page.description },
      { key: 'property', id: 'og:title', content: page.title },
      { key: 'property', id: 'og:description', content: page.description },
      { key: 'property', id: 'og:url', content: url },
      { key: 'property', id: 'og:image', content: image },
      { key: 'property', id: 'og:type', content: page.type ?? 'website' },
      { key: 'property', id: 'og:site_name', content: 'Zyppi' },
      { key: 'name', id: 'twitter:card', content: 'summary_large_image' },
    ];
    for (const t of tags) this.meta.updateTag({ [t.key]: t.id, content: t.content }, `${t.key}="${t.id}"`);

    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'canonical';
      this.doc.head.appendChild(link);
    }
    link.href = url;

    this.doc.getElementById('page-ld')?.remove();
    if (page.jsonLd) {
      const s = this.doc.createElement('script');
      s.id = 'page-ld';
      s.type = 'application/ld+json';
      s.textContent = JSON.stringify(page.jsonLd).replace(/</g, '\\u003c');
      this.doc.head.appendChild(s);
    }
  }
}
