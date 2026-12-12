import{createAgentClient}from'../../dist/index.js';
const api=createAgentClient({siteUrl:process.env.SHADOWS_SITE_URL??'https://gotchishadows.com'});
const capabilities=await api.getCapabilities();console.log('Chain',capabilities.chainId,'holder counts available:',capabilities.features.holderCounts.available);
const page=await api.listLaunches({limit:5});console.log('Indexed launches:',page.coverage.indexedLaunches);
if(page.data.length){const result=await api.getTokenAnalyticsBatch(page.data.map(r=>r.asset));for(const token of result.data)console.log(JSON.stringify({asset:token.launch.asset,name:token.name,volume24h:token.analytics.windows.h24.volumeUsd,status:token.analytics.status,asOf:token.analytics.asOf}));}
