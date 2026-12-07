import type { Metadata } from 'next';
import Link from 'next/link';
import ProductGallery from '@/components/gallery/ProductGallery';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import Header from '@/components/common/Header';
import AppImage from '@/components/ui/AppImage';
import { getProducts } from '@/lib/supabase';
import {
  absoluteUrl,
  familyOf,
  familyPath,
  familySlug,
  productDescription,
  productPath,
  productSchema,
  productTitle,
  safeJsonLd,
} from '@/lib/productSeo';

export const dynamic = 'force-dynamic';
type Params = { slug: string; size: string };

const findProduct = cache(async (slug: string, size: string) => {
  const all = await getProducts();
  return all.find((p) => familySlug(p) === slug && productPath(p) === `/products/${slug}/${size}`);
});

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const p = await findProduct(params.slug, params.size);
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const url = absoluteUrl(productPath(p));
  const image = absoluteUrl(p.image);
  return {
    title: productTitle(p),
    description: productDescription(p),
    ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: {
      title: productTitle(p),
      description: productDescription(p),
      ...(url ? { url } : {}),
      ...(image ? { images: [{ url: image, alt: p.alt }] } : {}),
    },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const p = await findProduct(params.slug, params.size);
  if (!p) notFound();
  const path = productPath(p);
  const all = await getProducts();
  const content = p.content || {};
  const sizes = familyOf(all, p);
  const related = all
    .filter((x) => x.category === p.category && familySlug(x) !== familySlug(p))
    .slice(0, 4);
  const facts = [
    ['Brand', p.brand],
    ['Category', p.category],
    ['Pack size', p.weight],
    ['Preparation', p.prepTime],
    ['Ingredients', content.ingredients],
    ['Allergens', content.allergens],
    ['Storage', content.storage],
    ['Shelf life', content.shelfLife],
    ['Minimum order', content.minimumOrder],
  ];
  return (
    <>
      <Header />
      <main className="max-w-6xl mx-auto px-4 pt-24 pb-16 font-body">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-6">
          <Link href="/homepage">Home</Link> / <Link href="/product-catalog">Products</Link> /{' '}
          {sizes.length > 1 ? (
            <>
              <Link href={familyPath(p)}>{p.name}</Link> / {p.weight}
            </>
          ) : (
            `${p.name} ${p.weight}`
          )}
        </nav>
        <div className="grid md:grid-cols-2 gap-10">
          <ProductGallery
            images={[
              { src: p.image, alt: p.alt || p.name, caption: 'Photo' },
              ...(p.labelImage && p.labelImage !== p.image
                ? [{ src: p.labelImage, alt: `${p.brand} ${p.name} ${p.weight} pack label`, caption: 'Label' }]
                : []),
            ]}
          />
          <div>
            <p className="text-muted-foreground mb-2">
              {p.brand} · {p.category}
            </p>
            <h1 className="font-headline text-3xl font-bold mb-4">
              {p.name} {p.weight}
            </h1>
            <p className="text-lg mb-6 whitespace-pre-line">{p.description}</p>
            <p className="text-2xl text-primary font-semibold">
              {p.sellingPrice > 0
                ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(
                    p.sellingPrice
                  )
                : 'Contact for pricing'}
            </p>
            <p className="mb-5">{p.inStock ? 'In stock' : 'Out of stock'}</p>
            {sizes.length > 1 && (
              <div className="mb-6" role="group" aria-label="Choose pack size">
                <p className="text-sm text-muted-foreground mb-2">Choose pack size</p>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((v) => (
                    <Link
                      key={v.id}
                      href={productPath(v)}
                      aria-current={v.id === p.id ? 'page' : undefined}
                      className={`rounded-lg border px-4 py-2 text-sm ${
                        v.id === p.id
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border hover:border-primary'
                      }`}
                    >
                      {v.weight}
                      {v.sellingPrice > 0 && ` · ₹${v.sellingPrice}`}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <Link
              href={`/contact?product=${encodeURIComponent(p.name + ' ' + p.weight)}`}
              className="inline-block rounded-lg bg-primary text-primary-foreground px-5 py-3"
            >
              Ask about this product
            </Link>
            <Link href="/product-catalog" className="inline-block ml-4 underline">
              Order from catalogue
            </Link>
            <dl className="mt-8 divide-y divide-border">
              {facts
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="py-3 grid grid-cols-2 gap-4">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="whitespace-pre-line">{value}</dd>
                  </div>
                ))}
            </dl>
          </div>
        </div>
        {content.applications && (
          <section className="mt-10">
            <h2 className="font-headline text-2xl mb-3">How to use {p.name}</h2>
            <p className="whitespace-pre-line">{content.applications}</p>
          </section>
        )}
        {!!content.faqs?.length && (
          <section className="mt-10">
            <h2 className="font-headline text-2xl mb-3">Product questions</h2>
            {content.faqs.map((faq, i) => (
              <div key={i} className="py-4 border-b border-border">
                <h3 className="font-semibold mb-2">{faq.question}</h3>
                <p className="whitespace-pre-line">{faq.answer}</p>
              </div>
            ))}
          </section>
        )}
        {!!related.length && (
          <section className="mt-10">
            <h2 className="font-headline text-2xl mb-4">More {p.category.toLowerCase()}</h2>
            <ul className="grid sm:grid-cols-2 gap-4">
              {related.map((item) => (
                <li key={item.id}>
                  <Link href={productPath(item)} className="underline">
                    {item.name} {item.weight} — {item.brand}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(productSchema(p)) }}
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
                  ...(absoluteUrl('/product-catalog')
                    ? { item: absoluteUrl('/product-catalog') }
                    : {}),
                },
                ...(sizes.length > 1
                  ? [
                      {
                        '@type': 'ListItem',
                        position: 2,
                        name: p.name,
                        ...(absoluteUrl(familyPath(p)) ? { item: absoluteUrl(familyPath(p)) } : {}),
                      },
                    ]
                  : []),
                {
                  '@type': 'ListItem',
                  position: sizes.length > 1 ? 3 : 2,
                  name: `${p.name} ${p.weight}`,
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
