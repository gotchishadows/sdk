// Read-only recovery. The review file stays in the operator runtime. Nothing signs,
// resends or automatically releases a journal hold; stdout is public evidence only.
import {parseArgs} from 'node:util';import {readFile,stat} from 'node:fs/promises';
import {createActionClient} from '../../dist/index.js';
const {values}=parseArgs({options:{review:{type:'string'},hash:{type:'string'},site:{type:'string'},help:{type:'boolean'}}});
if(values.help){console.log('node examples/agent/recover-identity.mjs --review /operator/review.json --hash 0x… [--site https://gotchishadows.com]');process.exit(0);}
if(!values.review||!/^0x[0-9a-f]{64}$/i.test(values.hash??''))throw Error('Supply the original identity review file and transaction hash.');
if((await stat(values.review)).size>600000)throw Error('Review file exceeds 600 KB.');
const review=JSON.parse(await readFile(values.review,'utf8'));const {data}=await createActionClient({siteUrl:values.site??'https://gotchishadows.com'}).identity.recover(review,values.hash);
console.log(JSON.stringify({status:data.status,hash:data.hash,transactionMatched:data.transactionMatched??data.executionVerified===true,executionVerified:data.executionVerified??false,requestedStateVerified:data.requestedStateVerified??false,nextStep:data.setup?.nextStep,block:data.setup?.block},null,2));
