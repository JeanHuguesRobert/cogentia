/** Read-only consumer of the native Wiki observation contract.
 * Page assertions remain observations, not authority to navigate or disclose.
 */
(() => {
  const navigation = window.__cogentiaNavigationAssistant;
  if (!navigation) throw Error("Navigation stdlib required");
  const unavailable = reason => ({status:"unavailable",reason});
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const digest = s => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
  function guide(after=0) {
    if (!integer(after)) return unavailable("invalid_cursor");
    const wiki = window.__cogentiaWiki;
    if (wiki?.version !== 1 || typeof wiki.snapshot !== "function" || typeof wiki.events !== "function")
      return unavailable("no_cooperative_surface");
    const snapshot = wiki.snapshot(), journal = wiki.events(after);
    const identity = snapshot?.identity;
    const dataset = document.body?.dataset;
    if (!identity || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(identity.resource) ||
        !digest(identity.sourceSha256) || !digest(identity.implementationSha256) ||
        identity.resource !== dataset?.wikiResource ||
        identity.sourceSha256 !== dataset?.wikiSourceSha256 ||
        identity.implementationSha256 !== dataset?.wikiImplementationSha256 ||
        !integer(snapshot.sequence) || !Array.isArray(snapshot.tables) ||
        !Array.isArray(journal?.events) || journal.events.length > 64 ||
        journal.last !== snapshot.sequence || after > journal.last)
      return unavailable("invalid_observation");
    // Query a bounded current journal even when the caller's cursor is caught up.
    const current = wiki.events(Math.max(0, snapshot.sequence-64));
    if (current?.last !== snapshot.sequence || !Array.isArray(current.events) ||
        current.events.length > 64) return unavailable("inconsistent_observation");
    const nodes = [...document.querySelectorAll("main table")];
    if (nodes.length !== snapshot.tables.length || !nodes.length || nodes.length > 32)
      return unavailable("table_identity_mismatch");
    const tables = [];
    for (const [i,t] of snapshot.tables.entries()) {
      if (!t || t.id !== identity.resource+":table:"+(i+1) ||
          ![t.total,t.matched,t.displayed].every(integer) ||
          t.displayed > t.matched || t.matched > t.total)
        return unavailable("invalid_table");
      const last = current.events.filter(e=>e?.table===t.id).at(-1);
      const base = {id:t.id,total:t.total,matched:t.matched,displayed:t.displayed};
      if (!last || !["table.ready","table.draw"].includes(last.event) ||
          last.state?.matched !== t.matched || last.state?.displayed !== t.displayed ||
          JSON.stringify(last.state?.order)!==JSON.stringify(t.order)) {
        tables.push({...base,status:"pending",message:"Attendre la fin du rendu."});
        continue;
      }
      const rows = [...(nodes[i].tBodies[0]?.rows || [])];
      // DataTables renders one placeholder row for zero matches.
      const dataRows = rows.filter(r=>!r.querySelector("td.dt-empty"));
      if (dataRows.length !== t.displayed) {
        tables.push({...base,status:"inconsistent",message:"Le tableau affiché ne correspond pas à son état déclaré."});
        continue;
      }
      if (!t.matched) tables.push({...base,status:"empty",message:"Aucun résultat. Essayez un autre nom ou une variante."});
      else if (t.matched > 1) tables.push({...base,status:"multiple",message:t.matched+" résultats. Précisez votre recherche."});
      else {
        const links = [...(dataRows[0]?.querySelectorAll("a[href]") || [])];
        const link = links.length===1 ? links[0] : null;
        const href = link?.getAttribute("href");
        // Resource paths are suggestions, never automatic navigation.
        const candidate = href && /^\/ressources\/[a-z0-9][a-z0-9-]*\.html$/.test(href)
          ? {href,label:link.textContent.trim().slice(0,240)} : null;
        tables.push({...base,status:"unique",message:candidate?"Un résultat. Vous pouvez consulter sa fiche.":"Un résultat.",candidate});
      }
    }
    return {status:"observed",identity:{resource:identity.resource,sourceSha256:identity.sourceSha256,
      implementationSha256:identity.implementationSha256},sequence:snapshot.sequence,
      truncated:journal.truncated===true,
      events:journal.events.filter(e=>integer(e?.sequence)&&e.sequence>after&&e.sequence<=snapshot.sequence&&
        ["table.ready","table.search","table.order","table.draw"].includes(e.event)&&tables.some(t=>t.id===e.table))
        .map(e=>({sequence:e.sequence,event:e.event,table:e.table})),tables};
  }
  Object.defineProperty(navigation.adapters,"cooperativeWiki",{
    value:Object.freeze({version:"0.1.0",guide}),configurable:true
  });
})();
