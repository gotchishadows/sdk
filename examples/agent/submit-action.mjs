// Explicit action runner. The operator supplies a private local signer/policy module.
// Importing this file without all arguments cannot send anything.
import{readFile}from'node:fs/promises';import{pathToFileURL}from'node:url';import{resolve}from'node:path';
import{createActionClient,submitReviewedAction}from'../../dist/index.js';import{createFileActionJournal}from'./action-journal.mjs';
const[reviewFile,runtimeFile,jobId,journalFile]=process.argv.slice(2);
if(!reviewFile||!runtimeFile||!jobId||!journalFile)throw Error('Usage: node submit-action.mjs review.json /private/runtime.mjs stable-job-id /private/journal.json');
const review=JSON.parse(await readFile(reviewFile,'utf8')),runtime=await import(pathToFileURL(resolve(runtimeFile)).href);
if(!runtime.wallet||typeof runtime.authorize!=='function')throw Error('Runtime module must export its own wallet and authorize(review) policy.');
const client=createActionClient({siteUrl:process.env.SHADOWS_SITE_URL??'https://gotchishadows.com'}),journal=createFileActionJournal(journalFile),submitted=await submitReviewedAction({client,review,wallet:runtime.wallet,authorize:runtime.authorize,journal,jobId,feeLimits:runtime.feeLimits});
console.log(JSON.stringify(submitted));
// Recover this saved hash with client.receipt; an uncertain send never authorizes a retry.
