# 26.4.3.9 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.9.zip`, manifest `26.4.3+9`, SHA-256 `d22a84362468dc0ea9dcf06b16118cf96eabcaee760b8d88f5fd93594cfe7232`. The extracted package passed Orca validation, inspection and checks. TypeScript and all 26 worker tests passed without skips.
- The Windows CLI returned the active GitHub install at 26.4.3.4. A dry run used that installation's checker and the live GitHub release to select the 26.4.3.6 URL. The test intercepted the install command before execution and simulated a permission prompt.
- Chromium verified the version button, draft guard, duplicate click prevention, approval message, uncertain result, local folder fallback and successful response with simulated updates in both themes. Project selection, workspace and issue management tests also passed. No actual self-replacement, native panel interaction, macOS or Linux CLI execution was tested.

# 26.4.3.8 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.8.zip`, manifest `26.4.3+8`, SHA-256 `efa0298d001c1a1ee94c666e69d892f374ccc05bdb960c8b4a86a71642630ccf`. The extracted files passed Orca validation, inspection and checks. TypeScript and all 23 worker tests passed without skips.
- The packaged worker read five local repository origins from paths identified by Orca CLI. With simulated focus and real read-only GitLab membership queries, all five matched their full namespace and project paths. Both SSH URL forms were present. No GitLab writes were performed.
- Chromium simulated opening a workspace, switching during a pending response, repeated events for one workspace, manual selection, a non-matching workspace and a switch with an unsaved draft. The picker, issue and management regression scenarios also passed in light and dark themes. Native Orca focus events and macOS were not exercised.

# 26.4.3.7 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.7.zip`, manifest `26.4.3+7`, SHA-256 `6151b988a74ea57594043c7a1a60ce79d457a988e549f46ba8094814baf9eb92`. The extracted files passed Orca validation, inspection and checks. TypeScript and all 20 worker tests passed without skips.
- Chromium exercised the combined project field with synthetic data in light and dark themes at 250, 320, 400 and 1037 px. Checks covered mouse selection, keyboard navigation, cancellation, clearing the selection, pagination, Chinese composition events, stale responses and keeping Issue search separate. Both management scenarios passed.
- The installed local plugin was running. Its manifest and panel files matched the tested files. UI interactions were verified in Chromium, without native Orca or macOS interaction tests or live GitLab writes.

# 26.4.3.6 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.6.zip`, manifest `26.4.3+6`, SHA-256 `c8e3d74cf6ef9e925db0ff48d49dcff07d004ac3dea6e7ec0fa0dddc1137465c`. Orca validated, inspected and checked the extracted files. TypeScript and all 20 worker tests passed without skips.
- Chromium opened the project dropdown with 30 synthetic names at 250 and 1037 px in both themes. It checked selection, hover, long names and Escape. Six panel scenarios and two management scenarios passed, including project pagination, clearing, Chinese composition events and ignoring a late response.
- A read-only GitLab check returned 30 named projects and a search found the expected project. No live writes were made.
- Orca reported the local version running with unchanged permissions. The installed manifest, HTML, CSS and panel JavaScript matched the tested files. The dropdown was visually inspected in Chromium. Native Orca popup interaction and macOS were not tested.

# 26.4.3.5 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.5.zip`, manifest `26.4.3+5`, SHA-256 `f922bffa9e8e57da353ff46573cf76270d5dfd0fe2ef8dbe320689904362bbef`. The ten extracted files passed Orca validation, inspection and checks. The packaged source files match 26.4.3.4.
- TypeScript and all 20 worker tests passed with no skips. After an unsuccessful first request, a manual retry returned GitHub's published tag `26.4.3.4` before release.
- Chrome rendered the sidebar mark at 18 px on light and dark backgrounds. A canvas comparison at 4× scale showed identical alpha values to the official monochrome GitLab mark after cropping the surrounding padding.
- Orca 1.4.322 reported the updated local panel as running with the custom filled path registered in `iconPath`. The preview was rendered separately from the native sidebar.

# 26.4.3.4 verification record — 2026-12-25

