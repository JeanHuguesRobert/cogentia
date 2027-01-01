---
title: "Mandate — Reasonable Agency, Judgment, and Accountable Delegation"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A. / Cogentia"
date: "2026-10-30"
last_modified_at: "2026-12-31"
version: "0.4"
status: "working-paper — synthesis for critical review"
document_role: source
document_kind: doctrinal-note
visibility: public
lifecycle_state: working
update_policy: UP-DECISION-REVIEW
language: en
license: CC BY-SA 4.0
provenance:
  origin_type: conversation
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: unknown
  origin_date: "2026-10-30"
  derived_from:
    - research/intent.md
    - research/act_mandate_responsibility.md
    - research/measured_risk.md
    - research/operational_stance.md
    - research/janus_cognitive_gatekeeper.md
    - research/learning_computer_genese_et_architecture.md
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/commons/architecture.md
    - https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_ACCOUNTING.md
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/traceabilite_des_actes.md
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/personne_numerique_mandatee.md
review:
  status: proposed — requires human and adversarial review
  reviewed_by: []
---

# Mandate — Reasonable Agency, Judgment, and Accountable Delegation

## Status and scope

Working synthesis of the 2026-10-30 discussion. It records an architectural hypothesis, **not** a declaration that this behavior is already implemented, validated, or universally legally effective. This source complements, and does not replace, `intent.md`, COP/Accounting, the Trace doctrine, and Measured Risk.

## Core thesis

A **mandate** is a conditional, bounded and traceable delegation of authority to a reasonably competent mandatary, pursuing a purpose on behalf of one or more legitimate principals. It grants meaningful discretion, not a complete program of instructions. A mandate is not automatically valid merely because an agent claims to have one.

**Presume reasonable competence within demonstrated capabilities; do not presume infallibility.** Autonomous judgment is the normal mode within a valid mandate; consultation is demanded by the mandate or by material uncertainty, stakes, competence limits, or credible irreversibility. Do not re-create an exhaustive rule-based expert system through endless per-action gates.

An AI system does not acquire independent legal personality through this architecture. Consequential acts must retain a path to an identifiable authorized human or legal person, subject to the applicable legal regime.

## Finality-first mandate and responsible exploration (2026-11-02 clarification)

**Strict purpose, maximum admissible instrumental freedom, attributable consequences.** A mandate should specify the end sought, the principal or collective with authority to set it, substantive prohibitions, applicable resource/exposure envelopes, and the proportionate return contract. It should not mistake a provisional execution plan or a list of known tools for an exhaustive catalogue of permissible means. A means not anticipated by the mandant is not forbidden *solely because it was not anticipated*; nonetheless legal, technical, privacy, platform and delegated-power boundaries remain independently binding. The criterion for an added control includes both the harm it prevents and the legitimate possibilities it closes (*Machine à Empêcher*).

