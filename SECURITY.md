# Security policy

Experimental software. Do not use for production until the macOS and Paperclip validation gate in README is satisfied. Use only separately authorized accounts.

Report vulnerabilities privately through GitHub private vulnerability reporting if enabled; otherwise contact the repository owner privately. Never attach credentials, tokens, Keychain exports, session transcripts or customer data. Revoke exposed credentials immediately.

Threat model: a trusted, single-user macOS host. Keychain behavior requires real-host verification. Profile separation does not isolate malicious same-user processes. Loopback dashboard access is not operating-system authentication; never expose or forward the dashboard port. No raw RPC messages or token exports, global auth-file switching, automatic reset redemption or cross-account quota bypass. Bindings are immutable through the manager but not a tamper-proof audit trail; external Paperclip configuration must be independently checked. The manager does not enforce session identity within an external runner.
