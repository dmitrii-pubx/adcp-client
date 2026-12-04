// Buyer (SDK client), seller and campaign-governance agent, all in this page.
import {
  initAdcpBrowser,
  createAdcpServer,
  connectAgent,
  inProcessAgent,
  linkInProcess,
  InMemoryStateStore,
  createIdempotencyStore,
  memoryBackend,
} from '../browser-dist/index.js';

const stores = () => ({
  stateStore: new InMemoryStateStore(),
  idempotency: createIdempotencyStore({ backend: memoryBackend(), ttlSeconds: 86400 }),
  resolveIdempotencyPrincipal: () => 'advertiser-one',
});

function governanceAgent(plans, intents) {
  return createAdcpServer({
    name: 'Governance Agent',
    version: '0.0.0',
    ...stores(),
    governance: {
      syncPlans: async params => ({
        plans: params.plans.map(plan => {
          plans.set(plan.plan_id, { budget: plan.budget, committed: 0 });
          return { plan_id: plan.plan_id, status: 'active', version: 1 };
        }),
      }),
      // Intent check (buyer, before the call) reserves a ceiling; execution check (seller) commits against it.
      checkGovernance: async params => {
        const checkId = `chk_${crypto.randomUUID().slice(0, 8)}`;
        const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
        const deny = (checkType, planId, explanation) => ({
          check_id: checkId,
          check_type: checkType,
          plan_id: planId,
          verdict: 'denied',
          explanation,
          findings: [{ category_id: 'budget_authority', severity: 'critical', explanation }],
        });
        if (params.tool) {
          const plan = plans.get(params.plan_id);
          const amount = Number(params.payload?.total_budget?.amount ?? 0);
          const remaining = plan ? plan.budget.total - plan.committed : 0;
          if (!plan || amount > remaining)
            return deny('intent', params.plan_id, `Over budget (${amount} > ${remaining})`);
          const governanceContext = `gc_${checkId}`;
          intents.set(governanceContext, { planId: params.plan_id, ceiling: amount });
          return {
            check_id: checkId,
            check_type: 'intent',
            plan_id: params.plan_id,
            verdict: 'approved',
            explanation: `Within budget (${amount} <= ${remaining})`,
            governance_context: governanceContext,
            expires_at: expiresAt,
          };
        }
        const intent = intents.get(params.governance_context);
        const amount = Number(params.execution_commitment?.amount ?? 0);
        if (!intent) return deny('execution', undefined, 'Unknown governance_context');
        if (amount > intent.ceiling)
          return deny('execution', intent.planId, `Commitment ${amount} exceeds authorized ${intent.ceiling}`);
        plans.get(intent.planId).committed += amount;
        return {
          check_id: checkId,
          check_type: 'execution',
          plan_id: intent.planId,
          verdict: 'approved',
          explanation: `Committed ${amount}`,
          governance_context: params.governance_context,
          expires_at: expiresAt,
        };
      },
      reportPlanOutcome: async params => ({ outcome_id: `out_${params.check_id ?? 'none'}`, status: 'accepted' }),
    },
  });
}

function sellerAgent(governance) {
  return createAdcpServer({
    name: 'Seller Agent',
    version: '0.0.0',
    ...stores(),
    capabilities: { overrides: { media_buy: { governance_aware: true } } },
    resolveAccount: async ref => ({ id: ref.account_id ?? 'acct_1' }),
    mediaBuy: {
      getProducts: async () => ({
        products: [
          {
            product_id: 'homepage_display',
            name: 'Homepage display',
            description: 'Above-the-fold display on publisher-a.test',
            publisher_properties: [{ publisher_domain: 'publisher-a.test', selection_type: 'all' }],
            format_ids: [{ agent_url: 'https://creative.publisher-a.test', id: 'display_300x250' }],
            delivery_type: 'guaranteed',
            reporting_capabilities: {
              available_reporting_frequencies: ['daily'],
              expected_delay_minutes: 60,
              timezone: 'UTC',
              date_range_support: 'date_range',
              supports_webhooks: false,
              available_metrics: ['impressions'],
            },
            pricing_options: [
              { pricing_option_id: 'cpm_fixed', pricing_model: 'cpm', fixed_price: 12, currency: 'USD' },
            ],
          },
        ],
      }),
      createMediaBuy: async params => {
        const { amount, currency } = params.total_budget;
        const check = await governance().executeTask('check_governance', {
          caller: 'https://seller.publisher-a.test/mcp',
          governance_context: params.governance_context,
          planned_delivery: {
            start_time: params.start_time,
            end_time: params.end_time,
            total_budget: amount,
            currency,
          },
          execution_commitment: { amount, currency },
        });
        if (check.data?.verdict !== 'approved') {
          return { errors: [{ code: 'GOVERNANCE_DENIED', message: String(check.data?.explanation) }] };
        }
        return { media_buy_id: `mb_${Date.now()}`, status: 'active', packages: [] };
      },
    },
  });
}

