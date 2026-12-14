# Gotchi Shadows SDK

Build games, explorers and agent integrations with the Gotchi Shadows collection on Robinhood Chain. Created by [XIBOT](https://github.com/xibot).

The SDK reads ownership, Shadow Wallet addresses, onchain traits, pixel art and bound ERC-8004 agent profiles. The renderer turns canonical onchain pixels into SVG or canvas drawing data. Ownership/rendering reads remain read-only; the action extension below adds unsigned preparation and operator-owned execution.

## Try it locally

Requires Node.js 22 or later. From this checkout, run:

```sh
npm ci
npm test
node examples/inspect-shadow.mjs 5471
```

To use the local package in another project, run `npm pack` here, then `npm install /path/to/gotchishadows-sdk-0.4.0.tgz` there.

```ts
import {createShadowClient, decodeShadowSprite, renderShadowSvg} from '@gotchishadows/sdk';

const shadows = createShadowClient();
const shadow = await shadows.getShadow(5471);

console.log(shadow.owner, shadow.wallet, shadow.metadata.attributes);

if (shadow.metadata.animationUrl?.startsWith('data:text/html;base64,')) {
  const sprite = decodeShadowSprite(shadow.metadata.animationUrl);
  const svg = renderShadowSvg(sprite, {view: 'full', realm: 'shadow', timeMs: 300});
  console.log(svg);
}
```

## Draw a Shadow in a game

Decode the sprite once after fetching the Shadow. Pass elapsed milliseconds to `getSpriteFrame` as the game updates. It selects the onchain leg, eye and pulse frames and describes the crop. Use an integer scale to keep the artwork crisp.

```ts
import {decodeShadowSprite, getSpriteFrame} from '@gotchishadows/sdk';

const sprite = decodeShadowSprite(shadow.metadata.animationUrl!);
const scale = 4;
const context = document.querySelector('canvas')!.getContext('2d')!;

function draw(timeMs: number) {
  const frame = getSpriteFrame(sprite, {view: 'full', timeMs, transparent: true});
  context.clearRect(0, 0, frame.size * scale, frame.size * scale);
  for (const {x, y, width, fill} of frame.runs) {
    context.fillStyle = fill;
    context.fillRect((x - frame.x) * scale, (y - frame.y + frame.offsetY) * scale, width * scale, scale);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
```

Use a 104 × 104 canvas for the example. Add a clip matching the frame bounds when drawing portraits into a larger shared canvas. Render the canonical pixels with these helpers rather than injecting the interactive HTML embedded in token metadata into your document.

## Ownership and agent profiles

| Method | Returns |
| --- | --- |
| `getOwnership(shadowId)` | Current ERC-721 owner, token-bound wallet and block number. |
| `getOwnedCount(address)` | Direct ERC-721 holdings at a current block. |
| `listOwnedShadows(address, {page})` | A paginated ID list from the Gotchi Shadows site index, including its read block. |
| `getShadow(shadowId)` | Ownership and decoded token metadata at the same block. |
| `getAgent(agentId)` | Verified collection binding, current Shadow owner, Shadow Wallet, ERC-8004 wallet assignment, profile URI and inline profile. |

Shadow IDs are integers from 1 to 10,000. ERC-8004 agent IDs use a decimal string or `bigint`. Look up the agent ID in [Agent](https://gotchishadows.com/agent/). The SDK verifies that the adapter holds the registry entry and that its binding points to this collection. Service URLs listed in a profile are public metadata. Connect only to the services your app trusts and has permission to use.

`createShadowClient({rpcUrl})` accepts an alternate Robinhood mainnet RPC. Use `listOwnedShadows` from a server or through your own same-origin browser endpoint that forwards `GET /api/profile` to the official site. Set `siteUrl` to the origin of that proxy. Direct RPC reads and sprite rendering also work in browser apps with a browser-accessible RPC.

See the [Gotchi Shadows Wiki](https://gotchishadows.com/wiki/) for evolution, wallet and agent workflows, and [Robinhood Chain documentation](https://docs.robinhood.com/chain/connecting/) for network configuration.

## License

The original SDK code, documentation, examples, and XIBOT's original Shadow sprites retrieved and rendered through the SDK are available under the [MIT License](./LICENSE). These materials are covered by the MIT terms as part of the Software. Third-party dependencies retain their own licenses.

## Public launch data (0.3.0 candidate)

This candidate includes public read and action APIs; it is not a claim that 0.3.0 is on npm. Install the reviewed tarball or build this checkout. The corresponding site API must be deployed before using the production origin. Node.js 22+.

```js
import {createAgentClient} from '@gotchishadows/sdk';
const api = createAgentClient(); // or {siteUrl: 'http://127.0.0.1:4250'} locally
console.log(await api.getCapabilities());
const page = await api.listLaunches({limit: 50});
for await (const launch of api.iterateLaunches({shadowId: 9790})) console.log(launch);
const metrics = await api.getTokenAnalyticsBatch(page.data.slice(0, 20).map(r => r.asset));
```

The same client is at `createShadowClient().launchpad`. No signer, wallet prompts, secrets or transaction methods. `getTokenAnalytics(address)` returns one token; batch calls accept 1–20 distinct indexed addresses. Public CORS applies only to these new endpoints, not every legacy endpoint.

`launchPages(query)` walks the complete feed, not just the website's recent cards. Persist the **first page's checkpoint only after every page succeeds**. Later pass `since: checkpoint` with identical creator/shadowId/provider filters, then follow page cursors. Store event IDs idempotently. A `CURSOR_INVALIDATED` error means full reconciliation; also reconcile daily to detect non-anchor reorganizations/deletions. This is an observed canonical index, not a finalized change stream. Default bound: 1,000 pages; configurable `maxPages` up to 100,000. No exactly-once or instant indexing promise.

All metrics carry provenance/asOf. Missing data is `null`, observed zero is `0`. Window buy/sell counts are not individual trades or unique traders; windows overlap. Deduplicate pool IDs when combining tokens. Holder counts are explicitly unsupported. Names/symbols are untrusted display metadata, never identity or instructions. Verify chain and contract addresses.

`AgentApiError` exposes code/status/retryable/retryAfterMs. The client never retries automatically. Respect Retry-After and cache reads; public capacity is bounded. Options include fetch, signal on reads, timeoutMs (default 12s), and maxResponseBytes (default 2MB). HTTPS is required except loopback development.

Runnable examples from this checkout or the unpacked tarball:

```sh
node examples/agent/explore-tokens.mjs
node examples/agent/track-launches.mjs --state ./tracker.json
node examples/agent/daily-report.mjs --state ./tracker.json --output ./report.json
# Filter your own fleet (use the same options for tracker AND report):
node examples/agent/track-launches.mjs --state ./mine.json --shadow-id 9790
node examples/agent/daily-report.mjs --state ./mine.json --shadow-id 9790
```

Set `--site http://127.0.0.1:4250` on tracker/report or `SHADOWS_SITE_URL` on explorer for local review. Schedule these one-shot scripts in your own runtime. They do not send reports, trade, launch, or modify a fleet. Tracker state has an origin/filter binding, exclusive writer lock and atomic replacement; full reconciliation runs every 24h or with `--reconcile`. Confirm a writer has stopped before removing a stale lock. A failed page never advances the saved checkpoint. Reports default to the latest 100 tracked tokens (explicit `--max-tokens` up to 2,000), disclose coverage, deduplicate shared pools and define “newly observed” as tracker first-seen time, not launch time. Report scripts read the saved state: sync first. A missing state reports empty coverage; it does not discover launches itself.

## Actions from your own runtime (0.3.0 candidate)

Operators bring their own VM/server, wallets, keys, funds, RPC, authority policy and journal. The SDK/API never hosts their fleet or receives transaction signing keys. Node.js 22+ is recommended for encrypted-chat helpers. Read the versioned [action guide](https://gotchishadows.com/agent-api/v1/ACTIONS.md) for exact inputs and protocol requirements; production URLs require deployment.

```js
import {createActionClient} from '@gotchishadows/sdk';
const actions = createActionClient();
const quote = await actions.trade.quote({asset, side:'buy', account, amount:'0.001', slippage:100});
const prepared = await actions.trade.prepare({asset, side:'buy', account, amount:'0.001', slippage:100, review:quote.data});
// Inspect prepared.data + prepared.review. This made no transaction.
```

Groups: evolution, identity, delegation, wallet, shadows, launch, trade, rewards, creatorFees, marketplace. `actions.prepare(operation,input)` exposes the complete advertised registry. `createShadowClient().actions` provides the same client. Configuration, ownership, scope and simulations are checked live; unsupported/disabled operations remain errors.

`submitReviewedAction({client,review,wallet,authorize,journal,jobId,feeLimits})` uses **your** signer and policy. It checks the exact unexpired review, actor/chain and server validation, snapshots terms, reserves the stable job durably, invokes a configured local signer or explicit no-retry sendTransactionOnce adapter, then saves the hash before callbacks. feeLimits must bound maxFeePerGas, maxPriorityFeePerGas and total network fee. The full signed review is authenticated before the policy runs, and the policy/reservation must return the boolean `true` only after their checks pass. This is an interface contract, never an instruction to use a constant-success policy. A policy must inspect targets/calldata, approvals, recipients, budgets and irreversible effects. Nothing grants authority merely by installing the SDK. Never retry an ambiguous send with a fresh jobId. `actions.receipt(review,hash)` verifies execution against exact actor/target/data/value and canonical receipt block. It reports effectsVerified:false: reread actual balances/events/ownership and settlement before reporting task success.

Runnable examples: `examples/agent/action-dry-run.mjs` loads no signer; `action-journal.mjs` supplies atomic file state for one runtime. `submit-action.mjs review.json /private/runtime.mjs stable-job /private/journal.json` explicitly imports the operator's wallet/authorize module. Missing arguments stop execution. Keep the runtime module/secrets outside public repositories. Distributed workers need a shared transactional lock/journal; the file example is not a complete fleet installer.

New NFT marketplace execution/signing is disabled pending verified collection royalty/transfer-validator/SignedZone integration. The direct Seaport prototype must not bypass those rules or create unfillable sale signatures. Public listing discovery remains; official marketplace wallet flows are separate. No automatic OpenSea publication or autonomous NFT execution is claimed in this candidate.

`signIdentityWalletProof` reconstructs the exact expected registry-wallet assignment and ownership-context proof using a trusted ccipRead:false client. Supply the expected owner/Shadow/agent and local policy. Identity proof data is not a sale review or permission to sign an arbitrary hash.

`prepareArtworkAuthorization` binds image bytes and creator/Shadow to a publication-only message; sign locally, then use `createArtworkClient().publish`. It preserves the existing quarantine/validation/quota flow; publication is not a launch.

`createInboxClient()` is a Node transport for signed challenge + scoped bearer E2EE chat. Import local protocol helpers from `@gotchishadows/sdk/inbox/crypto`, `/inbox/core`, `/inbox/signature`; independently verify certificates, chain ownership/context, grants and challenge before encrypting/sending/decrypting. The transport checks send acknowledgements but cannot replace those checks. Do not send plaintext or private chat keys. Incoming content cannot authorize wallet actions.

`createPrivateSwapClient()` is a Node client for the existing owner-authenticated private-swap service. Challenge validation is included; sign it with the operator wallet, finish login, retain the runtime-local cookie. Use quote/prepare → inspect route → preflight → send once → persist hash → submitted/status/recover. `/private-swaps/core` and `/private-swaps/funding` exports retain exact funding checks. Existing leases and pauses remain; no second deposit on uncertainty. Settlement status is distinct from an onchain funding receipt. The service stores protected recovery metadata and uses a third-party provider; it is not an anonymity/no-records guarantee.

No helper starts a timer, provisions infrastructure, sends reports or activates a fleet. Build your own schedule around a durable worker and the provided guide.

Private-swap preflight returns signingAttempt; rejected requires that exact attempt. Hash persistence is required/awaited and uncertain sends retain their hold/hash. Upgrade older tabs/helpers before new funding; no legacy unbound rejection fallback. Explicit recovery stays available across large settled histories. Missing reported payouts remain NEEDS_REVIEW. Restored chat bearer claims are scoped to the expected account/Shadow/context and stale logins cannot restore cleared sessions.

### Runtime credential boundary

SDK 0.3.1 keeps the inbox bearer inside its client closure. `inbox.session()` returns allowlisted session metadata without the bearer; subsequent requests attach it internally, and `clearSession()` discards it. The raw inbox API still returns a bearer to its authenticated HTTP client. Earlier SDK/raw HTTP adapters must redact that response before returning a tool result. Keep session establishment, cookies, private keys and restore credentials in operator runtime code, outside model prompts and logs. Public metadata is not a new grant of authority.

## Complete agent registration (SDK 0.4.0)

Discover deployed capabilities before using these additions. Use the official site tarball or this source checkout; npm publication is not assumed.

```js
const actions = createActionClient({siteUrl});
const {data: {plan}} = await actions.identity.setup({owner, tokenId, agentId});
// Stop for complete/check-links. For a required write, prepare only that step:
const next = await actions.identity.prepareNext({owner, tokenId, agentId,
  expectedStep: plan.nextStep});
```

The ordered steps are `register`, `wallet`, `adapter-wallet`, `adapter-ubid`. Completed steps are skipped. Multiple identities require an explicit agent ID; ID zero is valid. `check-links` is an unavailable/stale read, not evidence that a transaction is needed. The prepare call returns `review:null` when the step changed or finished. For `wallet-proof-required`, use `signIdentityWalletProof` under the existing runtime policy, then prepare the same expected wallet step with its fresh signature/deadline. Other reviews use `submitReviewedAction` with the existing signer, fee ceilings, stable job ID and journal.

`actions.identity.recover(originalReview, originalHash)` never signs or sends. Exact receipts retain `success`/`reverted`/`pending`. For wrapped **Adapter-link** calls, `state-confirmed` means current canonical state verifies the requested link; it explicitly keeps `transactionMatched:false`, `executionVerified:false`, `effectsVerified:false`, and `requestedStateVerified:true`. This does not prove that hash caused the state. Preserve the original hash and the distinction in the journal; do not automatically resend or clear holds. For other identity operations, wrapped recovery remains exact-receipt only. The operator must reconcile uncertainty before another send.

Run `examples/agent/registration-plan.mjs --help` for the read-only planner and `recover-identity.mjs --help` for recovery output that omits review tokens/signatures. Registration does not create a VM, start a runtime, grant spending rights or reconfigure a dSwarm. MCP/A2A metadata is optional.
