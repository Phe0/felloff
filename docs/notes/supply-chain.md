# Supply-chain threat model

Status: AUTH-006 (learn). Mitigations are applied in AUTH-007 unless marked done.

Why this matters more for us: an auth service holds the keys for every app that trusts it. Compromising one of our dependencies or CI steps compromises every downstream login, so we are a higher-value target than a typical web app.

## Summary

| #   | Risk                                               | Real incident                              | Mitigation                                                             | Ticket                               |
| --- | -------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------ |
| 1   | Typosquatted / lookalike packages                  | Ongoing npm typosquat campaigns            | Exact names from official docs, lockfile review, frozen lockfile in CI | AUTH-007                             |
| 2   | Compromised maintainer publishes malicious version | chalk/debug (Sep 2025), Shai-Hulud worm    | Lockfile pins, `minimumReleaseAge`, Renovate delay                     | AUTH-007                             |
| 3   | Install-time scripts run attacker code             | Shai-Hulud (payload ran on install)        | pnpm build-script allowlist (argon2 only)                              | AUTH-007                             |
| 4   | Mutable Action tags / bad pins                     | tj-actions/changed-files (Mar 2025)        | Full-SHA pins, verified against upstream, bumped by Renovate           | AUTH-005 (pins), AUTH-007 (Renovate) |
| 5   | Over-privileged CI token / pwn requests            | GitHub Security Lab "pwn request" research | `pull_request` only, `contents: read`, `persist-credentials: false`    | AUTH-005                             |

## 1. Typosquatting

**Attack:** a package named `argon2-id` or `jose-jwt` sits next to the real `argon2` / `jose`. One typo in `pnpm add` and its code runs on install and at runtime inside our auth flows.

**How it hits us:** our crypto deps (`argon2`, `jose`) are exactly what an attacker would imitate.

**Mitigation:**

- Copy package names from the project's official docs, never from memory or search results.
- Review every new entry in `pnpm-lock.yaml` in PRs. A new transitive dep you can't explain is a red flag.
- `pnpm install --frozen-lockfile` in CI (see risk 2).

## 2. Compromised maintainer

**Attack:** a legitimate maintainer is phished and a malicious version of a real package is published. chalk/debug: phished maintainer, ~2B weekly downloads poisoned, caught within hours. Shai-Hulud: stole npm tokens and republished infected versions of the victims' own packages.

**How it hits us:** any direct or transitive dep can turn hostile overnight. If CI resolves a fresh version, it runs with our token and no lockfile diff ever appears in a PR.

**Mitigation:**

- Committed lockfile, and CI uses `--frozen-lockfile` explicitly (pnpm defaults to it in CI, but make it explicit so nobody "fixes" it).
- `minimumReleaseAge` (pnpm 11 default: 1 day; we use 3). Works because malicious releases are usually caught within hours.
- Cost: a real security fix also waits 3 days. For an urgent CVE, add a deliberate one-off `minimumReleaseAgeExclude` for that package after checking the release, then remove it.
- Renovate configured with a matching release-age delay.
- `pnpm audit` in CI, knowing it only catches _known_ advisories, not today's malicious release.

## 3. Install-time scripts

**Attack:** `preinstall`/`postinstall` scripts run arbitrary code on `pnpm install`, on laptops and in CI, with tokens, SSH keys and env vars in reach. This is how worms like Shai-Hulud spread.

**How it hits us:** `argon2` legitimately needs a build script (native binary). Everything else should not.

**Mitigation:**

- pnpm 10+ blocks dependency build scripts by default. Keep it that way.
- `pnpm approve-builds` and allow **only** `argon2`. Commit the allowlist.
- Never enable `dangerouslyAllowAllBuilds`: it lets every current and future transitive dep run code at install.
- Re-review the allowlist on argon2 major bumps. Check `pnpm ignored-builds` when adding deps.

## 4. Mutable Action tags and bad pins

**Attack:** tj-actions/changed-files had its version tags repointed to a malicious commit. It dumped the runner process memory, double base64-encoded it to defeat GitHub's secret masking (which only matches plaintext), and printed it to logs, which are public on public repos. The action itself was reportedly breached through a compromised dependency action (`reviewdog`) that it referenced by tag.

**How it hits us:** every `uses:` line in `.github/workflows/` is third-party code running in our CI.

**Mitigation:**

- Pin every action to a full 40-char commit SHA (done in AUTH-005). This defeats tag repointing.
- What a pin does **not** cover, and how we handle it:
  - SHA malicious at pin time, or an impostor commit that only exists in a fork: verify the SHA is on a release tag in the official repo before pinning. A `# v4` comment proves nothing.
  - The action's own unpinned dependencies: prefer first-party `actions/*` and minimal third-party actions. Check what an action pulls in before adopting it.
  - Stale pins with known CVEs: Renovate bumps SHAs (AUTH-007).

## 5. Over-privileged CI token / pwn requests

**Attack:** a workflow on `pull_request_target` checks out and runs PR code. It runs in the _base repo's_ context, so a fork PR that edits `package.json` (a `postinstall` or the `test` script) gets our repo secrets and a write-capable `GITHUB_TOKEN`. Gating with a `safe-to-test` label doesn't fix it: the attacker pushes new code after the label (TOCTOU race).

**How it hits us:** even our read-only CI is not harmless if a step is compromised. It can still:

- poison the Actions cache, which later privileged runs restore
- fake a passing `ci` check, so the AUTH-005 ruleset merges a broken or backdoored PR
- use the network to exfiltrate anything on the runner

**Mitigation:**

- Only `pull_request` for untrusted code. Never `pull_request_target` with a checkout of PR code. If we ever need privileged follow-up work, split it into `pull_request` + `workflow_run` and treat artifacts as untrusted.
- Top-level `permissions: contents: read`, escalated per job only where needed (done in AUTH-005).
- `persist-credentials: false` on checkout (done in AUTH-005).
- No secrets in the CI job until a job genuinely needs one. Scope them to that job and environment.
- Required review on PRs, so a green check alone never merges.

## Later

- Publishing to npm: use trusted publishing (OIDC), no long-lived npm tokens.
- Secret scanning + push protection (AUTH-007).

## References

- GitHub Security Lab, Preventing pwn requests: https://securitylab.github.com/research/github-actions-preventing-pwn-requests
- Snyk, Reconstructing the tj-actions compromise: https://snyk.io/blog/reconstructing-tj-actions-changed-files-github-actions-compromise
- pnpm, Mitigating supply chain attacks: https://pnpm.io/supply-chain-security
- Chainguard, Imposter commits: https://www.chainguard.dev/unchained/what-the-fork-imposter-commits-in-github-actions-and-ci-cd
- Semgrep, chalk/debug compromise: https://semgrep.dev/blog/2025/chalk-debug-and-color-on-npm-compromised-in-new-supply-chain-attack
- Unit 42, Shai-Hulud: https://unit42.paloaltonetworks.com/npm-supply-chain-attack/
