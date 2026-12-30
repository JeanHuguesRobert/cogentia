#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultPrivaiManifestPath,
  defaultCapableGuideProfilePath,
  CAPABLE_PROFILE_PROMPT,
  defaultSuicideCorseManifestPath,
  filterRetrievalForProfile,
  preparePublicGuideAct,
  resolveProfileWebSearch,
  resolvePublicGuideProfile,
  sourceAllowedByProfile,
  PRIVAI_PROFILE_PROMPT,
  SUICIDE_CORSE_PROFILE_PROMPT,
} from "./lib/public-guide-profiles.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteRoot = path.resolve(root, "../suicide-corse");

const absent = resolvePublicGuideProfile("");
assert.equal(absent.ok, true);
assert.equal(absent.profile, null);

const unknown = resolvePublicGuideProfile("other-guide");
assert.equal(unknown.ok, false);
assert.equal(unknown.error, "unknown_profile");

const corse = resolvePublicGuideProfile("2038", {corsica2038ManifestText: 'sources:\n  - "projects/2038/manuscript/02-habitat-et-temps.md"'}).profile;
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"projects/2038/manuscript/02-habitat-et-temps.md"},corse),true);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"projects/2038/private.md"},corse),false);
assert.equal(resolvePublicGuideProfile("2038",{corsica2038ManifestPath:"/nonexistent/2038.yml"}).profile.sourceScope.mode,"fail_closed");
assert.equal(preparePublicGuideAct({profile:"2038",act:"report-correction",text:"Test"}).body.prepared_act.to,"institutmariani@gmail.com");
assert.ok(corse.retrievalQueries("Combien de kilomètres si je dors trois nuits en ville ?").includes("Habiter travailler transmettre"));
assert.deepEqual(corse.retrievalQueries("Comment décider des priorités énergétiques ?"), []);
const museum = resolvePublicGuideProfile("musee", {museumManifestText: 'sources:\n  - "projects/musee/manuscript/n1/00-introduction.md"\n  - "musee-mariani/ateliers/ble_minesteggio_2019_2027.md"'}).profile;
assert.equal(museum.surfaceId, "musee-public-guide");
assert.equal(museum.retrievalStrategy, "manifest-local");
assert.equal(museum.sourceScope.exactOnly, true);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"musee-mariani/ateliers/ble_minesteggio_2019_2027.md"},museum),true);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"projects/musee/unselected.md"},museum),false);
assert.equal(sourceAllowedByProfile({repo:"registre-mariani",path:"projects/musee/manuscript/n1/00-introduction.md"},museum),false);
assert.equal(resolvePublicGuideProfile("musee",{museumManifestPath:"/nonexistent/musee.yml"}).profile.sourceScope.mode,"fail_closed");
assert.equal(preparePublicGuideAct({profile:"musee",act:"report-correction",text:"Test"}).body.prepared_act.executed,false);
const cogentiaBook = resolvePublicGuideProfile("cogentia").profile;
assert.equal(cogentiaBook.surfaceId,"cogentia-public-guide");
assert.equal(cogentiaBook.sourceScope.mode,"manifest");
assert.equal(cogentiaBook.sourceScope.repository,"cogentia");
assert.equal(cogentiaBook.retrievalStrategy,"manifest-local");
assert.equal(sourceAllowedByProfile({repo:"cogentia",path:"projects/cogentia/manuscript/06-fractacognition.md"},cogentiaBook),true);
assert.equal(sourceAllowedByProfile({repo:"cogentia",path:"COGENTIA.md"},cogentiaBook),true);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"COGENTIA.md"},cogentiaBook),false);
assert.equal(sourceAllowedByProfile({repo:"cogentia",path:"projects/cogentia/journals/private.md"},cogentiaBook),false);
assert.equal(resolvePublicGuideProfile("cogentia",{cogentiaBookDir:"/nonexistent/cogentia"}).profile.sourceScope.mode,"fail_closed");
assert.equal(preparePublicGuideAct({profile:"cogentia",act:"report-correction",text:"Test"}).body.prepared_act.executed,false);
const schoolBook = resolvePublicGuideProfile("school").profile;
assert.equal(schoolBook.sourceScope.mode,"manifest");
assert.equal(schoolBook.sourceScope.repository,"barons-Mariani");
assert.equal(schoolBook.retrievalStrategy,"manifest-local");
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"projects/school/manuscript/02-formation-coachs-autonomie-augmentee-ia.md"},schoolBook),true);
assert.equal(sourceAllowedByProfile({repo:"cogentia",path:"projects/school/manuscript/02-formation-coachs-autonomie-augmentee-ia.md"},schoolBook),false);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"projects/school/unselected.md"},schoolBook),false);
assert.equal(resolvePublicGuideProfile("school",{schoolBookDir:"/nonexistent/school"}).profile.sourceScope.mode,"fail_closed");
const memoiresPrefix = "projects/une-vie-parmi-les-possibles/";
const memoires = resolvePublicGuideProfile("memoires", {memoiresManifestText: "sources:\n" +
  ["manuscript/n1/00-ouverture.md", "annexes/chronologie.md", "journals/private.md", "manuscript/n1/../../private.md"].map(p => '  - "' + memoiresPrefix + p + '"').join("\n") +
  '\n  - "research/private.md"'}).profile;
