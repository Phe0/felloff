# SAST: what it catches and what it can't

Status: CodeQL default setup and Semgrep both run on PRs and on `main`.

Why this matters: a green scan is easy to misread as "secure". On this stack it means much less than that, and the worst auth bugs are outside what these tools look for at all.

## Setup

| Tool    | Config                                                            | Runs on             |
| ------- | ----------------------------------------------------------------- | ------------------- |
| CodeQL  | Default setup, `default` query suite, JS/TS + Actions             | PRs, `main`, weekly |
| Semgrep | `p/typescript`, `p/jwt`, `p/nodejs`, plus our `.semgrep/hono.yml` | PRs, `main`         |

Findings show up as code scanning alerts. A Semgrep finding does not fail the `semgrep` job, so alerts only block a merge if the `main` ruleset requires code scanning results.

## The probe

PR #17 (closed, never merged) added two small files, one Express and one Hono. Each passed a query param straight to `exec`:

```js
exec("ping -c 1 " + req.query.host, callback); // Express
exec("ping -c 1 " + c.req.query("host"), callback); // Hono
```

| Tool                                                         | Express                                                                           | Hono                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------- | -------------------------------- |
| CodeQL                                                       | Caught: `js/command-line-injection` (critical), `js/missing-rate-limiting` (high) | **Missed**                       |
| Semgrep, `p/*` packs only                                    | **Missed**                                                                        | **Missed**                       |
| Semgrep, with `.semgrep/hono.yml` (added after, run locally) | Not covered, Hono only                                                            | Caught: `hono-command-injection` |

This is one bug class in two files, not a benchmark.

## Why they missed it

Both tools do taint tracking: follow data from a **source** (user input) to a **sink** (something dangerous). If either end is unknown to the tool, there is no finding and no warning about the gap.

- **CodeQL** knew the sink, since it flagged the same `exec` call in the Express file. The likely gap is the source: it doesn't seem to model `c.req.query()` as user input. We inferred this from the result, not from reading its models.
- **Semgrep's packs** had only one `child_process` rule that we found, and it targets AWS Lambda handlers.

We use Hono, so before the custom rules, 0 alerts said almost nothing about injection in our routes.

## What our rules add, and still miss

`.semgrep/hono.yml` treats Hono request input as untrusted and covers command injection, code injection, SSRF, path traversal, SQL injection, open redirect and XSS. `.semgrep/hono.ts` holds the test cases, which CI runs before each scan.

Still missed:

- **Flows across files.** A route that passes input to a helper in another file, which then calls `exec`, is not flagged.
- **Sinks we didn't list.** With Drizzle, `sql.raw()` is covered. Any other raw-SQL escape hatch needs adding.
- **Stored input.** Data saved by one request and misused by a later one is not tracked.

## Three auth bugs neither tool could find

In each of these, every line is safe on its own. No untrusted data reaches a dangerous function. The bug is a missing step or a wrong assumption, and the tools don't know what our protocol requires. We could write a rule for one exact bad shape, but only after already knowing about the bug.

### 1. Refresh token reuse that doesn't revoke the family

```ts
const token = await findRefreshToken(hash);
if (!token || token.usedAt) return c.json({ error: "invalid_grant" }, 400);
await markUsed(token.id);
return c.json(await issueTokens(token.userId));
```

**Bug:** a used token is rejected, which looks right. But reuse means two parties hold the same token. If the thief refreshed first, the victim gets the error and the thief keeps a working token chain. There is also a race: two parallel requests can both pass the `usedAt` check.

**Why SAST is blind:** the missing piece is a rule from the protocol: reuse must revoke every token descended from that login.

**What catches it:** integration tests. Rotate, replay the old token, assert the newest token is dead too. Fire two refreshes in parallel, assert at most one succeeds. Mark tokens used with a single conditional `UPDATE`.

### 2. Social login that links accounts by unverified email

```ts
const profile = await getProviderProfile(code);
const user = await findUserByEmail(profile.email);
if (user) return createSession(c, user.id);
```

**Bug:** an attacker sets the victim's email on a provider account without proving they own it, signs in, and lands in the victim's account. The reverse works too: the attacker signs up here with the victim's email and a password, then waits for the victim to join through Google.

**Why SAST is blind:** it is an ordinary database lookup. Whether that email can be trusted depends on the provider's `email_verified` claim and on our own verification state.

**What catches it:** key identities on provider + `sub`, never email. Test sign-in with `email_verified: false`, and with an existing unverified local account. Both must refuse to link.

### 3. A full session issued before the TOTP step

```ts
if (!(await verifyPassword(user, password))) return c.json({ error: "invalid" }, 401);
await createSession(c, user.id);
return c.json({ next: user.totpEnabled ? "/mfa" : "/home" });
```

**Bug:** the session is already valid when the user is sent to `/mfa`. Skip that page, call the API directly, and MFA never happened.

**Why SAST is blind:** the password check is there and so is the MFA route. The flaw is the order of states across separate requests.

**What catches it:** issue a short-lived "MFA pending" state that only the TOTP endpoint accepts. Test every authenticated route with it and expect 401.

## Takeaways

- SAST is for injection-style mistakes. Treat 0 alerts as "no known pattern matched".
- When we adopt a new framework or library, probe it with a deliberately vulnerable file. Don't assume coverage.
- Auth logic gets covered by abuse-case tests in `test/attack/` and by review against the specs.

## References

- Probe: https://github.com/Phe0/felloff/pull/17
- Hono rules: https://github.com/Phe0/felloff/pull/18
- RFC 9700, OAuth 2.0 Security Best Current Practice (refresh token rotation and replay): https://www.rfc-editor.org/rfc/rfc9700
- OpenID Connect Core, claim stability (`sub` + `iss` as the identifier): https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability
