import {createActionClient} from './actions.js';
import {createAgentClient} from './agent.js';
import {createPublicClient, getAddress, http, isAddressEqual, zeroAddress, type Address} from 'viem';
import {agentAdapterAbi, agentAdapterAddress, agentRegistryAbi, agentRegistryAddress, collectionAbi, collectionAddress, robinhood} from './contracts.js';
import {parseInlineJSON, parseShadowMetadata} from './metadata.js';

const siteOrigin = 'https://gotchishadows.com';

export interface ShadowClientOptions {
  rpcUrl?: string;
  /** Base URL for indexed inventory reads. An app can provide a same-origin proxy. */
  siteUrl?: string;
  fetch?: typeof fetch;
}

export interface AgentService {
  name: string;
  endpoint: string;
  version?: string;
}

function shadowId(id: number): bigint {
  if (!Number.isInteger(id) || id < 1 || id > 10_000) throw new RangeError('Shadow ID must be an integer from 1 to 10000.');
  return BigInt(id);
}

function identityId(id: bigint | string): bigint {
  if (typeof id !== 'bigint' && (typeof id !== 'string' || !/^\d+$/.test(id))) {
    throw new RangeError('Agent ID must be a decimal string or bigint.');
  }
  const value = BigInt(id);
  if (value < 0n || value >= 2n ** 256n) throw new RangeError('Agent ID must be a decimal uint256.');
  return value;
}

export function parseAgentProfile(uri: string) {
  const {name, description, image, active, services} = parseInlineJSON(uri);
  if (typeof name !== 'string') throw new Error('Invalid agent profile.');
  const endpoints: AgentService[] = [];
  if (Array.isArray(services)) {
    for (const service of services) {
      if (typeof service?.name !== 'string' || typeof service.endpoint !== 'string') continue;
      endpoints.push({name: service.name, endpoint: service.endpoint,
        ...(typeof service.version === 'string' ? {version: service.version} : {})});
    }
  }
  return {
    name,
    description: typeof description === 'string' ? description : undefined,
    image: typeof image === 'string' ? image : undefined,
    active: typeof active === 'boolean' ? active : undefined,
    services: endpoints,
  };
}

interface InventoryPage {
  address: Address;
  collection: Address;
  chainId: number;
  block: string;
  ids: number[];
  total: number;
  page: number;
  pages: number;
}