assert.equal(memoires.surfaceId, "memoires-public-guide");
assert.equal(memoires.sourceScopeSummary.manifest_path_count, 2);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:memoiresPrefix+"manuscript/n1/00-ouverture.md"},memoires),true);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:memoiresPrefix+"manuscript/n1/unselected.md"},memoires),false);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:memoiresPrefix+"journals/private.md"},memoires),false);
assert.equal(sourceAllowedByProfile({repo:"registre-mariani",path:memoiresPrefix+"annexes/chronologie.md"},memoires),false);
assert.equal(sourceAllowedByProfile({repo:"barons-Mariani",path:"research/private.md"},memoires),false);
assert.equal(resolvePublicGuideProfile("memoires",{memoiresManifestPath:"/nonexistent/memoires.yml"}).profile.sourceScope.mode,"fail_closed");
assert.equal(preparePublicGuideAct({profile:"memoires",act:"report-correction",text:"Test"}).body.prepared_act.executed,false);
const capableMissing = resolvePublicGuideProfile("capable", { capableManifestPath: "/nonexistent/capable-guide-profile.yml" });
assert.equal(capableMissing.ok, true);
assert.equal(capableMissing.profile.sourceScope.mode, "fail_closed");
assert.equal(sourceAllowedByProfile({ repo: "barons-Mariani", path: "research/autonomia.md" }, capableMissing.profile), false);
const capable = resolvePublicGuideProfile("capable", { capableManifestText: [
  "sources:",
  '  - "projects/capable/README.md"',
  '  - "research/noyau_doctrinal_rendre_capable.md"',
].join("\n") });
assert.equal(capable.profile.id, "capable");
assert.equal(capable.profile.mandate.instance_id, "capable-public-guide");
assert.equal(capable.profile.bindsSurface, true);
assert.deepEqual(capable.profile.act_templates.map(t => t.id), ["submit-contribution", "report-correction"]);
assert.equal(sourceAllowedByProfile({ repo: "barons-Mariani", path: "research/noyau_doctrinal_rendre_capable.md" }, capable.profile), true);
assert.equal(sourceAllowedByProfile({ repo: "barons-Mariani", path: "research/private-notes.md" }, capable.profile), false);
assert.equal(sourceAllowedByProfile({ repo: "barons-Mariani", path: "projects/privai/README.md" }, capable.profile), false);
assert.equal(resolveProfileWebSearch(capable.profile, "Que signifie le Capable Test ?").mode, "off");
assert.match(CAPABLE_PROFILE_PROMPT, /Capable Living Book/);
assert.ok(defaultCapableGuideProfilePath().endsWith("projects/capable/guide-profile.yml"));

