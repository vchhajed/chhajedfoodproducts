'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import { familyPath, productPath } from '@/lib/productSeo';
import type { Product } from '@/data/products';

interface Props {
  products: Product[];
}

interface Tile {
  key: string;
  product: Product; // smallest pack, used for link + image
  sizes: string[];
  fromPrice: number;
}

const TABS = [
  { id: 'all', label: 'All products' },
  { id: 'Dips & Spreads', label: 'Dips' },
  { id: 'Chatni', label: 'Chatni' },
  { id: 'Coconut', label: 'Coconut' },
  { id: 'Syrups', label: 'Syrups' },
];

const weightNum = (w: string) => {
  const n = parseFloat(w.replace(/[^\d.]/g, ''));
  return /kg/i.test(w) ? n * 1000 : n;
};

function tabOf(p: Product) {
  return /coconut/i.test(p.name) ? 'Coconut' : p.category;
}

export default function ProductShowcaseHero({ products }: Props) {
  const [tab, setTab] = useState('all');
  const rail = useRef<HTMLDivElement>(null);

  const tiles = useMemo<Tile[]>(() => {
    const groups = new Map<string, Product[]>();
    products.forEach((p) => {
      const k = `${p.brand}|${p.name}`.toLowerCase();
      groups.set(k, [...(groups.get(k) || []), p]);
    });
    return Array.from(groups.entries()).map(([key, list]) => {
      const sorted = [...list].sort((a, b) => weightNum(a.weight) - weightNum(b.weight));
      const priced = sorted.filter((v) => v.sellingPrice > 0).map((v) => v.sellingPrice);
      return {
        key,
        product: sorted[0],
        sizes: sorted.map((v) => v.weight),
        fromPrice: priced.length ? Math.min(...priced) : 0,
      };
    });
  }, [products]);

  const shown = tab === 'all' ? tiles : tiles.filter((t) => tabOf(t.product) === tab);

  const scroll = (dir: number) =>
    rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.85, behavior: 'smooth' });

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-background via-card to-background">
      <div className="container mx-auto px-4 pt-6 sm:pt-8 pb-6 sm:pb-8">
        <div className="max-w-3xl">
          <span className="inline-block px-3 py-1.5 bg-primary text-white font-cta font-semibold text-xs sm:text-sm rounded-full mb-3">
            Direct from the manufacturer · Pune
          </span>
          <h1 className="font-headline text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground leading-tight">
            Dips, chatni, coconut &amp; syrups.
            <span className="block text-primary">Pick yours and order.</span>
          </h1>
          <p className="font-body text-base sm:text-lg text-muted-foreground mt-3">
            {tiles.length} products across Divya Kamal, Divya Samrat, Yuhvi&apos;s and Tajmahak. Tap any
            product to see its sizes, label and price.
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <Link
              href="/product-catalog"
              className="px-7 py-3.5 bg-primary hover:bg-primary/90 text-primary-foreground font-cta font-semibold rounded-md shadow-warm transition-all"
            >
              Browse &amp; order
            </Link>
            <Link
              href="/contact"
              className="px-7 py-3.5 bg-secondary hover:bg-secondary/90 text-secondary-foreground font-cta font-semibold rounded-md transition-all"
            >
              Bulk enquiry
            </Link>
          </div>
        </div>

        <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Product type">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                setTab(t.id);
                rail.current?.scrollTo({ left: 0 });
              }}
              className={`px-4 py-2 rounded-full text-sm font-cta font-semibold transition-all ${
                tab === t.id
                  ? 'bg-primary text-primary-foreground shadow-warm'
                  : 'bg-foreground/5 text-foreground hover:bg-foreground/10'
              }`}
            >
              {t.label}
            </button>
          ))}
          <div className="ml-auto hidden sm:flex gap-2">
            <button onClick={() => scroll(-1)} aria-label="Scroll left" className="w-10 h-10 rounded-full bg-foreground/10 hover:bg-foreground/20">‹</button>
            <button onClick={() => scroll(1)} aria-label="Scroll right" className="w-10 h-10 rounded-full bg-foreground/10 hover:bg-foreground/20">›</button>
          </div>
        </div>

        <div
          ref={rail}
          className="mt-5 flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 -mx-4 px-4 scroll-smooth"
        >
          {shown.map((t) => (
            <Link
              key={t.key}
              href={t.sizes.length > 1 ? familyPath(t.product) : productPath(t.product)}
              className="group snap-start shrink-0 w-40 sm:w-48 rounded-xl bg-card border border-border shadow-sm hover:shadow-warm hover:-translate-y-1 transition-all overflow-hidden"
            >
              <div className="aspect-square bg-white flex items-center justify-center p-2">
                <AppImage
                  src={t.product.image}
                  alt={`${t.product.brand} ${t.product.name}`}
                  width={300}
                  height={300}
                  objectFit="contain"
                  className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                />
              </div>
              <div className="p-3">
                <p className="text-[11px] text-muted-foreground truncate">{t.product.brand}</p>
                <p className="font-semibold text-sm leading-snug line-clamp-2 min-h-[2.5rem]">{t.product.name}</p>
                <p className="text-xs text-muted-foreground mt-1">{t.sizes.join(' / ')}</p>
                <p className="text-sm text-primary font-semibold mt-1">
                  {t.fromPrice > 0 ? `From ₹${t.fromPrice}` : 'Contact for price'}
                </p>
                <span className="mt-2 inline-block text-xs font-cta font-semibold text-primary group-hover:underline">
                  Order →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
