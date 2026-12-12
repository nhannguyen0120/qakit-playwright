# `@qakit-pw/security`

Optional security testing plugin for **qakit**:
- `security.auditHeaders` — Passive check for `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, optional `Strict-Transport-Security`, and `X-Powered-By` leakage (`maxRedirects: 0`).
- `security.auditCookies` — Inspects `Set-Cookie` headers for `HttpOnly`, `Secure`, and `SameSite` flags.
- `security.auditCors` — Probes CORS with an untrusted origin (`https://evil.example`) and blocks reflected/wildcard/`null` origins paired with `Access-Control-Allow-Credentials: true`.
- `security.nucleiScan` — Runs ProjectDiscovery **Nuclei** against allowlisted app origins only, blocking intrusive/DoS tags (`dos`, `fuzz`, `intrusive`, `exploit`, `brute-force`, `rce`, `sqli`, `takeover`).

See [docs/plugins.md](https://github.com/nhannguyen0120/qakit-playwright/blob/main/docs/plugins.md). License: **Apache-2.0**.