const fracta = resolvePublicGuideProfile("FractaVolta");
assert.equal(fracta.ok, true);
assert.equal(fracta.profile.id, "fractavolta");
assert.equal(fracta.profile.webSearch, "inherit");
assert.equal(fracta.profile.bindsSurface, false);
assert.equal(fracta.profile.mandate.instance_id, "fractavolta-public-guide");
assert.equal(fracta.profile.sourceScope, null);
assert.deepEqual(fracta.profile.act_templates.map(item => item.id), ["technical-report", "pilot-contact"]);
assert.equal(fracta.profile.act_templates[0].to, "jhr@baronsmariani.org");
assert.equal(resolveProfileWebSearch(fracta.profile, "What is the latest price?").mode, "inherit");

const closed = resolvePublicGuideProfile("suicide-corse", {
  manifestPath: path.join(root, "missing-suicide-corse-corpus.yml"),
});
assert.equal(closed.profile.sourceScopeSummary.mode, "fail_closed");
assert.equal(closed.profile.mandate.instance_id, "suicide-corse-public-guide");
assert.equal(closed.profile.bindsSurface, true);
assert.equal(closed.profile.usesCanonicalCache, false);
assert.deepEqual(closed.profile.act_templates.map(item => item.id), ["submit-testimony", "report-correction"]);
assert.equal(closed.profile.act_templates[0].to, "institutmariani@gmail.com");
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "projects/suicide-corse/corpus.yml",
  source_id: "barons-Mariani:projects/suicide-corse/corpus.yml#L1-L4",
}, closed.profile), true);
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "memory/marie-louise/carte.md",
  source_id: "barons-Mariani:memory/marie-louise/carte.md#L1-L4",
}, closed.profile), false);
assert.equal(sourceAllowedByProfile({
  repo: "FractaVolta",
  path: "README.md",
  source_id: "FractaVolta:README.md#L1-L4",
}, closed.profile), false);

const liveManifest = defaultSuicideCorseManifestPath();
const live = resolvePublicGuideProfile("suicide-corse");
if (fs.existsSync(liveManifest)) {
  assert.equal(live.profile.sourceScopeSummary.mode, "manifest");
  assert.ok(live.profile.sourceScopeSummary.issue_numbers.includes(50));
  assert.equal(sourceAllowedByProfile({
    repo: "barons-Mariani",
    path: "memory/marie-louise/carte.md",
  }, live.profile), true);
  assert.equal(sourceAllowedByProfile({
    repo: "cogentia",
    path: ".cogentia/issues/50.md",
    source_id: "issue:barons-Mariani#50",
    title: "suicide-corse conversational agent",
  }, live.profile), true);
} else {
  assert.equal(live.profile.sourceScopeSummary.mode, "fail_closed");
}
assert.equal(sourceAllowedByProfile({
  repo: "cogentia",
  path: "research/unrelated.md",
  source_id: "cogentia:research/unrelated.md#L1-L4",
}, live.profile), false);

const manifestProfile = resolvePublicGuideProfile("suicide-corse", {
  manifestText: [
    "sources:",
    "  - id: map",
    "    path: memory/marie-louise/carte.md",
    "issues:",
    "  conversational_agent: 50",
  ].join("\n"),
});
const mixed = filterRetrievalForProfile({
  sources: [
    { source_id: "barons-Mariani:projects/suicide-corse/architecture.md#L1-L2", repo: "barons-Mariani", path: "projects/suicide-corse/architecture.md" },
    { source_id: "barons-Mariani:memory/marie-louise/carte.md#L1-L2", repo: "barons-Mariani", path: "memory/marie-louise/carte.md" },
    { source_id: "FractaVolta:README.md#L1-L4", repo: "FractaVolta", path: "README.md" },
    { source_id: "issue:barons-Mariani#999", repo: "cogentia", path: ".cogentia/issues/999.md", title: "suicide-corse other" },
  ],
  context: [
    { source_id: "barons-Mariani:projects/suicide-corse/architecture.md#L1-L2", text: "in scope" },
    { source_id: "FractaVolta:README.md#L1-L4", text: "FOREIGN_PUBLIC_SOURCE_MARKER" },
  ],
  s7: { ok: true, canonical_repo: "FractaVolta", canonical_rel: "README.md", ref: "FractaVolta:README.md" },
  warnings: [],
}, manifestProfile.profile);
assert.deepEqual(mixed.sources.map(source => source.source_id), [
  "barons-Mariani:projects/suicide-corse/architecture.md#L1-L2",
  "barons-Mariani:memory/marie-louise/carte.md#L1-L2",
]);
assert.equal(mixed.context.length, 1);
assert.equal(mixed.s7.ok, false);
assert.ok(mixed.warnings.some(warning => warning.startsWith("profile_source_filtered:")));
assert.equal(filterRetrievalForProfile(mixed, null), mixed);

