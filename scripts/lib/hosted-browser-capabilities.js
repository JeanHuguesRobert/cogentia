import {compileLoadedPosts,validLoadedPosts} from './browser-loaded-posts.js';
import {readLoadedImage,validateVisualRead} from './browser-visual-read.js';
import {DOCUMENT_TEXT_UNITS,validFormText} from './browser-text-edit-contract.js';
import {replaceCdpRichText} from './browser-cdp-rich-edit.js';
import {projectSiteEditorRole,projectEditorContext,usesNativeRichEdit} from './browser-site-adapters.js';
import {validElementTarget,ELEMENT_TARGET_SCHEMA,compileUidStructure,projectElementTarget,projectControlTargets,callUidFormFill} from "./browser-element-target.js";
import {compileNonSecretFormFill} from "./browser-form-script.js";
import { SAFE_DOM_STRUCTURE_CODE } from "./browser-safe-dom-structure.js";
import {compileDocumentContext,projectDocumentLinks} from "./browser-document-context.js";
import { createGatewaySession } from "./navigation-assistant/gateway-session.js";
import { closeIdentifiedTab } from "./navigation-assistant/tab-close.js";
import {createHostedFrameTransport} from "./browser-frame-cdp-transport.js";
import {createBrowserFileUploadCapability} from "./browser-file-upload.js";
import {executeFrameEvaluate} from "./browser-frame-evaluate.js";
import {projectFrameTree} from "./browser-frame-tree.js";
/** Hosted navigation capabilities over the existing gateway. */

const DEFAULT_GATEWAY = "ws://127.0.0.1:8776/assistant";
const DEFAULT_HEALTH = "http://127.0.0.1:8776/health";