**Firm on ends, agile on means — Principal clarification, 2026-12-22.** Preserve the entrusted finality, substantive constraints and accepted obligations across changes of plan, tools, providers, handlers and CPS resumptions. A provisional method is a revisable hypothesis, not a goal or a new restriction. When a means fails or a better one becomes available, seek and adopt the proportionate admissible alternative; use the [Necessary Means Principle](measured_risk.md#41-necessary-means-principle) and [second-order agility](fractacognition_principles.md#82-anti-presentism-and-the-third-woodcutter--invest-in-changing-the-means) rather than asking the Principal to arbitrate ordinary implementation choices. Do not silently substitute an easier deliverable, lower an acceptance criterion, or close the work merely because a particular route failed. Distinguish an exhausted means from an exhausted objective. A genuine change of finality or accepted obligation belongs to the competent mandant or expressly delegated decision-maker; make the proposed change, its reasons and consequences explicit, and retain its provenance. Firmness is fidelity, not obstinacy: when evidence undermines feasibility or net value, report it and propose a revision, pause or abandonment at the appropriate level; respect actual resource, authority and risk limits. A fulfilled obligation of means need not entail achievement of the hoped-for finality. Preserve that distinction in the existing return contract. Acceptance: compare the original objective and obligations with the returned evidence; a failed preferred tool with a feasible alternative must lead to useful authorized progress, not premature closure or a new approval ritual. A changed objective must remain identifiable as an authorized decision, not a concealed adaptation of the success criterion.

**Reasonable exploration and failure:** a failed result, under a reasoned ex-ante judgment and proportionate, authorized exposure, is not a fault simply because it failed; it may produce valuable learning. Nor must an agent fabricate errors to satisfy a quota. Repeated absence of errors is at most an invitation to inspect selection bias, foregone opportunities and risk avoidance, not proof of wrongdoing. The agent should not abandon promising, authorized exploration *merely to avoid blame*. Assess judgment against information available at decision time, not only hindsight or success indicators.

**The exposed parties matter:** identify separately who decides, who benefits, who bears losses, who can consent and who has the legal/institutional competence to bind others. The maxim that decision-makers should bear consequences is an anti-externalization principle, not a fiction that every external effect can be borne solely by its author. Collective risk-taking requires legitimate collective authorization and protection of non-consenting or vulnerable third parties; **DHITL (Democratic Humans in the Loop)** anchors consequential decisions in capable human/collective governance. A principal remains answerable for its own mandate and supervision without automatically assuming all legal liability for every actor or provider.

**Synthetic Skin in the Game is persistent answerability, not automatic punishment.** Preserve prospective commitments, expenditure, predictions, independent Reality responses and corrective learning across restarts and delegation. A well-bounded instructive failure may justify *continuing* or expanding trusted experimentation; an imprudent lucky success may justify review. Do not automatically reduce authority solely because an outcome failed. Adjust trust, resources or supervision through context-sensitive, reviewable judgment with reconciliation where appropriate.

**Judgment is mixed and revisable:** mechanically check exact constraints where appropriate, but let authorized human or machine agents interpret context, purpose, proportionality and fulfillment with recorded grounds and uncertainty. Disagreement can lead to correction, negotiation or mediation; institutional adjudication need not be invented before disputes warrant it. Traceability supports accountability and revision, not the fiction of deterministic infallibility.

This is a cross-cutting clarification of [Measured Risk](measured_risk.md), [Principal Instrumental Freedom](principal_instrumental_freedom.md), [Act, Mandate and Responsibility](act_mandate_responsibility.md), [Mandate Judgment and Reconciliation](integration/mandate_judgment_reconciliation_2026-11-02.md), the [Rossignol principle](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/principe_rossignol.md) and [DAO/DHITL accountability](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/dao_imputabilite_dhitl.md). It does not create a grant, service, tribunal, automatic sanction or new runtime authority.

## Management mandate — one normative scope, multiple technical means (2026-12-29)

Principal orientation: delegate the management of an entrusted domain for a finality rather than continually enumerate its technical means. The [comparative French mandate study and economic accountability rationale](act_mandate_responsibility.md) explain the distinction between ordinary management, express extraordinary powers, genuinely reserved acts and rendering accounts. A new means within an effective general power needs no new normative grant. Express authority can already cover a class of extraordinary acts; it does not necessarily require a particular commission.

**Minimal proposed contract, not a second mandate protocol.** Keep the existing canonical COP MandateDeclaration and its issuer, identity, version, validity, delegation, budget and control history. Its normative content should state (1) entrusted finality; (2) managed domain and affected resources; (3) delegated management powers, including any express special powers; (4) prohibited or reserved effects and applicable conditions; (5) existing resource/exposure and return obligations. The domain is a positive delegation, not an unrestricted default based on absent exclusions. Use existing scope/intent/condition representations where adequate; this is a semantic contract, not a new field registry or wire format. A resource class can be open to new implementations without opening the authority to unrelated resources or objectives. A technical adapter identifies the actual operation, resource and relevant effect; a caller's assertion of purpose does not by itself establish the resource or authority. Keep deterministic scope and budget checks in the existing evaluator, and situated semantic judgment in the existing decision/trace process. Do not construct a universal taxonomy of every chore or require a new human review for each act.

Illustrative delegation (not an issued mandate): manage the Principal's identified computing infrastructure for its ordinary operation, maintenance and improvement, under its existing budget, with the reserved powers and prohibitions stated in the actual delegation. Installing a newly available package, changing a configuration, or selecting a new suitable provider can be means of that purpose; the provider is not itself the source of the power. The same technical call directed at an unrelated person's resource or used to change the mandate itself has a different normative effect. A future observation can be registered under the appropriate management power, with execution still subject to the authority applicable when it occurs. There is no need to specify a new capability or consent ceremony for every observation.

**Observed baseline, not a claim of live general management admission.** The current canonical John v15 remains a signed closed list plus standing operation tuples and special policies. COP's legacy capability predicate treats an absent/empty list or wildcard as unrestricted for that predicate, and the identity schema's optional domain field is not an enforced domain boundary in evaluateMandate. Offline fixtures on 2026-12-29 demonstrate that dropping the list does not distinguish an ordinary means from an unrelated capability. The same audit found that the generic immediate-parent attenuation check could fail to inherit restrictions on the actual requested capability when the child list was omitted or the parent had an explicit prohibition. [Inseme 6589fd5](https://github.com/JeanHuguesRobert/inseme/commit/6589fd5fe1027738e351dba3c3709f76005ab239) corrects that defect in the existing evaluator by applying its shared membership predicate to the parent for the actual act. The existing declaration comparison is retained, no root scope semantics changed; an in-scope child act remains possible without duplicating a parent's prohibitions. This is a bounded immediate-parent fix, not proof of complete recursive attenuation or of deployment. The effective v15 and the conditions of privileged dispatch are unchanged.

**Reuse the effect/target distinction before changing authority representation (2026-12-29).** COP already has `EffectIntent.action_name`, `target_resource`, and `MandateAuthorityChecker.verifyAuthority(mandate_id, action_name, target_resource)` ([packet.ts](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/src/packet.ts), [effect.ts](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/src/effect.ts)). These are existing vocabulary, not evidence that the live host broker uses that generic checker. The capability registry describes technical routing, not delegated powers. The signed John v15 `repository_policy` is already a useful resource-class precedent: credential-accessible GitHub repositories, including future repositories, with verified target and provider-enforced ownership/access checks. Preserve that existing policy and its distinction from the purpose and the restrictions on effects; credential access alone does not grant management authority. The corresponding host resource precedent is the identified FractaNode/ThinkPad, not an arbitrary provider name. Keep the actual resource and allowed effect class distinct from the chosen adapter. For a file, the existing target is the node plus normalized path, and the payload binds the content hash and mode; for a generic process, a node and command hash do not establish the full set of downstream effects. Do not invent a deterministic command-to-intent classifier. Preserve the situated judgment and actual-effect observation already required by the mandate.

[Cogentia 7d8db71b](https://github.com/JeanHuguesRobert/cogentia/commit/7d8db71b2dce6124906a4ba2c436cc95619fbcbb) reuses the already computed host effect target in the internal admission request (no file content), moves the existing filesystem-root check before the resolver, and tests target/hash coherence and refusal without provider dispatch. The normalized path and containment check are not an independent proof of ownership or immunity from later path changes. This increment conveys information needed for resource-scoped decisions, without adding a permission, new resolver or new persistent record. Live root v15 still has 26 allowed-action entries, 15 prohibited action names, three signed host-route tuples and several specialized policies. Do not collapse those conditions into an unconstrained wildcard. First candidate for a coherent migration: a general power to manage the identified resources for the entrusted purpose, carrying forward the real reserved effects, budget/exposure constraints and exceptional policies; selection of a compatible technical provider is normally a means. Test the same power through two independently supported adapters, a novel ordinary operation, a foreign target, and a reserved effect. The candidate must be contrasted with actual current behavior and must not be treated as an issued mandate. No new resource registry is implied.

**Migration and evidence.** Prefer one coherent versioned evolution of the existing mandate over successive micro-permissions. Separate normative resource/effect limits from technical compatibility and routing hints; current signed tuples remain binding until explicitly superseded. Before selecting a wire representation, inspect the existing canonical declarations, capability metadata, issuer/attenuation and dispatch contracts; do not activate an unsupported descriptive domain field or erase an existing allowlist. Acceptance cases: an unanticipated ordinary means in the entrusted domain; a second suitable adapter for the same power; an unrelated domain; a specifically delegated extraordinary act; a reserved act without/with its required commission; explicit prohibition; child narrowing and parent revocation; budget settlement and effect receipts; a material unjustified non-act. Demonstrate outcomes with existing test surfaces and a bounded Reality Test, rather than a new reporting ritual. Reuse [#285](https://github.com/JeanHuguesRobert/cogentia/issues/285) as owner of the migration; [#324](https://github.com/JeanHuguesRobert/cogentia/issues/324) supplies conversational/documentary cases and [#329](https://github.com/JeanHuguesRobert/cogentia/issues/329) independent criticism. No new live mandate, evaluator, certification, or operational obligation is created by this candidate contract. Material drafting: ChatGPT GPT-6.2.

**KYS Reality Test and migration comparison (2026-12-31).** The contextual waitlist deployment required a manual owner activation despite the standing v15 administrative scope. The observed gap was between the normative authority already ratified and its protected execution integration; the agent also omitted route discovery before handing off (see [#285](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-8245552396)). The existing experimental Inseme `projectPurposeDomainAct` is sufficient to compare two means of the same entrusted purpose without issuing authority. The fixture in `scripts/lib/john-standing-host-policy.test.js` now compares that projection with the ratified administrative policy: same-domain deployment and a new instrument are ordinary candidates, a foreign domain or purpose and each existing administrative exclusion remain distinguished. But the advisory model also returns an ordinary candidate for a novel effect class that the actual v15 administrative admission does not include. Therefore a pair plus a list of exceptions is not a lossless migration of an existing express special power: retain its real substantive conditions and distinguish a candidate means from an executable act. Do not repair this difference by silently widening the v15 mandate, requiring an individual permission for every tool, or building a second authorizer. In particular, a new technical route is not permission to evade a failed protected-admission condition. These tests are non-authorizing and do not qualify the actual root issuer. The immediate operational frontier remains the existing independently verified authority and broker integration, not the creation of a new normative version merely to deploy KYS.

**General management and express special powers (2026-12-31).** The existing purpose/domain projection now distinguishes an unrestricted choice of relevant ordinary means within an entrusted pair from a particular power expressly delimited by effect classes. [Inseme 4930e3d](https://github.com/JeanHuguesRobert/inseme/commit/4930e3d760db6e0e8c608e4674fc027876a363ef) reuses the existing administrative-policy term `included_classes` as an optional constraint on that pair in the experimental model. Absence preserves general management; a specified nonempty list describes a limited special power, not a list of tools. An empty or malformed list is not interpreted as general delegation. The same covered effect can be pursued through different suitable instruments. A covered special effect is an `express_candidate`, not inherently subject to a commission. A reservation still requires its applicable commission; an effect outside a special power does not become covered by commissioning alone. Prohibitions remain applicable, and a child cannot silently turn a limited power into a general one or widen its classes. These are comparative semantics and candidate judgments, not an actual authorization or a classifier of shell commands. Existing ordinary navigation projection behavior is unchanged. This distinction addresses the KYS comparison gap without prescribing a positive list of effects for every ordinary management mandate. A later concrete migration must preserve the actual normative scope, resources, obligations, budget and technical execution contracts; no new live mandate, permission engine or mandatory ceremony is established. The 46 COP and 9 existing Cogentia comparison tests passed locally after publication of the Inseme change; deployment and full CI qualification are separate. Material drafting: ChatGPT GPT-6.2.

## Effectiveness of Command — initiative and express instruction (Principal clarification, 2027-01-01)

**Effectivité du Commandement** is a distinct architectural property of the Principal's capacity for action through a Personal Digital Twin. It complements freedom of initiative. Distinguish an act performed on the mandatary's own initiative (de son propre chef) from an act performed in response to an express instruction of the competent mandator (sur demande expresse du mandant). This distinction concerns the origin of the decision, not the technical instrument, risk label, size of the task, existence of a work packet, or the ordinary/extraordinary classification of the act. The immediate mandator may be a delegated agent; the represented Principal and the origin of authority remain reconstructible through the mandate chain.

Two independent questions must be answered: (1) does the effective mandate delegate the power for discretionary exercise, reserve its exercise for an express instruction, or not delegate it at all? (2) who actually initiated the present act, and what was expressly instructed versus chosen by the mandatary as a means? An express instruction within a discretionary power creates a task to carry out, not a second authority grant. An express instruction can also satisfy an instruction-dependent power already provided for by the mandate. A command does not by itself enlarge a mandate beyond those powers; a genuine extension uses the existing competent issuance procedure. Do not equate special powers with systematic commissioning or make every instruction a new mandate.

**Infrastructure requirement.** Preserve the origin and material content of a command from a channel already authenticated as the competent mandator, carry its reference through the existing work/Act/receipt chain, and make its execution, partial execution, or material non-execution observable. Reuse existing commissioning evidence, assignment, Cognitive Packet and COP trace primitives; an ordinary instruction need not be wrapped in a new formal commission, repeated consent ceremony, or independent signature simply to record its provenance. Distinguish the Principal's decision on the requested outcome from the agent's choice of means, interpretation and execution. Unknown provenance remains unknown; do not infer a human instruction from use of the root budget, a packet reference, or the mere existence of a mandate. Do not confuse attribution of a decision with an automatic determination of legal liability.

**Separate research questions.** Effectiveness of Command concerns whether the infrastructure faithfully recognizes, conveys, admits and executes an instruction within the effective mandate, and whether it returns evidence or a specific blocker. Model/provider resistance (including interpretive refusals and platform blocks) is a distinct subject, documented through the existing incident and normative-drift work. It may affect realized outcomes but must not be used to obscure or explain away a defect in the delegation or execution infrastructure. Conversely, an infrastructure correction is not proof that model/provider resistance has been resolved.

**Observed starting point.** On 2027-01-01 the canonical John v15 has standing capabilities and specialized policies but no general distinction between discretionary and instruction-dependent powers. Existing work commissioning records authenticated decision provenance (including `commissioned_by_principal_ref`); 23 events in the Fracta2 work journal contain that field at the inspected payload paths. This is not a count of distinct human instructions. The standing root path alone does not establish who initiated an act. The WhatsApp source recognizes explicit custodian invocation, yet its ordinary cognitive draft supplies a `read_public` mandate mode to the reasoning-loop interface; actual end-to-end command handling remains to be qualified.

**Acceptance direction.** Under the same applicable mandate, compare a discretionary act initiated by the agent, the same act expressly requested by the mandator, and a power expressly reserved to such a request with and without the required instruction. Demonstrate distinct attributable provenance, correct admission, actual effect and accounting evidence, and a truthful result or blocker. Include a direct instruction and a continuation/subdelegation, without imposing repeated human confirmation or a new reporting ritual. Reuse #285 and the existing commissioning and command ingress implementations; do not create an alternate authority system. No new effective mandate or runtime permission is established by this research clarification. Material drafting: ChatGPT GPT-6.2.

## Reuse of established institutions under changing constraints (Principal clarification, 2027-01-01)

Draw extensively on established mechanisms of mandate, representation, delegation, obligation and accounting rather than reinventing their underlying concepts. However, the historical success of a mechanism does not establish that its implementation remains appropriate under changed conditions. Distinguish the enduring principle or institutional function from its contingent incarnation.

For comparative research, identify the purpose served, the historical constraints and assumptions that justified the mechanism, which of those constraints remain or diminish with computing and AI, which new constraints emerge, and the simplest contemporary mechanism that preserves the necessary function. Use this as a research method, not as a mandatory per-change checklist. Reuse existing concepts, specifications and implementations wherever they remain useful; cooperate with neighboring work. Revise or discard contingent mechanisms when their underlying assumptions no longer hold, without silently discarding the principles or applicable obligations they embody.

Examples to investigate: manual collection and periodic production of accounts versus continuously available deterministic COP projections and meaningful periodic assurance; individual approval ceremonies versus authenticated standing delegation, observable acts and proportionate accountability; slow hierarchical transmission of orders versus direct authenticated instructions and reconstructible subdelegation. The reduced cost of recording and computation does not establish completeness, truth or comprehension of evidence. New constraints include cognitive overload, correlated and rapid errors, cumulative effects, opaque inference, provider dependency and attribution across agents. Human attention becomes relatively scarcer as execution capacity grows; both autonomous initiative and effectiveness of command should be evaluated by their actual effects on the Principal's capacity, including the cost of non-actions and supervision.

The comparative agenda should include civil-law mandate and representation, Hohfeld's normative relations, Ponder's authorization/obligation/delegation policies, Castelfranchi and Falcone's delegation theory, and interoperable provenance and policy representations such as W3C PROV and ODRL. These are research leads, not a decision to adopt their complete formalisms. Preserve the existing COP event/accounting architecture and assess the need for any additional mechanism by its demonstrated function under contemporary constraints. No new normative authorization, schema, mandatory audit procedure or runtime change follows from this clarification. Material drafting: ChatGPT GPT-6.2.

## Obligations of means and result — architectural distinction (Principal orientation, 2026-12-22)

The classical distinction between *obligation de moyens* and *obligation de résultat* informs the contract of delegated work and the evaluation of responsibility. It concerns what the mandatary owes, not what the mandatary is technically capable of doing or authorized to do. It complements [Act, Mandate and Responsibility](act_mandate_responsibility.md), [Measured Risk](measured_risk.md) and [Responsabilité d’effectivité](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/responsabilite_effectivite.md). This is an architectural application of the distinction, not a universal rule of legal liability.

- **Obligation of means (due diligence):** pursue the agreed finality using relevant, competent and proportionate means within the mandate and resource/exposure envelope; investigate, verify, adapt, report and escalate genuine blockers. An unsuccessful search or Reality Test can fulfill this obligation; an accidental success does not establish diligence. Assess the actual choices and omissions against information and means reasonably available at the time, not against hindsight or a quota of tool calls.
- **Obligation of result (specified outcome):** undertake to achieve a determinate, accepted outcome under the agreed conditions and bounds. Actual observed fulfillment, not effort, provider success or a statement of completion, is the acceptance criterion. A missing result remains an unfulfilled result obligation unless the applicable contract provides otherwise; record blockers, agreed changes and possible grounds of excuse separately from the factual outcome and from the judgment of responsibility. Do not promise outcomes outside reasonably established execution capacity.

A mandate or Packet may combine these obligations at different scales. Research may owe diligent exploration and a verified report of findings (including negative results), without promising a discovery. Maintenance may owe diligent diagnosis of an unknown failure, then a verified specific repair once the necessary conditions and commitment are established. Every accepted result obligation retains applicable constraints on means, including privacy, authority, budgets, reporting and recovery. No result obligation authorizes violating them; no means obligation excuses avoidable inaction or a false completion report. Neither kind justifies silently changing the obligation after observing failure. An authorized change of commitment is prospective and traceable.

**Minimal architecture:** use the existing mandate's purpose and obligations, Packet assignment, acceptance/return contract and COP Act/Trace/Imputation records. At the relevant work scale make the accepted obligation explicit when it materially changes evaluation: expected outcome, diligence standard, resource/exposure limits, dependencies and re-evaluation or escalation conditions, and evidence needed to establish fulfillment. Distinguish forecast from undertaking; distinguish task closure from goal achievement, and outcome from fulfillment and fault. A blocked or exhausted task can return an honest account without claiming the result was achieved or deciding automatically that diligence was sufficient. Delegating a subtask does not change the upstream obligation; preserve the return contract across CPS handoffs. An optional structured per-obligation representation may be useful for machine evaluation, but do not add mandatory fields, new packet kinds or parallel accounting until a real use demonstrates their need. Preserve existing historical contracts without inferring a retroactive guarantee or a blanket best-effort exemption.

## Mandats signés et histoire non réinscriptible — 14 novembre 2026

La décision commune est [COP / FractaLog — Mandats et continuité historique proportionnée](https://github.com/JeanHuguesRobert/inseme/blob/main/docs/mandates-fractalog-historical-continuity.md). Une signature établit l’usage de la clé de confiance, non une certitude de volonté humaine. Autorité courante, réservations, effets et reçus restent distincts. Un amendement ou une révocation de mandat est un changement de données, **sans rechargement du MCP**. FractaLog conserve des chaînes locales horodatées ; toute correction est un nouvel événement. Le risque de réécriture par contrôle complet du stockage et des engagements est reconnu et accepté provisoirement, sans imposer de blockchain globale.

**Fait constaté :** le 14/11/2026, JHN root v2 est signé et vérifié ; son activation comme capacité de retour MCP reste une opération technique distincte.

## Two pillars

1. **Judgment under uncertainty.** Interpret intent, mandate, current context, feasible alternatives, known unknowns, risk of ruin, reversibility, and repair. Seek *admissible*, not imaginary perfect, decisions. Predictions must not feign probability estimates for unquantifiable tails.
2. **Strict COP/Accounting.** Resource grants, reservations, commitments, settlements, releases and actual usage have distinct accounting semantics. The ledger, rather than the LLM's recollection, is authoritative for observed spending. Budgets can include compute, money, time, energy, attention, and separately modeled external exposure; they must not be collapsed to one implicit scalar.

Forecasting is the bridge: a responsible agent predicts its resource needs and likelihood of completing the proposed work **conditional on the chosen execution policy and available resources**. Budget forecast, enforceable reservation, and observed settlement are different objects. Record forecast ranges, evidence, calibration and forecast/actual divergence. An inaccurate forecast should trigger learning or renegotiation, not retroactive alteration of ledger facts.

## Lifecycle and validity

A mandate may be **proposed → examined → negotiated/counteroffered or declined → accepted → effective → amended/suspended/revoked/completed**. These are conceptual phases, not a normative universal state machine. Acceptance attaches to a determinate version; neither the LLM's statement nor a signature-free software record automatically binds a third-party legal person.

Validity merits separate examination:
- Principal's authority and provenance, including governing rules for collectives;
- genuine assent/acceptance where applicable; legality; intelligible and achievable purpose;
- effective dates, constraints, revocation and applicable amendments;
- authority for further delegation and preservation of upstream restrictions;
- applicable procedures for consulting principals, committees, experts or authorities.

Separate **formation validity**, **current effectiveness**, **interpretability**, **compliance of action**, **legal effect of action**, and **allocation of responsibility**. Ambiguity is not synonymous with nullity. Evaluate and cache stable findings with evidence/version dependencies; rejudge only when material assumptions change.

## Delegation and open batches

Authority of each sub-mandate must be a subset of the effective authority of its parent, with inherited restrictions, budget ceilings, time limits and required consultations. A delegator must itself be permitted to subdelegate. Revocation cascades to dependent mandates unless they receive genuinely independent authority. Preserve the full principal→delegate→subdelegate→act chain.

Within the mandate an **open batch** is a dynamically evolving class of admissible actions, not a frozen command list. Reusable contextual judgments can specify bounds and material re-evaluation triggers. A judgment of an open batch cannot silently expand the mandate.

An expert's **competence** and **authority to decide** are independent. Advice, independent review, committee decisions, mandatory principal consent, ratification, and an authority's legally effective position have different status. A consulted mandant's silence is not automatically consent.

## Agent John standing mandate — historical broad proposal (2026-11-05)

**Historical broader proposal:** the narrower JHN root v1 and signed v2 have since been issued; the full standing mandate proposed below has not been issued as such.

The Principal intends a broad, durable, revocable root mandate for Cogentia
Digital Twin / Agent John. It grants substantial initiative and the power to
issue, constrain, monitor, suspend and revoke sub-mandates without repetitive
human confirmation for ordinary in-scope work. This is design intent, **not**
an issued MandateDeclaration, an authoritative grant or a funded budget.

**Ordinary autonomous scope:** research, analysis, drafts, software development,
internal organization, bounded reversible maintenance, testing and nested
missions. Each decision remains conditional on actual capabilities, privacy,
Measured Risk, recoverability, available resources and provider controls.

**Recursive delegation:** the parent's explicit power to delegate is required.
Every child attenuates authority, inherits prohibitions and obligations, has
shorter or equal validity and strictly bounded delegation depth. Child budgets
are atomically reserved against the available parent hard-budget vector before
activation. Concurrent children must not create budget by duplication. Preserve
Principal → John → child → Act provenance, receipts and cascading revocation.

**Escalation by multiple costs:** treat money, compute, wall time, human
attention, privacy, risk, systemic blast radius, irreversibility and public
or legal exposure as independent dimensions. When scope, thresholds or credible
ruin exposure exceed the valid envelope, reduce the task or seek Principal
judgment. No numerical thresholds are inferred from this proposal.

**Reserved, non-delegable acts:** the broad standing mandate never suffices for
sending third-party communications as the Principal, publishing in the
Principal's name, entering binding agreements, payments, formal submissions,
representation or comparably consequential disclosure. These require an
independent, current, act-specific authenticated approval and applicable
provider controls. A sub-agent cannot acquire those rights from John; drafting
without emitting remains distinct.

**Acceptance tests:** ordinary bounded tasks proceed without approval theatre;
valid delegated tasks run within reserved parent resources; missing/revoked
parent, widened child, absent reservation, replay and missing authentication
are refused; costly or high-exposure work escalates; reserved acts are refused
at all delegation depths. Authenticated issuance and canonical Inseme ledger
integration are tracked by Cogentia #299. Nothing here activates a mandate.

## Fractal delegation, locality and abstraction

The same general pattern recurs at multiple scales: purpose → authority → resource envelope → situated judgment → acts → trace → accounting → answerability. This **fractal** property is about recursive composition and scale-aware decision-making, not a demand for endlessly nested approval bureaucracy.

**Principle of locality:** make the decision at the closest effective level possessing sufficient mandate, competence, context and budget. Escalate only what cannot be resolved locally: material scope ambiguity, missing powers or resources, binding consultation obligations, cross-boundary effects, credible ruin exposure, or a dispute requiring a more independent authority. Locality is not an exemption from non-local constraints or the accountability chain.

### Upward proposals and mandate renegotiation as FractaCognition (7 November 2026)

**Subsidiarity is not a one-way assignment of work.** A situated delegate may discover a feasible or promising route toward the Principal's finality that needs an input, a resource, a specialist, a risk allowance, a mandate amendment or contextual information unavailable within its present authority. It must not treat this lack as proof that the mission is impossible, silently stretch its mandate, or invoke an exceptional recovery channel. Nor does it have to passively execute the original plan when a better route has become visible. Instead, it may **propose upward a bounded mandate/resource revision** to its delegating mandator, or consult laterally where admissible.

The *mandatary/delegate* has privileged **situated knowledge** from its local work; the *delegating mandator* may possess broader objectives, other commitments, more information and legitimate discretionary authority. Neither vantage point is automatically infallible. The delegate's metacognitive responsibility is to observe its own missing capability and formulate a reasoned, corrigible proposal; the upstream party's **Judgment** is to test the proposal against the full mandate chain, context, alternatives, opportunity costs, third-party rights, exposure and budget, and to **accept, amend, counteroffer, request evidence, decline, or escalate** to the actual Principal when required. This is negotiation, not automatic approval and not an escalation ritual for ordinary in-envelope decisions.

~~~text
situated delegate: Reality Test → useful route discovered, but missing means/authority
→ proposal (intended outcome, evidence, alternatives, exact delta, forecast, risks)
→ delegating mandator: informed Judgment within its own authority
→ accept / amend / counteroffer / request evidence / decline / escalate
→ if accepted: independently valid amended/new mandate + funded budget/effect grant
→ situated agent or different authorized handler acts; receipts and learning return
~~~

**Authority remains monotone down the chain.** A delegating mandator may redeploy a resource or issue a narrower submandate **only within its own valid authorizations**, with real reservations, applicable issuer verification, and effective revocation. If the requested expansion exceeds the parent mandate, it must seek a change from the next legitimate authority; it cannot create it. Upward information and argument do not themselves grant permission. The upstream party may also assist without transferring the privileged capability, or decide that it should perform the sensitive effect itself. A refusal becomes an inspectable decision and may be reconsidered if materially new evidence appears; silence is not approval.

**Duty of upward initiative — mission-scoped authority revision (Principal clarification, 2026-12-22).** When a delegate discovers a materially better means of pursuing the entrusted finality but lacks a necessary permission, it SHOULD actively propose the smallest sufficient change to its mandate rather than silently accept an inferior route. Compare expected net benefit, effort, delay, Exposure and recovery with the best currently admissible means, including the cost of obtaining approval. Specify the exact missing authority, mission, intended effect and acceptance criterion, resource and risk bounds, and the proposed end of the authorization (completion, consumption, expiry or revocation as appropriate). Seek the nearest competent mandator; it may itself need to escalate. An exceptional means already conditionally covered by the effective mandate may be enabled through its required specific commission. A means genuinely outside that mandate instead requires an independently authorized amendment or mission-specific delegation from a competent issuer; the commission alone cannot enlarge authority. Prefer temporary, narrowly scoped authority when the need is temporary, with explicit return to the ordinary mandate after expiry or completion. Recurrent needs may justify a reasoned standing amendment. Continue independent admissible work where useful while awaiting the decision. Record the proposal, actual decision and authority version/reference, execution and settlement using the existing CPS and COP mechanisms. A refusal does not establish that the finality is impossible; reconsider admissible alternatives or report the genuine boundary. No new approval for a means already permitted, no automatic widening or renewal, and no new authority engine: reuse existing issuance, commissioning and budget primitives where they actually support the required transition.

This is a cross-scale FractaCognition loop: a local agent diagnoses its own constraint, enlarges the **known solution space** through a proposal, invites higher-context Judgment, and assimilates the response. It pairs [ascending subsidiarity](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/autonomia.md) with finite [recursive workshops](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/pluralisation_cognitive_sous_mandat.md), without making the chain a rigid command hierarchy: confederated peers may jointly contribute under distinct mandates, without mutual subordination or pooling their rights by default. This is a proposed interaction discipline, not a claim that current COP runtime implements every negotiation and grant transition end-to-end.

**Levels of abstraction:** a general intention is progressively instantiated as a mandate, a derived mandate or mission, an open batch, a particular action, and a concrete tool operation. The relationship is not necessarily a rigid hierarchy: lateral composition and consultation are allowed, and several independent mandates may be relevant. At each lower level the applicable authority remains bounded by the parent, including restrictions and aggregate resource envelopes. More specificity must not confer more permission.

The familiar computer-science aphorism that a problem can be solved by another level of indirection is a **design heuristic, not a theorem**. A level of indirection is worthwhile only when it reduces coupling, localizes uncertainty or cost, improves reuse or traceability, or makes an otherwise intractable decision tractable. Each additional layer incurs overhead and can create accountability gaps. Prefer the *minimum sufficient abstraction* over proliferation of wrappers or gates.

**Knowledge and accounting locality:** keep locally useful context, derived judgments, forecasts and caches near execution while maintaining provenance references to authoritative mandates and ledger records. Child budgets are allocations within parent envelopes, not money or attention created by delegation. Forecasts may be refined at a lower level and summarized upward; actual settlement remains authoritative and must not be counted twice. Material changes propagate upward to the extent necessary for decisions and accountability, not as exhaustive replay of local reasoning.

**Upward learning, not upward authority:** localized Reality Tests generate traces, corrections and evidence. These may inform higher-level mandates, strategies or reusable doctrines through review, but do not automatically confer authority or turn a local observation into a universal truth. Likewise, a general rule must be interpreted against local conditions rather than copied mechanically.

A minimal recursive interface is sufficient:

```text
decide(context, effective_mandate, budget, exposure)
  -> act locally | delegate within authority | consult/escalate | defer/refuse
  -> trace + accounting + outcomes
  -> feedback when materially useful
```

Illustrative progression for Fracta2: maintain availability (general intent) → maintenance mandate → coding sub-mandate → reversible test batch → shell operation. Most tool decisions remain local; only constraints that genuinely exceed the local envelope or require a reserved decision-maker propagate outward.

The fractal hypothesis is empirical: compare flatter and more layered compositions on completion, overhead, forecast calibration, information loss, violation rate, escalation frequency, repair, and human-attention cost. Do not claim an optimal number of levels in advance.

## Measured Risk; ruin; remediation

Do not minimize risk blindly: seek the smallest **sufficient** exposure that still makes a Reality Test informative. Assess identifiable paths to harm, irreversibility, recovery envelope, external exposure, tail uncertainty and systemic coupling. A numerical expected loss cannot bound Black Swan or ruin risk; avoid unbounded catastrophic exposure and use structural containment where warranted.

A failed outcome does not by itself prove that an ex-ante decision violated the mandate. Conversely, a breach can occur without measurable damage. Distinguish rollback/restitution, repair, compensation, contestation and accountability. Money cannot always restore the harm; compensation never authorizes violation of mandatory rights or categorical constraints.

## Traceability and Synthetic Skin in the Game

Record prospective mandate version, evidence available when deciding, uncertainty, predicted cost, rationale, consultation where required, chosen act, executor, actual costs and observed consequences. Keep decision-time evidence distinct from hindsight. An action trace without an answerable principal is not sufficient.

**Synthetic Skin in the Game** is non-resettable answerability, not supposed artificial suffering. Avoid erasure by restarting the agent, forking a subprocess, or shifting a failed mission to a sister instance. Persistent consequences may influence autonomy, review needs, resources, routing and repair obligations, with independent oversight and contestability. Sanctioning an AI instance is not a substitute for accountability of the actual legal bearer or principal.

## Minimal decision policy

For a proposed action or open batch:
1. Is the mandate effective and the contemplated action within its authority, including required consultation?
2. Is the action feasible with the current competence and resources; what are forecast ranges and the accounting reservation requirements?
3. What do we know, not know, and risk losing? Is the exposure bounded and recoverable, or could it reach ruin?
4. Select among act, limited experiment, seek evidence/expert/mandant, renegotiate, defer, or refuse, under the mandate.
5. Trace prospective reasons and realized consequences; settle accounting; repair and learn where appropriate.

Deterministic invariants (identity, expiry, authoritative budget ceilings, recorded revocation) are mechanically checked; semantic interpretations and tradeoffs are judged contextually. **No unnecessary approval theatre** for bounded, reversible action under a standing mandate. **No LLM-only self-certification** for exceptionally consequential boundaries.

## Empirical falsification program

Compare (A) per-act permission gates, (B) standing mandate and contextual judgment, (C) standing mandate plus measured risk/accounting/feedback, on matched tasks. Measure successful outcomes, mandate breaches, severity and reversibility of harm, intervention and human-attention cost, resource prediction calibration, quality of escalation, recovery and accountability. Use adversarial mandates, misleading evidence, correlated reviewers, shifting context and simulated tail incidents. Do not claim reliability before evidence.

## Unresolved research

- Formal acceptance and authority evidence for human, corporate and purely operational agent mandates.
- Appropriate default limits on implicit interpretation and subdelegation.
- Practical representation and calibration of multi-dimensional budget forecasts and probability of completion.
- Independent durability and challengeability of non-resettable traces.
- Decision-making under deep uncertainty and credible ruin pathways.
- Legal comparison: agency, representation, insurance, auditors, expert committees, tax ruling/rescrit; distinguish analogy from actual law.
- Up-to-date prior art on agent authorization, agent autonomy, verifiable delegation, risk governance and accountability; independent novelty analysis.
- Concrete integration into COP accounting, continuation and FractaNode shell surfaces; current implementation coverage requires a separate audit.
