import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LEGACY_META } from './legacy-meta';

/**
 * Writes a ported page's <head> as the Astro site did: title, description,
 * canonical, share tags, icon, JSON-LD, stylesheets and Google Analytics.
 * Runs during prerender too, so the static HTML carries all of it.
 */
@Injectable({ providedIn: 'root' })
export class LegacyHead {
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  apply(key: string): void {
    const m = LEGACY_META[key];
    if (!m) return;
    this.title.setTitle(m.title);
    for (const tag of m.tags) {
      const sel = tag['name'] ? `name="${tag['name']}"` : `property="${tag['property']}"`;
      this.meta.updateTag(tag, sel);
    }
    this.link('canonical', m.canonical);
    this.link('icon', m.icon, 'image/png');
    if (m.jsonLd) this.script('legacy-ld', { type: 'application/ld+json' }, m.jsonLd);
  }

  /** <link rel="stylesheet"> once per page (the CSS bundle is built with inject:false). */
  stylesheet(id: string, href: string): void {
    if (this.doc.getElementById(id)) return;
    const el = this.doc.createElement('link');
    el.id = id;
    el.rel = 'stylesheet';
    el.href = href;
    this.doc.head.appendChild(el);
  }

  googleFonts(id: string, family: string): void {
    this.stylesheet(id, `https://fonts.googleapis.com/css2?${family}&display=swap`);
  }

  /** The Google Analytics tag (since B6 the Firebase web app's property, G-GZF8PTXNZD). */
  gtag(id: string): void {
    if (this.doc.getElementById('gtag-src')) return;
    this.script('gtag-src', { async: '', src: `https://www.googletagmanager.com/gtag/js?id=${id}` });
    this.script('gtag-init', {}, `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date);gtag("config","${id}");`);
  }

  /** Inline boot script (runs before the page paints when prerendered). */
  inline(id: string, code: string): void {
    this.script(id, {}, code);
  }

  private link(rel: string, href: string | null, type?: string): void {
    if (!href) return;
    let el = this.doc.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!el) {
      el = this.doc.createElement('link');
      el.rel = rel;
      this.doc.head.appendChild(el);
    }
    el.href = href;
    if (type) el.type = type;
  }

  private script(id: string, attrs: Record<string, string>, text?: string): void {
    if (this.doc.getElementById(id)) return;
    const el = this.doc.createElement('script');
    el.id = id;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    this.doc.head.appendChild(el);
  }
}
