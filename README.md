# ForceLens — Salesforce Access Evaluation & Security Intelligence Companion

> **100% Free & Open-Source** | Chrome Extension (Manifest V3) | React 19 • TypeScript • Vite • Tailwind CSS

**ForceLens** is an evidence-backed browser companion engineered for Salesforce Administrators, Certified Technical Architects (CTAs), Developers, and Security Engineers. Embedded directly alongside Salesforce Lightning in the Chrome Side Panel or Popup, ForceLens explains **why a selected user can or cannot view, edit, or delete a specific record, object, or field** — with zero manual guesswork, zero speculative hallucinations, and zero Connected App friction.

---

## 🌟 Core Capabilities & Features

### 1. Instant Session Auto-Detection & Frontdoor Session URL

- **Salesforce Inspector-Style Cookie Hook**: Automatically detects and hooks into your active Salesforce session using Chrome session cookies — **no Connected App or OAuth configuration needed**!
- **User Profile & Clean Session Identity**:
  - Displays the active user's **Full Name** (e.g. `Alex Rivera`) next to the user icon badge in the header.
  - Hovering over the user badge reveals the exact **Salesforce Username** (e.g. `alex@example.com`).
- **Silent 1-Click Frontdoor Session URL Copy**: Generates and copies the direct session frontdoor URL with one click:
  ```text
  {baseurl}/secur/frontdoor.jsp?sid={ORG ID}{Session Id}
  ```

  - Copies silently to the clipboard with zero blocking alerts.
  - Instant visual confirmation via an emerald **Copied!** state and floating tooltip.
  - Accessible directly from the header and inside the Salesforce & OAuth Settings tab.
- **Enterprise OAuth 2.0 PKCE Fallback**: Built-in OAuth 2.0 Authorization Code flow with Proof Key for Code Exchange (PKCE) for environments requiring dedicated External Client Apps.

---

### 2. Live Record Context & Dynamic Record Type Detection

- **Real-Time Context Extraction**: Automatically parses active Lightning record page URLs (`/lightning/r/{ObjectApiName}/{RecordId}/view`) across tab switches and Lightning SPA navigation.
- **Dual-Layer Record Type & Name Resolution**:
  - **Deep Shadow DOM Scraping**: Traverses open and shadow DOM trees to locate record type fields, compact layout highlights, and Lightning layout items.
  - **REST API Auto-Resolution**: When connected, automatically queries the Salesforce SObject REST API (`/services/data/v60.0/sobjects/{Object}/{Id}`) in the background to resolve the true `RecordType.Name` even if the field is not exposed on the visible Lightning layout!
  - Accurately highlights the **Record Type Name** (e.g., `● Record Type: Enterprise Escalation`) in a distinct purple badge directly in the **Executive Summary Banner** alongside record name and object, as well as in the Record Context Card.
- **Manual Override Mode**: Click **Change** to specify any 15 or 18-character Salesforce Record ID, Object API Name, and optional Record Type Name manually to analyze records across any sandbox or scratch org.

---

### 3. Unified Sharing Architecture & Access Provenance

ForceLens implements a consolidated, non-redundant **Sharing Architecture & Access Provenance** engine that pairs evaluated sharing rules directly with share table evidence:

```
  Tier 1: Administrative Bypasses
  └── Modify All Data / View All Data & Object Modify All / View All
        │
  Tier 2: Organization-Wide Defaults (OWD)
  └── Public Read/Write or Public Read Only baseline grants
        │
  Tier 3: Record Ownership & Queue Membership
  └── Direct OwnerId or Queue Ownership resolved via GroupMember
        │
  Tier 4: Role Hierarchy & Management Chain
  └── Direct & indirect manager traversal above record owner
        │
  Tier 5: Explicit Share Tables (Standard & Custom __Share)
  └── Manual, Sharing Rule, Apex, and Implicit Parent/Child Shares
        │
  Tier 6: Public Groups & Queues (Recursive Resolution)
  └── Traverses nested Public Group and RoleAndSubordinates trees
        │
  Tier 7: ControlledByParent & Master-Detail Inheritance
  └── Traverses parent objects (e.g., CaseComment ➔ Case, OrderItem ➔ Order)
```