export async function runThreeAgents({ onMessage, protocols = ['media-buy', 'governance'] } = {}) {
  console.debug('init schemas');
  await initAdcpBrowser({ protocols });
  console.debug('schemas ready');
  const plans = new Map();
  const intents = new Map();
  const sellerToGov = connectAgent(
    await linkInProcess(governanceAgent(plans, intents), { caller: 'seller', callee: 'governance', onMessage }),
    { agentName: 'governance' }
  );
  const buyerToGovMcp = await linkInProcess(governanceAgent(plans, intents), {
    caller: 'buyer',
    callee: 'governance',
    onMessage,
  });
  const buyerToSellerMcp = await linkInProcess(
    sellerAgent(() => sellerToGov),
    { caller: 'buyer', callee: 'seller', onMessage }
  );

  const planId = 'plan_spring';
  const buyerToGov = connectAgent(buyerToGovMcp, { agentName: 'governance' });
  const buyerToSeller = connectAgent(buyerToSellerMcp, {
    agentName: 'seller',
    governance: {
      campaign: {
        agent: inProcessAgent('governance', buyerToGovMcp),
        planId,
        callerUrl: 'https://buyer.advertiser-one.test',
      },
    },
  });

  console.debug('agents linked');
  const results = {};
  const synced = await buyerToGov.syncPlans({
    plans: [
      {
        plan_id: planId,
        brand: { domain: 'advertiser-one.test' },
        objectives: 'Spring launch',
        budget: { total: 5000, currency: 'USD', reallocation_unlimited: true },
        flight: { start: new Date().toISOString(), end: new Date(Date.now() + 30 * 864e5).toISOString() },
      },
    ],
  });
  results.syncPlans = { success: synced.success, status: synced.data?.plans?.[0]?.status, error: synced.error };

  const products = await buyerToSeller.getProducts({ buying_mode: 'brief', brief: 'display' });
  results.getProducts = { success: products.success, count: products.data?.products?.length, error: products.error };

  const buy = amount =>
    buyerToSeller.executeTask('create_media_buy', {
      account: { account_id: 'acct_1' },
      brand: { domain: 'advertiser-one.test' },
      plan_id: planId,
      idempotency_key: crypto.randomUUID(),
      start_time: new Date().toISOString(),
      end_time: new Date(Date.now() + 7 * 864e5).toISOString(),
      total_budget: { amount, currency: 'USD' },
      packages: [{ product_id: 'homepage_display', pricing_option_id: 'cpm_fixed', budget: amount }],
    });
  for (const amount of [3000, 4000]) {
    const r = await buy(amount);
    results[`createMediaBuy${amount}`] = {
      success: r.success,
      status: r.status,
      governance: r.governance?.status,
      adcpVersion: r.data?.adcp_version,
      error: r.error,
    };
  }
  return results;
}

// Proves schemas are really enforced: both a malformed response and a malformed request must be rejected.
export async function runValidationChecks({ protocols = ['media-buy', 'governance'] } = {}) {
  await initAdcpBrowser({ protocols });
  const brokenSeller = createAdcpServer({
    name: 'Broken Seller',
    version: '0.0.0',
    ...stores(),
    resolveAccount: async ref => ({ id: ref.account_id ?? 'acct_1' }),
    mediaBuy: {
      // reporting_capabilities, publisher_properties and pricing_options are missing.
      getProducts: async () => ({
        products: [{ product_id: 'p1', name: 'P1', description: 'd', format_ids: [], delivery_type: 'guaranteed' }],
      }),
      createMediaBuy: async () => ({ media_buy_id: 'mb_1', status: 'active', packages: [] }),
    },
  });
  const mcp = await linkInProcess(brokenSeller, { caller: 'buyer', callee: 'seller' });
  const buyer = connectAgent(mcp, { agentName: 'seller' });
  const response = await buyer.getProducts({ buying_mode: 'brief', brief: 'display' });
  // Raw MCP call, so the server's own request validation is what rejects it.
  const request = await mcp.callTool({
    name: 'create_media_buy',
    arguments: {
      adcp_version: '3.2',
      account: { account_id: 'acct_1' },
      brand: { domain: 'advertiser-one.test' },
      idempotency_key: crypto.randomUUID(),
      start_time: new Date().toISOString(),
      end_time: new Date(Date.now() + 864e5).toISOString(),
      packages: 'not-an-array',
    },
  });
  return {
    invalidResponse: { success: response.success, error: String(response.error ?? '') },
    invalidRequest: {
      code: request.structuredContent?.adcp_error?.code,
      message: request.structuredContent?.adcp_error?.message,
    },
  };
}
