# Connection, ownership and setup

Read `help://eval/browser` first. Ordinary interaction does not require a relay. Pick the state the
task actually needs, inspect the backend returned by open and keep a short task-specific name.

## Managed and explicitly spawned browsers

Use the live selection order; neither default selection in a child nor `app: "auto"` rules out
configured CDP. For public work choose `app: "own"` or explicitly require managed Chromium.
Verify the reported backend and any fallback before a backend-specific test. Native engine
setup is host-owned, including any first-use download; do not enable a relay, install a
substitute browser or change settings as hidden setup.

Managed Chromium can share a project browser. A new name is not proof of a fresh profile.
When isolation matters, use an observed installed Chromium-family executable and pass a newly
created task-owned `--user-data-dir` through `argv`. Record its path and ownership; never reuse
or clear a live profile for test isolation. A separate process does not supply the user's login.
Do not restart a user's browser with debugging flags or change its security settings to attach.

## Owned WebKit (ABKit)

Owned WebKit is not Tern or the user's Chrome. A visible page does not imply authenticated state.
Check live help for fallback, viewer, emulation, instrumentation and tracing limits, and
[network](network.md#passive-request-json) for what the capture actually proves. The engine is not
a fingerprint or challenge-bypass guarantee. Switch a public scenario to Chromium for a genuine
capability need, never to bypass denied access.

## Existing CDP pages

`browser.targets` supports only relay and Tern; it rejects CDP endpoints. `browser.tabs()` lists
OMP-managed handles, not every page in an attached browser.

For an approved HTTP CDP discovery base, use `read` on its `/json/list` endpoint. Inspect the
authorized `type: "page"` entry's `id`, `url` and `title`; keep unrelated tabs and debugger URLs
private. Select the exact observed page ID, then attach through that same approved base:

```js
const cdpTab = await browser.open({
  name: taskTabName,
  app: approvedCdpBase,
  target: selectedPageId,
});
console.log(await cdpTab.url());
```

The variables above come from the task and observed discovery response. Omit `url` while attaching
to preserve the page's navigation. Native Chromium selection matches an exact page ID first,
otherwise a URL/title substring; avoid ambiguous substrings. Verify the current page identity
before acting. If the transport does not expose authorized discovery metadata, obtain that
prerequisite rather than guessing a target or enabling a debugging port on the user's browser.

## User Chrome through the relay

Choose explicit `app: "relay"` when Chrome account state is required. Use the user-attached tab
when provided. Otherwise use a dedicated named tab when login is profile-wide; tab-bound state
requires the original tab. If several profiles run relays, scope discovery/open to the observed
relay URL for the authorized profile, not the unqualified default.

For authorized adoption, use the exact `target` supplied by the user or selected from
`browser.targets({ app })` with the same connection. Verify page identity and omit `url`
unless navigation is authorized. Borrowing is not BrowserSkill's prompted `tabBorrow` protocol;
target discovery is not consent. Keep unrelated tabs private.

Relay actions run in the user's real session and sites attribute them to the user. Do not navigate
an unrelated visible tab, submit external writes or make consequential changes without applicable
authorization. Avoid focus-stealing window actions. Native host focus protections are not a promise
that every popup, platform or browser version leaves focus unchanged.

## Relay setup when actually required

Relay is optional. Use the host installer and `omp browser-relay --help` for the installed version,
not a bundled extension or external runtime. In OMP 19.1, `omp browser-relay install`
writes the unpacked extension and registers Chrome's native messaging host. By default it also
installs into the last-used Chrome profile (or the profile directory selected with
`--profile <name>`) by writing Chrome's unpacked-install record. It can restart a running Chrome
around that write. Obtain explicit authorization for the extension/native-host install and
confirm the exact Chrome profile and restart before using the unattended path.

If the user prefers manual loading, use `omp browser-relay install --no-chrome` with authorization
for the extension files and native-host registration. This skips the unattended Chrome profile
write and restart, not native-host setup. When Chrome's profile cannot be written, the installer
also prints manual steps. Use the exact printed directory: the user selects the intended Chrome
profile, turns on Developer mode in `chrome://extensions`, and chooses **Load unpacked**. Do not
accept a browser permission prompt without authorization, switch profiles after denial or use
enterprise force-install policy or hand-edited profile files. If upgrading from the old relay,
follow the current installer and Chrome instructions for reloading/reinstalling the extension.

Chrome launches the extension's native host, which serves the relay on loopback while Chrome runs
with the extension. There is no separate server to start from Eval; `native-host` is Chrome's
entry point, not a manual startup command. Prefer `app: "relay"` for one authorized session;
it does not save a setting. Making `browser.relay` the default is a separate preference change:
it can route ordinary browser calls from top-level sessions in other projects, including
background runs, into the user's logged-in browser. Confirm that scope before saving it.
The extension badge can indicate availability, but verify the actual connection/backend in an
authorized task tab before claiming it works. A timeout is not proof of setup or permission.

## Tern and cmux

Use explicit `app: "tern"` for authorized Tern state; adopt the actual block without navigating it.
Check live help for Tern and cmux capability limits. Report an exact missing capability rather
than claiming the Chromium recipe worked on a native webview.

## Remote access

OMP supports explicit CDP attachment and a configured relay; it does not expose BrowserSkill pairing,
`BSK_HOME`, named-pipe discovery or its remote connection protocol. Use only the actual host's
advertised remote transport and authentication. Keep CDP endpoints and relay tokens on authorized
local/private routes; do not expose unauthenticated debugging ports to the network. If the remote
browser or secure transport is unavailable, report that prerequisite rather than substituting a
local browser for a remote authenticated criterion.

## Reuse and cleanup

Reopening with initialization/download/UA options can recycle a tab. After timeout or renderer
recovery, re-observe before repeating input that may already have landed. Serialize dependent
actions on one name; keep event waits and triggers in one run.

Use live help for idle policy and persistence; WebKit/Tern animations can continue until close.
Set `persist` only when the workflow requires it, especially on relay where it can leave an
opened page in Chrome.

Close the exact task handle in a finally path; borrowed relay/CDP pages and adopted Tern blocks
are released without closing the user's page. Preserve requested deliverable tabs and report
their ownership. Do not use a global close or kill a shared/reused browser. Remove only recorded
task-owned profile directories after their process stops; never clear shared storage, delete
user profiles or terminate Chrome as general cleanup.
