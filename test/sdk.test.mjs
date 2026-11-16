import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeFunctionData, encodeFunctionResult} from 'viem';
import {
  createShadowClient, decodeShadowSprite, renderShadowSvg, getSpriteFrame,
  collectionAbi, collectionAddress, agentAdapterAbi, agentAdapterAddress,
  agentRegistryAbi, agentRegistryAddress,
} from '../dist/index.js';

const address = '0x1111111111111111111111111111111111111111';
const wallet = '0x2222222222222222222222222222222222222222';
const sampleShadowId = 5471;
const record = '01000404020101';
const blank = '010000';
const dataUri = (media, text) => `data:${media};base64,${Buffer.from(text).toString('base64')}`;
const jsonUri = object => dataUri('application/json', JSON.stringify(object));
const animation = dataUri('text/html', `<script>const d={h:["${record}","${record}"],l:["${blank}","${blank}"],e:["${blank}","${blank}"],m:"${blank}"};</script>`);
const tokenUri = jsonUri({name: `Shadow #${sampleShadowId}`, image: 'data:image/svg+xml;base64,', animation_url: animation,
  attributes: [{trait_type: 'Level', value: 1}]});
const agentUri = jsonUri({name: 'Shadowy', services: [{name: 'MCP', endpoint: 'https://example.com/mcp'}]});

function fixture({chain = '0x1237', binding = collectionAddress, inventoryStatus = 200} = {}) {
  const calls = [];
  const fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === '/api/profile') {
      assert.equal(url.searchParams.get('address'), address);
      return Response.json({
        address, collection: collectionAddress, chainId: 4663, block: '10',
        total: 1, page: 1, pages: 1, ids: [sampleShadowId],
      }, {status: inventoryStatus});
    }
    const {id, method, params} = await request.json();
    if (method === 'eth_chainId') return Response.json({jsonrpc: '2.0', id, result: chain});
    if (method === 'eth_blockNumber') return Response.json({jsonrpc: '2.0', id, result: '0xa'});
    assert.equal(method, 'eth_call');
    const [{to, data}, block] = params;
    assert.equal(block, '0xa');
    const abi = to === collectionAddress ? collectionAbi : to === agentAdapterAddress ? agentAdapterAbi : agentRegistryAbi;
    const {functionName, args} = decodeFunctionData({abi, data});
    calls.push({to, functionName, args});
    const result = {
      ownerOf: to === agentRegistryAddress ? agentAdapterAddress : address, balanceOf: 1n,
      walletOf: wallet, tokenURI: to === agentAdapterAddress ? agentUri : tokenUri,
      bindingOf: [0, binding, BigInt(sampleShadowId)], getAgentWallet: wallet,
    }[functionName];
    return Response.json({jsonrpc: '2.0', id, result: encodeFunctionResult({abi, functionName, result})});
  };
  return {sdk: createShadowClient({fetch}), calls};
}

test('reads Shadow data at a single block and renders canonical pixels', async () => {
  const {sdk, calls} = fixture();
  const shadow = await sdk.getShadow(sampleShadowId);
  assert.ok(calls.every(({args}) => args[0] === BigInt(sampleShadowId)));
  assert.equal(shadow.owner.toLowerCase(), address);
  assert.equal(shadow.wallet.toLowerCase(), wallet);
  assert.equal(shadow.blockNumber, 10n);
  assert.deepEqual(shadow.metadata.attributes, [{trait_type: 'Level', value: 1}]);
  const sprite = decodeShadowSprite(shadow.metadata.animationUrl);
  assert.deepEqual(getSpriteFrame(sprite, {view: 'full', transparent: true}).runs, [
    {x: 4, y: 2, width: 1, fill: '#ffffff'},
  ]);
  assert.match(renderShadowSvg(sprite), /viewBox="4 -1 18 18"/);
});

test('reads owned counts and IDs without turning an unavailable inventory into an empty one', async () => {
  const {sdk} = fixture();
  assert.equal(await sdk.getOwnedCount(address), 1n);
  assert.deepEqual((await sdk.listOwnedShadows(address)).ids, [sampleShadowId]);
  await assert.rejects(fixture({inventoryStatus: 503}).sdk.listOwnedShadows(address), /503/);
});

test('checks the ERC-8004 binding before returning a profile and preserves large agent IDs', async () => {
  const {sdk, calls} = fixture();
  const id = 9_007_199_254_740_993n;
  const agent = await sdk.getAgent(String(id));
  assert.equal(agent.agentId, id);
  assert.equal(agent.shadowId, sampleShadowId);
  assert.equal(agent.walletLinked, true);
  assert.deepEqual(agent.profile.services, [{name: 'MCP', endpoint: 'https://example.com/mcp'}]);
  assert.ok(calls.some(call => call.functionName === 'bindingOf' && call.args[0] === id));
  await assert.rejects(sdk.getAgent(Number(id)), /decimal string or bigint/);
  await assert.rejects(fixture({binding: address}).sdk.getAgent(id), /not bound/);
});

test('rejects the wrong network and malformed sprite data', async () => {
  const {sdk, calls} = fixture({chain: '0x1'});
  await assert.rejects(sdk.getShadow(sampleShadowId), /Expected Robinhood Chain/);
  assert.equal(calls.length, 0);
  await assert.rejects(sdk.getShadow(0), /1 to 10000/);
  const malformed = animation.replace(/.*/, dataUri('text/html', 'const d={h:["01000804020101","010000"]};'));
  assert.throws(() => decodeShadowSprite(malformed), /sprite frame length/);
});