- Package `.orca/release/gitlab-issues-labels-26.4.3.4.zip`, manifest `26.4.3+4`, SHA-256 `1c1321ad66f703afb7554791b6971e5e99906adc5ac655d114dca19ee01de3fb`. Orca validated, inspected and checked the ten extracted files. The capability list is unchanged.
- TypeScript passed. All 20 worker tests passed with no skips. Checks covered the fourth version number, anonymous requests, concurrent calls, cache bypass, malformed tags, draft releases, prereleases and network failures.
- Node ran the extracted worker and queried the public GitHub repository. It read the installed version as `26.4.3.4` and the latest published tag as `26.4.3.3` before release.
- Chromium passed light and dark themes at 250, 320 and 400 px and both management scenarios. Synthetic responses exercised the update indicator, manual retry, link selection and browser cancellation. Native Orca panel interaction and macOS were not tested. No live GitLab writes were performed.

# 26.4.3.3 verification record — 2026-12-24

- Package `.orca/release/gitlab-issues-labels-26.4.3.3.zip`, manifest `26.4.3+3`, SHA-256 `97371d47137292cfbeb54e58edc3d75081010013482ac9e79a0b7cb3648a9bd2`. Orca validated, inspected and checked the extracted nine-file package with unchanged permissions.
- TypeScript passed. All 16 worker tests passed with no skips. Chromium passed all six theme and width cases, the missing CLI message and both management scenarios.
- Windows used the installed glab for a real read-only project listing. WSL Ubuntu ran the packaged client with an executable test double, verifying executable checks, symlinks, paths with spaces, the working directory, environment filtering and JSON handling.
- Tests simulated macOS discovery for Apple Silicon and Intel Homebrew prefixes and MacPorts. macOS Orca, Keychain access and native Mac glab execution still need a Mac. No live GitLab writes were performed.

# 26.4.3.2 verification record — 2026-12-24

- Package `.orca/release/gitlab-issues-labels-26.4.3.2.zip`, manifest `26.4.3+2`, SHA-256 `4ff56844bb1b487adcf8f08b7dcd5552474da7f19e9f5f02bb22da80cbb5b74c`. The nine extracted files passed Orca validate, inspect and check.
- TypeScript passed. All 13 worker tests passed with no skips. Chromium passed the six theme and width cases and both management scenarios, including Retry, a label conflict, selection retention and a simulated worker restart.
- The packaged worker code read a real issue and project labels with a new client at each stage. A stub intercepted the expected label delta before transmission. No live GitLab write or native panel interaction was tested.

# 26.4.3.1 verification record — 2026-12-24

- Branch `26.4.3`, package `.orca/release/gitlab-issues-labels-26.4.3.1.zip`, manifest version `26.4.3+1`. Orca 1.4.321 rejected a four-part version and accepted the SemVer build number.
- ZIP SHA-256 `b8cb496677e6f6f9874cb30190a69dc3201d0d65c8634d931b9d47520b4bb345`. The nine extracted files matched the source files and passed Orca validate, inspect and check. The panel uses the existing trusted worker and workspace read capability.
- TypeScript passed. All 12 worker tests passed with no skips. Chromium passed all six light/dark and width combinations at 250, 320 and 400 px, including deadline and milestone grouping, pagination, sorting, quick actions and filters. Both management scenarios passed with simulated writes. Screenshots use the prefix `.orca/shots/26.4.3.1-fixture-`.
- No live GitLab writes, plugin installation or native panel verification were performed for this build.

# 0.2.0 verification record — 2026-11-27

## Release

- Share ZIP: `.orca/release/gitlab-issues-labels-0.2.0.zip`
- SHA-256: `247ed25232eb59c7bd504cd8ce1cc9684c35edb0b161110ddbb1892904a019c1`
- Extracted copy: `.orca/release/check-247ed25232eb/orca-gitlab-issue-plugin`
- Orca inspect content hash: `cc6b55dcb8fb32f9d9f6b4776605c6031b6f56b7e91e285fd7e7f94ff92ad971`
- Nine files only: manifest, README, seven runtime files under `src/`. ZIP has a single root directory, no screenshots, tests, generated types, cache, credentials or machine-specific user directory. Rebuild with `python tests/package_release.py`.
- Extracted copy: `orca plugin validate` and `inspect` report valid; `orca plugin install <extracted folder> --json` without `--approve` returned `approval_required`, exit 3, and **Nothing changed: 0.1.0 stays as it is until this is approved**. Checked plugin list afterward: 0.1.0 was still running, 0.2.0 was not installed or enabled.

