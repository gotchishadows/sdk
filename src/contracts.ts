import {defineChain, parseAbi, type Chain} from 'viem';

export const collectionAddress = '0xd3aa6c13bd3a53e1dd562bbb0f819c496761fe9f';
export const agentAdapterAddress = '0x000000009d62675362a58911e3f32fecf46f5e18';
export const agentRegistryAddress = '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432';

export const robinhood: Chain & {id: 4663} = defineChain({
  id: 4663,
  name: 'Robinhood Chain',
  nativeCurrency: {name: 'Ether', symbol: 'ETH', decimals: 18},
  rpcUrls: {default: {http: ['https://rpc.mainnet.chain.robinhood.com']}},
  blockExplorers: {default: {name: 'Robinhood Chain Explorer', url: 'https://robin.etherscan.io'}},
});

export const collectionAbi = parseAbi([
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function balanceOf(address owner) view returns (uint256)',
  'function walletOf(uint256 tokenId) view returns (address)',
  'function tokenURI(uint256 tokenId) view returns (string)',
]);

export const agentAdapterAbi = parseAbi([
  'function bindingOf(uint256 agentId) view returns (uint8 standard, address boundAddress, uint256 tokenId)',
  'function getAgentWallet(uint256 agentId) view returns (address)',
  'function tokenURI(uint256 agentId) view returns (string)',
]);

export const agentRegistryAbi = parseAbi(['function ownerOf(uint256 agentId) view returns (address)']);