- **Consolidated Architecture Overview**: Unified card presenting OWD Baseline, Verified Share Rows count, Active Caps/Blockers, and the Primary Access Grant with its step-by-step resolution path.
- **Evaluated Sharing Grants & Share Table Evidence**: Merged single view linking each evaluated grant to its corresponding `Share` table row, stage badge, RowCause, entity ID, and resolved membership path—eliminating confusing duplicate cards.
- **Active Access Blockers & Caps**: Identifies contradictory permissions (e.g. `EDIT Blocked: Object CRUD (Read-Only Profile) caps write capability even though record-level sharing grants Read/Write`).

---

### 4. User Access Diff Mode (Side-by-Side Comparison)

_"Why can User A see this record, but User B cannot?"_

- Select User A and search any User B live in your Salesforce org.
- Comparative matrices structured with structural security evidence first:
  1. **Record-Level Access Verdict**: `HasReadAccess`, `HasEditAccess`, `HasDeleteAccess`, `HasTransferAccess`, and `MaxAccessLevel`.
  2. **Object-Level CRUD Matrix**: Read, Create, Edit, Delete, View All, and Modify All permissions.
  3. **Sharing Root Cause Breakdown**: Direct contrast of why each user receives or is denied access.
  4. **Diff Copilot (At Bottom)**: AI Access Discrepancy & Root Cause Summary positioned right below the comparison matrices for seamless, contextual AI root cause analysis.

---

### 5. AI Security Copilot & Interactive Multi-Turn Chat

Powered by a flexible **Dual-Tier AI Architecture**:

- **Tier 1 (Zero-Setup / 100% Free)**:
  - **Chrome Built-in AI**: Uses on-device Gemini Nano inside Google Chrome with zero API keys and zero cost.
  - **1-Click Launchers**: Formats rich CTA-grade prompt payloads with one click to open in ChatGPT, Claude, Microsoft Copilot, or Google Gemini.
- **Tier 2 (Enterprise & Custom BYOK)**:
  - **Google Gemini API**: Native Gemini 1.5 Pro / Flash.
  - **Local Ollama**: 100% private, on-premise LLMs (`llama3.2`, `mistral`, `codellama`) for air-gapped, HIPAA, or strict SOC2 compliance.
  - **OpenAI & Anthropic Claude**: BYOK integration for GPT-4o, Claude 3.5 Sonnet, etc.
- **Structured Visual Output Cards**:
  - 🎯 **Card 1: Executive Access Scorecard**: Clean visual matrix with status badges (`🟢 GRANTED`, `🔴 DENIED`).
  - ⛓️ **Card 2: Visual Provenance Chain**: Step-by-step breadcrumb tiles tracing User ➔ Group/Role ➔ Share Table ➔ Record Access.
  - ⚠️ **Card 3: Discrepancy & Blocker Callout**: Root-cause intersection analysis.
  - 🛠️ **Card 4: Administrator Remediation Tile**: Concrete, 2-step Salesforce Setup click-paths to fix access issues.
- **Agentic Live Read-Only Salesforce Query Loop**: The AI Copilot can emit read-only SOQL queries (`[SALESFORCE_QUERY: SELECT ...]`), automatically validated by `soql-safety.ts`, to inspect live metadata and security configuration during multi-turn chat.

---

### 6. In-Page Right-Edge Hover Launcher & Full-Page Feature Tabs

- **Draggable Right-Edge Tab**: Whenever any Salesforce page is open, ForceLens injects an isolated Shadow DOM **ForceLens** hover tab docked to the right edge of the viewport that can be dragged vertically and remembers its position (`fl_floating_btn_top`).
- **Hovering Hub Drawer (`hub.html`)**: Clicking the right-edge tab slides open a hovering hub over the Salesforce page displaying the ForceLens header, active org/session details, detected record context, and one-click feature buttons.
- **Dedicated Full-Page Workspaces (`app.html`)**: Clicking **Record Access Explainer** or **Test Data Studio** in the hovering hub opens that feature in a dedicated full-page browser tab with shared org and record context.