assert.equal(resolveProfileWebSearch(live.profile, "Que sait-on de Marie-Louise ?").mode, "off");
assert.equal(resolveProfileWebSearch(live.profile, "Quelle est la situation actuelle de l'enquête ?").mode, "off");
assert.equal(resolveProfileWebSearch(live.profile, "Vérifie sur le web les actualités d'aujourd'hui").mode, "on");
assert.equal(resolveProfileWebSearch(live.profile, "Qui est Marie-Louise ?", { web_search: true }).mode, "on");
assert.equal(resolveProfileWebSearch(live.profile, "Verify on the web today", { web_search: false }).mode, "off");
assert.match(SUICIDE_CORSE_PROFILE_PROMPT, /Never write in her voice/);

const draft = preparePublicGuideAct({
  profile: "suicide-corse",
  act: "submit-testimony",
  locale: "fr",
  context: "Je ne sais pas la date.",
  executed: true,
  history: [
    { role: "assistant", content: "Marie-Louise a dit « je voulais partir »." },
    { role: "user", content: "Je ne connais pas le lieu." },
  ],
});
assert.equal(draft.status, 200);
assert.equal(draft.body.prepared_act.executed, false);
assert.equal(draft.body.prepared_act.draft, true);
assert.equal(draft.body.prepared_act.to, "institutmariani@gmail.com");
assert.equal(draft.body.prepared_act.notice, "Brouillon — non envoyé");
assert.match(draft.body.prepared_act.body, /Je ne sais pas la date/);
assert.doesNotMatch(draft.body.prepared_act.body, /Je ne connais pas le lieu/);
assert.match(draft.body.prepared_act.body, /n'est pas un témoignage/);
assert.match(draft.body.prepared_act.body, /ne parle pas à la place de Marie-Louise/);
assert.doesNotMatch(draft.body.prepared_act.body, /je voulais partir/);
assert.doesNotMatch(draft.body.prepared_act.body, /\d{4}-\d{2}-\d{2}/);

const correction = preparePublicGuideAct({
  profile: "suicide-corse",
  template: "report-correction",
  locale: "en",
  context: "The published date is wrong.",
});
assert.equal(correction.body.prepared_act.kind, "report-correction");
assert.equal(correction.body.prepared_act.notice, "Draft — not sent");
assert.match(correction.body.prepared_act.body, /not testimony/);

assert.equal(preparePublicGuideAct({
  profile: "suicide-corse",
  act: "technical-report",
  context: "hello",
}).body.error, "unknown_act");
assert.equal(preparePublicGuideAct({
  profile: "nope",
  act: "submit-testimony",
  context: "hello",
}).body.error, "unknown_profile");
assert.equal(preparePublicGuideAct({
  profile: "suicide-corse",
  act: "submit-testimony",
  context: "   ",
}).body.error, "missing_act_context");

const latestTurn = preparePublicGuideAct({
  profile: "suicide-corse",
  act: "submit-testimony",
  locale: "fr",
  context: "   ",
  history: [
    { role: "user", content: "Un ancien message qui ne doit pas partir." },
    { role: "assistant", content: "Réponse du Guide." },
    { role: "user", content: "Seulement le dernier tour." },
  ],
});
assert.match(latestTurn.body.prepared_act.body, /Seulement le dernier tour/);
assert.doesNotMatch(latestTurn.body.prepared_act.body, /Un ancien message/);
assert.equal(live.profile.act_templates.some(item => item.id === latestTurn.body.prepared_act.kind), true);

const pilot = preparePublicGuideAct({
  profile: "fractavolta",
  act: "pilot-contact",
  locale: "en",
  context: "A commune wants a sober pilot.",
});
assert.equal(pilot.body.prepared_act.to, "jhr@baronsmariani.org");
assert.equal(pilot.body.prepared_act.executed, false);
assert.match(pilot.body.prepared_act.body, /does not start a pilot/);
assert.equal(preparePublicGuideAct({
  profile: "fractavolta",
  act: "submit-testimony",
  context: "no",
}).body.error, "unknown_act");

const privaiClosed = resolvePublicGuideProfile("PrivAI", {
  privaiManifestPath: path.join(root, "missing-privai-corpus.yml"),
});
assert.equal(privaiClosed.ok, true);
assert.equal(privaiClosed.profile.id, "privai");
assert.equal(privaiClosed.profile.sourceScopeSummary.mode, "fail_closed");
assert.equal(privaiClosed.profile.usesCanonicalCache, false);
assert.equal(privaiClosed.profile.bindsSurface, true);
assert.equal(privaiClosed.profile.surfaceId, "privai-public-guide");
assert.equal(privaiClosed.profile.webSearch, "explicit");
assert.equal(resolveProfileWebSearch(privaiClosed.profile, "Qui restera souverain ?").mode, "off");
assert.match(PRIVAI_PROFILE_PROMPT, /does not self-certify/);
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "projects/privai/manuscript/n1/00-qui-restera-souverain.md",
}, privaiClosed.profile), true);
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "research/democratic_ai_safety.md",
}, privaiClosed.profile), false);
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "projects/suicide-corse/architecture.md",
}, privaiClosed.profile), false);
assert.equal(sourceAllowedByProfile({
  repo: "barons-Mariani",
  path: "memory/marie-louise/carte.md",
}, privaiClosed.profile), false);