export function createHostedBrowserCapabilities(options = {}) {
  const gateway = String(options.gateway || process.env.COGENTIA_HOSTED_BROWSER_GATEWAY || DEFAULT_GATEWAY).trim();
  const health = String(options.health || process.env.COGENTIA_HOSTED_BROWSER_HEALTH || DEFAULT_HEALTH).trim();
  const browserId = String(options.browserInstanceId || process.env.COGENTIA_HOSTED_BROWSER_INSTANCE || "fracta2-hosted").trim();
  const localReadId = options.localReadBrowserInstanceId || process.env.COGENTIA_LOCAL_BROWSER_READ_INSTANCE;
  const timeoutMs = boundedInteger(options.timeoutMs, 10000, 500, 30000);
  const frameTransport = options.frameTransport || createHostedFrameTransport({
    gateway,browserInstanceId:browserId,
    cdpHttpEndpoint:options.cdpHttpEndpoint||process.env.COGENTIA_HOSTED_BROWSER_CDP_HTTP||'http://127.0.0.1:9223/',
    timeoutMs,
  });

  async function selectedBrowser(input,{registeredRead=false,registeredTopForm=false}={}){
    const selected=input.browser_instance_id??browserId;
    if(typeof selected!=='string'||!selected||selected.length>200)
      throw capabilityError('BROWSER_INSTANCE_INVALID');
    if(selected===browserId)return {id:selected,managed:false};
    // Explicit non-default selection only; never fall back to the configured
    // Chromium instance or accept an undeclared legacy connection.
    const inventory=await rpc(gateway,'browser.instances',{},timeoutMs);
    const entries=(inventory.browsers||[]).filter(b=>b.browser_instance_id===selected&&b.registered===true);
    if(entries.length!==1)throw capabilityError('BROWSER_INSTANCE_UNSUPPORTED');
    // Ordinary gateway reads use the existing John inspect capability and
    // its canonical mandate, not a second per-device read authorization.
    // A versioned registered extension can serve these gateway operations.
    // A separately admitted top-document UID form effect uses the same
    // versioned extension transport, with its own lease and exact identity.
    // Other mutations, arbitrary evaluation and frame/CDP operations do not
    // acquire this route. Never direct a local device to hosted CDP.
    if((registeredRead||registeredTopForm)&&!entries[0].provider&&entries[0].extension_version)
      return {id:selected,managed:false,registeredExtension:true};
    if(entries[0].provider?.transport!=='bidi'||entries[0].provider?.engine!=='firefox'||
      !entries[0].provider.methods?.includes('page.evaluate'))
      throw capabilityError('BROWSER_INSTANCE_UNSUPPORTED');
    return {id:selected,managed:true,methods:entries[0].provider.methods};
  }
  async function managedFrameCall(selected,tabId,expectedUrl,method,params={}){
    if(!selected.methods.includes(method))throw capabilityError('BROWSER_INSTANCE_UNSUPPORTED');
    const session=await createGatewaySession(gateway,{timeoutMs});
    try{
      return await session.withTabLease(selected.id,tabId,async peer=>{
        const reply=await peer.call(method,{browser_instance_id:selected.id,tabId,expectedUrl,...params});
        if(reply?.tab?.id!==tabId||reply?.tab?.url!==expectedUrl||
          (params.frameId!==undefined&&(reply.frameId!==params.frameId||reply.origin!==params.expectedFrameOrigin)))
          throw capabilityError('BROWSER_ELEMENT_TARGET_UNCONFIRMED');
        return reply;
      });
    }finally{session.close()}
  }
  return [
    {
      name: "browser.navigation.instances",
      kind: "tool",
      risk: "read_only",
      resultVisibility: "reasoner",
      costUnits: 1,
      description: "List registered personal browser instances, without reading tabs or page content.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      async execute() {
        const session = await createGatewaySession(gateway, { timeoutMs });
        try { return await session.call("browser.instances"); }
        finally { session.close(); }
      },
    },
    {
      name: "browser.navigation.coordination",
      kind: "tool",
      risk: "internal_recoverable",
      resultVisibility: "reasoner",
      costUnits: 1,
      description: "Acquire a scoped tab lease for a bounded operation, optionally reading that tab's metadata; never executes page code.",
      inputSchema: {
        type: "object",
        properties: {
          browser_instance_id: { type: "string", minLength: 1 },
          tab_id: { type: "integer", minimum: 0 },
          ttl_ms: { type: "integer", minimum: 1000, maximum: 120000 },
          action: { type: "string", enum: ["probe", "tab_metadata"] },
          include_url: { type: "boolean" },
        },
        required: ["browser_instance_id", "tab_id"],
        additionalProperties: false,
      },
      async execute(input = {}) {
        const session = await createGatewaySession(gateway, { timeoutMs });
        try {
          return await session.withTabLease(input.browser_instance_id, input.tab_id,
            async (owner) => {
              if (input.action === "tab_metadata") {
                const result = await owner.call("tabs.list", { browser_instance_id: input.browser_instance_id });
                const tab = result.tabs?.find(item => item.id === input.tab_id);
                if (!tab) throw capabilityError("BROWSER_TARGET_TAB_MISSING");
                return { acquired: true, released_on_completion: true, tab: summarizeTab(tab, input.include_url === true) };
              }
              return { acquired: true, released_on_completion: true };
            }, input.ttl_ms || 30000);
        } finally { session.close(); }
      },
    },
    {
      name: "browser.hosted.inspect",
      kind: "tool",
      risk: "read_only",
      resultVisibility: "reasoner",
      costUnits: 1,
      description: "Inspect the hosted connection or an explicitly selected registered browser using gateway reads: tabs, bounded page text, DOM field structure or redacted frame identities without reading field values. Transport-specific frame and image reads remain scoped.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["status", "tabs", "context", "structure", "frames", "frame_tree", "frame_structure", "image", "loaded_posts"] },
          image_name: {type:"string",maxLength:180},
          browser_instance_id: {type:"string",minLength:1,maxLength:200},
          tab_id: { type: "integer", minimum: 0 },
          max_chars: { type: "integer", minimum: 1, maximum: 12000 },
          include_url: { type: "boolean" },
          include_links: {type:"boolean",description:"Opt-in HTTPS document links during context read with include_url=true."},
          include_element_identity: {type:"boolean"},
          expected_url: {type:"string",minLength:1,maxLength:4096},
          frame_id: {type:"string",minLength:1,maxLength:160},
          expected_frame_origin: {type:"string",minLength:1,maxLength:256},
        },
        required: ["action"],
        additionalProperties: false,
      },
      async execute(input = {}) {
        const action = String(input.action || "");
        if (action === "status") {
          if(input.browser_instance_id!==undefined)throw capabilityError('BROWSER_INSTANCE_INVALID');
          const response = await fetch(health, { signal: AbortSignal.timeout(timeoutMs) });
          if (!response.ok) throw capabilityError("BROWSER_GATEWAY_UNAVAILABLE");
          return response.json();
        }
        if (action === 'loaded_posts') {
          if (!localReadId || input.browser_instance_id !== localReadId || !validLoadedPosts(input))
            throw capabilityError('BROWSER_LOADED_POSTS_TARGET_INVALID');
          let tabId=input.tab_id===undefined?null:positiveInt(input.tab_id,'tab_id');
          const maxChars=boundedInteger(input.max_chars,6000,1,12000);
          const expectedUrl=input.expected_url;
          const session=await createGatewaySession(gateway,{timeoutMs})
            .catch(()=>{throw capabilityError('BROWSER_LOADED_POSTS_GATEWAY_UNREACHABLE')});
          let phase='tab_lookup';
          try {
            if(tabId===null){
              const {tabs}=await session.call('tabs.list',{browser_instance_id:localReadId});
              const matching=(Array.isArray(tabs)?tabs:[]).filter(t=>t.url===expectedUrl);
              if(matching.length!==1)throw capabilityError('BROWSER_LOADED_POSTS_TAB_NOT_UNIQUE');
              tabId=positiveInt(matching[0].id,'tab_id');
            }
            phase='tab_lease';
            return await session.withTabLease(localReadId,tabId,async owner=>{
              phase='page_read';
              const reply=await owner.call('page.evaluate',{
                browser_instance_id:localReadId,tabId,expectedUrl,
                code:compileLoadedPosts(expectedUrl,maxChars)});
              if(reply?.tab?.id!==tabId||reply?.tab?.url!==expectedUrl||reply.value?.matched!==true)
                throw capabilityError('BROWSER_ELEMENT_TARGET_UNCONFIRMED');
              let remaining=maxChars;
              const posts=[];
              for (const p of (Array.isArray(reply.value.posts)?reply.value.posts:[]).slice(0,40)) {
                if(typeof p?.text!=='string'||!p.text||!remaining) continue;
                let safeUrl=null;
                try {
                  const post=new URL(p.url), expected=new URL(expectedUrl);
                  if(post.origin===expected.origin && post.protocol==='https:' && !post.username && !post.password &&
                    (/\/posts\/[^/]+\/?$/.test(post.pathname)||/^\/(permalink|story)\.php$/.test(post.pathname)))
                    safeUrl=post.href.slice(0,500);
                } catch {}
                const text=p.text.slice(0,remaining);
                remaining-=text.length;
                posts.push({text,url:safeUrl,date:typeof p.date==='string'?p.date.slice(0,100):null,
                  truncated:p.truncated===true||text.length<p.text.length});
              }
              return {tab_id:tabId,posts,truncated:reply.value.truncated===true||remaining===0};
            });
          } catch(error) {
            if(typeof error?.code==='string') throw error;
            if(phase==='tab_lookup') throw capabilityError('BROWSER_LOADED_POSTS_TAB_LOOKUP_FAILED');
            if(phase==='tab_lease') throw capabilityError('BROWSER_LOADED_POSTS_TAB_LEASE_FAILED');
            throw capabilityError('BROWSER_LOADED_POSTS_PAGE_READ_FAILED');
          } finally {session.close()}
        }
        const selected=await selectedBrowser(input,{
          registeredRead:['tabs','structure','frames','context'].includes(action),
        });
        if(action==='image'){
          // The ordinary inspector has no binary sink. Only the dedicated
          // canonical one-shot invocation can enable this read.
          if(typeof options.onImage!=='function'||selected.managed||!validateVisualRead(input))
            throw capabilityError('BROWSER_VISUAL_READ_UNAVAILABLE');
          let captured;
          const receipt=await frameTransport.withFrame({tabId:input.tab_id,expectedUrl:input.expected_url,
            operation:({send,frameTree})=>readLoadedImage({send,frameTree,input,onImage:image=>{captured=image}})});
          if(!captured)throw capabilityError('BROWSER_VISUAL_READ_UNCONFIRMED');
          options.onImage(captured);
          return receipt;
        }
        if (action === "tabs") {
          const result = await rpc(gateway, "tabs.list", { browser_instance_id: selected.id }, timeoutMs);
          return {
            tabs: Array.isArray(result.tabs)
              ? result.tabs.map((tab) => summarizeTab(tab, input.include_url === true))
              : [],
          };
        }
        if (action === "frames") {
          // Core-owned recipe over the original, stable page.evaluate primitive.
          // This identifies DOM iframe elements by index and origin; cross-origin
          // CDP frame IDs are unavailable from this page execution context.
          const tabId=positiveInt(input.tab_id,'tab_id');
          const result=await rpc(gateway,'page.evaluate',{
            browser_instance_id:selected.id,tabId,
            code:`(() => ({ origin:location.origin,frames:Array.from(document.querySelectorAll('iframe')).slice(0,20).map((f,i)=>({iframe_index:i,origin:(()=>{try{return new URL(f.getAttribute('src')||'',location.href).origin}catch{return null}})(),same_origin:(()=>{try{return !!f.contentDocument}catch{return false}})()})) }))()`
          },timeoutMs);
          const raw=result.value||{};
          return {tab_id:tabId,origin:originOf(raw.origin),frames:Array.isArray(raw.frames)?raw.frames.slice(0,20).map(f=>({
            iframe_index:boundedInteger(f.iframe_index,0,0,19),origin:originOf(f.origin),same_origin:f.same_origin===true
          })):[], frame_identity:'dom_index_not_cdp_frame_id'};
        }
        if(action==='frame_tree'||action==='frame_structure'){
          const tabId=positiveInt(input.tab_id,'tab_id');
          const expectedUrl=String(input.expected_url||'');
          if(!expectedUrl.startsWith('https://'))throw capabilityError('BROWSER_FRAME_TARGET_INVALID');
          if(selected.managed){
            if(action==='frame_tree'){
              const reply=await managedFrameCall(selected,tabId,expectedUrl,'page.frameTree');
              return {tab_id:tabId,frame_tree:reply.frame_tree,oopif_frames:[]};
            }
            const frameId=String(input.frame_id||''),expectedOrigin=input.expected_frame_origin;
            if(!/^[A-Za-z0-9_-]{1,160}$/.test(frameId)||!exactHttpsOrigin(expectedOrigin))
              throw capabilityError('BROWSER_FRAME_TARGET_INVALID');
            const identity=input.include_element_identity===true;
            const reply=await managedFrameCall(selected,tabId,expectedUrl,'page.evaluate',{
              frameId,expectedFrameOrigin:expectedOrigin,
              code:identity?compileUidStructure(expectedOrigin,{originOnly:true}):SAFE_DOM_STRUCTURE_CODE});
            const raw=reply.value||{};
            if(identity&&(!Array.isArray(raw.fields)||!Array.isArray(raw.element_uids)||
              raw.fields.length!==raw.element_uids.length||raw.ok===false))
              throw capabilityError('BROWSER_ELEMENT_TARGET_UNCONFIRMED');
            return {tab_id:tabId,frame_id:frameId,origin:expectedOrigin,
              forms:boundedInteger(raw.forms,0,0,100),total_fields:boundedInteger(raw.total_fields,0,0,100000),
              fields:Array.isArray(raw.fields)?raw.fields.slice(0,80).map((f,i)=>({
                tag:String(f.tag||'').slice(0,16),type:String(f.type||'').slice(0,30),
                required:f.required===true,disabled:f.disabled===true,readonly:f.readonly===true,
                contenteditable:f.contenteditable===true,
                autocomplete:String(f.autocomplete||'').slice(0,64),
                ...(identity?{element_target:projectElementTarget(raw,i,selected.id,tabId,frameId),...(typeof f.focused==='boolean'?{focused:f.focused}:{}),...projectSiteEditorRole(expectedOrigin,f.semantic_role),...projectEditorContext(expectedOrigin,f.edit_context,raw.document_epoch)}:{})
              })):[],truncated:raw.truncated===true};
          }
          if(input.include_element_identity===true)throw capabilityError('BROWSER_ELEMENT_TARGET_INVALID');
          if(action==='frame_tree'){
            return frameTransport.withFrame({tabId,expectedUrl,operation:async({frameTree,discoverFrames})=>{
              const result=projectFrameTree(frameTree);
              const related=await discoverFrames();
              return {tab_id:tabId,frame_tree:result,
                oopif_frames:related.slice(0,24).map(f=>({frame_id:f.frameId,
                  origin:f.origin,parent_frame_id:frameTree.frame.id,is_process_isolated:true}))};
            }});
          }
          const frameId=String(input.frame_id||''),expectedOrigin=String(input.expected_frame_origin||'');
          if(!frameId||!expectedOrigin.startsWith('https://'))throw capabilityError('BROWSER_FRAME_TARGET_INVALID');
          const detail=await frameTransport.withFrame({tabId,expectedUrl,frameId,expectedOrigin,
            operation:async({send})=>executeFrameEvaluate({send,frameId,expectedOrigin,
              script:SAFE_DOM_STRUCTURE_CODE})});
          const raw=detail.value||{};
          return {tab_id:tabId,frame_id:frameId,origin:expectedOrigin,
            forms:boundedInteger(raw.forms,0,0,100),total_fields:boundedInteger(raw.total_fields,0,0,100000),
            fields:Array.isArray(raw.fields)?raw.fields.slice(0,80).map(f=>({
              tag:String(f.tag||'').slice(0,16),type:String(f.type||'').slice(0,30),
              required:f.required===true,disabled:f.disabled===true,readonly:f.readonly===true,
                contenteditable:f.contenteditable===true,
              autocomplete:String(f.autocomplete||'').slice(0,64)
            })):[],truncated:raw.truncated===true};
        }
        if (action === "structure") {
          const targetTabId = positiveInt(input.tab_id, "tab_id");
          const identity=input.include_element_identity===true;
          if(identity&&(typeof input.expected_url!=='string'||!input.expected_url.startsWith('https://')))
            throw capabilityError('BROWSER_ELEMENT_TARGET_INVALID');
          const result = await rpc(gateway, "page.evaluate", {
            browser_instance_id: selected.id, tabId: targetTabId,
            ...(identity?{expectedUrl:input.expected_url}:{}),
            code: identity?compileUidStructure(input.expected_url):SAFE_DOM_STRUCTURE_CODE,
          }, timeoutMs);
          if(identity&&(result.tab?.id!==targetTabId||result.tab?.url!==input.expected_url||
            !Array.isArray(result.value?.element_uids)||!Array.isArray(result.value?.fields)||
            result.value.element_uids.length!==result.value.fields.length||result.value?.ok===false))
            throw capabilityError('BROWSER_ELEMENT_TARGET_UNCONFIRMED');
          const raw = result.value || {};
          // Explicit allowlist: never return arbitrary extension/page fields.
          return {
            tab: result.tab ? summarizeTab(result.tab, false) : null,
            title: String(raw.title || "").slice(0, 180),
            origin: originOf(raw.origin),
            forms: boundedInteger(raw.forms, 0, 0, 100),
            fields: Array.isArray(raw.fields) ? raw.fields.slice(0, 80).map((f,i) => ({
              tag: String(f.tag || "").slice(0, 16),
              type: String(f.type || "").slice(0, 30),
              role: String(f.role || "").slice(0, 40),
              contenteditable: f.contenteditable === true,
              required: f.required === true,
              disabled: f.disabled === true,
              readonly: f.readonly === true,
              autocomplete: String(f.autocomplete || "").slice(0, 64),
              ...(identity?{element_target:projectElementTarget(raw,i,selected.id,targetTabId),...(typeof f.focused==='boolean'?{focused:f.focused}:{}),...projectSiteEditorRole(input.expected_url,f.semantic_role),...projectEditorContext(input.expected_url,f.edit_context,raw.document_epoch)}:{}),
            })) : [],
            ...(identity?projectControlTargets(raw,input.expected_url,selected.id,targetTabId):{}),
            total_fields: boundedInteger(raw.total_fields, 0, 0, 100000),
            frames: boundedInteger(raw.frames, 0, 0, 100),
            iframe_metadata: Array.isArray(raw.iframe_metadata) ? raw.iframe_metadata.slice(0,20).map(frame => ({
              origin: originOf(frame.origin),
              same_origin: frame.same_origin === true,
              forms: boundedInteger(frame.forms, 0, 0, 100),
              controls: boundedInteger(frame.controls, 0, 0, 100000),
            })) : [],
            truncated: raw.truncated === true,
          };
        }
        if (action === "context") {
          const targetTabId = positiveInt(input.tab_id, "tab_id");
          const maxChars = boundedInteger(input.max_chars, 4000, 1, 12000);
          const links=input.include_links===true;
          if(input.include_links!==undefined&&(typeof input.include_links!=='boolean'||(links&&input.include_url!==true)))
            throw capabilityError('BROWSER_ACTION_NOT_ALLOWED');
          const result = await rpc(gateway, "page.evaluate", {
            browser_instance_id: selected.id,
            tabId: targetTabId,
            code: compileDocumentContext(maxChars,links),
          }, timeoutMs);
          const page = result.value || {};
          return {
            tab: result.tab ? summarizeTab(result.tab, input.include_url === true) : null,
            title: page.title || "",
            url: input.include_url === true ? page.url || "" : originOf(page.url),
            text: String(page.text || "").slice(0, maxChars),
            ...(links?projectDocumentLinks(page):{}),
          };
        }
        throw capabilityError("BROWSER_ACTION_NOT_ALLOWED");
      },
    },
    {
      name: "browser.hosted.interact",
      kind: "tool",
      risk: "internal_recoverable",
      resultVisibility: "reasoner",
      costUnits: 1,
      description: "Perform an explicitly requested recoverable action in the hosted browser: activate, open, close a tab, or insert supplied text into the focused field.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["activate", "open", "close", "insert_text"] },
          browser_instance_id: {type:"string",minLength:1,maxLength:200},
          tab_id: { type: "integer", minimum: 1 },
          expected_url: { type: "string", maxLength: 4096 },
          url: { type: "string", maxLength: 4096 },
          active: { type: "boolean" },
          owned: {type:"boolean",description:"Track the provenance of a newly opened inactive documentary tab."},
          text: { type: "string", maxLength: 12000 },
        },
        required: ["action"],
        additionalProperties: false,
      },
      async execute(input = {}) {
        const action = String(input.action || "");
        const selected=await selectedBrowser(input);
        if(input.owned!==undefined&&(typeof input.owned!=='boolean'||(input.owned&&
          (action!=='open'||input.active!==false||selected.managed||selected.id!==browserId))))
          throw capabilityError('BROWSER_ACTION_NOT_ALLOWED');
        // Keep the historical tab-ID-only operation for legacy callers. New
        // close requests provide an exact URL and share the leased recipe.
        if(action==="close" && input.expected_url!==undefined){
          if(selected.managed&&!selected.methods.includes("tabs.close"))
            throw capabilityError("BROWSER_ACTION_NOT_ALLOWED");
          const tabId=positiveInt(input.tab_id,"tab_id");
          const session=await createGatewaySession(gateway,{timeoutMs});
          try{
            return await closeIdentifiedTab(session,{browserInstanceId:selected.id,
              tabId,expectedUrl:input.expected_url});
          }finally{session.close()}
        }
        if(selected.managed){
          const methods={open:'tabs.create',activate:'tabs.activate',close:'tabs.close',insert_text:'page.insertText'};
          const method=methods[action];
          if(!method||!selected.methods.includes(method))throw capabilityError('BROWSER_ACTION_NOT_ALLOWED');
          const session=await createGatewaySession(gateway,{timeoutMs});
          try{
            if(action==='open'){
              const url=new URL(input.url);
              if(!['http:','https:'].includes(url.protocol)||url.username||url.password||input.url.length>4096)
                throw capabilityError('BROWSER_URL_INVALID');
              return await session.call(method,{browser_instance_id:selected.id,url:input.url,active:input.active!==false});
            }
            const tabId=positiveInt(input.tab_id,'tab_id');
            const expectedUrl=input.expected_url;
            if(typeof expectedUrl!=='string'||!/^https?:\/\//.test(expectedUrl)||expectedUrl.length>4096)
              throw capabilityError('BROWSER_TAB_TARGET_INVALID');
            return await session.withTabLease(selected.id,tabId,peer=>peer.call(method,{
              browser_instance_id:selected.id,tabId,expectedUrl,
              ...(action==='insert_text'?{text:input.text}:{})}));
          }finally{session.close()}
        }
        if (action === "activate") return rpc(gateway, "tabs.activate", { browser_instance_id: browserId, tabId: positiveInt(input.tab_id, "tab_id") }, timeoutMs);
        if (action === "open") {
          const url = String(input.url || "");
          if (!/^https?:\/\//i.test(url)) throw capabilityError("BROWSER_URL_INVALID");
          if(input.owned===true){
            const u=new URL(url);
            if(u.protocol!=='https:'||u.username||u.password||url.length>4096)throw capabilityError('BROWSER_URL_INVALID');
            return rpc(gateway,"tabs.createOwned",{browser_instance_id:browserId,kind:'documentary',url:u.href,active:false},timeoutMs);
          }
          return rpc(gateway, "tabs.create", { browser_instance_id: browserId, url, active: input.active !== false }, timeoutMs);
        }
        if (action === "close") return rpc(gateway, "tabs.close", { browser_instance_id: browserId, tabId: positiveInt(input.tab_id, "tab_id") }, timeoutMs);
        if (action === "insert_text") {
          const text = String(input.text || "");
          if (!text || text.length > 12000) throw capabilityError("BROWSER_TEXT_INVALID");
          return rpc(gateway, "page.insertText", {
            browser_instance_id: browserId,
            tabId: positiveInt(input.tab_id, "tab_id"),
            ...(input.expected_url ? { expectedUrl: input.expected_url } : {}),
            text,
          }, timeoutMs);
        }
        throw capabilityError("BROWSER_ACTION_NOT_ALLOWED");
      },
    },
    createBrowserFileUploadCapability({transport:frameTransport,allowedRoots:options.uploadRoots}),
    {
      name: "browser.form.fill",
      kind: "tool", risk: "internal_recoverable", resultVisibility: "reasoner", costUnits: 1,
      description: "Fill a non-secret ordinary field. Supply exactly one field_index or element_target from identity-aware structure inspection (top document or managed BiDi frame). For same-origin iframes, Core sends a compiled JavaScript recipe through the stable page.evaluate primitive. Cross-origin frames require a separately authorized frame-scoped transport; no extension-specific RPC.",
      inputSchema: {type:"object",properties:{
        browser_instance_id:{type:"string",minLength:1,maxLength:200},
        tab_id:{type:"integer",minimum:1},field_index:{type:"integer",minimum:0,maximum:79},
        element_target:ELEMENT_TARGET_SCHEMA,
        expected_url:{type:"string",minLength:1,maxLength:4096},
        text:{type:"string",minLength:1,maxLength:DOCUMENT_TEXT_UNITS,description:"Common document transport envelope; destination fields may have their own constraints."},
        field_kind:{type:"string",enum:["contenteditable"]},
        semantic_role:{type:"string",maxLength:100},
        frame_id:{type:"string",minLength:1,maxLength:160},
        iframe_index:{type:"integer",minimum:0,maximum:19},
        expected_frame_origin:{type:"string",minLength:1,maxLength:256},
      },required:["tab_id","expected_url","text"],additionalProperties:false},
      async execute(input={}) {
        const tab=positiveInt(input.tab_id,"tab_id");
        const expected=String(input.expected_url||"");
        const value=String(input.text||"");
        const fieldKind=input.field_kind||"plain";
        if(!["plain","contenteditable"].includes(fieldKind))throw capabilityError("BROWSER_FORM_FIELD_KIND_INVALID");
        if(!expected.startsWith('https://')||!validFormText(input.text))throw capabilityError('BROWSER_FORM_INPUT_INVALID');
        const uidMode=input.element_target!==undefined;
        if(input.semantic_role!==undefined&&(!projectSiteEditorRole(expected,input.semantic_role).semantic_role))
          throw capabilityError('BROWSER_ELEMENT_ROLE_INVALID');
        const chosen=input.browser_instance_id??browserId;
        if(uidMode?(input.field_index!==undefined||!validElementTarget(input.element_target,{tabId:tab,browserId:chosen,allowFrame:input.browser_instance_id!==undefined&&chosen!==browserId})):
          (!Number.isInteger(input.field_index)||input.field_index<0||input.field_index>79))
          throw capabilityError('BROWSER_ELEMENT_TARGET_INVALID');
        if(uidMode){
          const target=input.element_target;
          const frame=target.frame_id!=='top';
          if(input.frame_id!==undefined||input.iframe_index!==undefined||
            (frame?!exactHttpsOrigin(input.expected_frame_origin):input.expected_frame_origin!==undefined))
            throw capabilityError('BROWSER_ELEMENT_TARGET_INVALID');
          const selected=await selectedBrowser(input,{registeredTopForm:!frame});
          let receipt;
          if(frame){
            if(!selected.managed)throw capabilityError('BROWSER_ELEMENT_TARGET_INVALID');
            const reply=await managedFrameCall(selected,tab,expected,'page.evaluate',{
              frameId:target.frame_id,expectedFrameOrigin:input.expected_frame_origin,
              code:compileNonSecretFormFill({elementTarget:target,text:value,
                expectedUrl:input.expected_frame_origin,originOnly:true,fieldKind,semanticRole:input.semantic_role})});
            receipt=reply.value;
          }else if(selected.id===browserId&&selected.registeredExtension){
            // The Chromium extension owns native CDP primitives for its
            // identity-bound tab. Prefer that transport for all top-document
            // fields, including rich editors, so the extension and the Core
            // share the same UID/epoch contract.
            const session=await createGatewaySession(gateway,{timeoutMs});
            try{
              receipt=await session.withTabLease(selected.id,tab,peer=>peer.call('page.form.fill',{
                browser_instance_id:selected.id,tabId:tab,expectedUrl:expected,
                text:value,elementTarget:target,
              }));
            }finally{session.close()}
          }else if(selected.id===browserId&&!selected.managed&&fieldKind==='contenteditable'&&usesNativeRichEdit(expected,input.semantic_role)){
            receipt=await frameTransport.withFrame({tabId:tab,expectedUrl:expected,
              operation:({send})=>replaceCdpRichText({send,elementTarget:target,
                expectedUrl:expected,semanticRole:input.semantic_role,text:value})});
          }else{
            const session=await createGatewaySession(gateway,{timeoutMs});
            try{
              receipt=await callUidFormFill({session,target,expectedUrl:expected,
                code:compileNonSecretFormFill({elementTarget:target,text:value,expectedUrl:expected,fieldKind,semanticRole:input.semantic_role})});
            }finally{session.close()}
          }
          if(receipt?.ok===false&&['element_uid_stale','document_epoch_changed','element_role_changed'].includes(receipt.reason))
            throw capabilityError('BROWSER_ELEMENT_TARGET_STALE');
          if(receipt?.ok===false&&receipt.reason==='lexical_readback_unconfirmed')
            throw capabilityError('BROWSER_FORM_LEXICAL_READBACK_UNCONFIRMED');
          if(receipt?.ok!==true||receipt.submitted!==false||receipt.insertedLength!==value.length||
            receipt.document_epoch!==target.document_epoch||receipt.uid!==target.uid)
            throw capabilityError('BROWSER_FORM_INSERTION_UNCONFIRMED');
          return {ok:true,inserted_length:value.length,tab_id:tab,element_target:target,submitted:false};
        }
        const cdpFrame=input.frame_id!==undefined;
        const hasFrame=cdpFrame||input.iframe_index!==undefined||input.expected_frame_origin!==undefined;
        if(cdpFrame&&input.iframe_index!==undefined)throw capabilityError('BROWSER_FORM_FRAME_INVALID');
        if(hasFrame){
          let origin;
          try {origin=new URL(input.expected_frame_origin);}catch{throw capabilityError('BROWSER_FORM_FRAME_INVALID');}
          if((cdpFrame?!/^[A-Za-z0-9_-]{1,160}$/.test(input.frame_id):
              !Number.isInteger(input.iframe_index)||input.iframe_index<0||input.iframe_index>19)||origin.protocol!=='https:'||
            origin.origin!==input.expected_frame_origin)throw capabilityError('BROWSER_FORM_FRAME_INVALID');
        }
        if(cdpFrame){
          const result=await frameTransport.withFrame({tabId:tab,expectedUrl:expected,
            frameId:input.frame_id,expectedOrigin:input.expected_frame_origin,
            operation:async({send,frameTree})=>{
              const pending=[frameTree];let located=null;
              while(pending.length){const item=pending.shift();if(item.frame?.id===input.frame_id)located=item.frame;
                if(Array.isArray(item.childFrames))pending.push(...item.childFrames);}
              if(!located?.url?.startsWith('https://'))throw capabilityError('BROWSER_FORM_FRAME_INVALID');
              const script=compileNonSecretFormFill({fieldIndex:input.field_index,text:value,expectedUrl:located.url});
              return executeFrameEvaluate({send,frameId:input.frame_id,expectedOrigin:input.expected_frame_origin,script});
            }});
          const receipt=result.value||{};
          if(receipt.ok!==true||receipt.submitted!==false||receipt.insertedLength!==value.length)
            throw capabilityError('BROWSER_FORM_INSERTION_UNCONFIRMED');
          return {ok:true,inserted_length:value.length,tab_id:tab,field_index:input.field_index,submitted:false};
        }
        // FBF: new recipes live in the Core, not the extension worker.
        // Explicit alternate path uses existing generic page.evaluate bridge.
        // Keep the proven native-CDP path as default until browser parity tests.
        const scriptBackend=hasFrame||fieldKind==='contenteditable'||options.formFillBackend==='client-script';
        const callParams=scriptBackend
          ? {browser_instance_id:chosen,tabId:tab,expectedUrl:expected,
              code:compileNonSecretFormFill({fieldIndex:input.field_index,text:value,expectedUrl:expected,fieldKind,semanticRole:input.semantic_role,
                ...(hasFrame?{iframeIndex:input.iframe_index,expectedFrameOrigin:input.expected_frame_origin}:{})})}
          : {browser_instance_id:chosen,tabId:tab,expectedUrl:expected,fieldIndex:input.field_index,text:value};
        let response;
        if(input.browser_instance_id!==undefined){
          const session=await createGatewaySession(gateway,{timeoutMs});
          try{response=await session.withTabLease(chosen,tab,peer=>peer.call(scriptBackend?"page.evaluate":"page.form.fill",callParams));}
          finally{session.close()}
        }else response=await rpc(gateway,scriptBackend?"page.evaluate":"page.form.fill",callParams,timeoutMs);
        const inserted=scriptBackend ? {...response.value,tabId:tab,fieldIndex:input.field_index} : response;
        if(inserted.ok!==true||inserted.submitted!==false||inserted.insertedLength!==value.length||
          inserted.tabId!==tab||inserted.fieldIndex!==input.field_index||
          (hasFrame && inserted.iframeIndex!==input.iframe_index))
          throw capabilityError('BROWSER_FORM_INSERTION_UNCONFIRMED');
        return {ok:true,inserted_length:value.length,tab_id:tab,field_index:input.field_index,
          submitted:false};
      },
    },
    {
      name: "browser.hosted.evaluate",
      kind: "tool",
      risk: "external_write",
      resultVisibility: "reasoner",
      costUnits: 2,
      description: "Evaluate explicitly supplied JavaScript in an identified hosted tab. Requires this exact capability to be confirmed by the caller; page code can cause external effects.",
      inputSchema: {
        type: "object",
        properties: { code: { type: "string", minLength: 1, maxLength: 16000 }, tab_id: { type: "integer", minimum: 1 }, expected_url: { type: "string", maxLength: 4096 } },
        required: ["code", "tab_id"],
        additionalProperties: false,
      },
      async execute(input = {}) {
        const code = String(input.code || "");
        if (!code || code.length > 16000) throw capabilityError("BROWSER_SCRIPT_INVALID");
        return rpc(gateway, "page.evaluate", {
          browser_instance_id: browserId,
          tabId: positiveInt(input.tab_id, "tab_id"),
          ...(input.expected_url ? { expectedUrl: input.expected_url } : {}),
          code,
        }, timeoutMs);
      },
    },
  ];
}

