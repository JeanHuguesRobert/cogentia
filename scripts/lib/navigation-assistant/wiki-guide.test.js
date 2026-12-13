import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {wikiGuideExpression} from "./wiki-guide.js";
import {listTabs,evaluateInTab} from "../../ops/navigation-assistant.js";

test("Wiki guide uses local reviewed libraries and rejects invalid cursors",async()=>{
  for(const cursor of [-1,1.2,"0",Infinity])await assert.rejects(wikiGuideExpression(cursor),/Invalid Wiki observation cursor/);
  const code=await wikiGuideExpression(3);
  assert.match(code,/adapters\.cooperativeWiki\.guide\(3\)$/);
});

const fixture=process.env.COGENTIA_WIKI_TEST_PAGE;
test("Reality Test: real Chromium + Gaffory projection + Navigation Assistant verb",{
  skip:!fixture,timeout:45000
},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"wiki-guide-browser-"));
  const url=pathToFileURL(path.resolve(fixture)).href;
  const browser=spawn(process.env.CHROMIUM || "chromium",[
    "--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage",
    "--remote-debugging-port=0","--remote-debugging-address=127.0.0.1",
    "--user-data-dir="+root,url
  ],{stdio:"ignore"});
  try {
    let tab;
    const deadline=Date.now()+15000;
    while(Date.now()<deadline){
      try{
        const port=(await fs.readFile(path.join(root,"DevToolsActivePort"),"utf8")).split("\n")[0];
        tab=(await listTabs("http://127.0.0.1:"+port)).find(t=>t.url===url);
        if(tab&&await evaluateInTab(tab,'typeof window.__cogentiaWiki?.snapshot==="function"'))break;
      }catch{}
      tab=null;await delay(100);
    }
    assert.ok(tab,"instrumented page ready");
    const evalPage=expr=>evaluateInTab(tab,expr);
    const guide=async(after=0)=>evalPage(await wikiGuideExpression(after));
    const first=await guide();
    assert.equal(first.status,"observed");
    assert.equal(first.tables[0].status,"multiple");
    assert.equal(first.tables[0].matched,26);
    // Inspect the exact moment after search but before draw.
    await evalPage(`window.addEventListener("cogentia:wiki-observation",e=>{
      if(e.detail.event==="table.search")window.__testPending=window.__cogentiaNavigationAssistant.adapters.cooperativeWiki.guide();
    });void 0`);
    const search=async(value)=>{
      await evalPage(`(()=>{const input=document.querySelector(".dt-search input");
        input.value=${JSON.stringify(value)};input.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    };
    await search("Hyacinthe");
    assert.equal(await evalPage('window.__testPending.tables[0].status'),"pending");
    const unique=await guide(first.sequence);
    assert.equal(unique.tables[0].status,"unique");
    assert.equal(unique.tables[0].candidate.href,"/ressources/gaffory-personne-mariani-hyacinthe-1778.html");
    assert.deepEqual(unique.events.map(e=>e.event),["table.search","table.draw"]);
    assert.equal(await evalPage('document.querySelector("main table tbody tr a").getAttribute("href")'),unique.tables[0].candidate.href);
    await search("ZZZ-no-such-person");
    const empty=await guide(unique.sequence);
    assert.equal(empty.tables[0].status,"empty");
    assert.equal(empty.tables[0].matched,0);
    await search("");
    const restored=await guide(empty.sequence);
    assert.equal(restored.tables[0].status,"multiple");
    assert.equal(restored.tables[0].matched,26);
    await evalPage('document.querySelector("main table tbody tr").remove()');
    assert.equal((await guide()).tables[0].status,"inconsistent");
    await evalPage('document.body.dataset.wikiResource="wrong"');
    assert.equal((await guide()).status,"unavailable");
    assert.equal(await evalPage("location.href"),url,"guidance does not navigate");
  }finally{
    const exited=new Promise(resolve=>browser.once("exit",resolve));
    if(browser.exitCode===null&&browser.signalCode===null){browser.kill("SIGTERM");await Promise.race([exited,delay(2000)]);}
    await fs.rm(root,{recursive:true,force:true});
  }
});
