import { gql } from "@shopify/hydrogen";
import { Link } from "react-router";

import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/policy";

const POLICY_QUERY = gql(`
  query Policy {
    shop {
      privacyPolicy {
        id
        title
        handle
        body
      }
      refundPolicy {
        id
        title
        handle
        body
      }
      termsOfService {
        id
        title
        handle
        body
      }
      shippingPolicy {
        id
        title
        handle
        body
      }
    }
  }
`);

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  const title = loaderData?.policy.title ?? "Policy";
  return [{ title: formatPageTitle(title, shopName) }];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const handle = params.handle;
  if (!handle) throw new Response("Not Found", { status: 404 });

  const storefrontClient = context.get(storefrontClientContext);
  const { data } = await storefrontClient.graphql(POLICY_QUERY);

  const shop = data?.shop;
  const policies = [
    shop?.privacyPolicy,
    shop?.refundPolicy,
    shop?.termsOfService,
    shop?.shippingPolicy,
  ];
  const policy = policies.find((p) => p?.handle === handle);

  if (!policy?.body) throw new Response("Not Found", { status: 404 });

  return { policy };
}

export default function PolicyRoute({ loaderData }: Route.ComponentProps) {
  const { policy } = loaderData;

  return (
    <main className="flex-1" id="main-content" tabIndex={-1}>
      <div className="max-w-page px-margin mx-auto w-full py-8 md:py-12">
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="text-on-surface-secondary flex items-center gap-1.5 text-sm">
            <li>
              <Link to="/" className="hover:text-on-surface py-2">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/policies" className="hover:text-on-surface py-2">
                Policies
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <span aria-current="page" className="text-on-surface font-medium">
                {policy.title}
              </span>
            </li>
          </ol>
        </nav>

        <h1 className="type-display text-on-surface mb-6">{policy.title}</h1>

        {/* Policy text is HTML written in your own Shopify admin (Settings → Policies). */}
        <div
          className="richtext text-on-surface max-w-3xl"
          dangerouslySetInnerHTML={{ __html: policy.body }}
        />
      </div>
    </main>
  );
}