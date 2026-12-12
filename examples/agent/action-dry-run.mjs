// Public reads/preparation only. No signer is loaded and nothing is submitted.
import{createActionClient,createShadowClient}from'../../dist/index.js';
const siteUrl=process.env.SHADOWS_SITE_URL??'http://127.0.0.1:4250',actions=createActionClient({siteUrl}),shadows=createShadowClient({siteUrl,rpcUrl:process.env.SHADOWS_RPC_URL??'https://rpc.mainnet.chain.robinhood.com/rpc'});
const id=Number(process.argv[2]??5471),owned=await shadows.getOwnership(id);
const token=await actions.prepare('evolution.token',{owner:owned.owner,kept:id});
console.log(JSON.stringify({dryRun:true,chainId:4663,shadowId:id,owner:owned.owner,wallet:owned.wallet,evolutionRead:token.data,transactionSubmitted:false},null,2));
