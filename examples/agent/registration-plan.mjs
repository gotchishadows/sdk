// Read-only: no signer, journal mutation, transaction preparation or submission.
import {parseArgs} from 'node:util';
import {createActionClient,createAgentClient} from '../../dist/index.js';
const {values}=parseArgs({options:{owner:{type:'string'},shadow:{type:'string'},agent:{type:'string'},site:{type:'string'},help:{type:'boolean'}}});
if(values.help){console.log('node examples/agent/registration-plan.mjs --owner 0x… --shadow 9790 [--agent 25470] [--site https://gotchishadows.com]');process.exit(0);}
if(!/^0x[0-9a-f]{40}$/i.test(values.owner??'')||!/^\d+$/.test(values.shadow??'')||Number(values.shadow)<1||Number(values.shadow)>10000||values.agent!==undefined&&!/^\d+$/.test(values.agent))throw Error('Supply the public owner address, Shadow ID and optional exact agent ID.');
const options={siteUrl:values.site??'https://gotchishadows.com'},cap=await createAgentClient(options).getCapabilities();
if(cap.actions?.operations?.['identity.setup']?.implemented!==true)throw Error('This deployment does not advertise identity.setup. Stop; do not use a local candidate as proof of availability.');
const result=await createActionClient(options).identity.setup({owner:values.owner,tokenId:Number(values.shadow),...values.agent!==undefined?{agentId:values.agent}:{}});
console.log(JSON.stringify(result.data.plan,null,2));