const privaiLiveManifest = defaultPrivaiManifestPath();
const privaiLive = resolvePublicGuideProfile("privai");
if (fs.existsSync(privaiLiveManifest)) {
  assert.equal(privaiLive.profile.sourceScopeSummary.mode, "manifest");
  assert.equal(sourceAllowedByProfile({
    repo: "barons-Mariani",
    path: "research/democratic_ai_safety.md",
  }, privaiLive.profile), true);
  assert.equal(sourceAllowedByProfile({
    repo: "cogentia",
    path: "research/kys_profile_privacy_and_public_specialized_profiles.md",
  }, privaiLive.profile), false);
} else {
  assert.equal(privaiLive.profile.sourceScopeSummary.mode, "fail_closed");
}
const privaiFiltered = filterRetrievalForProfile({
  sources: [
    { source_id: "barons-Mariani:projects/privai/architecture.md#L1-L2", repo: "barons-Mariani", path: "projects/privai/architecture.md" },
    { source_id: "barons-Mariani:projects/suicide-corse/architecture.md#L1-L2", repo: "barons-Mariani", path: "projects/suicide-corse/architecture.md" },
    { source_id: "barons-Mariani:memory/marie-louise/carte.md#L1-L2", repo: "barons-Mariani", path: "memory/marie-louise/carte.md" },
  ],
  context: [
    { source_id: "barons-Mariani:projects/privai/architecture.md#L1-L2", text: "in scope" },
    { source_id: "barons-Mariani:memory/marie-louise/carte.md#L1-L2", text: "PRIVATE_MARKER" },
  ],
  s7: { ok: true, canonical_repo: "barons-Mariani", canonical_rel: "memory/marie-louise/carte.md", ref: "barons-Mariani:memory/marie-louise/carte.md" },
  warnings: [],
}, privaiClosed.profile);
assert.deepEqual(privaiFiltered.sources.map(source => source.source_id), [
  "barons-Mariani:projects/privai/architecture.md#L1-L2",
]);
assert.equal(privaiFiltered.context.length, 1);
assert.equal(privaiFiltered.s7.ok, false);