async function rpc(endpoint, method, params, timeoutMs) {
  if (typeof WebSocket !== "function") throw capabilityError("BROWSER_WEBSOCKET_UNAVAILABLE");
  const socket = new WebSocket(endpoint);
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => finish(capabilityError("BROWSER_EXTENSION_TIMEOUT")), timeoutMs);
    function finish(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.close(); } catch { /* already closed */ }
      if (error) reject(error);
      else resolve(value);
    }
    socket.addEventListener("open", () => socket.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })));
    socket.addEventListener("message", (event) => {
      let message;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.id !== 1) return;
      if (message.error) finish(capabilityError("BROWSER_EXTENSION_REQUEST_FAILED"));
      else finish(null, message.result || {});
    });
    socket.addEventListener("error", () => finish(capabilityError("BROWSER_GATEWAY_UNAVAILABLE")));
    socket.addEventListener("close", () => {
      if (!settled) finish(capabilityError("BROWSER_EXTENSION_DISCONNECTED"));
    });
  });
}

function exactHttpsOrigin(value){
  try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password}
  catch{return false}
}
function originOf(value) {
  try { return new URL(value).origin; } catch { return ""; }
}
function summarizeTab(tab, includeUrl = false) {
  return {
    id: tab.id,
    title: tab.title || "",
    url: includeUrl ? (tab.url || "") : originOf(tab.url),
    windowId: tab.windowId,
    active: Boolean(tab.active),
  };
}
function positiveInt(value, name) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw capabilityError("BROWSER_" + name.toUpperCase() + "_INVALID");
  return number;
}
function boundedInteger(value, fallback, minimum, maximum) {
  const number = Number(value);
  return Number.isInteger(number) ? Math.max(minimum, Math.min(maximum, number)) : fallback;
}
function capabilityError(code) {
  const error = new Error("Hosted browser capability failed");
  error.name = "CapabilityError";
  error.code = code;
  return error;
}
