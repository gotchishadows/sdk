import {getAddress, isAddress, type Address} from 'viem';

export interface AgentClientOptions {siteUrl?: string; fetch?: typeof fetch; timeoutMs?: number; maxResponseBytes?: number}
export interface LaunchRecord {
 id: string; chainId: 4663; asset: Address; creator: Address; provider: 'bankr' | 'doppler'; shadowId: number | null;
 shadowWallet: Address | null; quote: Address | null; launchRouter: Address; transactionHash: `0x${string}`; blockNumber: string; logIndex: number;
}
export interface Provenance {source: string; latestLaunchBlock: string | null; finality: string}
export interface LaunchPage {apiVersion: '1'; chainId: 4663; asOf: string; provenance: Provenance; data: LaunchRecord[]; pagination: {limit: number; hasMore: boolean; nextCursor: string | null; checkpoint: string | null}; coverage: {indexedLaunches: number; matchingLaunches: number}}
export interface LaunchQuery {limit?: number; cursor?: string; since?: string; creator?: Address | string; shadowId?: number; provider?: 'bankr' | 'doppler'; signal?: AbortSignal}
export type MarketWindow = 'm5' | 'h1' | 'h6' | 'h24';
export interface WindowMetrics {volumeUsd: number | null; buys: number | null; sells: number | null; change: number | null; volumeCoverage: number; poolCount: number}
export interface TokenAnalytics {
 launch: LaunchRecord; name: string | null; symbol: string | null;
 analytics: {status: 'available' | 'unavailable' | 'not_indexed'; asOf: string | null; source: string; scope: string; marketAvailable: boolean; pools: string[]; priceUsd: number | null; marketCap: number | null; liquidityUsd: number | null; windows: Record<MarketWindow, WindowMetrics>};
 holders: {status: 'unsupported'; count: null; reason: string};
 pools: Array<{id: string; base: string; quote: string; name: string; symbol: string; quoteName: string; quoteSymbol: string; priceUsd: number | null; marketCap: number | null; liquidityUsd: number | null; windows: Record<MarketWindow, Omit<WindowMetrics, 'volumeCoverage' | 'poolCount'>>}>;
}
export interface AnalyticsResponse {apiVersion: '1'; chainId: 4663; asOf: string; provenance: Provenance; data: TokenAnalytics[]; coverage: {requested: number; analyticsAvailable: number}; units: Record<string, string>; windows: MarketWindow[]; warnings: string[]}
export interface AgentCapabilities {apiVersion: '1'; chainId: 4663; collection: Address; baseUrl: string; authentication: string; openapi: string; guide: string; features: Record<string, {available: boolean; [key: string]: unknown}>; endpoints: Record<string, string>; [key: string]: unknown}
export class AgentApiError extends Error {
 constructor(public code: string, message: string, public status: number, public retryable = false, public retryAfterMs: number | null = null) {super(message); this.name = 'AgentApiError';}
}
const windows: MarketWindow[] = ['m5', 'h1', 'h6', 'h24'];
function invalid(): never {throw new AgentApiError('INVALID_RESPONSE', 'Invalid Shadows agent API response.', 0);}
const object = (v: any) => v !== null && typeof v === 'object' && !Array.isArray(v);
const addr = (v: any): v is Address => typeof v === 'string' && isAddress(v, {strict: false}) && !/^0x0{40}$/i.test(v);
const hash = (v: any) => typeof v === 'string' && /^0x[0-9a-f]{64}$/i.test(v);
const integer = (v: any) => Number.isSafeInteger(v) && v >= 0;
const metric = (v: any) => v === null || typeof v === 'number' && Number.isFinite(v) && v >= 0;
const date = (v: any) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const cursor = (v: any) => v === null || typeof v === 'string' && /^[A-Za-z0-9_-]{1,1600}$/.test(v);
function envelope(v: any) {if (!object(v) || v.apiVersion !== '1' || v.chainId !== 4663 || !date(v.asOf) || !object(v.provenance) || typeof v.provenance.source !== 'string' || typeof v.provenance.finality !== 'string' || !(v.provenance.latestLaunchBlock === null || /^\d{1,24}$/.test(v.provenance.latestLaunchBlock))) invalid();}
function launch(v: any): asserts v is LaunchRecord {
 if (!object(v) || v.chainId !== 4663 || !addr(v.asset) || !addr(v.creator) || !addr(v.launchRouter) || ![null, 'bankr', 'doppler'].includes(v.provider) || v.provider === null || !hash(v.transactionHash) || !integer(v.logIndex) || !/^\d{1,24}$/.test(v.blockNumber) || v.id !== `4663:${v.transactionHash.toLowerCase()}:${v.logIndex}` || !(v.shadowId === null || Number.isInteger(v.shadowId) && v.shadowId >= 1 && v.shadowId <= 10000) || !(v.quote === null || addr(v.quote)) || !(v.shadowWallet === null || addr(v.shadowWallet))) invalid();
}
function windowMetrics(v: any, aggregate: boolean) {
 if (!object(v) || !metric(v.volumeUsd) || !(v.buys === null || integer(v.buys)) || !(v.sells === null || integer(v.sells)) || !(v.change === null || typeof v.change === 'number' && Number.isFinite(v.change)) || aggregate && (!integer(v.volumeCoverage) || !integer(v.poolCount) || v.volumeCoverage > v.poolCount)) invalid();
}
function analytics(v: any) {
 if (!object(v)) invalid();
 launch(v.launch);
 if (!(v.name === null || typeof v.name === 'string' && v.name.length <= 64) || !(v.symbol === null || typeof v.symbol === 'string' && v.symbol.length <= 16) || !object(v.analytics)) invalid();
 const a = v.analytics;
 if (!['available', 'unavailable', 'not_indexed'].includes(a.status) || !(a.asOf === null || date(a.asOf)) || typeof a.source !== 'string' || typeof a.scope !== 'string' || typeof a.marketAvailable !== 'boolean' || !Array.isArray(a.pools) || a.pools.some((id: any) => !/^0x(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(id)) || !metric(a.priceUsd) || !metric(a.marketCap) || !metric(a.liquidityUsd) || !object(a.windows) || !Array.isArray(v.pools) || v.pools.length > 1000) invalid();
 for (const w of windows) windowMetrics(a.windows[w], true);
 for (const p of v.pools) {if (!object(p) || !/^0x(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(p.id) || !addr(p.base) || !addr(p.quote) || !object(p.windows) || !metric(p.priceUsd) || !metric(p.marketCap) || !metric(p.liquidityUsd)) invalid(); for (const w of windows) windowMetrics(p.windows[w], false);}
 if (!object(v.holders) || v.holders.status !== 'unsupported' || v.holders.count !== null || typeof v.holders.reason !== 'string') invalid();
}

/** Public read-only agent API. No signer, wallet prompt, API credential, or transaction submission. */
export function createAgentClient(options: AgentClientOptions = {}) {
 const site = new URL(options.siteUrl ?? 'https://gotchishadows.com');
 if (site.username || site.password || site.protocol !== 'https:' && !(site.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname))) throw new TypeError('Use HTTPS, or loopback HTTP for local development.');
 const fetcher = options.fetch ?? fetch, timeoutMs = options.timeoutMs ?? 12000, maxBytes = options.maxResponseBytes ?? 2000000;
 if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 || !Number.isSafeInteger(maxBytes) || maxBytes < 1024 || maxBytes > 10000000) throw new RangeError('Invalid agent client limits.');
 async function read(path: string, query: Record<string, string> = {}, signal?: AbortSignal): Promise<any> {
  const url = new URL('/api/v1/' + path, site); for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const controller = new AbortController(), abort = () => controller.abort(signal?.reason); if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, {once: true});
  const timer = setTimeout(() => controller.abort(new Error('Agent API timeout.')), timeoutMs);
  try {
   const response = await fetcher(url, {method: 'GET', headers: {Accept: 'application/json'}, credentials: 'omit', redirect: 'error', signal: controller.signal});
   if (Number(response.headers.get('content-length') ?? 0) > maxBytes) invalid();
   let text = ''; if (response.body) {const reader = response.body.getReader(), decoder = new TextDecoder(); let bytes = 0; try {for (;;) {const r = await reader.read(); if (r.done) break; bytes += r.value.byteLength; if (bytes > maxBytes) invalid(); text += decoder.decode(r.value, {stream: true});} text += decoder.decode();} finally {await reader.cancel().catch(() => {}); reader.releaseLock();}} else text = await response.text();
   if (new TextEncoder().encode(text).byteLength > maxBytes) invalid(); let data; try {data = JSON.parse(text);} catch {invalid();}
   if (!response.ok) {const e = data?.error, retry = response.headers.get('retry-after'); const retryMs = retry === null ? null : /^\d+$/.test(retry) ? Number(retry) * 1000 : Math.max(0, Date.parse(retry) - Date.now()); throw new AgentApiError(typeof e?.code === 'string' ? e.code : 'HTTP_ERROR', typeof e?.message === 'string' ? e.message : 'Agent API request failed.', response.status, e?.retryable === true, Number.isFinite(retryMs) ? retryMs : null);}
   return data;
  } finally {clearTimeout(timer); signal?.removeEventListener('abort', abort);}
 }
 async function listLaunches(query: LaunchQuery = {}): Promise<LaunchPage> {
  if (query.cursor && query.since || query.limit !== undefined && (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > 100) || query.shadowId !== undefined && (!Number.isInteger(query.shadowId) || query.shadowId < 1 || query.shadowId > 10000) || query.provider !== undefined && !['bankr', 'doppler'].includes(query.provider)) throw new RangeError('Invalid launch query.');
  const params: Record<string, string> = {}; for (const key of ['limit', 'cursor', 'since', 'creator', 'shadowId', 'provider'] as const) if (query[key] !== undefined) params[key] = String(query[key]);
  if (query.creator !== undefined) params.creator = getAddress(query.creator.toLowerCase());
  const data = await read('launches', params, query.signal); envelope(data);
  if (!Array.isArray(data.data) || data.data.length > (query.limit ?? 50) || !object(data.pagination) || !integer(data.pagination.limit) || data.pagination.limit < 1 || data.pagination.limit > 100 || typeof data.pagination.hasMore !== 'boolean' || !cursor(data.pagination.nextCursor) || !cursor(data.pagination.checkpoint) || data.pagination.hasMore !== (data.pagination.nextCursor !== null) || !object(data.coverage) || !integer(data.coverage.indexedLaunches) || !integer(data.coverage.matchingLaunches)) invalid();
  for (const row of data.data) {launch(row); if (query.creator && row.creator.toLowerCase() !== query.creator.toLowerCase() || query.shadowId !== undefined && row.shadowId !== query.shadowId || query.provider && row.provider !== query.provider) invalid();}
  return data as LaunchPage;
 }
 async function* launchPages(query: LaunchQuery = {}, {maxPages = 1000}: {maxPages?: number} = {}): AsyncGenerator<LaunchPage> {
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100000) throw new RangeError('Invalid pagination limit.');
  const seen = new Set<string>(); let next = query.cursor;
  for (let page = 0; page < maxPages; page++) {const data = await listLaunches({...query, cursor: next, since: next ? undefined : query.since}); yield data; const cursor = data.pagination.nextCursor; if (cursor === null) return; if (seen.has(cursor)) throw new AgentApiError('PAGINATION_LOOP', 'Server repeated a pagination cursor.', 0); seen.add(cursor); next = cursor;}
  throw new AgentApiError('PAGE_LIMIT', 'Pagination limit reached; persist the last cursor or increase maxPages.', 0);
 }
 async function* iterateLaunches(query: LaunchQuery = {}, bounds?: {maxPages?: number}): AsyncGenerator<LaunchRecord> {for await (const page of launchPages(query, bounds)) for (const row of page.data) yield row;}
 async function getTokenAnalyticsBatch(addresses: Array<Address | string>, {signal}: {signal?: AbortSignal} = {}): Promise<AnalyticsResponse> {
  if (addresses.length < 1 || addresses.length > 20) throw new RangeError('Request 1–20 token addresses.'); const wanted = addresses.map(a => getAddress(a.toLowerCase())); if (new Set(wanted).size !== wanted.length || wanted.some(a => /^0x0{40}$/.test(a))) throw new RangeError('Token addresses must be distinct and nonzero.');
  const data = await read('tokens', {addresses: wanted.join(',')}, signal); envelope(data);
  if (!Array.isArray(data.data) || data.data.length !== wanted.length || !object(data.coverage) || data.coverage.requested !== wanted.length || !integer(data.coverage.analyticsAvailable) || !Array.isArray(data.warnings) || data.warnings.some((w: any) => typeof w !== 'string') || !object(data.units) || !Array.isArray(data.windows) || data.windows.join(',') !== windows.join(',')) invalid();
  const found = new Set<string>(); for (const token of data.data) {analytics(token); const a = token.launch.asset.toLowerCase(); if (!wanted.some(w => w.toLowerCase() === a) || found.has(a)) invalid(); found.add(a);}
  return data as AnalyticsResponse;
 }
 return {
  async getCapabilities({signal}: {signal?: AbortSignal} = {}): Promise<AgentCapabilities> {const data = await read('capabilities', {}, signal); if (!object(data) || data.apiVersion !== '1' || data.chainId !== 4663 || !addr(data.collection) || typeof data.baseUrl !== 'string' || typeof data.authentication !== 'string' || !object(data.features) || !object(data.endpoints)) invalid(); return data;},
  listLaunches, launchPages, iterateLaunches, getTokenAnalyticsBatch,
  async getTokenAnalytics(address: Address | string, options?: {signal?: AbortSignal}): Promise<TokenAnalytics> {return (await getTokenAnalyticsBatch([address], options)).data[0];},
 };
}