---

### 7. Test Data Studio (5-Layer Metadata Intelligence & Composite Graph Builder)

Built for Salesforce Admins, Developers, and QA Engineers to synthesize rule-compliant test records without blind DML failures:

- **5-Layer Metadata & Logic Discovery**:
  1. **Layer 1 — Schema, Picklists & Security Context**: Evaluates `SObjectDescribe`, UI API RecordType picklists, `validFor` dependent picklist bitmasks, `Organization.IsSandbox`, and user `CustomPermission` bypasses (`SetupEntityAccess`).
  2. **Layer 2 — Parent Dependencies & Reference Models**: Maps required Lookup and Master-Detail fields, polymorphic references, and State/Country picklists.
  3. **Layer 3 — Declarative Automation**: Inspects active `ValidationRule` formulas (`ISNEW()`, `ISBLANK()`, `$Permission.*` bypasses) and active record-triggered `Flow` entry filters & `customErrors` via Tooling API.
  4. **Layer 4 — Programmatic Apex Intelligence**: Scans active `ApexTrigger` and linked `ApexClass` handlers (via `MetadataComponentDependency`) for `.addError()` guards, Custom Settings, Custom Metadata, and secondary junction dependencies (`AccountContactRelation`, `OpportunityContactRole`, `PricebookEntry`).
  5. **Layer 5 — Parent Roll-Up Cascade Analysis**: Inspects Master-Detail parent Validation Rules to prevent post-insert Roll-Up Summary failures.
- **Two-Tab Studio Workflow**:
  - **Record Builder (Tab 1)**: Interactive blueprint editor with color-coded `RuleBadges` (`REQ`, `VR`, `FLOW`, `APEX`, `LOOKUP`), filter-aware **LookupDependencyPill** (`Auto-Create` vs `Pick Existing`), **Parent Readiness Checker** (detects missing parent fields before insert), **Seed from Reference ID** with local in-memory PII anonymization, count stepper (`1–5`), and **Enforce Rules (Ignore Bypass)** toggle.
  - **Record Creation Flow (Tab 2)**: Hidden until `BLUEPRINT_READY`, presenting a 4-card visual roadmap (*Environment & User Gatekeepers*, *Parent & Junction Dependency Chain*, *Target Object Assembly*, *Post-Create Cascade & Live Attempt Log*).
- **Atomic Composite Graph & Self-Healing DML**:
  - Executes parent, junction, and target records atomically via `/services/data/{version}/composite/graph` (plus two-step `PATCH` transitions for `ISNEW()` lifecycle traps).
  - **Self-Healing Retry Loop (Up to 3 Retries)** automatically patches `FIELD_CUSTOM_VALIDATION_EXCEPTION`, `REQUIRED_FIELD_MISSING`, `FIELD_FILTER_VALIDATION_EXCEPTION`, and `CANNOT_INSERT_UPDATE_ACTIVATE_ENTITY` failures and logs every recovery step in the **Self-Healing Execution Drawer**.
  - Supports **Dry-Run Mode**, **Production Org Guard** (`CONFIRM-CREATE` gate when `IsSandbox == false`), `chrome.storage.local` profile caching (`fl_tds_profile_*`), and **One-Click Reverse-Order Session Rollback** (`fl_tds_sessions_*`).

---