## Compatibility diagnosis

Local SDK documentation establishes manifest format 2 is supported from 1.4.245; absent publisher and `ui: html` from 1.4.246; `workspace.list` requires host API 1.3, first shipped in 1.4.247. `engines.orca` now declares `>=1.4.247`, versus the previous overly restrictive `>=1.4.279`. The manifest is valid UTF-8 without BOM; referenced paths are relative and present. Actual validation was on 1.4.279. The other Windows machine's Orca version and detailed diagnostic are unknown, so its specific failure is not conclusively identified. The runtime discovers a local `glab.exe` via standard install directories or configured absolute PATH, with no fixed personal path or supplied credentials.

## Real read-only API evidence (exact extracted artifact)

- `glab` 1.131.0, dynamically discovered. The artifact's `makeClient()` found the authorized project, 2 real label metadata entries with valid colors, 4 open issues (all tagged, all 4 valid URLs), 2 assigned-to-me issues, 2 exact label filter matches, 1 exact IID match, 9 active project member candidates; detail and notes GET worked (sample's first notes page empty), due date and milestone fields available. A separate GET to project milestones returned zero active milestones. Counts only; no member names or business contents recorded.
- No real POST/PUT was performed. The only writes tested were independent stubbed/fixture transports. The selected project had no active milestones and write permission for planning fields was not established, so due date and milestone display is implemented in detail, but their edit is deliberately not enabled.

## Checks

- `orca plugin types . --json` success; `tsc -p .` exit 0; `orca plugin test . --json` 9/9 pass, no skips; `orca plugin validate . --json`, `orca plugin check . --json`, extracted copy `validate/inspect` pass. Orca check does not render HTML (panels: `[]`); browser tests provide separate rendering validation.
- Unit tests: input/path/project/IID/member/label boundaries, same-project scope, quick-action rejection, transport stdin JSON, exact fixed method/path/body for comment/create/edit/labels/assign/unassign/close/reopen, no-op assignment, pending-operation suppression and no automatic retry.
- `python tests/browser_preview.py`: 6/6 theme/width combinations (light/dark at 250/320/400 px) plus all management forms at light 320 and dark 250; all passed, no page errors or horizontal overflow. Includes project search/paging, states, assigned, label selection, title/IID/label search, URL opening through simulated bridge, labels with exact color dots, contrast ≥4.5 in fixture, long-label clipping/tooltip, 3-line title, missing metadata and no labels, keyboard focus, permission failure, safe HTML-as-text, comment history paging, blank/slash-command validation, draft recovery, confirmation and duplicate-submit prevention. Browser screenshots only use synthetic data/theme tokens; no runtime fixture is packaged.
- 400px default first row moved from ~472px to 213px (55% reduction). New version uses small header action, project and single search, filter disclosure, continuous rows, muted metadata, authentic label dots and subtle tint, row menu without always-visible action buttons.

## Screenshots (all fixtures)

- `.orca/shots/compare-light-400.png` / `compare-dark-250.png`: side-by-side before/after.
- `.orca/shots/v02-fixture-{light,dark}-{250,320,400}.png`: default.
- `.orca/shots/v02-fixture-filters-{light,dark}-320.png`: filter disclosure + selections.
- `.orca/shots/v02-fixture-all-{light,dark}-320.png`: no labels and closed state.
- `.orca/shots/v02-fixture-long-title-{light,dark}-250.png`: clipping and full tooltip.
- `.orca/shots/v02-fixture-error-{light,dark}-320.png`: grouped read error.
- `.orca/shots/v02-fixture-{menu,details,comment,comment-error,assign,edit,labels,close,new}-{light-320,dark-250}.png`: management forms and failure recovery.

## Remaining verification

User must approve the new trusted-worker package and its explicit GitLab write operations. Native Orca 0.2.0 injection/runtime and real writes have not been verified, and no claim is made that GitLab grants every account modification rights. The prior installed 0.1.0 was not altered.
