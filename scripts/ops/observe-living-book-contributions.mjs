#!/usr/bin/env node
/** Fetch an explicit set of already-public copy records. Output is a proposal
 * for a reviewed versioned projection, never a service write or a deployment. */
import fs from 'node:fs';
import path from 'node:path';
import {collectContributiveBiography} from '../lib/living-book-factory/biography-contributive-adapter.js';
const [projectArg,outArg,...extra]=process.argv.slice(2);
if(!projectArg||!outArg||extra.length)throw Error('Usage: observe-living-book-contributions.mjs <project> <new-output.json>');
const project=fs.realpathSync(projectArg),out=path.resolve(outArg);
const target=path.join(fs.realpathSync(path.dirname(out)),path.basename(out));
if(target===project||target.startsWith(project+path.sep))throw Error('Observation output must be outside source project for review');
const file=path.join(project,'projections','contributive-bindings.json');
if(!fs.realpathSync(file).startsWith(project+path.sep))throw Error('Binding outside source project');
const binding=JSON.parse(fs.readFileSync(file,'utf8'));
const result=await collectContributiveBiography(path.basename(project),binding);
fs.writeFileSync(target,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PUBLIC_OBSERVATION_PREPARED',book_id:result.book_id,events:result.events.length,out:target}));
