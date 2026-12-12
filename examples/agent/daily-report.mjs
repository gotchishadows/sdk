// Snapshot report, not a trading strategy. Run on your own schedule with explicit delivery authorization.
import{writeFile}from'node:fs/promises';import{createAgentClient}from'../../dist/index.js';import{argumentsFor,trackingScope,loadState,reportSnapshot}from'./tracker-state.mjs';
const args=argumentsFor(process.argv.slice(2)),scope=trackingScope(args),state=await loadState(args.state??'./shadowy-tracker.json',scope),api=createAgentClient({siteUrl:scope.site}),max=Number(args.maxTokens??100);
if(!Number.isInteger(max)||max<1||max>2000)throw Error('Choose --max-tokens 1–2000. Default 100 keeps the report bounded.');
const assets=[...state.launches].sort((a,b)=>BigInt(a.blockNumber)>BigInt(b.blockNumber)?-1:1).slice(0,max).map(r=>r.asset),data=[],warnings=[];
for(let i=0;i<assets.length;i+=20){let result;for(let attempt=0;attempt<3;attempt++){try{result=await api.getTokenAnalyticsBatch(assets.slice(i,i+20));break;}catch(e){if(!e.retryable||attempt===2)throw e;const delay=Math.max(e.retryAfterMs??2000,1000);if(delay>60000)throw e;await new Promise(r=>setTimeout(r,delay));}}data.push(...result.data);warnings.push(...result.warnings);}
const report=reportSnapshot(state,{data,warnings:[...new Set(warnings)]}),text=JSON.stringify(report,null,2)+'\n';if(args.output)await writeFile(args.output,text,{mode:0o600});else process.stdout.write(text);
