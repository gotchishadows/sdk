# Gotchi Shadows SDK

Build games, explorers and agent integrations with the Gotchi Shadows collection on Robinhood Chain. Created by [XIBOT](https://github.com/xibot).

The first release reads ownership, Shadow Wallet addresses, onchain traits, pixel art and bound ERC-8004 agent profiles. The renderer turns canonical onchain pixels into SVG or canvas drawing data. These APIs are read-only.

## Try it locally

Requires Node.js 20 or later. From this checkout, run:

```sh
npm ci
npm test
node examples/inspect-shadow.mjs 5471
```

To use the local package in another project, run `npm pack` here, then `npm install /path/to/gotchishadows-sdk-0.1.1.tgz` there.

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