export function createShadowClient(options: ShadowClientOptions = {}) {
  const client = createPublicClient({
    chain: robinhood,
    ccipRead: false,
    transport: http(options.rpcUrl, options.fetch ? {fetchFn: options.fetch} : {}),
  });
  const fetchInventory = options.fetch ?? globalThis.fetch;
  const siteUrl = options.siteUrl ?? siteOrigin;

  async function snapshot() {
    const [chainId, blockNumber] = await Promise.all([client.getChainId(), client.getBlockNumber({cacheTime: 0})]);
    if (chainId !== robinhood.id) throw new Error(`Expected Robinhood Chain (${robinhood.id}), received chain ${chainId}.`);
    return blockNumber;
  }

  async function readOwnership(tokenId: bigint, blockNumber: bigint) {
    const [owner, wallet] = await Promise.all([
      client.readContract({address: collectionAddress, abi: collectionAbi, functionName: 'ownerOf', args: [tokenId], blockNumber}),
      client.readContract({address: collectionAddress, abi: collectionAbi, functionName: 'walletOf', args: [tokenId], blockNumber}),
    ]);
    return {id: Number(tokenId), owner, wallet, blockNumber};
  }

  return {
    actions: createActionClient({siteUrl: options.siteUrl, fetch: options.fetch}),
    launchpad: createAgentClient({siteUrl: options.siteUrl, fetch: options.fetch}),
    async getOwnership(id: number) {
      const tokenId = shadowId(id);
      return readOwnership(tokenId, await snapshot());
    },

    async getShadow(id: number) {
      const tokenId = shadowId(id);
      const blockNumber = await snapshot();
      const [ownership, metadataUri] = await Promise.all([
        readOwnership(tokenId, blockNumber),
        client.readContract({address: collectionAddress, abi: collectionAbi, functionName: 'tokenURI', args: [tokenId], blockNumber}),
      ]);
      return {...ownership, metadata: parseShadowMetadata(metadataUri)};
    },

    async getOwnedCount(owner: string) {
      const address = getAddress(owner);
      const blockNumber = await snapshot();
      return client.readContract({address: collectionAddress, abi: collectionAbi, functionName: 'balanceOf', args: [address], blockNumber});
    },

    async listOwnedShadows(owner: string, {page = 1, signal}: {page?: number; signal?: AbortSignal} = {}) {
      const address = getAddress(owner);
      if (!Number.isInteger(page) || page < 1 || page > 100) throw new RangeError('Inventory page must be between 1 and 100.');
      const url = new URL('/api/profile', siteUrl);
      url.searchParams.set('address', address);
      url.searchParams.set('page', String(page));
      const response = await fetchInventory(url, {signal});
      if (!response.ok) throw new Error(`Could not load Shadow inventory (HTTP ${response.status}).`);
      const value = await response.json() as Partial<InventoryPage>;
      const {chainId, collection, address: indexedOwner, ids, block, total, page: currentPage, pages} = value ?? {};
      if (chainId !== robinhood.id || typeof collection !== 'string' || !isAddressEqual(collection, collectionAddress) ||
          typeof indexedOwner !== 'string' || !isAddressEqual(indexedOwner, address) ||
          typeof block !== 'string' || !/^\d+$/.test(block) || !Array.isArray(ids) ||
          typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
          typeof currentPage !== 'number' || !Number.isInteger(currentPage) || currentPage < 1 ||
          typeof pages !== 'number' || !Number.isInteger(pages) || pages < currentPage) {
        throw new Error('Invalid Shadow inventory response.');
      }
      for (const id of ids) shadowId(id);
      return {address, ids, total, page: currentPage, pages, blockNumber: BigInt(block)};
    },

    /** Read a verified Gotchi Shadows ERC-8004 identity by agent ID. */
    async getAgent(id: bigint | string) {
      const agentId = identityId(id);
      const blockNumber = await snapshot();
      const [[standard, boundAddress, boundTokenId], registryOwner] = await Promise.all([
        client.readContract({address: agentAdapterAddress, abi: agentAdapterAbi, functionName: 'bindingOf', args: [agentId], blockNumber}),
        client.readContract({address: agentRegistryAddress, abi: agentRegistryAbi, functionName: 'ownerOf', args: [agentId], blockNumber}),
      ]);
      if (standard !== 0 || !isAddressEqual(boundAddress, collectionAddress) || !isAddressEqual(registryOwner, agentAdapterAddress) ||
          boundTokenId < 1n || boundTokenId > 10_000n) {
        throw new Error('This ERC-8004 identity is not bound to a Gotchi Shadow.');
      }
      const [ownership, agentWallet, profileUri] = await Promise.all([
        readOwnership(boundTokenId, blockNumber),
        client.readContract({address: agentAdapterAddress, abi: agentAdapterAbi, functionName: 'getAgentWallet', args: [agentId], blockNumber}),
        client.readContract({address: agentAdapterAddress, abi: agentAdapterAbi, functionName: 'tokenURI', args: [agentId], blockNumber}),
      ]);
      return {
        agentId,
        shadowId: ownership.id,
        owner: ownership.owner,
        shadowWallet: ownership.wallet,
        agentWallet: isAddressEqual(agentWallet, zeroAddress) ? null : agentWallet,
        walletLinked: isAddressEqual(agentWallet, ownership.wallet),
        blockNumber,
        profileUri,
        profile: profileUri.startsWith('data:application/json;base64,') ? parseAgentProfile(profileUri) : null,
      };
    },
  };
}
