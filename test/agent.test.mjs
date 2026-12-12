import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAgentClient,createShadowClient,AgentApiError} from '../dist/index.js';
import {collectLaunches,loadState,saveState,withStateLock,reportSnapshot} from '../examples/agent/tracker-state.mjs';
const addr=n=>'0x'+n.toString(16).padStart(40,'0'), hash=n=>'0x'+n.toString(16).padStart(64,'0');
const row=n=>({id:`4663:${hash(n)}:0`,chainId:4663,asset:addr(n),creator:addr(999),provider:'bankr',shadowId:1,shadowWallet:null,quote:addr(998),launchRouter:addr(997),transactionHash:hash(n),blockNumber:String(n),logIndex:0});
const env={apiVersion:'1',chainId:4663,asOf:new Date().toISOString(),provenance:{source:'fixture',latestLaunchBlock:'65',finality:'observed'}};
const page=(rows,next=null)=>({...env,data:rows,pagination:{limit:50,hasMore:next!==null,nextCursor:next,checkpoint:'checkpoint'},coverage:{indexedLaunches:65,matchingLaunches:65}});
const win={volumeUsd:0,buys:0,sells:null,change:null};
const token={launch:row(1),name:null,symbol:null,analytics:{status:'available',asOf:env.asOf,source:'fixture',scope:'indexed',marketAvailable:true,pools:[hash(88)],priceUsd:null,marketCap:0,liquidityUsd:null,windows:Object.fromEntries(['m5','h1','h6','h24'].map(w=>[w,{...win,poolCount:1,volumeCoverage:1}]))},holders:{status:'unsupported',count:null,reason:'No holder index'},pools:[{id:hash(88),base:addr(1),quote:addr(998),name:'a',symbol:'A',quoteName:'b',quoteSymbol:'B',priceUsd:null,marketCap:0,liquidityUsd:null,windows:Object.fromEntries(['m5','h1','h6','h24'].map(w=>[w,win]))}]};
const analytics={...env,data:[token],coverage:{requested:1,analyticsAvailable:1},warnings:[],units:{priceUsd:'USD'},windows:['m5','h1','h6','h24']};
const mock=fn=>createAgentClient({siteUrl:'http://127.0.0.1:4250',fetch:async(url,options)=>Response.json(await fn(url,options))});
test('client reads complete pages with GET, no credentials and preserved continuation filters',async()=>{
 const requests=[];const api=mock((url,options)=>{requests.push([url,options]);return url.searchParams.has('cursor')?page(Array.from({length:15},(_,i)=>row(15-i))):page(Array.from({length:50},(_,i)=>row(65-i)),'next');});
 const rows=[];for await(const r of api.iterateLaunches({shadowId:1}))rows.push(r);
 assert.equal(rows.length,65);assert.equal(new Set(rows.map(r=>r.id)).size,65);assert.equal(requests[1][0].searchParams.get('shadowId'),'1');
 for(const [,o]of requests){assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,undefined);}
 assert.equal(typeof createShadowClient().launchpad.listLaunches,'function');
});
test('analytics preserves unavailable versus zero and rejects malformed/wrong-chain data',async()=>{
 const got=await mock(()=>analytics).getTokenAnalytics(addr(1));assert.equal(got.analytics.marketCap,0);assert.equal(got.analytics.priceUsd,null);assert.equal(got.holders.count,null);
 for(const bad of [{...analytics,chainId:1},{...analytics,data:[null]},{...analytics,data:[{...token,launch:row(2)}]}])await assert.rejects(mock(()=>bad).getTokenAnalytics(addr(1)),e=>e instanceof AgentApiError&&e.code==='INVALID_RESPONSE');
});
test('invalid batches fail before network; pagination loops and bounds fail explicitly',async()=>{
 let calls=0;const api=mock(()=>{calls++;return page([],'again');});
 await assert.rejects(api.getTokenAnalyticsBatch([addr(1),addr(1)]),RangeError);await assert.rejects(api.getTokenAnalyticsBatch([]),RangeError);assert.equal(calls,0);
 await assert.rejects(async()=>{for await(const p of api.launchPages())void p;},e=>e.code==='PAGINATION_LOOP');
 await assert.rejects(async()=>{for await(const p of api.launchPages({}, {maxPages:1}))void p;},e=>e.code==='PAGE_LIMIT');
});
test('rate failures retain retry metadata; bodies, abort and origins are bounded',async()=>{
 const api=createAgentClient({fetch:async()=>Response.json({error:{code:'RATE_LIMITED',message:'Wait',retryable:true}},{status:429,headers:{'Retry-After':'30'}})});
 await assert.rejects(api.listLaunches(),e=>e.code==='RATE_LIMITED'&&e.retryable&&e.retryAfterMs===30000&&e.status===429);
 await assert.rejects(createAgentClient({maxResponseBytes:1024,fetch:async()=>new Response('x'.repeat(2048))}).listLaunches(),e=>e.code==='INVALID_RESPONSE');
 await assert.rejects(createAgentClient({timeoutMs:5,fetch:async(u,o)=>new Promise((resolve,reject)=>{o.signal.addEventListener('abort',()=>reject(o.signal.reason),{once:true});})}).listLaunches(),/timeout/);
 assert.throws(()=>createAgentClient({siteUrl:'http://example.com'}));assert.throws(()=>createAgentClient({siteUrl:'https://user:secret@example.com'}));
});
test('tracker is restartable, idempotent and reconciles removals without losing first seen time',async()=>{
 const scope={site:'http://127.0.0.1:4250',query:{}};let current=[row(2),row(1)],checkpoint='a',fail=false;
 const api={async*launchPages(q){if(fail)throw Error('read failed');yield page(q.since?[row(3)]:current);}};
 const initial={version:1,scope,checkpoint:null,launches:[],lastFullScanAt:0};const first=await collectLaunches(api,initial,{now:100000});
 const second=await collectLaunches(api,first,{now:100001});const third=await collectLaunches(api,second,{now:100002});assert.equal(third.launches.length,3);assert.equal(third.launches.find(r=>r.id===row(3).id).firstSeenAt,second.launches.find(r=>r.id===row(3).id).firstSeenAt);
 current=[row(3),row(1)];const reconciled=await collectLaunches(api,third,{now:100003,reconcile:true});assert.equal(reconciled.launches.length,2);assert.equal(reconciled.launches.find(r=>r.id===row(1).id).firstSeenAt,first.launches.find(r=>r.id===row(1).id).firstSeenAt);
 const dir=await mkdtemp(join(tmpdir(),'shadowy-test-'));try{const path=join(dir,'state.json');await saveState(path,first);fail=true;await assert.rejects(collectLaunches(api,first,{now:100004}));assert.deepEqual(await loadState(path,scope),first);await assert.rejects(loadState(path,{...scope,site:'https://different.test'}));await withStateLock(path,async()=>{await assert.rejects(withStateLock(path,async()=>{}),/already running/);});}finally{await rm(dir,{recursive:true,force:true});}
});
test('reports deduplicate shared pools and disclose partial coverage and observation time',()=>{
 const report=reportSnapshot({scope:{},launches:[{...row(1),firstSeenAt:new Date(1000).toISOString()},row(2),row(3)]},{data:[token,{...token,launch:row(2)}]},2000);
 assert.equal(report.reported24h.volumeUsd,0);assert.equal(report.reported24h.sells,null);assert.equal(report.coverage.requested,2);assert.equal(report.coverage.tracked,3);assert.equal(report.newlyObserved24h,1);assert.match(report.newLaunchDefinition,/not the onchain/);assert.equal(report.holderCounts.count,null);
});