## 🏛️ Architecture & Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          FORCELENS ARCHITECTURE MATRIX                          │
└─────────────────────────────────────────────────────────────────────────────────┘

 1. Live Session & Context Hook
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │ Active Tab Session Cookie │     │ Lightning URL & DOM Parse │
    │                           │     │ Record ID + Record Type   │
    └─────────────┬─────────────┘     └─────────────┬─────────────┘
                  │                                 │
                  ▼                                 ▼
 2. Multi-Dimensional Evidence Collection (api-client.ts)
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │ UserRecordAccess API      │     │ Object Describe & CRUD    │
    │ (Read/Edit/Delete/All)    │     │ Profile & PermSetGroups   │
    └─────────────┬─────────────┘     └─────────────┬─────────────┘
                  │                                 │
                  ▼                                 ▼
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │ Share Tables & Queues     │     │ Field-Level Security (FLS)│
    │ (Recursive Group Members) │     │ FieldPermissions REST API │
    └─────────────┬─────────────┘     └─────────────┬─────────────┘
                  │                                 │
                  └────────────────┬────────────────┘
                                   ▼
 3. Deterministic Access Evaluation Engine (sharing-evidence.ts)
    ┌─────────────────────────────────────────────────────────────┐
    │ • Evaluates Tiers 1-7 in Salesforce kernel execution order  │
    │ • Formats Primary Access Grant & Access Grant Pathway       │
    │ • Calculates Active Access Blockers & Caps                  │
    └──────────────────────────────┬──────────────────────────────┘
                                   │
                                   ▼
 4. AI Copilot Dispatcher & Interactive Chat (ai-service.ts)
    ┌─────────────────────────────────────────────────────────────┐
    │ Chrome Nano  •  Gemini API  •  Ollama Local  •  Claude/GPT │
    │ └── Verified Evidence Grounding (Zero Hallucination)        │
    │ └── Read-Only SOQL Agentic Loop (Strictly Safe SELECTs)     │
    └──────────────────────────────┬──────────────────────────────┘
                                   │
                                   ▼
 5. Rich Presentation Layer (SidePanelApp & PopupApp)
    ┌─────────────────────────────────────────────────────────────┐
    │ • Header with 1-Click Frontdoor URL Copy                    │
    │ • Record Context Card with dynamic Record Type Badge        │
    │ • Visual Summary Card & Scorecards                          │
    │ • User Diff Matrix & Field-Level Security Tables            │
    └─────────────────────────────────────────────────────────────┘
```

---

## 🔒 Security, Safety & Privacy Guarantees

- **Strict Read-Only Diagnostics (`soql-safety.ts`)**: All Record Access Explainer diagnostics and AI Copilot SOQL queries are strictly read-only (`SELECT` only; mutation keywords are rejected by `soql-safety.ts`).
- **Guarded Test Data Studio Writes**: Test Data Studio only executes DML (`POST /composite/graph`, `PATCH`, or reverse-order rollback `DELETE`) when explicitly triggered by the user, with **Dry-Run Mode** preview and a **Production Org Guard** (`IsSandbox == false` warning banner + `CONFIRM-CREATE` modal).
- **Local PII Anonymization & Metadata-Only AI**: When seeding from an existing record ID, sensitive user fields (names, emails, phones, addresses) are anonymized locally in browser memory, and only structural metadata constraints (`ConstraintProfile`) are passed to AI synthesizers.
- **Zero Token Leakage**: Stored session cookies and OAuth access tokens reside purely in isolated Chrome extension storage. Credentials are never written to logs or transmitted in AI prompts.
- **Local AI Privacy**: Support for local Ollama instances ensures that security diagnostics and metadata can remain entirely on your local machine without external internet transmission.

---

## 🚀 Quick Start Guide

### Load Extension in Google Chrome

1. Clone this repository:
   ```bash
   git clone https://github.com/VinayVelliboinaSFDev/ForceLense.git
   cd ForceLense
   ```
2. Install dependencies and build the extension bundle (if building from source):
   ```bash
   npm install
   npm run build
   ```
3. Open Google Chrome and navigate to `chrome://extensions/`.
4. Enable **Developer mode** via the toggle switch in the top right.
5. Click **Load unpacked** and select the `dist/` directory in this repository.
6. Open any Salesforce Lightning page.
7. Use the draggable **ForceLens** hover tab on the right edge of the Salesforce page to open the Quick Hub and launch **Record Access Explainer** or **Test Data Studio** in a new workspace tab (or use the Chrome toolbar popup / Side Panel).

---

## 📁 Repository Structure