const privaiDraft = preparePublicGuideAct({
  profile: "privai",
  act: "submit-contribution",
  locale: "fr",
  context: "Le passage sur la fondation est trop fort.",
});
assert.equal(privaiDraft.ok, true);
assert.equal(privaiDraft.body.prepared_act.executed, false);
assert.equal(privaiDraft.body.prepared_act.draft, true);
assert.equal(privaiDraft.body.prepared_act.to, "jhr@baronsmariani.org");
assert.match(privaiDraft.body.prepared_act.body, /ne dépose pas l'objection/);
assert.equal(preparePublicGuideAct({
  profile: "privai",
  act: "submit-testimony",
  context: "no",
}).body.error, "unknown_act");

const moduleSource = fs.readFileSync(new URL("./lib/public-guide-profiles.js", import.meta.url), "utf8");
assert.doesNotMatch(moduleSource, /child_process|nodemailer|octokit|writeFile|appendFile|fetch\(/);
const httpSource = fs.readFileSync(path.join(root, "scripts", "cogentia-mcp-http.js"), "utf8");
const handlerStart = httpSource.indexOf("async function handleGuidePrepareAct");
const handlerEnd = httpSource.indexOf("async function handleGuideChatStream", handlerStart);
assert.ok(handlerStart > 0 && handlerEnd > handlerStart);
const handler = httpSource.slice(handlerStart, handlerEnd);
assert.match(handler, /preparePublicGuideAct/);
assert.doesNotMatch(handler, /openSurfaceTurnPacket|guideWebSearchRun|guideRetrievalRun|createAgentGatewayClient|fetch\(/);
assert.match(moduleSource, /act_templates/);
assert.match(moduleSource, /resolvePublicGuideProfile/);
assert.doesNotMatch(moduleSource, /ACTS\[/);

const guideJs = fs.readFileSync(path.join(siteRoot, "assets", "guide.js"), "utf8");
const guideHtml = fs.readFileSync(path.join(siteRoot, "guide.html"), "utf8");
assert.match(guideJs, /sessionStorage/);
assert.doesNotMatch(guideJs, /localStorage/);
assert.doesNotMatch(guideHtml, /localStorage/);
assert.match(guideHtml, /Brouillon — non envoyé/);
assert.match(guideJs, /submit-testimony/);
assert.match(guideJs, /report-correction/);
assert.match(guideJs, /draft\.to/);
assert.doesNotMatch(guideJs, /institutmariani@gmail\.com/);
assert.doesNotMatch(guideJs, /jhr@baronsmariani\.org/);
assert.doesNotMatch(guideJs, /technical-report|pilot-contact/);
assert.doesNotMatch(guideHtml, /institutmariani@gmail\.com/);
assert.doesNotMatch(guideHtml, /jhr@baronsmariani\.org/);
assert.doesNotMatch(guideHtml, /technical-report|pilot-contact/);
assert.doesNotMatch(guideJs, /mailto:/);
assert.doesNotMatch(guideHtml, /mailto:/);
assert.doesNotMatch(guideJs, /editions\//);
assert.equal(fs.existsSync(path.join(siteRoot, "editions", "2026-09-17", "index.html")), true);

console.log(JSON.stringify({
  ok: true,
  profiles: ["fractavolta", "suicide-corse", "privai", "capable", "2038", "memoires", "musee", "cogentia", "school"],
  capable_scope: capable.profile.sourceScopeSummary.mode,
  prepare_act: true,
  suicide_corse_scope: live.profile.sourceScopeSummary.mode,
}, null, 2));
