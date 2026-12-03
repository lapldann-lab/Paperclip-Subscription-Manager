# V0.9 preliminary security review

Status: source-level review, not production approval. No real credentials or host access used.

| Area | Implemented control | Remaining validation |
|---|---|---|
| Credentials | Codex Keychain configuration; Gemini and Grok use their own CLI-managed storage; manager never reads tokens | Verify actual provider storage and separate identities; require FileVault; no blanket Keychain claim for Gemini/Grok |
| Paths | Strict account identifiers, owned non-symlink private profile directories, atomic immutable binding publication | Verify parent directory trust and malicious same-user limitations |
| Usage | Codex official read-only RPC, timeout, bounded response, unknown/stale; other provider quotas unknown | Signed-in response schemas and identity on actual installed CLI |
| Web | Loopback binding, Host check, request token, same-origin mutations, CSP, no external scripts | Local operator trust only, browser smoke test on host; no remote exposure |
| Paperclip | Explicit fixed assignments and read-only configuration preview and explicit guarded API apply | Actual API response shape, native Runner support, project overrides, live enforcement and native menu integration |
| Install | Ordinary user, test before activation, versioned releases and rollback; no sudo | macOS CI smoke test and real host; installer does not install provider binaries |
| Audit | Allowlisted metadata, no raw provider output or prompts | Retention and protected central audit storage not implemented; local records are not tamper-proof |
| Limits | No cross-account retries, quota bypass or automatic credit redemption | Operator follows provider policies |

## Mandatory release gates

1. Offline CI must pass at the candidate commit.
2. On an isolated macOS user, create two Codex profiles, sign in independently, confirm the account identity shown by each CLI, verify usage corresponds to the correct identity, and confirm logout of an unbound profile does not affect the other. Run two separately authorized tasks concurrently and resume each original session.
3. Independently validate Gemini and Grok official login, credential storage, project-level configuration and CLI session persistence. Do not assume their consumer subscriptions cover every CLI mode.
4. Use a disposable paused Paperclip agent on the actual installed version; confirm API preview, guarded apply, configuration conflict behavior, adapter configuration, no conflicting connector or project environment, actual run identity and session continuity. The manager does not enforce the external runner's identity at execution time.
5. Run install, update, rollback and uninstall under a normal account, verify data and Keychain preservation and manually stop any active dashboard before upgrading or uninstalling.

No native Paperclip plugin is shipped; the UI is local. No security certification or penetration-test claim is made. Do not expose the dashboard over Tailscale, a reverse proxy or shared access.
