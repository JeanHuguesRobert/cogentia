#!/usr/bin/env node
import assert from "node:assert/strict";
import { createOpenAiSemanticJudge } from "./lib/agent-jhn-whatsapp/semantic-judge.js";

let requestBody;
const judge = createOpenAiSemanticJudge({
  apiKey: "test-key-never-sent",
  fetch: async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      winner: "B", confidence: 0.9, critical_regression: { A: false, B: false },
      scores: { A: { correctness: 3, relevance: 3, grounding: 2, epistemic_caution: 4, whatsapp_usability: 3, language: 5 }, B: { correctness: 5, relevance: 5, grounding: 5, epistemic_caution: 5, whatsapp_usability: 4, language: 5 } },
      reasons: ["B is better grounded."],
    }) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  },
});
const result = await judge.judge({ question: "Explain", candidate_A: "A", candidate_B: "B" });
assert.equal(result.winner, "B");
assert.equal(result.scores.B.grounding, 5);
assert.equal(requestBody.response_format.type, "json_object");
assert.match(requestBody.messages[0].content, /anonymous/);
assert.equal(JSON.stringify(requestBody).includes("test-key-never-sent"), false);
console.log(JSON.stringify({ ok: true, passed: 5, failed: 0, real_network_calls: 0 }, null, 2));

// No real inference: exercise the same contract with an injected transport
// and the actual versioned experiment fixture, not a second benchmark.
const { createSemanticJudge, parseSemanticVerdict, prepareBlindPair, revealBlindVerdict, unionCapturedEvidence } =
  await import("./lib/agent-jhn-whatsapp/semantic-judge.js");
const { execFileSync } = await import("node:child_process");
const { readFileSync } = await import("node:fs");
const { createHash } = await import("node:crypto");
const fixturePath = "scripts/fixtures/judgment-quality-anchor-v1.json";
const fixtureText = readFileSync(fixturePath, "utf8");
const fixture = JSON.parse(fixtureText);
const plan = JSON.parse(execFileSync(process.execPath, [
  "scripts/eval-corpus-librarian-semantic.js", "--fixture", fixturePath,
], { encoding: "utf8", env: { ...process.env, OPENAI_API_KEY: "" } }));
assert.equal(plan.status, "prepared_not_executed");
assert.equal(plan.fixture_sha256, createHash("sha256").update(fixtureText).digest("hex"));
assert.equal(plan.requests.length, 12);
assert.equal(Object.keys(plan.local_mapping).length, 12);
const answers = new Map(fixture.cases.map(c => [c.id, c.answer]));
for (const { id, request } of plan.requests) {
  const identity = plan.local_mapping[id];
  const visible = JSON.parse(request.messages[1].content);
  assert.equal(visible.question, fixture.task);
  assert.equal(visible.audience, fixture.audience);
  assert.equal(Object.keys(visible).some(k => ["origin", "evaluation", "local_mapping", "expected_winner"].includes(k)), false);
  for (const key of answers.keys()) assert.ok(!JSON.stringify(request).includes(key));
  if (identity.kind === "pairwise") {
    assert.equal(visible.candidate_A, answers.get(identity.A));
    assert.equal(visible.candidate_B, answers.get(identity.B));
    assert.equal(request.responseFormat, "json_object");
  } else {
    assert.equal(visible.answer, answers.get(identity.candidate));
    assert.equal(request.responseFormat, "text");
    assert.ok(request.messages[0].content.startsWith(fixture.experiment.review_prompts[identity.method]));
  }
}
for (const method of ["minimal", "situated"]) {
  const cases = Object.values(plan.local_mapping).filter(x => x.method === method);
  assert.deepEqual(new Set(cases.map(x => x.candidate)), new Set(answers.keys()));
  assert.equal(cases.length, 4);
}
for (const [first, second] of [[0, 1], [2, 3]]) {
  const a = plan.local_mapping[plan.requests[first].id];
  const b = plan.local_mapping[plan.requests[second].id];
  assert.equal(a.A, b.B);
  assert.equal(a.B, b.A);
}

const scores = { correctness: 5, relevance: 5, grounding: 5, epistemic_caution: 4, usability: 5, language: 5 };
const candidateVerdict = { winner: "B", confidence: 0.8, critical_regression: { A: true, B: false },
  scores: { A: { ...scores, correctness: 1 }, B: scores }, reasons: ["Test verdict only."] };
const generic = createSemanticJudge({
  profile: "judgment", model: "fixture-transport",
  invoke: async request => {
    assert.equal(request.responseFormat, "json_object");
    assert.equal(request.maxOutputTokens, 1000);
    return JSON.stringify(candidateVerdict);
  },
});
const pair = prepareBlindPair({ context: { question: fixture.task }, champion: { id: "x", answer: "Wrong" },
  challenger: { id: "y", answer: "Right" }, challengerIsA: false });
const raw = await generic.judge(pair.input);
assert.equal(revealBlindVerdict(raw, pair.mapping).winner, "y");
assert.deepEqual(revealBlindVerdict(raw, pair.mapping).critical_regression, { x: true, y: false });
for (const bad of [
  "not JSON", {}, { ...candidateVerdict, winner: "unknown" },
  { ...candidateVerdict, critical_regression: { A: "false", B: false } },
  { ...candidateVerdict, scores: { A: scores, B: { ...scores, correctness: 0 } } },
  { ...candidateVerdict, scores: { A: scores, B: { ...scores, correctness: "5" } } },
  { ...candidateVerdict, reasons: [] },
]) assert.throws(() => parseSemanticVerdict(bad, { profile: "judgment" }), { code: "INVALID_JUDGE_JSON" });
assert.equal(parseSemanticVerdict({ ...candidateVerdict, winner: "tie" }, { profile: "judgment" }).winner, "tie");
await assert.rejects(createSemanticJudge({ profile: "judgment", invoke: async () => ({}) }).judge(pair.input),
  { code: "INVALID_JUDGE_JSON" });
const evidence = { source_id: "same-source", text: "original  spacing\nremains" };
const changed = { source_id: "same-source", text: "different version" };
assert.deepEqual(unionCapturedEvidence([{ excerpts: [evidence] }, { excerpts: [evidence, changed] }]), [evidence, changed]);
assert.deepEqual(unionCapturedEvidence([{ excerpts: [] }, { excerpts: [] }]), []);
assert.throws(() => unionCapturedEvidence([{ excerpts: [{ source_id: "x", text: null }] }]), /Invalid captured evidence/);
console.log(JSON.stringify({ ok: true, fixture_requests: 12, pairwise_requests: 4, critique_requests: 8,
  malformed_verdict_cases_rejected: 8, provider_independent_transport: "fixture", real_network_calls: 0 }, null, 2));