```
ForceLense/
├── app.html                   # Full-page feature workspace HTML entrypoint
├── hub.html                   # Hovering drawer Quick Hub HTML entrypoint
├── popup.html                 # Chrome Toolbar Popup HTML entrypoint
├── sidepanel.html             # Chrome Side Panel HTML entrypoint
├── dist/                      # Production Chrome MV3 extension bundle
│   ├── manifest.json          # Chrome extension manifest (MV3)
│   ├── background.js          # Service worker for tabs and sessions
│   ├── content.js             # Content script for record detection & hover launcher
│   └── assets/                # Optimized application bundles
├── public/                    # Extension icons and static manifest
├── src/
│   ├── ai/                    # Multi-provider AI Copilot engine
│   │   ├── ai-service.ts      # Dispatcher for Chrome Nano, Gemini, Claude, Ollama
│   │   ├── ai-store.ts        # Persistent provider configurations
│   │   └── ai-types.ts        # Multi-turn chat message models
│   ├── analyzers/             # Access evaluation & evidence engines
│   │   ├── sharing-evidence.ts# Deterministic access evaluation pipeline
│   │   ├── orchestrator.ts    # Central analysis coordinator
│   │   ├── record-access.ts   # UserRecordAccess query client
│   │   ├── object-permissions.ts # Profile & PermissionSet CRUD calculator
│   │   ├── field-permissions.ts  # Field-Level Security (FLS) analyzer
│   │   └── narrative-generator.ts# Provenance summaries & verdicts
│   ├── app/                   # Full-page feature router (Access Explainer & Test Data Studio)
│   │   ├── main.tsx
│   │   └── FeaturePageApp.tsx
│   ├── auth/                  # Session auto-detection & OAuth PKCE
│   │   ├── salesforce-session.ts # Cookie extractor & frontdoor URL generator
│   │   ├── oauth.ts           # PKCE OAuth 2.0 implementation
│   │   └── token-store.ts     # Secure token storage helper
│   ├── components/            # Shared React UI components
│   │   ├── AccessExplainerWorkspace.tsx # Reusable Record Access Explainer workspace
│   │   ├── Header.tsx         # Top bar with Copy Frontdoor Session URL
│   │   ├── RecordContextCard.tsx # Record context with Record Type Badge
│   │   ├── SharingEvidenceList.tsx # Access Evaluation & Provenance cards
│   │   ├── NarrativeSummaryCard.tsx # Executive summary verdict
│   │   ├── UserDiffView.tsx   # Side-by-side user comparison matrix
│   │   ├── RichAiResponseView.tsx  # Cards 1-4 visual response renderer
│   │   ├── SettingsModal.tsx  # Credentials, Session URL & AI settings
│   │   └── ConnectModal.tsx   # Org connection modal
│   ├── content/               # Lightning DOM detector & right-edge hover launcher
│   │   ├── floating-launcher.ts # Shadow DOM draggable right-edge tab & hub drawer
│   │   ├── record-detector.ts # URL and DOM record type parser
│   │   └── content.ts         # Active tab DOM observer
│   ├── features/
│   │   └── test-data-studio/  # Test Data Studio module (Phases 1 & 2)
│   │       ├── TestDataStudioWorkspace.tsx
│   │       ├── components/    # StudioHeaderBar, RecordBuilderTab, RecordCreationFlowTab, etc.
│   │       ├── services/      # 5-layer inspector, dependency graph, readiness, synthesizer, executor
│   │       ├── store/         # Profile cache & session rollback ledger
│   │       ├── types/         # ConstraintProfile, RecordBlueprint, StudioSession types
│   │       └── mock/          # Demo/Mock mode fixtures
│   ├── hub/                   # In-page hovering Quick Hub drawer UI
│   │   ├── main.tsx
│   │   └── HubApp.tsx
│   ├── salesforce/            # Salesforce REST, Tooling, UI & Composite Graph API client
│   │   ├── api-client.ts      # REST, Tooling, UI API, Composite Graph & Collections client
│   │   ├── soql-safety.ts     # Read-only query sanitizer
│   │   └── types.ts           # Salesforce SObject & Composite Graph interfaces
│   ├── sidepanel/             # Chrome Side Panel entrypoint
│   └── popup/                 # Chrome Popup entrypoint
├── tests/                     # Unit & integration test suite
├── package.json
└── vite.config.ts
```

---

## 📄 License

ForceLens is open-source software licensed under the [MIT License](LICENSE).
