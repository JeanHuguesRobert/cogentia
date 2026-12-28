// Semantic additive revision of an existing public Substack appearance.
// This is a local Navigation Assistant recipe, not an authority grant.
// Never click Update/Publish, send email, replace the original body or retry a mutation.
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const digest=/^[a-f0-9]{64}$/;
const titleText=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=1000&&!/[\u0000-\u001f\u007f]/u.test(s);
const optionalText=s=>s===''||titleText(s);
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function safeLink(s){
 try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&u.href===s&&s.length<=4096;}catch{return false;}
}
function validateAddition(a){
 if(!a||!['paragraph','list_tail','section'].includes(a.kind)||!titleText(a.label)||!safeLink(a.href)||
    !optionalText(a.prefix??'')||!optionalText(a.suffix??'')||
    (a.kind==='section'?!titleText(a.heading):a.heading!==undefined)||
    (a.kind!=='paragraph'&&a.prefix))throw Error('substack_addition_invalid');
 return {kind:a.kind,href:a.href,label:a.label,prefix:a.prefix??'',suffix:a.suffix??'',...(a.kind==='section'?{heading:a.heading}:{})};
}
// Deliberately start with the three additive operations qualified on actual
// articles. General replacements require a separate semantic edit contract.
export function renderSubstackAddition(addition){
 const a=validateAddition(addition);
 const link='<a href="'+esc(a.href)+'">'+esc(a.label)+'</a>';
 const content=(a.prefix?'<strong>'+esc(a.prefix)+'</strong> ':'')+link+(a.suffix?' '+esc(a.suffix):'');
 const runs=[...(a.prefix?[{type:'text',marks:[{type:'bold'}],text:a.prefix},{type:'text',text:' '}]:[]),
  {type:'text',marks:[{type:'link',attrs:{href:a.href}}],text:a.label},...(a.suffix?[{type:'text',text:' '+a.suffix}]:[])];
 const paragraph={type:'paragraph',content:runs};
 const item={type:'listItem',content:[paragraph]};
 if(a.kind==='paragraph')return {mode:'append',html:'<p>'+content+'</p>',nodes:[paragraph]};
 if(a.kind==='list_tail')return {mode:'list_tail',html:'<li><p>'+content+'</p></li>',nodes:[item]};
 return {mode:'append',html:'<h3>'+esc(a.heading)+'</h3><ul><li><p>'+content+'</p></li></ul>',
  nodes:[{type:'heading',attrs:{level:3},content:[{type:'text',text:a.heading}]},{type:'bulletList',content:[item]}]};
}
function validSource(s){
 return /^[\w.-]+\/[\w.-]+$/.test(s?.repository||'')&&/^[a-f0-9]{40}$/.test(s?.commit||'')&&
  digest.test(s?.source_sha256||'')&&typeof s?.path==='string'&&s.path.endsWith('.md')&&
  !s.path.split('/').some(v=>!v||v==='.'||v==='..');
}
const retrospectiveEvidence=new Set(['public_substack_api_retrospective','public_substack_api_existing_post_revision']);
export function buildSubstackRevisionPlan({baseline,source,addition}={}){
 const b=baseline,a=validateAddition(addition),patch=renderSubstackAddition(a);
 const retrospective=retrospectiveEvidence.has(b?.evidence?.type);
 let u;try{u=new URL(b?.url)}catch{throw Error('substack_baseline_invalid')}
 if(!/^[a-z0-9-]+\.substack\.com$/.test(u.hostname)||u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||
    !/^\/p\/[a-zA-Z0-9_-]+$/.test(u.pathname)||!/^([1-9][0-9]*)$/.test(b?.platform_id||'')||
    b.platform!=='substack'||b.id!=='substack:'+b.platform_id||b.canonical_url!==b.url||
    b.visibility!=='public'||b.status!=='published'||!titleText(b.title)||typeof b.subtitle!=='string'||
    typeof b.published_at!=='string'||!Number.isFinite(Date.parse(b.published_at))||
    (!retrospective&&b.evidence?.type!=='public_substack_api_and_bound_draft_id')||b.evidence.remote_verification!=='confirmed'||
    (retrospective&&b.evidence.post_id!==b.platform_id)||
    typeof b.published_html!=='string'||!b.published_html||b.published_html.length>1_000_000||
    sha(b.published_html)!==b.evidence.body_html_sha256||!validSource(source)||
    (!retrospective&&(b.source?.repository!==source.repository||b.source?.path!==source.path)))
  throw Error('substack_baseline_invalid');
 const before=b.published_html;
 // Refuse existing target: this recipe never silently duplicates a link.
 if(before.includes('href="'+esc(a.href)+'"')||before.includes("href='"+esc(a.href)+"'"))throw Error('substack_addition_already_public');
 if(patch.mode==='list_tail'&&!before.endsWith('</ul>'))throw Error('substack_baseline_list_missing');
 const after=patch.mode==='list_tail'?before.slice(0,-5)+patch.html+'</ul>':before+patch.html;
 return {schema:'ubikia.substack-revision/v1',draft_url:u.origin+'/publish/post/'+b.platform_id,public_url:b.url,
  title:b.title,subtitle:b.subtitle,published_at:b.published_at,source,addition:a,
  ...(retrospective?{source_role:'editorial_complement'}:{}),
  expected_previous_sha256:sha(before),expected_body_html_sha256:sha(after)};
}
export function validateSubstackRevisionPlan(plan){
 let u,p;try{u=new URL(plan?.draft_url);p=new URL(plan.public_url)}catch{throw Error('substack_revision_plan_invalid')}
 if(plan.schema!=='ubikia.substack-revision/v1'||u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||
    !/^[a-z0-9-]+\.substack\.com$/.test(u.hostname)||!/^\/publish\/post\/[1-9][0-9]*$/.test(u.pathname)||
    p.origin!==u.origin||p.username||p.password||p.search||p.hash||!/^\/p\/[a-zA-Z0-9_-]+$/.test(p.pathname)||
    !titleText(plan.title)||typeof plan.subtitle!=='string'||typeof plan.published_at!=='string'||
    !Number.isFinite(Date.parse(plan.published_at))||!validSource(plan.source)||
    (plan.source_role!==undefined&&plan.source_role!=='editorial_complement')||
    !digest.test(plan.expected_previous_sha256||'')||!digest.test(plan.expected_body_html_sha256||'')||
    plan.expected_previous_sha256===plan.expected_body_html_sha256)throw Error('substack_revision_plan_invalid');
 return renderSubstackAddition(plan.addition);
}
export function verifySubstackRevisionBaseline(plan,observation){
 validateSubstackRevisionPlan(plan);
 const b=observation?.entry,id=new URL(plan.draft_url).pathname.split('/').at(-1);
 if(observation?.status!=='verified'||b?.id!=='substack:'+id||b.platform_id!==id||
    b.platform!=='substack'||b.url!==plan.public_url||b.canonical_url!==plan.public_url||
    b.status!=='published'||b.visibility!=='public'||b.title!==plan.title||(b.subtitle??'')!==plan.subtitle||
    b.published_at!==plan.published_at||
    (plan.source_role==='editorial_complement'?
      (!retrospectiveEvidence.has(b.evidence?.type)||b.evidence.post_id!==id):
      b.evidence?.type!=='public_substack_api_and_bound_draft_id')||
    b.evidence.remote_verification!=='confirmed'||typeof b.published_html!=='string'||
    b.published_html.length>1_000_000||sha(b.published_html)!==b.evidence.body_html_sha256)
  throw Error('substack_public_baseline_unverified');
 const actual=b.evidence.body_html_sha256;
 if(actual===plan.expected_body_html_sha256)return {state:'already_public',body:b.published_html};
 if(actual!==plan.expected_previous_sha256)throw Error('substack_public_baseline_changed');
 // Recompute the expected bytes from the observed current appearance and
 // the typed patch. A supplied hash alone is not authority to change it.
 const rebuilt=buildSubstackRevisionPlan({baseline:b,source:plan.source,addition:plan.addition});
 if(rebuilt.expected_body_html_sha256!==plan.expected_body_html_sha256)throw Error('substack_revision_plan_mismatch');
 return {state:'baseline',body:b.published_html};
}
export function compileSubstackRevisionOperation({plan,publicHTML,elementTarget,previous}){
 const patch=validateSubstackRevisionPlan(plan);
 if(typeof publicHTML!=='string'||sha(publicHTML)!==plan.expected_previous_sha256||
    !elementTarget||typeof elementTarget.document_epoch!=='string'||!elementTarget.document_epoch||
    typeof elementTarget.uid!=='string'||!elementTarget.uid)throw Error('substack_revision_target_invalid');
 const expectedHTML=patch.mode==='list_tail'?publicHTML.slice(0,-5)+patch.html+'</ul>':publicHTML+patch.html;
 if((patch.mode==='list_tail'&&!publicHTML.endsWith('</ul>'))||sha(expectedHTML)!==plan.expected_body_html_sha256)throw Error('substack_revision_plan_mismatch');
 const input={url:plan.draft_url,title:plan.title,subtitle:plan.subtitle,href:plan.addition.href,epoch:elementTarget.document_epoch,uid:elementTarget.uid,publicHTML,expectedHTML,nodes:patch.nodes,mode:patch.mode,previous};
 // Stable structural comparison avoids object-property-order differences
 // introduced by JSON-RPC projections. Original node attrs/marks are kept.
 return '('+function operation(input){
  const fail=reason=>({ok:false,reason,submitted:false});
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const stable=x=>JSON.stringify(canonical(x)),eq=(a,b)=>stable(a)===stable(b);
  if(location.href!==input.url)return fail('wrong_document');
  const reg=window.__cogentiaNavigationAssistant?.elementIdentity;
  const visible=n=>!!n?.getClientRects?.().length;
  const editors=[...document.querySelectorAll('[role="textbox"][contenteditable="true"]')].filter(visible);
  const e=reg?.resolveElementUid(input.uid),ed=e?.editor;
  const titles=[...document.querySelectorAll('textarea#post-title[aria-label="title"]')].filter(visible);
  const subtitles=[...document.querySelectorAll('textarea[placeholder="Add a subtitle…"]')].filter(visible);
  if(reg?.epoch!==input.epoch||editors.length!==1||editors[0]!==e||!e?.isConnected||
     ed?.view?.dom!==e||titles.length!==1||subtitles.length!==1||
     titles[0].value!==input.title||subtitles[0].value!==input.subtitle)return fail('editor_identity_changed');
  const before=ed.state.doc.toJSON();
  const snapshot=()=>stable({epoch:reg.epoch,uid:input.uid,title:titles[0].value,subtitle:subtitles[0].value,doc:ed.state.doc.toJSON()});
  const project=n=>({text:String(n.textContent||'').replace(/\s+/g,' ').trim(),links:[...n.querySelectorAll('a[href]')].map(a=>[a.textContent,a.getAttribute('href')])});
  const publicTemplate=document.createElement('template');publicTemplate.innerHTML=input.publicHTML;
  const expectedTemplate=document.createElement('template');expectedTemplate.innerHTML=input.expectedHTML;
  const baseline=eq(project(e),project(publicTemplate.content)),expectedProjection=eq(project(e),project(expectedTemplate.content));
  const links=[...e.querySelectorAll('a[href]')].filter(a=>a.href===input.href).length;
  const controls=[...document.querySelectorAll('button,[role="button"]')].filter(visible).map(n=>n.innerText.trim());
  const saved=controls.includes('Saved'),review=controls.includes('Update')||controls.includes('Continue');
  const current=snapshot();
  if(input.previous===undefined)return {ok:true,snapshot:current,baseline,expected_projection:expectedProjection,links,saved,review,submitted:false};
  if(input.previous!==current||!baseline||links!==0||!saved||!review||reg.resolveElementUid(input.uid)!==e)return fail('revision_baseline_changed');
  const nodes=input.nodes.map(n=>ed.schema.nodeFromJSON(n));
  const d=ed.state.doc;
  if(input.mode==='list_tail'&&d.lastChild?.type.name!=='bulletList')return fail('revision_list_changed');
  const tr=ed.state.tr.insert(d.content.size-(input.mode==='list_tail'?1:0),nodes);
  const expected=tr.doc.toJSON();
  const inserted=nodes.map(n=>n.toJSON());
  if(input.mode==='list_tail'){
   const oldTail=before.content.at(-1),newTail=expected.content.at(-1);
   if(!oldTail||!newTail||before.content.length!==expected.content.length||
      !eq(before,{...expected,content:[...expected.content.slice(0,-1),{...newTail,content:newTail.content.slice(0,oldTail.content.length)}]})||
      !eq(newTail.content.slice(oldTail.content.length),inserted))return fail('revision_not_additive');
  }else if(!eq(before,{...expected,content:expected.content.slice(0,before.content.length)})||
            !eq(expected.content.slice(before.content.length),inserted))return fail('revision_not_additive');
  ed.view.dispatch(tr);
  const actual=snapshot();
  return {ok:eq(ed.state.doc.toJSON(),expected),snapshot:actual,changed:true,
    expected_projection:eq(project(e),project(expectedTemplate.content)),submitted:false};
 }.toString()+')('+JSON.stringify(input)+')';
}
export async function inspectOrPrepareSubstackRevision({session,browserId,tabId,elementTarget,plan,observePublic,apply=false,expectedCurrentSha256}={}){
 validateSubstackRevisionPlan(plan);
 if(typeof observePublic!=='function')throw Error('substack_public_observer_required');
 const initialPublic=verifySubstackRevisionBaseline(plan,await observePublic(plan));
 if(initialPublic.state==='already_public')return {state:'already_public',changed:false,publication:'observed_public_revision',submitted:false};
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1||
    elementTarget?.browser_instance_id!==browserId||elementTarget?.tab_id!==tabId||elementTarget?.frame_id!=='top'||
    typeof elementTarget.uid!=='string'||typeof elementTarget.document_epoch!=='string')
  throw Error('substack_revision_target_invalid');
 if(apply&&!digest.test(expectedCurrentSha256||''))throw Error('expected_snapshot_required');
 const result=await session.withTabLease(browserId,tabId,async peer=>{
  const call=async previous=>{
   const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:plan.draft_url,
     code:compileSubstackRevisionOperation({plan,publicHTML:initialPublic.body,elementTarget,previous})});
   if(r?.tab?.id!==tabId||r.tab.url!==plan.draft_url||r.value?.ok!==true||r.value.submitted!==false||typeof r.value.snapshot!=='string')
    throw Error('substack_revision_observation_failed:'+String(r?.value?.reason||'unconfirmed'));
   return r.value;
  };
  const initial=await call(),current=sha(initial.snapshot);
  if(initial.links!==0){
   if(initial.links===1&&initial.expected_projection)return {state:'complement_present',changed:false,current_sha256:current,saved:initial.saved};
   throw Error('substack_revision_editor_conflict');
  }
  if(!initial.baseline||!initial.saved||!initial.review)throw Error('substack_revision_editor_conflict');
  if(!apply)return {state:'ready',changed:false,current_sha256:current,saved:initial.saved};
  if(current!==expectedCurrentSha256)throw Error('substack_revision_snapshot_changed');
  // Check public state again immediately before the single editor dispatch.
  if(verifySubstackRevisionBaseline(plan,await observePublic(plan)).state!=='baseline')throw Error('substack_revision_public_changed');
  const receipt=await call(initial.snapshot),checked=await call();
  if(receipt.changed!==true||receipt.snapshot!==checked.snapshot||checked.links!==1||!checked.expected_projection)
   throw Error('substack_revision_effect_unconfirmed');
  return {state:'prepared',changed:true,previous_sha256:current,current_sha256:sha(checked.snapshot),saved:checked.saved};
 });
 if(verifySubstackRevisionBaseline(plan,await observePublic(plan)).state!=='baseline')throw Error('substack_revision_public_changed_after_preparation');
 return {...result,public_unchanged:true,publication:'not_submitted',submitted:false};
}
