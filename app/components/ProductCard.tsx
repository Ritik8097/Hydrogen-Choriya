import { useEffect, useId, useMemo, useRef, useState } from "react";
import { gql, type StorefrontApi } from "@shopify/hydrogen";
import { Link } from "react-router";

// The Hydrogen docs create `useCartForm` in your own cart.ts with createCartComponents().
// Find that file with:  grep -rn "createCartComponents" app/
// and point this import at it.
import { useCartForm } from "~/lib/cart";

/** Store-wide coupon line. Set to null to hide it. */
const OFFER: { code: string; percent: number } | null = {
  code: "FLAT10",
  percent: 10,
};

export const PRODUCT_CARD_FRAGMENT = gql(`
  fragment ProductCard on Product {
    handle
    title
    tags
    availableForSale
    featuredImage {
      url
      altText
    }
    images(first: 5) {
      nodes {
        url
        altText
      }
    }
    variants(first: 30) {
      nodes {
        id
        title
        availableForSale
        selectedOptions {
          name
          value
        }
        price {
          amount
          currencyCode
        }
        compareAtPrice {
          amount
          currencyCode
        }
        image {
          url
          altText
        }
      }
    }
    subtitle: metafield(namespace: "custom", key: "subtitle") {
      value
    }
    benefits: metafield(namespace: "custom", key: "benefits") {
      value
    }
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
    compareAtPriceRange {
      minVariantPrice {
        amount
        currencyCode
      }
    }
  }
`);

const PRODUCT_CARD_SHAPE_QUERY = gql(
  `query ProductCardShape { products(first: 1) { nodes { ...ProductCard } } }`,
  [PRODUCT_CARD_FRAGMENT],
);

export type ProductCardData = StorefrontApi.ResultOf<
  typeof PRODUCT_CARD_SHAPE_QUERY
>["products"]["nodes"][number];

type Variant = ProductCardData["variants"]["nodes"][number];

type ProductCardProps = {
  product: ProductCardData;
  priority?: boolean;
};

