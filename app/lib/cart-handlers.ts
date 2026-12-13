import { createCartServerHandlers, gql } from "@shopify/hydrogen";

const CART_FRAGMENT = gql(`
  fragment CartFragment on Cart {
    discountCodes {
      code
      applicable
    }
    discountLines: lines(first: 100) {
      nodes {
        id
        discountAllocations {
          discountedAmount {
            amount
            currencyCode
          }
          ... on CartAutomaticDiscountAllocation {
            title
          }
          ... on CartCodeDiscountAllocation {
            code
          }
          ... on CartCustomDiscountAllocation {
            title
          }
        }
      }
    }
  }
`);

export const cartHandlers = createCartServerHandlers({ fragment: CART_FRAGMENT });