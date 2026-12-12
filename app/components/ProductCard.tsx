import { useRef, useState } from "react";
import { gql, type StorefrontApi } from "@shopify/hydrogen";
import { Link } from "react-router";

// The Hydrogen docs create `useCartForm` in your own cart.ts with createCartComponents().
// Find that file with:  grep -rn "createCartComponents" app/
// and point this import at it.
import { useCartForm } from "~/lib/cart";

/** Store-wide coupon line. Set to null to hide it. */
const OFFER: { code: string; percent: number } | null = {
  code: "FLAT25",
  percent: 25,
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
    variants(first: 2) {
      nodes {
        id
        availableForSale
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
            <Link to={href} className={buttonClass}>
              Choose options
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

const buttonClass =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[#f9dc4c] py-3 text-[15px] font-semibold text-neutral-900 transition-colors hover:bg-[#f2d23a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900";

/** Follows the Hydrogen docs: "Change the cart with cart forms". */
function AddToCartButton({ variantId }: { variantId: string }) {
  const { formProps, register } = useCartForm();

  return (
    <form {...formProps()}>
      <input type="hidden" {...register("merchandiseId", { value: variantId })} />
      <button type="submit" className={buttonClass} {...register("add")}>
        <CartIcon />
        Add To Cart
      </button>
    </form>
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