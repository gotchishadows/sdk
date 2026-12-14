import {CHAIN_ID,COLLECTION,ADAPTER,REGISTRY,address,tokenId,agentId} from './core.mjs';
// Public state only. A plan never signs, sends, starts a runtime or grants access.
export function identitySetupPlan(input,state){
 const owner=address(input.owner),id=tokenId(input.tokenId);
 if(!state||state.chainId!==CHAIN_ID||address(state.owner)!==owner||state.tokenId!==id||address(state.collection)!==COLLECTION||address(state.adapter)!==ADAPTER||address(state.registry)!==REGISTRY||!/^\d+$/.test(String(state.block))||!Array.isArray(state.agents)||state.agents.length>100)throw Error('Identity setup state does not match the requested owner, Shadow and chain.');
 const wallet=address(state.wallet),agents=state.agents;let selected;
 const ids=agents.map(a=>agentId(a.agentId));if(new Set(ids).size!==ids.length)throw Error('Identity setup contains duplicate agent IDs.');
 if(input.agentId!==undefined){const chosen=agentId(input.agentId);selected=agents.find(a=>agentId(a.agentId)===chosen);if(!selected)throw Error('The requested agent is not bound to this Shadow.');}
 else if(agents.length>1)throw Error('Choose an explicit agentId: this Shadow has multiple registered identities.');
 else selected=agents[0];
 const registered=!!selected,walletVerified=registered&&selected.walletLinked===true&&address(selected.wallet)===wallet;
 const linksChecked=state.adapterLinks?.status==='checked'&&String(state.adapterLinks.block)===String(state.block),forward=linksChecked&&state.adapterLinks.forward===true,reverse=linksChecked&&state.adapterLinks.reverse===true;
 const nextStep=!registered?'register':!walletVerified?'wallet':!linksChecked?'check-links':!forward?'adapter-wallet':!reverse?'adapter-ubid':'complete';
 return {chainId:CHAIN_ID,owner,tokenId:id,wallet,agentId:selected?agentId(selected.agentId):null,block:String(state.block),nextStep,complete:nextStep==='complete',steps:[{operation:'register',complete:registered},{operation:'wallet',complete:walletVerified},{operation:'adapter-wallet',complete:registered&&walletVerified&&forward},{operation:'adapter-ubid',complete:registered&&walletVerified&&forward&&reverse}],runtime:{managed:false,spendingPermissionsGranted:false},signing:'operator-owned'};
}
