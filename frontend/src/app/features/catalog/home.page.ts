import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Category, HomeSection, HomeSectionItem, isItemVisible, Product } from '../../core/catalog/catalog.models';
import { callFunction } from '../../core/firebase/callable';
import { CatalogService } from '../../core/catalog/catalog.service';
import { LocationStore } from '../../core/location/location.store';
import { ProductCard } from '../../shared/product-card';
import { loadState } from './load-state';

interface Link { kind: 'router' | 'href' | 'none'; to: string | null }

/**
 * Store home: the admin's homeSections (the app's Home), in order. Items
 * outside their window or areas are hidden; only the products the sections
 * name are read.
 */
@Component({
  selector: 'z-home-page',
  imports: [RouterLink, NgTemplateOutlet, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
})
export class HomePage {
  private readonly catalog = inject(CatalogService);
  protected readonly loc = inject(LocationStore);

  private readonly sections = signal<HomeSection[]>([]);
  private readonly categories = signal<Map<string, Category>>(new Map());
  private readonly products = signal<Map<string, Product>>(new Map());
  private readonly now = signal(new Date());

  protected readonly load = loadState(async () => {
    const [sections, categories] = await Promise.all([this.catalog.homeSections(), this.catalog.categories()]);
    this.categories.set(new Map(categories.map((c) => [c.id, c])));
    this.sections.set(sections);
    const ids = sections
      .filter((s) => s.type === 'product_carousel' || s.type === 'spotlight_cards')
      .flatMap((s) => s.items.map((i) => i.data['product_id']))
      .filter((id): id is string => typeof id === 'string');
    const products = await this.catalog.productsByIds(ids);
    this.products.set(new Map(products.map((p) => [p.id, p])));
    this.now.set(new Date());
  });

  /** Sections with their visible items for this area; empty sections are dropped. */
  protected readonly view = computed(() => {
    const area = this.loc.areaId();
    const now = this.now();
    return this.sections()
      .map((s) => ({ ...s, items: s.items.filter((i) => isItemVisible(i, now, area)) }))
      .filter((s) => s.items.length > 0);
  });

  /** Top-level categories, when the admin has no category grid. */
  protected readonly topCategories = computed(() => [...this.categories().values()].filter((c) => !c.parentId));

  constructor() {
    afterNextRender(() => void this.load.reload());
  }

  protected category(item: HomeSectionItem): Category | undefined {
    const id = item.data['category_id'];
    return typeof id === 'string' ? this.categories().get(id) : undefined;
  }

  protected product(item: HomeSectionItem): Product | undefined {
    const id = item.data['product_id'];
    return typeof id === 'string' ? this.products().get(id) : undefined;
  }

  protected text(item: HomeSectionItem, key: string): string | null {
    const v = item.data[key];
    return typeof v === 'string' && v ? v : null;
  }

  protected columns(s: HomeSection): number {
    const c = Number(s.config['columns']);
    return c >= 2 && c <= 6 ? c : 4;
  }

  /** Banner target: category / product inside the store, url outside. */
  /** Banner taps feed the admin's banner stats (trackBannerClick), in the background. */
  protected bannerClicked(section: HomeSection, item: HomeSectionItem): void {
    callFunction('trackBannerClick', { sectionId: section.id, itemId: item.id }).catch(() => undefined);
  }

  protected bannerLink(item: HomeSectionItem): Link {
    const type = this.text(item, 'link_type');
    const target = this.text(item, 'link_target');
    if (!type || !target) return { kind: 'none', to: null };
    if (type === 'category') return { kind: 'router', to: `/c/${target}` };
    if (type === 'product') return { kind: 'router', to: `/p/${target}` };
    if (type === 'url' && /^https?:\/\//.test(target)) return { kind: 'href', to: target };
    return { kind: 'none', to: null };
  }
}
