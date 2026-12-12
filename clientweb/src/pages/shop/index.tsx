import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router";
import { Search } from "lucide-react";
import { SlidersHorizontal, X, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Breadcrumb from "../../components/breadcrumb";
import ProductCard from "../../components/productcard";
import { useCatalog, useCatalogCategories, useProductFeed } from "../../hooks/useCatalog";
import { useTenant } from "../../contexts/tenant";
import { useCatalogPrice } from "../../utils/catalogprice";
import { stockAware } from "../../utils/stock";

type SortKey = "popularity" | "price-asc" | "price-desc" | "rating" | "newest";

const sortOptions: { id: SortKey; label: string; priceOnly?: boolean }[] = [
  { id: "popularity", label: "Popularity" },
  { id: "newest", label: "Newest first" },
  { id: "price-asc", label: "Price: Low to High", priceOnly: true },
  { id: "price-desc", label: "Price: High to Low", priceOnly: true },
  { id: "rating", label: "Customer Rating" },
];

const PAGE_SIZE = 8;

// Uploads go through the server's resizer, as the home hero banner does.
const bannerSrc = (url: string) =>
  /\/uploads\//.test(url) && !url.includes("?") ? `${url}?w=1600` : url;
const youTubeId = (url: string) =>
  url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/)?.[1];
const DEFAULT_MAX_PRICE = 30000;

