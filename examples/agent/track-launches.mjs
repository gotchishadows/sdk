// One read-only sync. Schedule it in your own runtime; this script sends no messages or transactions.
import{createAgentClient}from'../../dist/index.js';import{argumentsFor,trackingScope,loadState,saveState,withStateLock,collectLaunches}from'./tracker-state.mjs';
const args=argumentsFor(process.argv.slice(2)),scope=trackingScope(args),path=args.state??'./shadowy-tracker.json',api=createAgentClient({siteUrl:scope.site});
await withStateLock(path,async()=>{const previous=await loadState(path,scope);const state=await collectLaunches(api,previous,{query:scope.query,reconcile:args.reconcile});await saveState(path,state);console.log(JSON.stringify({tracked:state.launches.length,checkpoint:state.checkpoint,at:state.lastReadAt,scope},null,2));});
