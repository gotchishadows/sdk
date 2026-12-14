import {encodeFunctionData,parseAbi,keccak256,type Address,type Hex} from 'viem';
import {identitySetupPlan} from '../protocol/identity/registration.mjs';
import {adapterActionState,normalize,callSpec,SIGNATURES} from '../protocol/identity/core.mjs';
import {agentAdapterAddress} from './contracts.js';
import {AgentApiError} from './agent.js';
import {actionReviewDigest,type ActionReview,type ActionResult} from './actions.js';
export type IdentitySetupStep='register'|'wallet'|'adapter-wallet'|'adapter-ubid'|'check-links'|'complete';
export interface IdentitySetupInput {owner:Address;tokenId:number;agentId?:string}
export interface IdentityNextInput extends IdentitySetupInput {expectedStep:'register'|'wallet'|'adapter-wallet'|'adapter-ubid';profile?:{name?:string;description?:string;mcp?:string;a2a?:string};deadline?:number;signature?:Hex}
export interface IdentitySetupPlan {chainId:4663;owner:Address;tokenId:number;wallet:Address;agentId:string|null;block:string;nextStep:IdentitySetupStep;complete:boolean;steps:Array<{operation:string;complete:boolean}>;runtime:{managed:false;spendingPermissionsGranted:false};signing:'operator-owned'}
export interface IdentitySetupData {state:any;plan:IdentitySetupPlan}
export interface IdentityRecovery {status:'pending'|'success'|'reverted'|'state-confirmed';hash:Hex;reviewId:string;reviewDigest:Hex;executionVerified?:boolean;effectsVerified?:boolean;transactionMatched?:false;requestedStateVerified?:true;setup?:IdentitySetupPlan;state?:any;calldataHash?:Hex}
const canonical=(v:any):string=>JSON.stringify(v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])));
const invalid=(message:string):never=>{throw new AgentApiError('INVALID_RESPONSE',message,0);};
export function checkedIdentitySetup(input:IdentitySetupInput,data:any):IdentitySetupPlan {try{const expected=identitySetupPlan(input,data?.state);if(canonical(expected)!==canonical(data?.plan))invalid('Identity setup plan differs from the returned canonical state.');return expected;}catch(e){if(e instanceof AgentApiError)throw e;return invalid('Identity setup state does not match this owner, Shadow or agent.');}}
export function checkIdentityPreparation(input:IdentityNextInput,r:ActionResult){
 if(r.review===null){checkedIdentitySetup(input,r.data);const d=r.data as any;if(d.prepared!==false||!['already-complete','links-unavailable','step-changed','wallet-proof-required'].includes(d.reason))invalid('Invalid next-step result.');return;}
 const data=r.data as any,plan=data.setup;if(data.prepared!==true||plan?.nextStep!==input.expectedStep||plan?.owner?.toLowerCase()!==input.owner.toLowerCase()||plan?.tokenId!==input.tokenId||input.agentId!==undefined&&plan?.agentId!==input.agentId||plan?.wallet?.toLowerCase()!==data.wallet?.toLowerCase())invalid('Identity preparation differs from the chosen next step.');
 try{const expectedIntent=normalize({operation:input.expectedStep,owner:input.owner,tokenId:input.tokenId,...plan.agentId!==null?{agentId:plan.agentId}:{},profile:input.profile,deadline:input.deadline,signature:input.signature});if(canonical(expectedIntent)!==canonical(data.intent))invalid('Identity intent differs from the requested inputs.');const abi=parseAbi(SIGNATURES);let bytes=encodeFunctionData({abi,...callSpec(expectedIntent,data.wallet)});const reverse=input.expectedStep==='adapter-ubid';if(reverse)bytes=encodeFunctionData({abi,functionName:'execute',args:[agentAdapterAddress,0n,bytes,0]});if(r.review.transaction?.to.toLowerCase()!==(reverse?data.wallet:agentAdapterAddress).toLowerCase()||r.review.transaction?.value!=='0'||r.review.transaction.data!==bytes)invalid('Identity transaction differs from the exact zero-value call.');}catch(e){if(e instanceof AgentApiError)throw e;invalid('Identity calldata could not be reconstructed.');}
}
export function checkIdentityRecovery(review:ActionReview,hash:Hex,data:IdentityRecovery){
 if(!data||data.hash!==hash||data.reviewId!==review.id||data.reviewDigest!==actionReviewDigest(review)||!['pending','success','reverted','state-confirmed'].includes(data.status))invalid('Identity recovery differs from the original request.');
 if(data.status==='state-confirmed'){const intent=(review.summary.result as any).intent;if(data.transactionMatched!==false||data.executionVerified!==false||data.effectsVerified!==false||data.requestedStateVerified!==true||!intent||!adapterActionState(intent,data.state))invalid('Wrapped recovery did not independently verify the requested state.');const plan=checkedIdentitySetup(intent,{state:data.state,plan:data.setup});if(BigInt(plan.block)<BigInt(review.preparedBlock.number))invalid('Recovered state is older than the original review.');}
 else if(data.status!=='pending'&&(data.executionVerified!==true||data.effectsVerified!==false||data.calldataHash!==keccak256(review.transaction!.data)))invalid('Exact identity receipt was not verified.');
}
