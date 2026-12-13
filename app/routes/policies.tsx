import { gql } from "@shopify/hydrogen";
import { Link } from "react-router";

import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/policies";

const POLICIES_QUERY = gql(`
  query Policies {
    shop {
      privacyPolicy {
        id
        title
        handle
      }
      refundPolicy {
        id
        title
        handle
      }
      termsOfService {
        id
        title
        handle
      }
      shippingPolicy {
        id
        title
        handle
      }
    }
  }
`);

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Policies", shopName) }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const storefrontClient = context.get(storefrontClientContext);
  const { data } = await storefrontClient.graphql(POLICIES_QUERY);

  const shop = data?.shop;
  const policies = [
    shop?.privacyPolicy,
    shop?.refundPolicy,
    shop?.termsOfService,
    shop?.shippingPolicy,
  ].filter((p): p is NonNullable<typeof p> => Boolean(p));

  if (policies.length === 0) throw new Response("Not Found", { status: 404 });

  return { policies };
}

export default function PoliciesRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <div className="max-w-page px-margin mx-auto w-full py-8 md:py-12">
        <h1 className="type-display text-on-surface mb-6">Policies</h1>
        <ul role="list" className="flex max-w-xl flex-col gap-3">
          {loaderData.policies.map((policy) => (
            <li key={policy.id}>
              <Link
                to={`/policies/${policy.handle}`}
                className="text-on-surface hover:text-on-surface-secondary block rounded-lg border border-neutral-200 px-4 py-3 font-medium"
              >
                {policy.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}