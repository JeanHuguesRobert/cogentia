import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceBoundDomainSeeds } from "./corpus-orient-domain-signals.js";
import { orientCorpus, projectOrientationForAgent } from "./corpus-orient.js";

const root = new URL("../fixtures/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, root), "utf8"));
const refs = [
  ["cogentia","research/cognitive_packet_switching.md"],
  ["cogentia","research/calculette_of_the_mind.md"],
  ["cogentia","research/locality_principle.md"],
  ["cogentia","research/optimistic_mainline_governance.md"],
  ["cogentia","research/capability_authority_control_data_planes_2026-11-10.md"],
  ["cogentia","research/cognitive_packets.md"],
  ["cogentia","research/living_book_press_architecture.md"],
  ["inseme","packages/magistral/docs/object-memory-v0.md"],
];
const docs = refs.map(([repo, rel])=>({repo,rel,title:rel,document_role:"source"}));

test("source-bound cross-lingual routing recovers anchored references in both fixed sets", () => {
  for (const [questionsFile,goldFile] of [
    ["prior-art-navigation-questions.json","prior-art-navigation-gold.json"],
    ["prior-art-holdout-questions.json","prior-art-holdout-gold.json"],
  ]) {
    const q=read(questionsFile),gold=new Map(read(goldFile).cases.map(x=>[x.id,x]));
    for(const item of q.cases){
      const expected=gold.get(item.id);
      const route=sourceBoundDomainSeeds(item.question,docs,5);
      if(expected.status==="undetermined"){
        assert.equal(route.length,0,item.id+" produced a speculative source");
        continue;
      }
      const targets=new Set(expected.references.map(x=>x.repo+"/"+x.path));
      assert.ok(route.some(x=>targets.has(x.repo+"/"+x.rel)),item.id+" source not recovered");
    }
  }
});

test("invisible candidate sources are never suggested from the dictionary", () => {
  const question="Un message peut-il être transmis demain après une coupure de connexion ?";
  assert.equal(sourceBoundDomainSeeds(question,[],4).length,0);
  const visible=docs.filter(x=>x.repo!=="inseme");
  const q="Les mêmes octets sur deux disques doivent-ils garder une identité unique ?";
  assert.equal(sourceBoundDomainSeeds(q,visible).some(x=>x.repo==="inseme"),false);
});

test("domain candidates are explicitly advisory, while direct title routing remains intact", () => {
  const p=orientCorpus({
    query:"Une machine techniquement capable d'effectuer une opération a-t-elle nécessairement le droit de la faire ?",
    documents:docs,concepts:[],
  });
  assert.equal(p.read_first[0].path,"research/capability_authority_control_data_planes_2026-11-10.md");
  assert.equal(p.read_first[0].provenance,"semantic_candidate");
  assert.equal(p.sufficiency.status,"structurally_exhausted");
  const name=orientCorpus({query:"Cognitive Packet Switching",documents:docs,concepts:[]});
  assert.equal(name.read_first[0].path,"research/cognitive_packet_switching.md");
});

test("agent receipt retains source-bound route before a peripheral explicit alias", () => {
  const p=orientCorpus({
    query:"Une machine capable a-t-elle le droit de faire une opération ?",
    documents:[
      ...docs,
      {repo:"barons-Mariani",rel:"projects/capable/README.md",
        title:"Capable",document_role:"source"},
    ],
    concepts:[],
  });
  const projected=projectOrientationForAgent(p);
  assert.equal(projected.read_first[0].path,
    "research/capability_authority_control_data_planes_2026-11-10.md");
  assert.equal(projected.read_first[0].routing_signal,"source_bound_domain");
  assert.equal(projected.evidence_status,"unverified_navigation_hints");
});

test("operational frontmatter under research/ remains a readable source", () => {
  const p=orientCorpus({
    query:"Machine techniquement capable autorisée à exécuter une opération",
    documents:[{repo:"cogentia",
      rel:"research/capability_authority_control_data_planes_2026-11-10.md",
      title:"Capability and Authority",document_role:"operational"}],
  });
  assert.equal(p.read_first[0].path,
    "research/capability_authority_control_data_planes_2026-11-10.md");
  assert.equal(p.implementation_evidence.length,0);
});

test("unresolved prose in concept Used in list cannot become a source path", () => {
  const p=orientCorpus({query:"Kudos",concepts:[{
    repo:"cogentia",name:"Kudos",documents:["unverified commentary about prior work"],
  }],documents:[]});
  assert.equal(p.read_first.length,0);
  assert.equal(p.then_read.length,0);
  assert.equal(p.implementation_evidence.length,0);
});

const purposeDoc = {repo:"AdaExample",rel:"PURPOSE.md",title:"Convictions and purposes",document_function:"orientation",document_role:"adapted"};
const purposeRepo = {name:"AdaExample",kind:"entry_point",navigation:{canonical_reading_path:["PURPOSE.md","README.md"]}};
const otherDoc = {...purposeDoc,repo:"OtherAuthor"};
const otherRepo = {...purposeRepo,name:"OtherAuthor"};

test("explicit personal purposes route to the declared visible reading path in both languages", () => {
  for (const query of ["Quelles sont les convictions personnelles d'Ada Example ?", "Pourquoi son concepteur développe-t-il Cogentia ?", "What motivates the author? His convictions and purposes?", "Why does Ada Example work on these projects?"]) {
    const p = orientCorpus({query,documents:[...docs,purposeDoc],repositories:[purposeRepo]});
    assert.equal(p.read_first[0].path,"PURPOSE.md",query);
    assert.equal(p.read_first[0].provenance,"derived_structurally");
    assert.equal(projectOrientationForAgent(p).read_first[0].routing_signal,"purpose_reading_path");
    assert.equal(p.routing_trace.find(x=>x.step==="purpose_reading_path").influence,"attention_only");
    assert.equal(p.read_first.filter(x=>x.repo==="AdaExample"&&x.path==="PURPOSE.md").length,1);
  }
});

test("purpose routing does not hijack technical why, code lookup or invisible sources", () => {
  for(const query of ["Why does Cognitive Packet Switching avoid a fixed end-to-end circuit?", "Comment fonctionne Cogentia ?", "Pourquoi le code utilise SHA256 ?", "Quelle est la signature de putObject ?", "What is the purpose of this function?", "Why does principal effect admission reject this request?", "Why does the author's code throw this error?"]) {
    const p = orientCorpus({query,documents:[...docs,purposeDoc],repositories:[purposeRepo]});
    assert.ok(!p.routing_trace.some(x=>x.step==="purpose_reading_path"),query);
  }
  const p = orientCorpus({query:"What are the author's convictions?",documents:docs,repositories:[purposeRepo]});
  assert.ok(!p.read_first.some(x=>x.repo==="AdaExample"));
});

test("ambiguous principals do not select an arbitrary purpose document", () => {
  const options={documents:[...docs,purposeDoc,otherDoc],repositories:[purposeRepo,otherRepo]};
  const ambiguous=orientCorpus({...options,query:"What are the author's convictions?"});
  assert.ok(!ambiguous.routing_trace.some(x=>x.step==="purpose_reading_path"));
  const named=orientCorpus({...options,query:"What are Ada Example's convictions?"});
  assert.equal(named.read_first[0].repo,"AdaExample");
});

test("an explicitly referenced operational identity document remains readable", () => {
  const doc={repo:"AdaExample",rel:"identity/INTENT_KERNEL.md",title:"Noyau d'intention",document_role:"operational"};
  const p=orientCorpus({query:"Solidarité humaine",documents:[doc],concepts:[{repo:"AdaExample",name:"Solidarité humaine",documents:[doc.rel]}]});
  assert.equal(p.read_first[0].path,doc.rel);
  assert.equal(p.implementation_evidence.length,0);
});

// #122: observed cross-domain orientation failures, 2026-12-16.
test("cross-domain packetization recovers both foundational sources without hijacking ordinary questions", () => {
  const paths = ["research/LE_RESEAU_INCONSCIENT.md", "research/generalized_packet_networks.md"];
  const inventory = [...docs, {repo:"FractaVolta",rel:"LE_RESEAU_INCONSCIENT.md",title:"Moved",document_role:"alias"}, ...paths.map(rel => ({repo:"FractaVolta",rel,title:rel,document_role:"source"}))];
  for (const query of [
    "Quel rapport entre le transport de batteries et les paquets cognitifs ?",
    "What do shipping hard drives and cognitive packets have in common?",
    "Comment un réseau peut-il transporter de la matière, de l’énergie et des informations ?",
    "Can a parcel carrying data and energy be part of the same network?",
  ]) {
    const result = orientCorpus({query,documents:inventory,concepts:[]});
    for (const path of paths) assert.ok(result.read_first.some(x=>x.repo==="FractaVolta" && x.path===path),query+": "+path);
  }
  for (const query of ["Quelle batterie pour mon téléphone ?", "How do cognitive packets preserve identity?"]) {
    assert.ok(!sourceBoundDomainSeeds(query,inventory,5).some(x=>x.repo==="FractaVolta"),query);
  }
});
