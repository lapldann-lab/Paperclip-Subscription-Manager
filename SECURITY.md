# Security policy

This project is experimental. Do not deploy to production until the macOS and Paperclip validation gate in the README is satisfied. Use only separately authorized accounts.

Report vulnerabilities privately through GitHub private vulnerability reporting if enabled; do not publish secrets in issues. If reporting is unavailable, contact the repository owner privately.

Never attach auth.json, API keys, OAuth tokens, Keychain exports, session transcripts, or customer data. Revoke exposed credentials immediately.

Threat model: local trusted operator, separate project identities, no protection against malicious same-user processes. No token extraction, global credential switching or cross-account limit bypass. Keychain behavior and external Paperclip profile handling require real-host tests.
