# Privacy Policy — ForceLens

**Effective Date:** December 28, 2026  
**Extension:** ForceLens — Salesforce Intelligence Suite  
**Source Code:** https://github.com/VinayVelliboinaSFDev/ForceLense

ForceLens is a free, open-source Chrome extension designed to help Salesforce administrators, developers, and architects inspect record-level access permissions and generate constrained test records inside their own Salesforce orgs.

We respect your privacy and built ForceLens to operate directly between your browser and your Salesforce org—**with no ForceLens backend servers, no analytics, and no tracking.**

---

## 1. Data We Access

When you actively use ForceLens on Salesforce pages, the extension accesses:

- **Authentication Information:** Your active Salesforce session cookie (`sid`) on Salesforce domains (`*.salesforce.com`, `*.force.com`) or optional OAuth 2.0 tokens when you explicitly connect via an External Client App. This is used solely to authenticate API requests from your browser directly to your own Salesforce org.
- **Salesforce Context & Metadata:** The active Salesforce Lightning URL, record ID, object API name, sharing/access flags, and object metadata schemas needed to explain record access or prepare test data blueprints.
- **User Preferences & Local State:** Your floating toggle position, optional AI provider configuration (including any API key you choose to supply), cached metadata profiles, and Test Data Studio rollback ledger.

---

## 2. How Data Is Stored & Used

- **Local Storage Only:** Session tokens, preferences, caches, and optional user-provided API keys are stored locally in your browser using Chrome extension storage (`chrome.storage`).
- **Direct API Communication:** All Salesforce queries are sent directly from your browser to your own Salesforce org.
  - Record Access Explainer diagnostics are strictly read-only (`SELECT` queries only).
  - Test Data Studio writes only occur when you explicitly trigger record creation or rollback.
- **Optional AI Providers:** ForceLens does **not** send your data to any AI service by default. If you explicitly configure an external AI provider (OpenAI, Anthropic, Google Gemini) with your own API key, prompts containing only the context you request are sent directly from your browser to that provider under their respective privacy policy. If you select local Ollama, requests stay on your machine (`localhost` / `127.0.0.1`).
- **Local Anonymization:** When seeding test records from an existing record ID, sensitive fields (names, emails, phones, addresses) are anonymized locally in browser memory before preparing blueprints.

---

## 3. Data We Do NOT Collect or Share

ForceLens does **not**:
- Collect, store, or transmit your data to any ForceLens server or developer server.
- Sell, rent, or transfer user data to third parties.
- Use advertisements, analytics trackers, or telemetry scripts.
- Use user data for purposes unrelated to the extension's core Salesforce functionality, or for creditworthiness/lending decisions.

---

## 4. Chrome Permissions Summary

- `activeTab` & `tabs`: Identify the active Salesforce Lightning tab and open ForceLens workspace tabs.
- `cookies`: Read the active Salesforce `sid` cookie on Salesforce domains only for zero-config auto-connection.
- `identity`: Support optional OAuth 2.0 PKCE login.
- `sidePanel`: Display ForceLens alongside Salesforce Lightning in Chrome's Side Panel.
- `storage`: Persist local settings, optional API keys, metadata cache, and rollback ledger.

---

## 5. User Control & Data Removal

You can disconnect your session, clear cached data, or remove optional AI keys at any time inside ForceLens Settings. Uninstalling the ForceLens extension immediately deletes all locally stored extension data from Chrome.

---

## 6. Changes to This Policy

Updates to this privacy policy will be published in this repository with an updated effective date.

---

## 7. Contact

If you have questions about this privacy policy or ForceLens security practices, please open an issue on GitHub:  
https://github.com/VinayVelliboinaSFDev/ForceLense/issues
