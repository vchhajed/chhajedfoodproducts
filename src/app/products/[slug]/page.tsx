import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { cache } from 'react';
import Header from '@/components/common/Header';
import AppImage from '@/components/ui/AppImage';
import type { Product } from '@/data/products';
import { getProducts } from '@/lib/supabase';
import {
  absoluteUrl,
  familyPath,
  familySlug,
  grams,
  productDescription,
  productIdFromSlug,
  productPath,
  productSchema,
  safeJsonLd,
} from '@/lib/productSeo';

export const dynamic = 'force-dynamic';

/** All pack sizes whose brand + name give this slug, smallest first. */
const findFamily = cache(async (slug: string): Promise<Product[]> =>
  (await getProducts())
    .filter((p) => familySlug(p) === slug)
    .sort((a, b) => grams(a.weight) - grams(b.weight))
);

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const family = await findFamily(params.slug);
  const p = family[0];
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const url = absoluteUrl(familyPath(p));
  const image = absoluteUrl(p.image);
  const title = `${p.name} (${family.map((v) => v.weight).join(', ')}) | ${p.brand}`;
  const description = productDescription(p);
  return {
    title,
    description,
    ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: {
      title,
      description,
      ...(url ? { url } : {}),
      ...(image ? { images: [{ url: image, alt: p.alt }] } : {}),
    },
  };
}

export default async function ProductFamilyPage({ params }: { params: { slug: string } }) {
  // Old links: /products/15-divya-kamal-mango-dip-5kg → /products/divya-kamal-mango-dip/5kg
  const legacyId = productIdFromSlug(params.slug);
  if (legacyId) {
    const old = (await getProducts()).find((p) => p.id === legacyId);
    if (!old) notFound();
    permanentRedirect(productPath(old));
  }

  const family = await findFamily(params.slug);
  if (!family.length) notFound();
  // Only one pack size: its own page is the product page.
  if (family.length === 1) redirect(productPath(family[0]));

  const p = family[0];
  const withFacts = family.find((v) => v.content?.ingredients) || p;
  const content = withFacts.content || {};
  const description = family.find((v) => v.description)?.description;
  const facts = [
    ['Brand', p.brand],
    ['Category', p.category],
    ['Pack sizes', family.map((v) => v.weight).join(', ')],
    ['Ingredients', content.ingredients],
    ['Allergens', content.allergens],
    ['Storage', content.storage],
    ['Shelf life', content.shelfLife],
  ];
  const path = familyPath(p);
  const prices = family.map((v) => v.sellingPrice).filter((n) => n > 0);

  return (
    <>
      <Header />
      <main className="max-w-6xl mx-auto px-4 pt-24 pb-16 font-body">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-6">
          <Link href="/homepage">Home</Link> / <Link href="/product-catalog">Products</Link> /{' '}
          {p.name}
        </nav>

        <p className="text-muted-foreground mb-2">
          {p.brand} · {p.category}
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-bold mb-3">{p.name}</h1>
        <p className="text-lg mb-2">
          Available in {family.length} pack sizes
          {prices.length > 0 && <> · from {inr(Math.min(...prices))}</>}
        </p>
        {description && (
          <p className="text-muted-foreground max-w-3xl mb-8 whitespace-pre-line">{description}</p>
        )}

        <section aria-label="Pack sizes" className="mb-10">
          <h2 className="font-headline text-2xl mb-4">Choose a pack size</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {family.map((v) => (
              <li key={v.id}>
                <Link
                  href={productPath(v)}
                  className="group block rounded-xl border border-border bg-card overflow-hidden hover:border-primary hover:shadow-warm transition"
                >
                  <div className="relative aspect-square bg-muted">
                    <AppImage
                      src={v.image}
                      alt={v.alt || `${v.brand} ${v.name} ${v.weight}`}
                      fill
                      className="object-contain p-4 group-hover:scale-[1.02] transition-transform"
                    />
                  </div>
                  <div className="p-4">
                    <p className="font-headline text-xl font-semibold">{v.weight}</p>
                    <p className="mt-1">
                      {v.sellingPrice > 0 ? (
                        <>
                          <span className="text-primary font-semibold text-lg">{inr(v.sellingPrice)}</span>
                          {v.mrp > v.sellingPrice && (
                            <span className="ml-2 text-sm text-muted-foreground line-through">
                              {inr(v.mrp)}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Contact for pricing</span>
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {v.inStock ? 'In stock' : 'Out of stock'}
                    </p>
                    <span className="inline-block mt-3 text-sm text-primary underline">
                      View {v.weight} pack
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <dl className="max-w-3xl divide-y divide-border">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="py-3 grid grid-cols-2 gap-4">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="whitespace-pre-line">{value}</dd>
              </div>
            ))}
        </dl>

        <div className="mt-8">
          <Link
            href={`/contact?product=${encodeURIComponent(p.name)}`}
            className="inline-block rounded-lg bg-primary text-primary-foreground px-5 py-3"
          >
            Ask about this product
          </Link>
          <Link href="/product-catalog" className="inline-block ml-4 underline">
            Order from catalogue
          </Link>
        </div>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd({
              '@context': 'https://schema.org',
              '@type': 'ProductGroup',
              name: p.name,
              productGroupID: familySlug(p),
              brand: { '@type': 'Brand', name: p.brand },
              category: p.category,
              variesBy: 'https://schema.org/size',
              ...(absoluteUrl(path) ? { url: absoluteUrl(path) } : {}),
              hasVariant: family.map((v) => {
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { '@context': _ctx, ...variant } = productSchema(v);
                return { ...variant, size: v.weight };
              }),
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd({
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: 'Products',
                  ...(absoluteUrl('/product-catalog') ? { item: absoluteUrl('/product-catalog') } : {}),
                },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: p.name,
                  ...(absoluteUrl(path) ? { item: absoluteUrl(path) } : {}),
                },
              ],
            }),
          }}
        />
      </main>
    </>
  );
}
