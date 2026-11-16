import {createShadowClient, decodeShadowSprite, getSpriteFrame} from '../dist/index.js';

const id = Number(process.argv[2] ?? 5471);
const shadows = createShadowClient({rpcUrl: process.env.SHADOWS_RPC_URL});
const shadow = await shadows.getShadow(id);
const sprite = shadow.metadata.animationUrl?.startsWith('data:text/html;base64,')
  ? getSpriteFrame(decodeShadowSprite(shadow.metadata.animationUrl), {view: 'full'})
  : null;

console.log({
  id: shadow.id,
  owner: shadow.owner,
  wallet: shadow.wallet,
  block: shadow.blockNumber.toString(),
  traits: shadow.metadata.attributes,
  sprite: sprite && {size: sprite.size, runs: sprite.runs.length},
});
