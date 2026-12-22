import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { seoTitle, collectionPath, collectionUrl, getCollectionByHandle, getCollectionTree, getPage, hasProducts, type CollectionNode } from '@/lib/catalog';
import { tidyTitle } from '@/lib/colors';
import { ListingView, Crumbs, type SearchParams } from '@/components/store/ListingView';
import { sanitizeHtml, stripHtml } from '@/components/store/sanitize';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getStoreTheme } from '@/lib/theme/store';

type Params = { params: Promise<{ slug: string[] }>; searchParams: Promise<SearchParams> };
const lastSeg = (slug: string[]) => decodeURIComponent(slug[slug.length - 1] ?? '').toLowerCase();

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const handle = lastSeg((await params).slug);
  const c = await getCollectionByHandle(handle);
  if (c) {
    return {
      title: await seoTitle(c.seoTitle, c.title), description: c.seoDescription || stripHtml(c.descriptionHtml || '').slice(0, 160) || undefined,
      alternates: { canonical: await collectionUrl(c) },
      ...(hasProducts(c) ? {} : { robots: { index: false, follow: true } }), // empty category: not worth a search result
      openGraph: c.imageUrl ? { images: [c.imageUrl] } : undefined,
    };
  }
  const p = await getPage(handle);
  if (p) return { title: await seoTitle(p.seoTitle, p.title), description: p.seoDescription || stripHtml(p.bodyHtml).slice(0, 160), alternates: { canonical: `/${p.handle}/` } };
  return { title: 'Página não encontrada' };
}

export default async function CatchAll({ params, searchParams }: Params) {
  const { slug } = await params;
  const handle = lastSeg(slug);
  const c = await getCollectionByHandle(handle);
  if (c) return <CollectionPage c={c} sp={await searchParams} />;
  const { doc, preview } = await getStoreTheme();
  // the editor preview also opens hidden pages, so they can be prepared before going live
  const page = (await getPage(handle)) ?? (preview ? (await db.select().from(schema.pages).where(eq(schema.pages.handle, handle)).limit(1))[0] ?? null : null);
  if (!page) notFound();
  // the theme editor keeps unpublished page edits in the draft; only the editor preview sees them
  const edit = preview ? doc.pages[String(page.id)] : undefined;
  const title = edit?.title ?? page.title;
  const body = (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title }]} />
        <h1>{title}</h1>
      </div>
      <div className="page-c" dangerouslySetInnerHTML={{ __html: sanitizeHtml(edit?.bodyHtml ?? page.bodyHtml) }} />
    </>
  );
  return preview ? <div data-section-id={`page-${page.id}`} data-section-label="Texto da página">{body}</div> : body;
}

async function CollectionPage({ c, sp }: { c: CollectionNode; sp: SearchParams }) {
  const tree = await getCollectionTree();
  const path = await collectionPath(c);
  const urlOf = (n: CollectionNode) => '/' + [...path.slice(0, path.indexOf(n)), n].map(x => x.handle).join('/') + '/';
  const crumbs = [{ title: 'Início', href: '/' }, ...path.map(n => ({ title: tidyTitle(n.title), href: urlOf(n) }))];
  const kids = c.children.filter(hasProducts);
  const subcats = await Promise.all(kids.map(async k => ({ title: k.title, href: await collectionUrl(k) })));
  const parent = c.parentId != null ? tree.byId.get(c.parentId) : undefined;
  const pool = kids.length ? kids : parent ? parent.children.filter(hasProducts) : tree.roots.filter(hasProducts);
  const categories = await Promise.all(pool.map(async k => ({ title: k.title, href: await collectionUrl(k), on: k.id === c.id })));
  // a parent shows the products of all its descendants
  const ids: number[] = [];
  const walk = (n: CollectionNode) => { ids.push(n.id); n.children.forEach(walk); };
  walk(c);
  return (
    <ListingView sp={sp} title={tidyTitle(c.title)} descriptionHtml={c.descriptionHtml ? sanitizeHtml(c.descriptionHtml) : null} crumbs={crumbs}
      base={{ collectionIds: ids, orderCollectionId: c.id }} defaultSort={c.defaultSort} categories={categories} subcats={subcats}
      emptyText="Ainda não há produtos nesta categoria." imageUrl={c.imageUrl}
      banner={{ url: c.bannerUrl, mobileUrl: c.bannerMobileUrl, link: c.bannerLink }} />
  );
}
