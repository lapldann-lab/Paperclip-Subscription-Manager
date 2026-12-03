# Paperclip Subscription Manager

Independent macOS control plane for explicitly authorized Codex, Gemini CLI and Grok Build profiles, provider-reported Codex usage and fixed Paperclip assignments. Apache-2.0. Experimental v0.9.0 candidate, not affiliated with Paperclip or any provider.

## Current capabilities and limits

| Phase | Code present | Validation / gap |
|---|---|---|
| 0.1 | Codex named profiles, login/status/logout, Keychain-only configuration | Actual Keychain identity isolation |
| 0.2 | Codex rate-limit RPC, reset dates/credits, cache and unknown/stale | Signed-in CLI schema and quota ownership |
| 0.3–0.4 | Local dashboard, fixed company/agent/project assignment and session ledger | Native UI and runner-enforced binding not shipped |
| 0.5 | Gemini CLI profile home and interactive login | Real login, secure provider storage, Paperclip adapter compatibility |
| 0.6 | Grok Build home and official device-code login | Real subscription eligibility, storage and adapter compatibility |
| 0.7 | Provider-aware adapter export, read-only preflight and explicit revision-guarded API apply | Live API compatibility and Runner migration |
| 0.8 | Multi-provider dashboard, sanitized local activity log, diagnostics | Browser/host validation; no protected central audit |
| 0.9 | Versioned user-local install/rollback/launcher uninstall, CI smoke test, security review | Actual macOS installation and full end-to-end release gate |

No cross-account retry or automatic quota bypass. No automatic credit redemption. No automated quota figures for Gemini/Grok; the UI reports unknown rather than inventing data.

## Start

Requires macOS, Node.js 22+, officially installed provider CLIs, and the matching classic local Paperclip adapter. Run as an ordinary trusted OS user with FileVault, never sudo.

```sh
npm test
node src/cli.mjs doctor
node src/cli.mjs init business-01
node src/cli.mjs login business-01
node src/cli.mjs status business-01
node src/cli.mjs usage business-01
node src/cli.mjs init gemini:research-01
node src/cli.mjs login gemini:research-01
node src/cli.mjs init grok:research-02
node src/cli.mjs login grok:research-02
node src/cli.mjs dashboard
```

Open http://127.0.0.1:4319 on the host. Gemini opens the official interactive CLI; choose the authorized Google account and exit after login. Grok uses official device-code authentication. Check the actual identity in the provider CLI before binding; a successful process exit does not prove which identity authenticated. For non-Codex profiles, status and logout are not managed; use official provider procedures in the correct home. The manager does not inspect or export tokens. Codex requires Keychain storage; Gemini/Grok use provider-managed storage (which may include local files). Only the operator's trusted account should have access. Do not commit credentials or runtime data.

## Assign to Paperclip

Use actual Paperclip IDs, not names. Choose a dedicated new test agent configured with the matching legacy local adapter and pause it before reviewing any configuration changes.

```sh
node src/cli.mjs bind company-1 project project-1 business-01
node src/cli.mjs resolve company-1 agent-1 project-1
node src/cli.mjs paperclip-check company-1 agent-1 project-1
node src/cli.mjs session company-1 agent-1 project-1 actual-session-id
node src/cli.mjs bindings
node src/cli.mjs audit
```

For the read-only Paperclip preflight, PSM_PAPERCLIP_URL defaults to http://127.0.0.1:3100 (explicit IPv4 loopback only). Supply PSM_PAPERCLIP_TOKEN through a secure local environment if required; never place it in a command argument, Git or dashboard. The manager GETs the saved configuration, checks company, agent, adapter type, paused status, revision and known conflicting credentials, and outputs a review-only preview. The check command does not PATCH Paperclip. A missing or differently shaped configuration response is a compatibility failure; do not bypass the checks.

Review and merge the desired fields manually into a fresh legacy agent, preserving unrelated configuration. Alternatively, only for a dedicated newly created paused test agent, explicitly run the following command using the exact reviewed revision:

```sh
node src/cli.mjs paperclip-apply company-1 agent-1 project-1 <reviewed-revision> --confirm-new-agent
```

This sends a single guarded PATCH with the expected configuration revision and preserves unrelated environment fields. The operator must independently ensure the agent is new, has no prior sessions, and no competing project or provider configuration. On conflict, network ambiguity, or a redacted/mismatching response, inspect the saved configuration manually; never retry automatically. A successful response proves saved configuration only, not the actual runtime identity. Validate against the installed version, environment, provider connection and project overrides. The generated env is not a guarantee of effective runtime settings. Do not apply to a live agent or an existing session tied to a different identity. The session ledger records operator-supplied IDs; it does not intercept external runners. No native Paperclip UI integration yet. Agent/project bindings are immutable within this tool; conflicts fail closed.

## Install / upgrade / rollback

From a reviewed checkout, with any running dashboard stopped:

```sh
node scripts/install.mjs install
"$HOME/.local/bin/paperclip-subscriptions" --help
"$HOME/.local/bin/paperclip-subscriptions" dashboard
node scripts/install.mjs list
node scripts/install.mjs rollback <release-id>
node scripts/install.mjs uninstall
```

Installer runs offline tests first, stages a versioned release under ~/.local/share/paperclip-subscription-manager, installs a user-local launcher and atomically updates the active release pointer after a smoke test. Rollback selects a previous installed release. Uninstall removes only the managed launcher; releases, account data (~/.paperclip-subscriptions) and Keychain entries intentionally remain. No automatic launchd service, third-party CLI installation, production changes, or account migration. Stop services manually before switching release. Review scripts before running them.

## Security

Trusted single-user loopback dashboard only. Never expose its port on Tailscale, LAN or a reverse proxy. Request token and origin checks mitigate browser cross-origin attacks, not untrusted local processes. Provider credentials and session logs stay outside the source tree. Local audit events are operational records, not tamper-proof compliance evidence. No automatic retry across subscription identities.

See [security review](docs/SECURITY_REVIEW.md) for mandatory real-host tests and release criteria. An offline CI pass does not establish account or runner isolation.

## Official references

- [Codex app-server protocol](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md)
- [Gemini CLI configuration](https://geminicli.com/docs/reference/configuration/)
- [Gemini CLI authentication](https://geminicli.com/docs/get-started/authentication/)
- [Grok Build configuration](https://docs.grok.com/build/settings/reference)
- [Grok Build CLI](https://docs.grok.com/build/cli/reference)
- [Paperclip adapters](https://docs.paperclip.ing/reference/adapters/overview/)
- [Paperclip agents API](https://docs.paperclip.ing/reference/api/agents/)
