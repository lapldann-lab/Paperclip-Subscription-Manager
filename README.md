# Paperclip Subscription Manager

Independent local macOS tooling for managing explicitly authorized Codex profiles, reading provider usage and generating fixed Paperclip assignments. Apache-2.0. Experimental v0.4.0; not affiliated with OpenAI or Paperclip.

## Scope

| Version | Implemented | Validation outstanding |
|---|---|---|
| 0.1 | Named profiles, official login/status/logout, Keychain-only configuration | Real Keychain isolation and concurrent distinct profiles |
| 0.2 | Read-only Codex app-server usage, duration-based windows, reset dates/credits, cache and unknown/stale states | Signed-in CLI compatibility |
| 0.3 | Loopback dashboard, profile creation, usage refresh, assignment forms | Browser usability and native Paperclip plugin integration |
| 0.4 | Immutable company-scoped agent/project assignments, conflict rejection, manual adapter configuration export and session ledger | Actual Paperclip application, runner-enforced session binding and end-to-end testing |

No automatic switching between subscription identities, quota bypass, or automatic redemption of reset credits. Use authorized provider capacity and comply with applicable terms.

## Requirements

macOS, Node.js 22+, officially installed Codex CLI, local Paperclip legacy Codex adapter with external CODEX_HOME support. Dedicated trusted macOS user, FileVault, no remote access to the dashboard. No npm dependencies.

```sh
npm test
node src/cli.mjs init business-01
node src/cli.mjs login business-01
node src/cli.mjs status business-01
node src/cli.mjs usage business-01
node src/cli.mjs dashboard
```

Open http://127.0.0.1:4319 on the host. For another authorized account, initialize a distinct profile and sign in before creating bindings. The dashboard shows only configuration status; verify authentication with the CLI status command. Do not bind a profile until you have verified its actual account identity manually. Usage refresh is manual, cached in memory for two minutes, and may be unknown or stale; no missing window is inferred. Reload the page to update displayed age/state. The profile configuration intentionally rejects plaintext auth.json.

## Paperclip configuration

Use real Paperclip IDs, not display names. For example (replace all IDs):

```sh
node src/cli.mjs bind company-1 project project-1 business-01
node src/cli.mjs resolve company-1 agent-1 project-1
node src/cli.mjs session company-1 agent-1 project-1 actual-session-id
node src/cli.mjs bindings
```

Resolve outputs a JSON adapterConfig and pins the agent permanently. Review and merge those fields into the existing agent configuration manually, preserving unrelated settings. Use the classic local codex_local adapter with CLI engine, not the experimental paperclip_runner. Remove conflicting inherited credentials and provider overrides. Keep the sandbox/approval guard enabled. Test a new non-production agent first.

Agent and project bindings must agree when both exist. The session ledger records the actual session ID supplied by the operator and rejects conflicting reuse. It does NOT intercept Paperclip or independently prove which account an external runner uses. Do not resume a session under a different identity. This release intentionally does not write to Paperclip's API or dynamically switch profiles. Use a new agent/session for changes. CLI login/logout is blocked for already bound profiles; account recovery/revocation must be managed explicitly outside this MVP. Do not share one profile across parallel agents until validated.

## Security and production gate

Local data lives in ~/.paperclip-subscriptions; no secrets are intentionally read, stored or exported by the manager. Codex owns Keychain credentials. Local same-user processes and other local users with access to the loopback dashboard are outside the trust boundary; do not expose its port on Tailscale, a reverse proxy or a shared host. Host checks, same-origin mutation checks and a per-process request token mitigate browser cross-origin attacks, not untrusted local users. Binding files are immutable through the tool, not tamper-proof against the filesystem owner.

Before use with production tasks, confirm that two actual Codex logins remain distinct in Keychain, that usage belongs to the expected identity, that logout only affects its target, that Paperclip preserves external CODEX_HOME, and that concurrent distinct profiles and session continuity work. Use separate authorized test agents. Stop on any mismatch. An offline CI pass does not establish these properties.

Protocol references:
- [Codex app-server protocol](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md)
- [Rate-limit response schema](https://github.com/openai/codex/blob/main/codex-rs/app-server-protocol/schema/json/v2/GetAccountRateLimitsResponse.json)
- [Paperclip classic Codex adapter](https://docs.paperclip.ing/reference/adapters/codex/)

Gemini and Grok are deferred. No provider credentials or real organization metadata should ever be committed to this public repository.
