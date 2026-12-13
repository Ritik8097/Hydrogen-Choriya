import { useMemo } from "react";

import { useCart, useCartForm } from "~/lib/cart";
import { formatPrice } from "~/lib/money";

/**
 * Totals every discount (automatic and coupon code) across the cart lines,
 * grouped by name, so the cart can show "FLAT25  −₹175".
 * Needs the `discountLines` alias added to CartFragment in lib/cart-handlers.ts.
 */
export function useDiscountBreakdown() {
  const discountLines = useCart((state) => state.data.discountLines);

  return useMemo(() => {
    const groups = new Map<string, { label: string; amount: number; currencyCode: string }>();

    for (const line of discountLines?.nodes ?? []) {
      for (const allocation of line.discountAllocations ?? []) {
        const label =
          ("code" in allocation && allocation.code) ||
          ("title" in allocation && allocation.title) ||
          "Discount";
        const amount = parseFloat(allocation.discountedAmount.amount);
        const existing = groups.get(label);
        if (existing) existing.amount += amount;
        else
          groups.set(label, {
            label,
            amount,
            currencyCode: allocation.discountedAmount.currencyCode,
          });
      }
    }

    return [...groups.values()].filter((g) => g.amount > 0);
  }, [discountLines]);
}

/** "You saved" rows, shown only when a discount is actually applied. */
export function DiscountBreakdown() {
  const breakdown = useDiscountBreakdown();
  if (breakdown.length === 0) return null;

  return (
    <ul role="list" className="mt-3 flex flex-col gap-1.5">
      {breakdown.map((d) => (
        <li key={d.label} className="flex items-center justify-between text-sm text-[#2f5d34]">
          <span className="flex items-center gap-1.5 font-medium">
            <TagIcon />
            {d.label}
          </span>
          <span className="font-semibold">
            −{formatPrice({ amount: d.amount.toFixed(2), currencyCode: d.currencyCode } as never)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Apply-a-code form + the list of codes already on the cart (with Remove). */
export function CartDiscountCodes() {
  const { formProps, register } = useCartForm();
  const discountCodes = useCart((state) => state.data.discountCodes);
  const pendingCodes = useCart((state) => state.pending.discountCodes);
  const discountErrors = useCart((state) => state.errors.discountCodes);

  return (
    <div>
      <form {...formProps()} className="flex gap-2">
        <label htmlFor="cart-discount-code" className="sr-only">
          Discount code
        </label>
        <input
          id="cart-discount-code"
          type="text"
          {...register("discountCode", { defaultValue: "" })}
          autoComplete="off"
          required
          placeholder="Discount code"
          className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 py-2.5 text-sm uppercase placeholder:normal-case focus-visible:outline focus-visible:outline-2 focus-visible:outline-neutral-900"
        />
        <button
          type="submit"
          {...register("discount-apply")}
          className="shrink-0 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          Apply
        </button>
      </form>

      {discountCodes
        .filter((discount) => discount.code)
        .map((discount) => {
          const errors = discountErrors.get(discount.code)?.userErrors ?? [];

          return (
            <form
              {...formProps()}
              key={discount.code}
              className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#e8f3e4] px-3 py-2 text-sm"
            >
              <input type="hidden" {...register("discountCode", { value: discount.code })} />
              <span
                className={`flex items-center gap-1.5 font-semibold text-[#2f5d34] ${
                  pendingCodes.has(discount.code) ? "opacity-40" : ""
                }`}
              >
                <TagIcon />
                {discount.code}
                {discount.applicable ? " applied" : " (not applicable)"}
              </span>
              <button
                type="submit"
                {...register("discount-remove")}
                aria-label={`Remove discount ${discount.code}`}
                className="text-xs font-semibold text-neutral-600 underline hover:text-neutral-900"
              >
                Remove
              </button>
              {errors.length > 0 ? (
                <p role="alert" className="basis-full text-xs text-red-700">
                  {errors.map((error) => error.message).join(" ")}
                </p>
              ) : null}
            </form>
          );
        })}
    </div>
  );
}

function TagIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="7.5" r="1.2" />
    </svg>
  );
}