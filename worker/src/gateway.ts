import type { EffectiveState, Env } from './types.ts';

/**
 * Optional Cloudflare Zero Trust Gateway Free API sync.
 * When CF_GATEWAY_ACCOUNT_ID, CF_GATEWAY_API_TOKEN, and CF_GATEWAY_LIST_ID are configured,
 * keeps a Gateway hostname list synchronized with the currently active blocked domains so
 * enrolled devices pointing directly at Cloudflare Gateway Free DoH get unlimited DNS queries/day.
 */
export async function syncCloudflareGateway(env: Env, eff: EffectiveState): Promise<boolean> {
  const acct = env.CF_GATEWAY_ACCOUNT_ID?.trim();
  const tok = env.CF_GATEWAY_API_TOKEN?.trim();
  const listId = env.CF_GATEWAY_LIST_ID?.trim();
  if (!acct || !tok || !listId) return false;

  const items = eff.blocked_domains.slice(0, 1000).map((d) => ({ value: d }));
  const r = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${acct}/gateway/lists/${listId}`,
    {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${tok}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: 'focus-fortress-active',
        description: 'Managed automatically by Focus Fortress Cloudflare Worker',
        items,
      }),
    },
  );
  return r.ok;
}