export default function ShopPage() {
  const { displayProductPrice, shopProductImageRatio, shopInfiniteScroll } = useTenant();
  // The slider still filters on the real stored rate — only its label is
  // doubled, so the number the shopper drags to matches the prices printed on
  // the cards beside it (which ProductCard doubles the same way).
  const { formatCatalogPrice } = useCatalogPrice();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [priceMax, setPriceMax] = useState(DEFAULT_MAX_PRICE);
  const [sortBy, setSortBy] = useState<SortKey>("popularity");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [priceTouched, setPriceTouched] = useState(false);

  // Plain browsing (all or one category, default sort) pages from the server, so the shop opens fast.
  // Search, several categories, brands, price filter or price sort need the whole list, loaded only then.
  const serverMode = selectedCategories.length <= 1 && !selectedBrands.length && !priceTouched && !query.trim() && !sortBy.startsWith("price");
  const { categories, total: catalogTotal } = useCatalogCategories();
  const full = useCatalog({ skip: serverMode });
  const feed = useProductFeed(
    { categoryid: selectedCategories[0] || null },
    { pageSize: shopInfiniteScroll ? 24 : PAGE_SIZE, page: shopInfiniteScroll ? undefined : page, skip: !serverMode }
  );
  const products = serverMode ? feed.products : full.products;
  const loading = serverMode ? feed.loading : full.loading;
  // One category open: its banner / video (if any) sits above the products.
  const activeCategory = selectedCategories.length === 1 ? categories.find((c) => c.id === selectedCategories[0]) : undefined;
  const serverCount = selectedCategories[0] ? categories.find((c) => c.id === selectedCategories[0])?.items ?? 0 : catalogTotal;

  // Support /shop?category=<id> links from CategoryGrid / Header nav, and
  // /shop?q=<text> from the header search bar.
  useEffect(() => {
    const fromUrl = searchParams.get("category");
    if (fromUrl) setSelectedCategories([fromUrl]);
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  const maxPrice = useMemo(
    () => Math.max(DEFAULT_MAX_PRICE, ...products.map((p) => p.price)),
    [products]
  );

  // Once real products load, make sure the price slider actually covers
  // their full range instead of clipping at the placeholder default.
  useEffect(() => {
    setPriceMax((prev) => (prev === DEFAULT_MAX_PRICE ? maxPrice : prev));
  }, [maxPrice]);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand).filter(Boolean))),
    [products]
  );

  const toggle = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let result = products.filter((p) => {
      if (selectedCategories.length && !selectedCategories.includes(p.category)) return false;
      if (selectedBrands.length && !selectedBrands.includes(p.brand)) return false;
      if (p.price > priceMax) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.categoryName?.toLowerCase().includes(q)) return false;
      return true;
    });

    // Whatever the shopper sorts by, out-of-stock stays at the end.
    result = [...result].sort(stockAware((a, b) => {
      switch (sortBy) {
        case "price-asc":
          return a.price - b.price;
        case "price-desc":
          return b.price - a.price;
        case "rating":
          return b.rating - a.rating;
        case "newest":
          return a.badge === "NEW" ? -1 : b.badge === "NEW" ? 1 : 0;
        default:
          return b.ratingCount - a.ratingCount;
      }
    }));

    return result;
  }, [products, selectedCategories, selectedBrands, priceMax, sortBy, query]);

  const resultCount = serverMode ? serverCount : filtered.length;
  const totalPages = Math.max(1, Math.ceil(resultCount / PAGE_SIZE));

  // Settings -> Website — Shop Page -> Infinite Scroll. On: `page` counts how
  // many PAGE_SIZE batches are showing, and reaching the bottom of the grid
  // adds the next batch. Off: `page` is the one numbered page on screen.
  // Every filter/sort/search change already resets `page` to 1, so both modes
  // start from the top of the new result set.
  const paged = serverMode
    ? filtered
    : shopInfiniteScroll
      ? filtered.slice(0, page * PAGE_SIZE)
      : filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasMore = shopInfiniteScroll && (serverMode ? feed.hasMore : page < totalPages);

  // Sentinel just below the grid; when it scrolls into view (with a 400px
  // head start so the next batch is there before the shopper hits the end),
  // load the next batch.
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore) return;
    const el = loadMoreRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (serverMode) feed.loadMore();
        else setPage((n) => Math.min(totalPages, n + 1));
      },
      { rootMargin: "400px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, totalPages, page, serverMode, feed.loadMore]);

  // Search typed into the box resets to the top too (it doesn't go through
  // toggle()/clearFilters, which already do).
  useEffect(() => {
    setPage(1);
  }, [query, sortBy]);

  // Filtering down while deep in the list used to leave `page` past the end,
  // so a perfectly good result set rendered as "No products match your
  // filters". Snap back to the first page whenever the list gets shorter.
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  /**
   * Which page numbers to actually print: first, last, and a small window
   * around the current one, with "…" standing in for the runs we skip.
   *
   * This is not only cosmetic. The row is a non-wrapping flex, so the full
   * catalog's 32 pages made it ~1400px wide — and because the page's layout
   * column is `1fr` (whose automatic minimum is its content's minimum), that
   * row stretched the whole product grid past the page and put a horizontal
   * scrollbar on /shop. Arriving from Featured Products or New Arrivals lands
   * on the unfiltered list, which is exactly when it showed; picking a
   * category cut the list to one page and the row disappeared, which is why
   * the same screen looked right that way round.
   */
  const pageItems = useMemo(() => {
    const items: (number | "gap")[] = [];
    let previous = 0;
    for (let n = 1; n <= totalPages; n++) {
      const near = n === 1 || n === totalPages || Math.abs(n - page) <= 1;
      if (!near) continue;
      if (previous && n - previous > 1) items.push("gap");
      items.push(n);
      previous = n;
    }
    return items;
  }, [totalPages, page]);

  const clearFilters = () => {
    setSelectedCategories([]);
    setSelectedBrands([]);
    setPriceMax(maxPrice);
    setPriceTouched(false);
    setPage(1);
  };

  const FiltersPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-ink-900">Filters</h3>
        <button onClick={clearFilters} className="text-xs font-semibold text-brand-700 hover:text-brand-800">
          Clear all
        </button>
      </div>

      <div>
        <h4 className="mb-3 text-sm font-semibold text-ink-900">Category</h4>
        <div className="space-y-2.5">
          {categories.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={selectedCategories.includes(c.id)}
                onChange={() => toggle(selectedCategories, c.id, setSelectedCategories)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              {c.name}
              <span className="ml-auto text-xs text-slate-400">{c.items}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-5">
        <h4 className="mb-3 text-sm font-semibold text-ink-900">Brand</h4>
        <div className="space-y-2.5">
          {brands.map((b) => (
            <label key={b} className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={selectedBrands.includes(b)}
                onChange={() => toggle(selectedBrands, b, setSelectedBrands)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              {b}
            </label>
          ))}
        </div>
      </div>

      {displayProductPrice && (
        <div className="border-t border-slate-100 pt-5">
          <h4 className="mb-3 text-sm font-semibold text-ink-900">Max Price: {formatCatalogPrice(priceMax)}</h4>
          <input
            type="range"
            min={500}
            max={maxPrice}
            step={500}
            value={priceMax}
            onChange={(e) => {
              setPriceMax(Number(e.target.value));
              setPriceTouched(true);
              setPage(1);
            }}
            className="w-full accent-brand-600"
          />
        </div>
      )}
    </div>
  );

  return (
    <div>
      <Breadcrumb items={[{ label: "Shop" }]} />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
              {query ? `Results for "${query}"` : "All Products"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{resultCount} products across every category</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  navigate(`/shop?q=${encodeURIComponent(e.target.value)}`, { replace: true });
                }}
                placeholder="Search products…"
                className="w-56 rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <button
              onClick={() => setMobileFiltersOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-ink-900 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" /> Filters
            </button>
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="appearance-none rounded-lg border border-slate-200 bg-white px-3 py-2 pr-8 text-sm font-medium text-ink-900 outline-none focus:border-brand-500"
              >
                {sortOptions
                  .filter((o) => displayProductPrice || !o.priceOnly)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      Sort: {o.label}
                    </option>
                  ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
            </div>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block">{FiltersPanel}</aside>

          {/* min-w-0: a `1fr` track's automatic minimum is its content's
              minimum, so without this any wide child (the pager, a long
              unbroken name) pushes the grid past the page instead of the
              child having to fit. */}
          <div className="min-w-0">
            {activeCategory && (activeCategory.banner || activeCategory.video) && (
              <div className="mb-6 space-y-4">
                {activeCategory.banner && (
                  <img
                    src={bannerSrc(activeCategory.banner)}
                    alt={activeCategory.name}
                    className="max-h-80 w-full rounded-2xl object-cover"
                  />
                )}
                {activeCategory.video && youTubeId(activeCategory.video) ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youTubeId(activeCategory.video)}?rel=0&playsinline=1`}
                    title={activeCategory.name}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    // No popups or top navigation: the YouTube logo and "More videos" can't take the shopper away.
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                    allowFullScreen
                    className="aspect-video w-full max-w-3xl rounded-2xl bg-black"
                  />
                ) : activeCategory.video && (
                  <video
                    src={activeCategory.video}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full max-w-3xl rounded-2xl bg-black"
                  />
                )}
              </div>
            )}
            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
                ))}
              </div>
            ) : paged.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 py-20 text-center">
                <p className="text-lg font-semibold text-ink-900">No products match your filters</p>
                <p className="mt-1 text-sm text-slate-500">Try clearing some filters to see more results.</p>
                <button
                  onClick={clearFilters}
                  className="mt-4 rounded-lg bg-ink-900 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {paged.map((p) => (
                  <ProductCard key={p.id} product={p} imageRatio={shopProductImageRatio} />
                ))}
              </div>
            )}

            {hasMore && (
              <div ref={loadMoreRef} className="mt-8 flex justify-center py-4" aria-live="polite">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-brand-700" />
              </div>
            )}

            {!shopInfiniteScroll && totalPages > 1 && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => setPage((n) => Math.max(1, n - 1))}
                  disabled={page === 1}
                  aria-label="Previous page"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-ink-900 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                {pageItems.map((item, i) =>
                  item === "gap" ? (
                    <span key={`gap-${i}`} className="px-1 text-sm text-slate-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      onClick={() => setPage(item)}
                      aria-current={page === item ? "page" : undefined}
                      className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold ${
                        page === item
                          ? "bg-brand-700 text-white"
                          : "border border-slate-200 text-ink-900 hover:bg-slate-50"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  onClick={() => setPage((n) => Math.min(totalPages, n + 1))}
                  disabled={page === totalPages}
                  aria-label="Next page"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-ink-900 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile filters drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileFiltersOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-80 max-w-[85vw] overflow-y-auto bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink-900">Filters</h2>
              <button onClick={() => setMobileFiltersOpen(false)} aria-label="Close filters">
                <X className="h-5 w-5" />
              </button>
            </div>
            {FiltersPanel}
            <button
              onClick={() => setMobileFiltersOpen(false)}
              className="mt-6 w-full rounded-lg bg-brand-700 py-2.5 text-sm font-semibold text-white"
            >
              Show {resultCount} results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
