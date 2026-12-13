// Browser-side Reality Test harness for the Gaffory directory.
// Inject into a temporary copy of the generated page, never the public artifact.
window.addEventListener("load",async()=>{
  const start=performance.now();let result;
  try{
    const w=window.__cogentiaWiki, first=w.snapshot();
    if(first.tables[0].total!==26)throw Error("ready");
    const input=document.querySelector(".dt-search input");
    input.value="Hyacinthe";input.dispatchEvent(new Event("input",{bubbles:true}));
    const after=w.snapshot(), rows=[...document.querySelectorAll("main table tbody tr")];
    if(after.tables[0].matched!==1||rows.length!==1||!rows[0].textContent.includes("Hyacinthe"))throw Error("search");
    const href=rows[0].querySelector("a").getAttribute("href");
    if(!href.endsWith("gaffory-personne-mariani-hyacinthe-1778.html"))throw Error("link");
    const trace=w.events(0);
    if(!trace.events.some(e=>e.event==="table.draw"&&e.state.matched===1))throw Error("draw");
    if(JSON.stringify(trace).includes("Hyacinthe"))throw Error("query leaked");
    input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));
    const drawn=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("draw timeout")),2000);
      const listener=e=>{if(e.detail.event==="table.draw"&&e.detail.state.order[0]?.[0]===2){
        clearTimeout(timer);window.removeEventListener("cogentia:wiki-observation",listener);resolve();
      }};
      window.addEventListener("cogentia:wiki-observation",listener);
    });
    document.querySelector("main table thead th:nth-child(3)").click();
    await drawn;
    const sorted=w.snapshot();
    if(sorted.tables[0].order[0][0]!==2)throw Error("sort event");
    if(!document.querySelector("main table tbody tr").textContent.includes("1704"))throw Error("visible sort: "+JSON.stringify(sorted)+" row "+document.querySelector("main table tbody tr").textContent);
    result={status:"PASS",first,after,trace,href,sorted,elapsedMs:performance.now()-start};
  }catch(e){result={status:"FAIL",message:e.message};}
  const out=document.createElement("pre");out.id="reality-test";out.textContent=JSON.stringify(result);document.body.append(out);
});
