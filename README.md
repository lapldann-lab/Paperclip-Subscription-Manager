# Paperclip Subscription Manager

An independent, local macOS account-provisioning tool for Paperclip and Codex CLI. Apache-2.0. Experimental: not a native Paperclip UI plugin yet.

## Current MVP

- Explicit, named Codex profiles with distinct CODEX_HOME and CODEX_SQLITE_HOME directories.
- Official Codex login, login status and logout.
- Keychain-only credential configuration (no plaintext fallback implemented by this project).
- Paperclip adapter environment JSON for manual, fixed account assignment.
- No account swapping, automatic retries across identities, quota circumvention, or implicit fallback.
- Usage is reported as unknown until a supported usage interface is implemented.

## Requirements

macOS, Node.js 22+, Codex CLI installed from official sources, a Paperclip local runner using the same macOS user, and separately authorized accounts. Confirm installed Paperclip supports external CODEX_HOME. Do not use remote/sandbox execution for this MVP.

```sh
npm test
node src/cli.mjs init business-01
node src/cli.mjs login business-01
node src/cli.mjs status business-01
node src/cli.mjs env business-01
node src/cli.mjs list
```

Repeat with a distinct ID for an authorized second identity/project. In Paperclip, set the Codex (local) adapter environment variables to the JSON printed by env (absolute paths). Remove conflicting inherited credentials and provider overrides. Use a fixed profile per agent; do not share a profile across concurrent agents until validated. Do not resume a session under another identity. Validate the selected identity manually in Codex before processing real tasks.

Profile data is outside the repository at ~/.paperclip-subscriptions. Never copy or commit credentials, session logs or configuration containing secrets. Use FileVault and a dedicated OS user for production. Local profile separation does not isolate malicious code running as the same user. The manager does not read or export tokens.

## Validation gate

Before production use, verify independently on macOS: separate logins remain distinct in Keychain, Paperclip respects the external home and does not inject credentials or override settings, two distinct profiles can execute concurrently, logout affects only the intended profile, and sessions remain bound to their original identity. If any check fails, stop. The manager only validates its local profile metadata; it cannot enforce arbitrary Paperclip environment settings.

See [Paperclip Codex adapter](https://github.com/paperclipai/paperclip/blob/master/docs/adapters/codex-local.md) and [Codex authentication](https://learn.chatgpt.com/docs/auth?surface=cli).

## Roadmap

1. Validate local host integration and account isolation.
2. Add supported usage telemetry, with explicit unknown and stale states.
3. Add a local management UI and project/agent assignment metadata.
4. Add Gemini and Grok providers only after official authentication interfaces are verified.
5. Add installer, rollback and integration tests.

Not affiliated with Paperclip or OpenAI. Use accounts only within applicable provider terms and organization policy.