/** ₹699 instead of ₹699.00 */
function fmt(amount: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/** Ask Shopify's CDN for a right-sized image instead of the full original. */
function sized(url: string, width: number) {
  try {
    const u = new URL(url);
    u.searchParams.set("width", String(width));
    return u.toString();
  } catch {
    return url;
  }
}

const WIDTHS = [320, 480, 640, 800];

function parseBenefits(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 2) : [];
  } catch {
    return raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
  }
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const sliderRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);

  const images = product.images.nodes.length
    ? product.images.nodes
    : product.featuredImage
      ? [product.featuredImage]
      : [];

  const currency = product.priceRange.minVariantPrice.currencyCode;
  const price = parseFloat(product.priceRange.minVariantPrice.amount);
  const compareAt = parseFloat(product.compareAtPriceRange.minVariantPrice.amount);
  const onSale = compareAt > price;
  const percentOff = onSale ? Math.round((1 - price / compareAt) * 100) : 0;
  const offerPrice = OFFER ? Math.round(price * (1 - OFFER.percent / 100)) : null;

  const variants = product.variants.nodes;
  const singleVariant = variants.length === 1 ? variants[0] : null;
  const canBuy = product.availableForSale;
  const isBestSeller = product.tags.some(
    (t) => t.toLowerCase().replace(/\s+/g, "-") === "best-seller",
  );
  const benefits = parseBenefits(product.benefits?.value);
  const subtitle = product.subtitle?.value;
  const href = `/products/${product.handle}`;

  function onScroll() {
    const el = sliderRef.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  }

  function goTo(index: number) {
    const el = sliderRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: index * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <article
      className="flex h-full flex-col rounded-[22px] bg-white p-3 shadow-[0_1px_12px_rgba(0,0,0,0.07)]"
      aria-label={product.title}
      data-testid="product-card"
    >
      {/* Image slider */}
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-neutral-100">
        <div
          ref={sliderRef}
          onScroll={onScroll}
          className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((img, i) => (
            <Link
              key={img.url}
              to={href}
              tabIndex={i === active ? 0 : -1}
              aria-label={`${product.title}, photo ${i + 1} of ${images.length}`}
              className="block h-full shrink-0 basis-full snap-center"
            >
              <img
                src={sized(img.url, 640)}
                srcSet={WIDTHS.map((w) => `${sized(img.url, w)} ${w}w`).join(", ")}
                sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 90vw"
                alt={img.altText ?? product.title}
                className="h-full w-full object-cover"
                loading={priority && i === 0 ? "eager" : "lazy"}
                fetchPriority={priority && i === 0 ? "high" : "auto"}
                decoding="async"
                draggable={false}
              />
            </Link>
          ))}
        </div>

        {isBestSeller ? (
          <span className="absolute left-0 top-0 rounded-br-xl bg-[#c4412b] px-3 py-1.5 text-xs font-semibold text-white">
            Best Seller
          </span>
        ) : !product.availableForSale ? (
          <span className="absolute left-0 top-0 rounded-br-xl bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white">
            Sold out
          </span>
        ) : null}

        {/* Dots in a notch at the bottom-left */}
        {images.length > 1 ? (
          <div className="absolute bottom-0 left-0 rounded-tr-2xl bg-white pr-2 pt-1.5">
            <span
              aria-hidden
              className="absolute bottom-0 left-full h-4 w-4 bg-[radial-gradient(circle_at_100%_0,transparent_15px,white_16px)]"
            />
            <div
              className="flex items-center gap-1.5 rounded-full bg-[#e8f3e4] px-2.5 py-2"
              role="tablist"
              aria-label="Product photos"
            >
              {images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-label={`Show photo ${i + 1}`}
                  onClick={() => goTo(i)}
                  className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                    i === active
                      ? "w-4 bg-[#2f5d34]"
                      : "w-1.5 bg-[#2f5d34]/30 hover:bg-[#2f5d34]/60"
                  }`}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Title, subtitle, chips */}
      <div className="mt-3 min-w-0">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-neutral-900">
          <Link to={href}>{product.title}</Link>
        </h3>
        {subtitle ? (
          <p className="mt-0.5 line-clamp-1 text-[13px] text-neutral-500">{subtitle}</p>
        ) : null}
        {benefits.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {benefits.map((b) => (
              <li
                key={b}
                className="rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
              >
                {b}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* Price + offer */}
      <div className="mt-auto pt-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xl font-bold text-neutral-900">
            <span className="sr-only">Price: </span>
            {fmt(price, currency)}
          </span>
          {onSale ? (
            <>
              <s className="text-sm text-neutral-400">
                <span className="sr-only">Regular price: </span>
                {fmt(compareAt, currency)}
              </s>
              <span className="text-xs font-semibold text-[#2f5d34]">
                {percentOff}% off
              </span>
            </>
          ) : null}
        </div>

        {OFFER && offerPrice !== null ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[#2f5d34]">
            <PercentIcon />
            <span className="truncate">
              {fmt(offerPrice, currency)} with code {OFFER.code}
            </span>
          </p>
        ) : null}

        {/* Action */}
        <div className="mt-3">
          {!canBuy ? (
            <button
              type="button"
              disabled
              className="w-full cursor-not-allowed rounded-xl bg-neutral-200 py-3 text-[15px] font-semibold text-neutral-500"
            >
              Sold out
            </button>
          ) : singleVariant ? (
            <AddToCartButton variantId={singleVariant.id} />
          ) : (
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-haspopup="dialog"
              className={buttonClass}
            >
              Choose options
            </button>
          )}
        </div>
      </div>

      {quickOpen ? (
        <QuickViewDialog product={product} onClose={() => setQuickOpen(false)} />
      ) : null}
    </article>
  );
}

const buttonClass =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[#f9dc4c] py-3 text-[15px] font-semibold text-neutral-900 transition-colors hover:bg-[#f2d23a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900";

/** Follows the Hydrogen docs: "Change the cart with cart forms". */
function AddToCartButton({
  variantId,
  disabled = false,
  onAdd,
}: {
  variantId: string;
  disabled?: boolean;
  onAdd?: () => void;
}) {
  const { formProps, register } = useCartForm();

  return (
    <form {...formProps(onAdd ? { beforeSubmit: onAdd } : undefined)}>
      <input type="hidden" {...register("merchandiseId", { value: variantId })} />
      <button
        type="submit"
        className={`${buttonClass} disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 disabled:hover:bg-neutral-200`}
        disabled={disabled}
        {...register("add")}
      >
        {disabled ? (
          "Sold out"
        ) : (
          <>
            <CartIcon />
            Add To Cart
          </>
        )}
      </button>
    </form>
  );
}

/**
 * Quick-view popup for products with several variants: photos, options, price
 * and Add To Cart, without leaving the listing page.
 */
function QuickViewDialog({
  product,
  onClose,
}: {
  product: ProductCardData;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const variants = product.variants.nodes;

  const images = useMemo(
    () =>
      product.images.nodes.length
        ? product.images.nodes
        : product.featuredImage
          ? [product.featuredImage]
          : [],
    [product.images.nodes, product.featuredImage],
  );

  // Option groups (Size, Color…) built from the variants, in their original order.
  const optionGroups = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const v of variants) {
      for (const o of v.selectedOptions) {
        const values = groups.get(o.name) ?? [];
        if (!values.includes(o.value)) values.push(o.value);
        groups.set(o.name, values);
      }
    }
    return [...groups.entries()].map(([name, values]) => ({ name, values }));
  }, [variants]);

  const [selected, setSelected] = useState<Record<string, string>>(() => {
    const first = variants.find((v) => v.availableForSale) ?? variants[0];
    return Object.fromEntries((first?.selectedOptions ?? []).map((o) => [o.name, o.value]));
  });
  const [imgIndex, setImgIndex] = useState(0);

  const variant: Variant | undefined = variants.find((v) =>
    v.selectedOptions.every((o) => selected[o.name] === o.value),
  );

  // Open as a real modal (focus trap, Esc to close, backdrop) and lock page scroll.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Jump to the variant's own photo when the shopper picks a colour.
  const variantImageUrl = variant?.image?.url;
  useEffect(() => {
    if (!variantImageUrl) return;
    const base = variantImageUrl.split("?")[0];
    const index = images.findIndex((img) => img.url.split("?")[0] === base);
    if (index >= 0) setImgIndex(index);
  }, [variantImageUrl, images]);

  function choose(name: string, value: string) {
    const candidates = variants.filter((v) =>
      v.selectedOptions.some((o) => o.name === name && o.value === value),
    );
    if (candidates.length === 0) return;
    // Keep the other choices where possible; otherwise fall back to the closest variant.
    const score = (v: Variant) =>
      v.selectedOptions.filter((o) => o.name !== name && selected[o.name] === o.value).length * 2 +
      (v.availableForSale ? 1 : 0);
    const best = candidates.reduce((a, b) => (score(b) > score(a) ? b : a));
    setSelected(Object.fromEntries(best.selectedOptions.map((o) => [o.name, o.value])));
  }

  function isAvailable(name: string, value: string) {
    return variants.some(
      (v) =>
        v.availableForSale &&
        v.selectedOptions.some((o) => o.name === name && o.value === value) &&
        v.selectedOptions.every((o) => o.name === name || selected[o.name] === o.value),
    );
  }

  const shownPrice = variant?.price ?? product.priceRange.minVariantPrice;
  const shownCompare = variant?.compareAtPrice ?? null;
  const priceNum = parseFloat(shownPrice.amount);
  const compareNum = shownCompare ? parseFloat(shownCompare.amount) : 0;
  const onSale = compareNum > priceNum;
  const percentOff = onSale ? Math.round((1 - priceNum / compareNum) * 100) : 0;
  const mainImage = images[imgIndex] ?? images[0];
  const canAdd = Boolean(variant?.availableForSale);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dimmed backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-white p-0 text-neutral-900 backdrop:bg-black/50 sm:m-auto sm:w-[min(880px,calc(100vw-2rem))] sm:rounded-3xl"
    >
      <div className="relative max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 inline-flex size-10 items-center justify-center rounded-full bg-white/90 shadow hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-neutral-900"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className="grid md:grid-cols-2">
          {/* Photos */}
          <div className="bg-neutral-100 p-3 sm:p-4">
            <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-neutral-200">
              {mainImage ? (
                <img
                  src={sized(mainImage.url, 800)}
                  srcSet={WIDTHS.map((w) => `${sized(mainImage.url, w)} ${w}w`).join(", ")}
                  sizes="(min-width: 768px) 420px, 92vw"
                  alt={mainImage.altText ?? product.title}
                  className="h-full w-full object-cover"
                  decoding="async"
                />
              ) : null}
            </div>
            {images.length > 1 ? (
              <ul className="mt-3 flex gap-2 overflow-x-auto" role="list">
                {images.map((img, i) => (
                  <li key={img.url} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setImgIndex(i)}
                      aria-label={`Show photo ${i + 1}`}
                      aria-current={i === imgIndex}
                      className={`block size-14 overflow-hidden rounded-lg border-2 sm:size-16 ${
                        i === imgIndex ? "border-neutral-900" : "border-transparent"
                      }`}
                    >
                      <img
                        src={sized(img.url, 160)}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* Details */}
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="pr-10">
              <h2 id={titleId} className="text-lg font-semibold leading-snug sm:text-xl">
                {product.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="text-2xl font-bold">
                  <span className="sr-only">Price: </span>
                  {fmt(priceNum, shownPrice.currencyCode)}
                </span>
                {onSale && shownCompare ? (
                  <>
                    <s className="text-sm text-neutral-400">
                      <span className="sr-only">Regular price: </span>
                      {fmt(compareNum, shownCompare.currencyCode)}
                    </s>
                    <span className="text-sm font-semibold text-[#2f5d34]">
                      {percentOff}% off
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {optionGroups.map((group) => (
              <fieldset key={group.name} className="min-w-0">
                <legend className="mb-2 text-sm font-medium">
                  {group.name}:{" "}
                  <span className="font-normal text-neutral-600">{selected[group.name]}</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {group.values.map((value) => {
                    const isSelected = selected[group.name] === value;
                    const available = isAvailable(group.name, value);
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => choose(group.name, value)}
                        className={`min-w-11 rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 ${
                          isSelected
                            ? "border-neutral-900 bg-neutral-900 text-white"
                            : available
                              ? "border-neutral-300 hover:border-neutral-900"
                              : "border-dashed border-neutral-300 text-neutral-400 line-through"
                        }`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="mt-auto flex flex-col gap-3 pt-2">
              {variant ? (
                <AddToCartButton
                  variantId={variant.id}
                  disabled={!canAdd}
                  // Close once the add has started; the cart updates in the background.
                  onAdd={() => window.setTimeout(() => dialogRef.current?.close(), 250)}
                />
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-xl bg-neutral-200 py-3 text-[15px] font-semibold text-neutral-500"
                >
                  Unavailable
                </button>
              )}
              <Link
                to={`/products/${product.handle}`}
                onClick={() => dialogRef.current?.close()}
                className="text-center text-sm font-medium text-neutral-700 underline underline-offset-2 hover:text-neutral-900"
              >
                View full details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

function PercentIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <path d="M14 1.5l10.8 6.25v12.5L14 26.5 3.2 20.25V7.75z" fill="#2f5d34" />
      <text x="14" y="19" textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
        %
      </text>
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h2.5l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20 8H6" />
      <circle cx="9" cy="19.5" r="1.3" />
      <circle cx="17" cy="19.5" r="1.3" />
    </svg>
  );
}