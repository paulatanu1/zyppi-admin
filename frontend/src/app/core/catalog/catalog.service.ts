import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Auth } from '@angular/fire/auth';
import { Firestore } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  Category,
  categoryFromDoc,
  HomeSection,
  homeSectionFromDoc,
  Product,
  productFromDoc,
  ServiceArea,
  serviceAreaFromDoc,
} from './catalog.models';

/** Most products one category page reads. Enough for today's catalog (124 active); add paging past this. */
export const CATEGORY_PAGE_LIMIT = 100;
/** Same cap as the app's search (firebase_catalog_repository_impl.dart). */
export const SEARCH_LIMIT = 50;

/**
 * Every catalog read the web store makes, each one bounded:
 * - categories, serviceAreas, homeSections: small public collections, read once per session;
 * - products: by id, by category (limit), by keyword (limit), by the ids a home section names.
 * The full catalog is never listed. Product lists need a signed-in session
 * (rules: products list = signedIn()), so they wait for the guest session.
 */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly db = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly fns = inject(Functions);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private categories$?: Promise<Category[]>;
  private areas$?: Promise<ServiceArea[]>;
  private sections$?: Promise<HomeSection[]>;
  private readonly products = new Map<string, Product | null>();

  /** Resolves once Firebase Auth has a user (the silent guest counts). */
  session(): Promise<User> {
    return new Promise((resolve) => {
      const stop = onAuthStateChanged(this.auth, (u) => {
        if (u) {
          stop();
          resolve(u);
        }
      });
    });
  }

  categories(): Promise<Category[]> {
    if (!this.browser) return Promise.resolve([]);
    return (this.categories$ ??= getDocs(query(collection(this.db, 'categories'), orderBy('sortOrder')))
      .then((s) => s.docs.map((d) => categoryFromDoc(d.id, d.data())).filter((c): c is Category => !!c))
      .catch((e) => this.retryable('categories', e)));
  }

  serviceAreas(): Promise<ServiceArea[]> {
    if (!this.browser) return Promise.resolve([]);
    return (this.areas$ ??= getDocs(query(collection(this.db, 'serviceAreas'), where('isActive', '==', true)))
      .then((s) => s.docs.map((d) => serviceAreaFromDoc(d.id, d.data())).filter((a): a is ServiceArea => !!a))
      .catch((e) => this.retryable('areas', e)));
  }

  homeSections(): Promise<HomeSection[]> {
    if (!this.browser) return Promise.resolve([]);
    return (this.sections$ ??= getDocs(
      query(collection(this.db, 'homeSections'), where('isActive', '==', true), orderBy('displayOrder')),
    )
      .then((s) => s.docs.map((d) => homeSectionFromDoc(d.id, d.data())).filter((h): h is HomeSection => !!h))
      .catch((e) => this.retryable('sections', e)));
  }

  /** One product (public get). Inactive or missing → null, as in the app. */
  async product(id: string): Promise<Product | null> {
    if (!this.browser) return null;
    if (this.products.has(id)) return this.products.get(id) ?? null;
    const snap = await getDoc(doc(this.db, 'products', id));
    const data = snap.data();
    const p = snap.exists() && data?.['isActive'] === true ? productFromDoc(snap.id, data) : null;
    this.products.set(id, p);
    return p;
  }

  /**
   * Active products by id, in the order asked (`documentId in` takes 30 per
   * query). `fresh` re-reads them all (the cart and checkout want current
   * prices); otherwise products already read this session are reused.
   */
  async productsByIds(ids: readonly string[], fresh = false): Promise<Product[]> {
    if (!this.browser) return [];
    const missing = [...new Set(ids)].filter((id) => fresh || !this.products.has(id));
    if (missing.length) {
      await this.session();
      for (let i = 0; i < missing.length; i += 30) {
        const chunk = missing.slice(i, i + 30);
        const snap = await getDocs(query(collection(this.db, 'products'), where(documentId(), 'in', chunk)));
        for (const id of chunk) this.products.set(id, null);
        for (const d of snap.docs) {
          if (d.data()['isActive'] === true) this.products.set(d.id, productFromDoc(d.id, d.data()));
        }
      }
    }
    return ids.map((id) => this.products.get(id)).filter((p): p is Product => !!p);
  }

  /** What this session knows about a product: undefined = not read yet, null = not for sale. */
  known(id: string): Product | null | undefined {
    return this.products.get(id);
  }

  /** Active products in a category, by name (index: isActive, categoryId, name). */
  async productsByCategory(categoryId: string): Promise<Product[]> {
    if (!this.browser) return [];
    await this.session();
    const snap = await getDocs(
      query(
        collection(this.db, 'products'),
        where('isActive', '==', true),
        where('categoryId', '==', categoryId),
        orderBy('name'),
        limit(CATEGORY_PAGE_LIMIT),
      ),
    );
    return this.keep(snap.docs.map((d) => productFromDoc(d.id, d.data())));
  }

  /**
   * The app's search: the whole query as typed matches a name prefix
   * ("toned m"); otherwise any word order ("milk toned") by the longest word,
   * keeping products whose name contains every word.
   */
  async search(input: string): Promise<Product[]> {
    if (!this.browser) return [];
    const words = searchWords(input);
    if (!words.length) return [];
    const phrase = words.join(' ');
    if (phrase.length >= 2) {
      const hits = await this.byKeyword(phrase.slice(0, 30));
      if (hits.length) return hits;
    }
    const longest = words.reduce((a, b) => (a.length >= b.length ? a : b));
    if (longest.length < 2) return [];
    const hits = await this.byKeyword(longest.slice(0, 30));
    return hits.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)));
  }

  /** Daily search totals for the admin (logSearch callable). Never throws. */
  logSearch(term: string, results: number): void {
    if (!this.browser) return;
    httpsCallable(this.fns, 'logSearch')({ term, results }).catch(() => undefined);
  }

  private async byKeyword(keyword: string): Promise<Product[]> {
    await this.session();
    const snap = await getDocs(
      query(collection(this.db, 'products'), where('isActive', '==', true), where('keywords', 'array-contains', keyword), limit(SEARCH_LIMIT)),
    );
    return this.keep(snap.docs.map((d) => productFromDoc(d.id, d.data())));
  }

  private keep(list: (Product | null)[]): Product[] {
    const out = list.filter((p): p is Product => !!p);
    for (const p of out) this.products.set(p.id, p);
    return out;
  }

  /** A failed one-per-session read is not remembered, so the next call retries. */
  private retryable<T>(which: 'categories' | 'areas' | 'sections', error: unknown): Promise<T> {
    if (which === 'categories') this.categories$ = undefined;
    if (which === 'areas') this.areas$ = undefined;
    if (which === 'sections') this.sections$ = undefined;
    return Promise.reject(error);
  }
}

/** Lower-case words, punctuation removed (same rule as the app). */
export function searchWords(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}
