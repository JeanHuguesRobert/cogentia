---
document_role: "operational"
document_kind: "documentation"
visibility: "public"
lifecycle_state: "active"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "documentation"
classification_confidence: "medium"
---

# Multi-Agent Decorrelated Adversarial Review Engine Master Plan 📜🤖🛡️
**Architectural Blueprint for Multi-Model Adversarial Audits & Local CLI Router Interoperability**

> **Goal**: Establish a robust, multi-agent decorrelated review pipeline (`node scripts/run-decorrelated-reviews.js`) that enforces the *Protocole Minimal de Revue Ciblée* ([`review_protocol.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/review_protocol.md)). This pipeline dispatches paper drafts to independent AI models (**Grok**, **Claude**, **Kimi**, **ChatGPT**) via both local CLI launchers (`grok.bat`, `kimi.bat`, `claude-anthropic.bat`) and the **Magistral AI Router Boundary**, collecting standalone 9-point critique files and serving a Human Decision Integration Report for author arbitration.

---

## Extension to ongoing Twin work — Principal direction, 2026-12-09

The Principal wants to connect their own Claude account (Anthropic) to John
soon, alongside their existing ChatGPT interface. The initial preferred
role of Claude is to **comment on work primarily carried out with ChatGPT**.
This extends the Redactor/Reviewer method from documents to research,
architecture, implementation, operational evidence and other governed work.
It is a role allocation within the same Personal Twin, not a second Twin,
not a permanent model-specific capability restriction and not a requirement
for every act to be approved by two models.

Initial proposal for the workflow: the primary working agent records a
versioned result or checkpoint; the Reviewer receives a bounded, attributable
review packet referencing the objective, relevant sources, change and actual
evidence. It returns independently reasoned findings, questions, alternative
approaches or no findings. The working agent assimilates actionable critique,
records dispositions and verifies corrections. The Principal arbitrates
substantive decisions that require human authority. The Reviewer role itself
confers no authority to alter the reviewed source or execute external effects.
Different model families may improve decorrelation; actual independence and
useful review yield must be evaluated rather than assumed. Do not make
routine reviews a blocking gate or produce comments merely to fill a report.

The first Reality Test should be the Principal's own Claude conversational
account independently enrolled through the unified MCP identity path, then
one useful review of a real, versioned work checkpoint. The two interfaces
resolve to the same Principal and TwinRoot, with independently attributable
connection and agent identities and applicable mandates. Reuse the existing
Reviewer contract (`prompts/reviewer.md`), COP continuations and review
artifacts; do not create a parallel memory or orchestration system. The
first review may be initiated manually from Claude; autonomous dispatch and
recurring review are later extensions, not implied by connecting the account.

OAuth integration belongs to [#325](https://github.com/JeanHuguesRobert/cogentia/issues/325)
and independently authenticated installations to [#368](https://github.com/JeanHuguesRobert/cogentia/issues/368),
with the multi-agent Twin gateway in [#342](https://github.com/JeanHuguesRobert/cogentia/issues/342).
The 4 December checkpoint records a Claude OAuth client candidate but not
verified live enrollment. No Claude connection, review execution or expanded
mandate is claimed by this design note.

---

## 🏛️ Architecture Overview

```mermaid
flowchart TD
    Trigger["Target Document<br>(e.g. louis_pouzin_datagram_pioneer.md)"] --> Router["Multi-Agent Review Dispatcher<br>(node scripts/run-decorrelated-reviews.js)"]
    
    Router --> Mode1["Tier 1: Magistral AI Router<br>(HTTP API http://127.0.0.1:8880)"]
    Router --> Mode2["Tier 2: Headless Local CLI Subprocesses<br>(grok.bat, kimi.bat, claude-anthropic.bat)"]
    Router --> Mode3["Tier 3: Standalone Decorrelated Engine<br>(review_protocol.md Audit Format)"]
    
    Mode1 --> ModelGrok["Grok-4.5 / Grok-3<br>(Adversarial Risk & Symmetry)"]
    Mode1 --> ModelClaude["Claude 3.7 Sonnet<br>(Structural Epistemic & Logic)"]
    Mode1 --> ModelKimi["Kimi-K3 / ChatGPT<br>(Historical OSINT & 1M-Token Context)"]
    
    Mode2 --> ModelGrok
    Mode2 --> ModelClaude
    Mode2 --> ModelKimi
    
    ModelGrok --> RevGrok["research/reviews/review_grok_*.md"]
    ModelClaude --> RevClaude["research/reviews/review_claude_*.md"]
    ModelKimi --> RevKimi["research/reviews/review_chatgpt_*.md"]
    
    RevGrok --> IntegrationReport["research/reviews/integration_report_*.md"]
    RevClaude --> IntegrationReport
    RevKimi --> IntegrationReport
    
    IntegrationReport --> HumanAuthor["Human Author Arbitration<br>(Jean-Hugues Robert)"]
```

---

## 📋 4-Phase Implementation Breakdown

### Phase 1: Review Protocol Enforcement & Artifact Separation
- **Objective**: Ensure that papers remain pure source documents (`source.md`) and that critiques are generated as separate, un-merged standalone files.
- **Deliverables**:
  - `barons-Mariani/research/reviews/review_grok_<doc>.md`
  - `barons-Mariani/research/reviews/review_claude_<doc>.md`
  - `barons-Mariani/research/reviews/review_chatgpt_<doc>.md`
  - `barons-Mariani/research/reviews/integration_report_<doc>.md`

---

### Phase 2: Local CLI Launcher Interoperability
- **Objective**: Enable non-interactive execution of local AI command-line launchers installed on the workstation.
- **Launcher Suite**:
  - 🤖 `grok.bat` (`xai/grok-4.5`)
  - 🌙 `kimi.bat` (`moonshotai/Kimi-K3` - 1M token context)
  - 🧠 `claude-anthropic.bat` / `claude-zai.bat` (`anthropic/claude-3-7-sonnet`)
  - ♊ `gemini.bat` (`google/gemini-1.5-pro`)
  - 🔮 `glm.bat` / `muse.bat`
- **Execution Mechanism**: Non-interactive `execFileSync` wrapper passing review prompts with proper stdin handling to avoid TTY raw mode errors.

---

### Phase 3: Magistral AI Router Boundary Integration
- **Objective**: Connect to the Magistral AI Router (`http://127.0.0.1:8880`) when active, leveraging unified OpenAI-compatible chat completion endpoints (`/v1/chat/completions`).
- **Features**: Zero-secret header sanitization, model capability routing, and automatic RAG context packing fallback.

---

### Phase 4: Rossignol Test & Human Decision Integration
- **Objective**: Enforce the Rossignol Test (*Pas de stabilisateur sans Rossignol*) and present an un-biased Integration Table to the human author.
- **Rules**:
  - The AI agents are non-decision-making reviewers.
  - Final plateau status (`release_candidate` / `published`) belongs exclusively to the human author (**Jean-Hugues Robert**).
  - Rossignol execution test scripts (`scripts/test-cognitive-datagram.js`) must validate empirical grounding.

---

## 🛠️ CLI & MCP Interface

### CLI Command
```bash
node scripts/run-decorrelated-reviews.js [--file <path>] [--use-local-launchers] [--router-url http://127.0.0.1:8880]
```

### MCP Tool Integration
Expose `cogentia_run_decorrelated_review` in `scripts/lib/cogentia-mcp-core.js` so any MCP client agent can trigger multi-agent decorrelated reviews!

---

## 🧪 Verification Matrix

| Step | Verification Criteria | Expected Outcome |
|---|---|---|
| **1. Artifact Separation** | File system check under `research/reviews/` | 3 separate review files + 1 integration report |
| **2. Local CLI Launchers** | `execFileSync` on local `.bat` launchers | Clean non-interactive model execution |
| **3. Magistral Router** | HTTP check on `http://127.0.0.1:8880` | Clean chat completions with zero secret leaks |
| **4. Human Arbitration** | `integration_report_*.md` generation | Unfilled decision table reserved for human author |
