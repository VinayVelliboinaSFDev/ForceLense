# Chrome Web Store Listing & Security Checklist — ForceLens

## 1. Store Listing Copy

### Name (≤ 75 chars)
```text
ForceLens — Salesforce Intelligence Suite
```

### Short Description / Summary (≤ 132 chars)
```text
Explain Salesforce record access, compare users, and build test data with read-only diagnostics right beside Lightning.
```
*(121 characters)*

### Detailed Description
```text
ForceLens is a lightweight, free, and open-source Chrome extension built for Salesforce Administrators, Developers, Architects, and Security Teams. It runs alongside Salesforce Lightning as a compact icon-only edge toggle, Side Panel, or Popup — giving you clear answers without leaving your tab.

KEY FEATURES

• Record Access Explainer
Inspect why a specific user can or cannot Read, Edit, Delete, or Transfer any Salesforce record. ForceLens evaluates:
  - UserRecordAccess flags (Read, Edit, Delete, Transfer, MaxAccessLevel)
  - Object-level CRUD from Profiles and Permission Sets
  - Organization-Wide Defaults (OWD)
  - Record Ownership, Queues, Role Hierarchy, and Share Tables
  - Public Groups and ControlledByParent / Master-Detail inheritance

• User Access Diff Mode
Compare two users side-by-side to quickly spot why User A can access a record while User B cannot. Search by Name, Username, Email, Alias, or User ID (including inactive users).

• Test Data Studio
Inspect object metadata constraints, view lookup dependency flows, preview payloads with Dry-Run Mode, and generate test records safely with a built-in Production Org Guard and session rollback ledger.

• Optional AI Assistant (Bring Your Own Key or Local)
Use Chrome's built-in on-device AI, connect your own API key (Gemini, OpenAI, Anthropic), or run locally via Ollama. ForceLens never routes your data through a ForceLens backend server.

SECURITY & PRIVACY

• Strictly Read-Only Diagnostics: Access Explainer queries are validated to allow read-only SELECT statements only.
• Guarded Test Data Creation: Writes only occur when you explicitly trigger them in Test Data Studio, with Dry-Run preview and Production Org confirmation checks.
• No Third-Party Tracking or ForceLens Servers: Session tokens stay in local Chrome extension storage and communicate directly with Salesforce (or your chosen AI provider).
• Open Source: Inspect every line of code on GitHub.

NOTE: ForceLens is an independent open-source tool and is not affiliated with, sponsored by, or endorsed by Salesforce, Inc.
```

### Category
`Developer Tools`

### Single-Purpose Statement (for CWS Review)
```text
ForceLens helps Salesforce administrators and developers inspect record-level access permissions and generate constrained test records directly within their active Salesforce Lightning tabs.
```

---

## 2. Permission Justifications (for Chrome Web Store Privacy Tab)

| Permission | Justification |
| :--- | :--- |
| `storage` | Stores user preferences (floating launcher position, optional AI provider settings, Test Data Studio cache/rollback ledger) locally in Chrome. |
| `identity` | Supports optional OAuth 2.0 PKCE authentication via `chrome.identity.launchWebAuthFlow` for users who prefer External Client App sign-in. |
| `sidePanel` | Opens ForceLens directly in the Chrome Side Panel alongside Salesforce Lightning pages. |
| `activeTab` | Reads the current Salesforce Lightning URL and record context when the user activates ForceLens. |
| `tabs` | Detects active Salesforce tabs and opens full-page workspaces (Access Explainer / Test Data Studio). |
| `cookies` | Reads the Salesforce `sid` session cookie only on Salesforce domains (`*.salesforce.com`, `*.force.com`) for zero-config auto-connection, mirroring Salesforce Inspector. |

### Host Permissions Justifications
- `https://*.salesforce.com/*`, `https://*.force.com/*`, `https://*.my.salesforce.com/*`, `https://*.lightning.force.com/*`: Required to query the user's active Salesforce org REST/Tooling/UI APIs and inject the compact icon-only edge toggle on Lightning pages.
- `https://api.openai.com/*`, `https://api.anthropic.com/*`, `https://generativelanguage.googleapis.com/*`: Optional Bring-Your-Own-Key AI providers (only contacted if the user explicitly configures a key and sends a prompt).
- `http://localhost/*`, `http://127.0.0.1/*`: Optional local Ollama LLM integration (only contacted if the user explicitly selects Ollama in Settings).

---

## 3. Data Usage Disclosure (for CWS Privacy Practices)

- **Authentication information** (Salesforce session token / OAuth token): Handled locally to authenticate API requests directly to the user's own Salesforce org. Never transmitted to ForceLens servers or third-party trackers.
- **Website content** (Salesforce record IDs, object API names, metadata schemas, access flags): Read on demand while on Salesforce domains to explain record access or prepare test data blueprints.
- **Certification**:
  - Data is **not** sold to third parties.
  - Data is **not** used for purposes unrelated to the extension's core functionality.
  - Data is **not** used to determine creditworthiness or for lending purposes.

---

## 4. Security & Policy Checklist Verified

- [x] Manifest V3 (`manifest_version: 3`) with explicit `content_security_policy` (`script-src 'self'; object-src 'self'`).
- [x] Zero remote executable code (all JS/CSS bundled inside `dist/`).
- [x] Zero `eval()`, `new Function()`, `dangerouslySetInnerHTML`, `document.write()`, or `innerHTML` usage in `src/`.
- [x] `postMessage` listener in `floating-launcher.ts` validates `event.origin` against the extension's own `chrome-extension://` origin.
- [x] SOQL inputs in `searchUsers()`, `getUserById()`, and `getProfileName()` are escaped to prevent SOQL injection.
- [x] `soql-safety.ts` restricts AI-generated diagnostic queries to read-only `SELECT` statements.
- [x] Clear light-mode Salesforce-inspired icons (`16`, `32`, `48`, `128` PNG).
- [x] Non-intrusive icon-only right-edge hover toggle (Shadow DOM isolated).
- [x] Non-affiliation disclaimer included for Salesforce trademark compliance.

---

## 5. Store Display Assets (`store-assets/`)

- `store-assets/store-01-access-explainer.png` — Screenshot 1 (1280×800): Record Access Explainer
- `store-assets/store-02-test-data-studio.png` — Screenshot 2 (1280×800): Test Data Studio
- `store-assets/store-promo-tile.png` — Small Promo Tile (440×280)
- `public/icons/icon128.png` — Store Icon (128×128)
