import{actionReviewDigest}from'../../dist/actions.js';import{keccak256}from'viem';
// One file per runtime. Atomic job reservations are shared across its workers.
import{readFile,writeFile,rename,mkdir,open}from'node:fs/promises';import{dirname}from'node:path';import{randomUUID}from'node:crypto';import{withStateLock}from'./tracker-state.mjs';
export function createFileActionJournal(path){
 const update=async fn=>withStateLock(path,async()=>{let s;try{s=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;s={version:1,jobs:{}};}if(s.version!==1||!s.jobs||typeof s.jobs!=='object'||Array.isArray(s.jobs))throw Error('Invalid action journal.');const value=fn(s),tmp=path+'.tmp-'+randomUUID();await mkdir(dirname(path),{recursive:true});const file=await open(tmp,'wx',0o600);try{await file.writeFile(JSON.stringify(s,null,2)+'\n');await file.sync();}finally{await file.close();}await rename(tmp,path);const directory=await open(dirname(path),'r');try{await directory.sync();}finally{await directory.close();}return value;});
 return{
 reserve:(jobId,review)=>update(s=>{if(!/^[A-Za-z0-9:_.-]{1,200}$/.test(jobId)||['__proto__','prototype','constructor'].includes(jobId))throw Error('Choose a bounded stable job identifier.');if(Object.hasOwn(s.jobs,jobId))return false;s.jobs[jobId]={review,status:'submitting',at:new Date().toISOString()};return true;}),
 recordHash:(jobId,hash)=>update(s=>{if(!Object.hasOwn(s.jobs,jobId)||!/^0x[0-9a-f]{64}$/i.test(hash))throw Error('Unknown action job or invalid hash.');if(s.jobs[jobId].hash){if(s.jobs[jobId].hash!==hash)throw Error('Saved hash cannot be overwritten.');return;}s.jobs[jobId]={...s.jobs[jobId],hash,status:'submitted'};}),
 markUnknown:jobId=>update(s=>{if(!Object.hasOwn(s.jobs,jobId))throw Error('Unknown action job.');if(!s.jobs[jobId].hash)s.jobs[jobId].status='unknown';}),
 recordReceipt:(jobId,receipt)=>update(s=>{const j=Object.hasOwn(s.jobs,jobId)?s.jobs[jobId]:null;if(!j||receipt.hash!==j.hash||receipt.reviewId!==j.review.id||receipt.reviewDigest!==actionReviewDigest(j.review)||!['pending','success','reverted'].includes(receipt.status)||receipt.status!=='pending'&&(receipt.executionVerified!==true||receipt.effectsVerified!==false||receipt.calldataHash!==keccak256(j.review.transaction.data)))throw Error('Receipt differs from the saved job.');j.receipt=receipt;j.status=receipt.status;}),
 };
}
