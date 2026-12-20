# DSH Workmodes

<p align="center">
  <a href="README.en.md"><img src="https://img.shields.io/badge/English-README-blue?style=for-the-badge" alt="English"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-README-red?style=for-the-badge" alt="简体中文"></a>
</p>

![DSH NEXT](https://img.shields.io/badge/DSH%20NEXT-2.0.28-blue)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933)
![Version](https://img.shields.io/badge/version-1.3.0-orange)
![License](https://img.shields.io/badge/License-MIT-green)

A plugin for DeepSeek Harness (DSH) that adds three work modes — Solo, Team, and Company. It registers three presets in DSH's native mode menu and enforces structured, layered delegation and acceptance. Starting with v1.1.0, team size follows the task, each level can choose and lock its reasoning effort, and concurrency is scheduled automatically; v1.2.0 lets department leads submit multiple peer work groups in one batch with `assign_workgroups`, estimate immediately startable groups separately from total groups, and preflight duplicate names and write-path conflicts; v1.3.0 adds 5–25 subordinate slots, 8/10/12 subagent concurrency, a level-2 supervisor in Company mode, automatic slot release when members finish, and on-demand confirmed expansion. It also provides an in-conversation mode panel.

> Baseline: **DSH NEXT 2.0.28**, host **0.3.0-rc.2**. This is a community project and is not an official DeepSeek release.

## Screenshots

| Company mode · Light | Company mode · Dark |
| --- | --- |
| ![Company mode · Light](源码/docs/panel-light.png) | ![Company mode · Dark](源码/docs/panel-dark.png) |
| Switching modes in a conversation | Narrow-window layout |
| ![Switching modes in a conversation](源码/docs/switched.png) | ![Narrow-window layout](源码/docs/mobile.png) |
| Per-level reasoning effort | Locked |
| ![Per-level reasoning effort](源码/docs/effort.png) | ![Locked](源码/docs/locked.png) |

## Features

- **Three work modes**: Solo, Team, and Company, each with its own role hierarchy and responsibility boundaries.
- **Task-based staffing**: Solo mode delegates nothing; the team lead decides the number of members; in Company mode the general manager decides the number of departments, and each department lead decides the number of work groups based on independent workload and submits 1–4 peer work groups at once with `assign_workgroups`. The model checks capacity with `staffing` and `list_agents` and reuses existing members.
- **Select and lock reasoning effort**: each of the three levels can use Off / Low / High / Max. After the first confirmation, all three levels for the conversation are fixed together; switching modes, rework, or resuming does not change them.
- **Separate planning and startup slots**: department leads can submit multiple work groups in one batch; `staffing` reports the batch submission limit, an equal-share reference per department, and an estimate of groups that can start immediately after reservations; temporarily idle slots can be borrowed, and queued groups continue as slots free up. The main conversation can set **5 to 25 subordinate slots** (default 12; the general manager is separate), shared across modes; subagent concurrency can be 8 / 10 / 12 (the lower of the host limit and this setting); every new department must reserve a work-group slot, and full capacity queues or waits.
- **Automatic release and history**: when a member finishes its run, its slot is released automatically and the member is folded under **History**; the next stage can create new members directly, and duplicate names get a numeric suffix. Rework wakes the original member with `send_message` and rechecks capacity; a running or queued name cannot be duplicated.
- **On-demand expansion**: the company or team main agent can call `request_staff` to request 1–5 extra slots; the main conversation's **Expansion pending** prompt can reject, approve 1, or approve all. Going above 20 requires another Token-cost confirmation; no answer within 3 minutes keeps the current limit. The headcount limit does not cap cumulative Token use.
- **Headcount and supervisor**: in **Company** → **Headcount & supervisor**, set subordinate slots (5–25, default 12), concurrency (8/10/12, subject to the DSH host limit), and the supervisor switch; the command is `/workmode plan <5-25> <8|10|12> on|off` (add `confirm` above 20). Company mode reserves one slot for a level-2 supervisor by default; the supervisor patrols locally every minute, wakes the model only when an anomaly needs attention, and can only submit suggestions with `review_team`, never write project files or dispatch work.
- **Enforced layered delegation**: the general manager can only create departments with `subagent`, team leads can only create execution members with `subagent`, and company department leads must create peer work groups with `assign_workgroups`; Solo mode, work groups, and leaf roles cannot delegate further, and there is no fourth level in Company mode.
- **Structured briefs and write boundaries**: `subagent` requires `name`, `description`, `goal`, `scope`, `deliverable`, and `acceptance`; every job in `assign_workgroups` also requires `writes` (use `[]` for read-only). Submitting a single group requires `singleReason`. While more groups can still be added, a single group declaring four or more distinct write paths triggers a split check; if it is truly one indivisible change, explain the dependency and set `atomicChange: true`.
- **Guardrails against bypassing**: blocks `subagent_fork`, `workflow`, and `run_workflow`; department leads cannot bypass `assign_workgroups` by creating groups with `subagent`; `send_message` only works between members of the current work mode; Company mode reserves concurrency slots for work groups.
- **Panel and commands**: the mode button next to the input shows the current mode, headcount, lock state, and member tree, and supports idle switching, per-level effort settings, headcount and supervisor settings, and handling pending expansion; supports `/workmode 个人|团队|公司`, `/workmode lock off|low|high|max ...`, and `/workmode plan <5-25> <8|10|12> on|off [confirm]`.
- **Offline install and upgrade**: ships plugin packages, a bundled Zod archive, a one-click offline installer, and checksums; supports fresh installation or upgrading an unmodified 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview installation to 1.3.0 final (an existing 1.3.0 final installation is not overwritten).

## Work Modes

| Mode | Role hierarchy | Default effort (before locking) | Staffing and responsibilities |
| --- | --- | --- | --- |
| Solo mode | Individual executor | High | Plans, executes, checks, and delivers independently; no delegation. |
| Team mode | Team lead → Execution member | High → Low | The lead breaks down tasks, decides team size, and accepts results; members execute their briefs and self-check. |
| Company mode | General manager → Department lead → Work group | High → High → Low | The general manager decides the number of departments and final acceptance, and can enable a level-2 supervisor; department leads decide the number of work groups, submit multiple peer groups in one batch, and review results; work groups execute, self-check, and return evidence. |

> The table shows the default effort before locking. After the first confirmation, the locked values are shared by all three levels and apply to all subsequent modes and members in the conversation. Role names and duties are written into the system prompt; whether to delegate, how many departments/work groups to create, and rework decisions are left to the model based on the task.

## Reasoning Effort and Locking

- Each of the three levels can use **Off / Low / High / Max**. We recommend starting with **High / High / Low**. Max must be selected explicitly and costs more; all members at a level share its effort.
- Before locking, defaults apply: Solo High, Team High / Low, Company High / High / Low.
- The first confirmation fixes all three per-level values, including levels not currently in use. Switching modes, rework, or resuming cannot re-lock them; open a new conversation to change them.
- UI: click the `公司` (Company) button next to the input → `设置各级思考强度` (Set effort for each level) → choose the three levels → `锁定本对话档位` (Lock levels for this conversation) and confirm. Only an idle main conversation can do this; the selected model must support the chosen levels.
- Command: sending `/workmode lock high high low` locks immediately, with no second confirmation.
- Settings affect only subsequent requests, not calls already made. The native model menu shows the host selection; the plugin corrects the effort on the next run. Manually changing effort mid-run may cause the plugin to block a mismatched step, which then needs a retry.
- Locked levels are restored from DSH command records and are not written to project files; the plugin does not switch models or paid routes.

## Staffing, Grouping, and Concurrency

- No fixed headcount: the model first queries `staffing` and `list_agents`, then decides how many people to use based on independently acceptable deliverables, file boundaries, and dependencies. Every brief must state its goal, scope, deliverable, and acceptance criteria.
- **Batched company work groups**: a department lead agrees interfaces and write boundaries first, then uses `assign_workgroups` to submit 1–4 peer work groups in one batch based on workload, while keeping shared foundations, key decisions, integration, and acceptance. Two large independent tasks can become two groups; more independent modules can be split into 2–4 groups based on workload. Work groups are leaves and cannot delegate further. The batch waits for all groups; partial failures are reported per group so only unfinished items need follow-up.
- **Single group and split check**: submitting one group requires `singleReason` explaining why it cannot be split. When more groups can still be added and capacity is sufficient, a single group declaring four or more distinct write paths triggers a split reminder. If the change is genuinely indivisible, explain the dependency in `singleReason` and set `atomicChange: true`. Four paths is a review heuristic; actual workload is judged by the lead.
- **Startable versus total groups**: `staffing` reports separate estimates for the batch submission limit, an equal-share reference per department, and how many groups can start immediately after reservations. With the default 12 subordinate slots, four leads and one supervisor occupy 5 slots, leaving 7 work-group slots that can be split 2/2/2/1; to give all four departments two groups while keeping a supervisor, set 13 subordinate slots. With subagent concurrency 8 and four department leads reserved, a conservative immediate estimate is 1 group per department. Idle slots from other departments can be borrowed, and queued groups continue after existing groups finish; the submission limit is an estimate at query time, and actual startup depends on contention across departments.
- **Write-path preflight**: each group declares exclusive workspace-relative files or directories in `writes` (use `[]` for read-only). The batch checks for duplicate group names, obvious path overlaps, and parent/child conflicts. The check only covers declared paths; it cannot detect aliases, links, cross-batch or cross-department conflicts, and does not replace file permissions. Existing tasks are not automatically split.
- The main conversation can set **5 to 25 subordinate slots** (default 12; the general manager is separate), shared across modes; running and queued members occupy slots, finished members do not. Adjust with `/workmode plan` or **Company** → **Headcount & supervisor**; 21–25 slots require another Token-cost confirmation. The headcount limit is not a spending cap.
- Subagent concurrency can be **8 / 10 / 12**; the actual scheduler uses the lower of that setting and the DSH host limit (default 8). Company mode requires a maximum recursion depth of at least **2** and concurrency of at least **2**; the plugin never raises host limits on its own.
- Every new department must reserve one work-group slot. When concurrency is full, the plugin waits for dispatched work groups to deliver before checking capacity again.
- Finished members release their slots automatically, so the next stage can create new members directly; for rework, the lead wakes a history member with `send_message` and capacity is rechecked. History does not occupy slots, but cumulative Token use and cost still grow across rounds.
- **Level-2 supervisor**: Company mode reserves one slot for a level-2 supervisor by default, using the level-2 effort; the supervisor can only submit suggestions with `review_team`, never write project files or dispatch work. It patrols locally every 60 seconds and wakes the model only after the same anomaly is seen twice in a row, at most once per batch, with at least 5 minutes between model patrols; triggers include a whole batch queued for at least 3 minutes, a lone remaining group in a batch for at least 5 minutes, a department still unstaffed after 5 minutes, or 10 minutes without a new step. Disabling the supervisor stops further patrols and returns its slot; without a free slot or during cooldown, a local notice is shown first.
- **On-demand expansion**: the company or team main agent can call `request_staff` to request 1–5 extra slots; in **Expansion pending**, reject, approve 1, or approve all. Going above 20 requires another confirmation, and no answer within 3 minutes keeps the current limit; only one request per session is allowed at a time, with a hard cap of 25. Expansion does not change locked reasoning effort.
- Internal acceptance affects quality only; actual permissions remain controlled by DSH and the user. Shared files have no automatic write isolation, so each group's write scope should be specified.

## Installation (Windows Offline Bundle)

### Requirements

- DSH desktop on Windows compatible with DSH NEXT 2.0.28 (host 0.3.0-rc.2)
- Node.js 22 or newer
- The system `tar` command (used to extract the bundled Zod archive)

### Fresh Install and Upgrade

1. Download the latest full ZIP from [Releases](https://github.com/SAMY0913/dsh-workmodes/releases/latest), or use `鲸队 · DSH 工作模式 v1.3.0 完整包.zip` in the repository root. Extract it to a local folder and keep the directory layout (do not copy just one `.tgz`). The repository root also keeps the v1.0.0, v1.1.0, and v1.2.0 full packages for rollback.
2. Launch DSH once to finish initialization, then **quit DSH**.
3. Double-click `离线安装.cmd` in the extracted folder.
4. The script checks the Node.js version and runs `node 源码/offline.mjs`:
   - verifies the SHA-256 of the bundled `安装包/zod-3.25.76.tgz`;
   - fresh install: backs up profile config to `$DSH_HOME/workmodes-backups/` (default `~/.dsh` when `DSH_HOME` is unset), copies the plugin to `profiles/desktop/plugins/dsh-workmodes`, creates the `node_modules/dsh-workmodes` link, and updates the profile's `package.json` and lockfiles;
   - existing install: calls `upgrade.mjs`, which accepts only an unmodified 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview install, verifies old file hashes, backs up to `$DSH_HOME/workmodes-backups/v<old-version>-<timestamp>/`, and then replaces it with 1.3.0 final; if 1.3.0 final is already installed, it reports and stops without overwriting;
   - a failed profile config write rolls back the config; a failed upgrade restores the replaced plugin files.
5. Reopen DSH. If the desktop still shows the old panel, save your work, fully quit DSH, and reopen it.

> Upgrade is supported only from an unmodified 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview local installation; local modifications cause it to stop rather than overwrite. Do not treat a single `.tgz` as the full offline bundle.

## Usage

1. Create a new session in DSH and choose a workspace.
2. In the native Mode menu (preset selector), choose **Solo mode**, **Team mode**, or **Company mode**.
3. Choose a model that supports the desired reasoning levels, such as **DeepSeek Flash**.
4. After entering the session, click the mode button next to the input:
   - view the current mode, role duties, reasoning effort, and lock state;
   - view the current headcount and the member tree created in this conversation (including folded **History** members), with manual refresh;
   - while idle, configure and lock per-level reasoning effort, or switch modes with one click;
   - view and adjust subordinate slots, concurrency, and the supervisor setting; when expansion is pending, reject, approve 1, or approve all;
   - in narrow windows, the button may show only an icon.
5. You can also use commands:
   - `/workmode 个人`, `/workmode 团队`, `/workmode 公司` to switch modes;
   - `/workmode` alone to query the current mode;
   - `/workmode lock high high low` to lock the three per-level values for this conversation immediately (the three values correspond to levels 1–3 in order);
   - `/workmode plan 12 8 on` to adjust subordinate slots, concurrency, and the supervisor (add `confirm` at the end above 20).

**Notes**:

- Company mode requires DSH maximum recursion depth of at least **2** and concurrency of at least **2**. All descendants share the host concurrency limit; the plugin never raises it.
- Subordinate slots can be set from 5 to 25 (default 12; the general manager is separate); concurrency can be 8 / 10 / 12, using the lower of that setting and the host limit. The headcount limit does not cap cumulative Token use.
- Company mode enables a level-2 supervisor by default and reserves one slot for it; the supervisor only makes suggestions and cannot dispatch work or write files. Finished members release their slots automatically and fold into **History**; rework wakes them with `send_message`.
- After upgrading from a 1.3.0 preview, fully quit and reopen DSH before continuing the existing conversation.
- In Company mode, department leads create work groups in batches with `assign_workgroups`; `subagent` is only for the general manager to create departments and team leads to create execution members. Work groups cannot delegate further, and Company mode has no fourth level.
- The plugin uses the current conversation's model and provider and does not switch providers.
- Locking levels and switching modes are limited to an idle main conversation. If the current model does not support the selected levels, the host may refuse to run; choose a supported model.
- The top bar keeps the initial preset name and marks the current mode separately after a switch; existing members stay in their original mode when the mode changes.

## Trial and Acceptance

In Company mode, enter:

> Review the current project read-only. Decide the number of departments and work groups yourself, rank the three most important issues by impact, and include evidence, the actual division of labor, and the general manager's acceptance conclusion.

Expected: the model first uses `staffing` and `list_agents` to check capacity, decides the number of departments and work groups based on project size, department leads submit peer work groups in batches with `assign_workgroups`, then the hierarchy reviews results and gives an acceptance conclusion. Actual results depend on the project; verify the file locations, whether the evidence is real, whether the division of labor matches the briefs, and whether the general manager finished acceptance.

You can also use this deterministic example:

> Use one department and two work groups to compute the sum and the sum of squares of all integers from 1 to 100. The department lead should recompute, and the general manager should verify before giving me the results and actual division of labor. Read-only throughout.

The department lead submits both groups in one batch with `assign_workgroups`, declaring each group's `writes`. The expected results are **5050** and **338350**. In either example, `completed` only means a run ended, and an idle member does not mean acceptance passed; rely on actual artifacts and the acceptance conclusion.

## How It Works

- `源码/index.js`: registers three read-only session projections with DSH — `workmodesPlan` (headcount, concurrency, supervisor, and expansion requests), `workmodesLevels` (locked three-level settings), and `workmodesV1` (current mode) — and restores state from `command/run` and `command/done` events. It writes no project files or separate logs.
- `源码/policy.js`: defines the three modes, roles, default effort, and role prompts; registers `staffing`, `assign_workgroups`, custom `subagent`, `review_team`, and `request_staff` tools that validate brief fields, parent-child hierarchy, batch limits, duplicate group names and `writes` path conflicts, concurrency slots, and effort; blocks tools that could bypass delegation limits; implements `/workmode` (mode, locking, `plan`/`vote`/`notice`) and level locking; and corrects agent effort through the `agent/status`, `agent/inbox/claimed`, and `agent/pre-step` hooks.
- `源码/limits.js`: implements the headcount, concurrency, supervisor, and expansion request/approval state machine (`/workmode plan`, `request_staff`); subordinate slots are 5–25, concurrency is 8 / 10 / 12, slots above 20 require another Token-cost confirmation, and the hard cap is 25.
- `源码/supervision.js`: implements level-2 supervisor patrols — local stats every minute, waking the model on demand, and submitting suggestions through `review_team`; shows a local notice first when no slot is free or during cooldown.
- `源码/roster.js`: manages headcount and concurrency budgets for a main conversation (5–25 slots, default 12, `MAX_BATCH=4`); shares slots across modes, reserves work-group slots for departments, computes batch limits, equal-share references, and immediate-start estimates, and handles automatic release, history folding, slot borrowing, queueing, waiting, cancellation release, and waking history members.
- `源码/client.js`: DSH web client plugin that renders the mode button, panel, member tree, "History", per-level effort/locking, headcount and supervisor settings, and expansion confirmation UI using session and command capabilities injected by the host.
- `源码/cordis.patch.yml`: plugin bundle entry that inserts host plugin `dsh-workmodes` and three independent presets `wm-solo`, `wm-team`, and `wm-company` (order 21–23); it does not set a default preset or change global model routing, host maximum recursion depth, or concurrency.
- `源码/build.mjs`: regenerates `cordis.patch.yml` from the DSH 0.3.0-rc.2 standard preset, preserving the upstream standard tools and plan-mode sections.
- `源码/install.mjs` / `源码/offline.mjs` / `源码/upgrade.mjs`: local profile installation, offline installation (including Zod verification and extraction), and hash-checked upgrade/rollback from 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview to 1.3.0 final.

## Repository Layout

```text
.
├─ 安装包/                       # plugin packages (1.0.0 / 1.1.0 / 1.2.0 / 1.3.0) and standalone Zod archive
├─ 界面预览/                     # 12 screenshots: themes, mode switch, narrow window, effort UI, locked state, and v1.3 panels
├─ 源码/                         # full source, docs, tests, and installer scripts
│  ├─ docs/                      # 6 screenshots used by the READMEs
│  ├─ test/                      # unit/batch-delegation tests plus isolated-host scenario, stress, and supervisor tests
│  ├─ index.js                   # read-only session projections (settings, mode, locked levels)
│  ├─ policy.js                  # mode/role policy, batch delegation and validation, commands, supervisor and effort hooks
│  ├─ limits.js                  # headcount, concurrency, supervisor, and expansion request/approval
│  ├─ supervision.js             # level-2 supervisor patrols and suggestion reports
│  ├─ roster.js                  # headcount, auto-release, batch estimates, concurrency budget, and queueing
│  ├─ client.js                  # in-conversation UI, settings, and expansion confirmation panel
│  ├─ cordis.patch.yml           # plugin bundle and three preset declarations
│  ├─ build.mjs                  # preset generator
│  ├─ install.mjs                # local profile installer
│  ├─ offline.mjs                # offline installer and test-dependency extractor
│  ├─ upgrade.mjs                # 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview → 1.3.0 verified upgrade
│  ├─ package.json
│  ├─ README.md                  # source documentation
│  └─ DSH-LICENSE                # upstream DSH MIT license
├─ 鲸队 · DSH 工作模式 v1.0.0 完整包.zip  # old full package (for rollback)
├─ 鲸队 · DSH 工作模式 v1.1.0 完整包.zip  # old full package (for rollback)
├─ 鲸队 · DSH 工作模式 v1.2.0 完整包.zip  # old full package (for rollback)
├─ 鲸队 · DSH 工作模式 v1.3.0 完整包.zip  # latest full offline package
├─ 鲸队 v1.1.0 升级说明.txt      # 1.1.0 release highlights
├─ 鲸队 v1.2.0 升级说明.txt      # 1.2.0 release highlights
├─ 鲸队 v1.3.0 升级说明.txt      # 1.3.0 release highlights
├─ 离线安装.cmd                  # Windows one-click installer entry
├─ 先读我.txt                    # quick start and restore/install notes
├─ SHA256SUMS.txt                # checksums of release files
├─ README.md                     # Chinese README (default)
├─ README.en.md                  # English README (this file)
├─ LICENSE                       # MIT license
└─ .gitignore
```

## Boundaries and Caveats

- **Preset locked after the first turn**: DSH locks the native preset after the first turn. Existing Standard and Codex collaboration sessions do not turn into plugin sessions; do not make these three presets the global default, or new collaboration sessions may inherit them.
- **Permission boundary**: `scope` in a brief is a delivery contract, not an additional filesystem sandbox; actual reads and writes still follow DSH's existing permissions and approvals.
- **Batched delegation and write boundaries**: `writes` is only used to declare and check work within a batch; it is not filesystem isolation. The preflight cannot detect aliases, links, cross-batch or cross-department conflicts, and existing tasks are not split automatically. Shared parts should have a single owner, and the lead coordinates separate batches.
- **Staffing and division of labor**: the plugin enforces the identity limit, hierarchy, required brief fields, batch limits, and waiting for subordinates, but does not guarantee that the model will use all three levels or choose an optimal headcount. Task decomposition quality, rework, and acceptance still depend on model behavior and user instructions. Isolated-host tests use scripted models to verify scheduling, limits, write-path preflight, and layered returns, not the real model's autonomous staffing accuracy.
- **Effort locking**: after locking, values cannot be changed in the same conversation; start a new conversation to change them. Settings affect only subsequent requests. The selected model must support the chosen levels; manually changing effort during a run may abort a step and require a retry.
- **Shared files**: subagents share the workspace; the plugin does not automatically isolate file writes. Specify each group's write scope in its brief.
- **Host defaults untouched**: the plugin does not override Standard mode, switch providers or models, or change the default preset, host maximum recursion depth, or concurrency limit; it only registers its own presets, three read-only session projections, and policy hooks.
- **Removing the plugin**: finish related tasks first; after disabling it in DSH plugin management, old sessions need the plugin re-enabled to continue.
- **Community project**: this is not an official DeepSeek project; DSH and related marks belong to their respective owners.

## Development and Testing

Run from the repository root (Node.js 22+ required):

```powershell
# 1. Extract the bundled Zod archive to 源码/node_modules (for tests only; fails if it already exists)
node 源码/offline.mjs --deps-only

# 2. Run policy, batch, concurrency, and supervisor tests
cd 源码
node --test test/policy.test.js test/roster.test.js test/batch.test.js test/monitor.test.js
# or npm test
```

- `test/host-scenario.mjs` and `test/stress.mjs` inject an isolated DSH test host and use scripted model responses; **do not run them in the real desktop host**.
- `build.mjs` requires the DSH 0.3.0-rc.2 standard preset path to generate presets: `node build.mjs <standard-preset-file>`.
- `upgrade.mjs` accepts only an unmodified 1.0.0 / 1.1.0 / 1.2.0 / 1.3.0 preview local installation; test the upgrade path in an isolated environment or test profile.
- After changing `cordis.patch.yml`, update its checksum in `SHA256SUMS.txt` (if republishing the distribution).

## License and Credits

- The project code is released under the **MIT License**; see [LICENSE](LICENSE).
- The standard tool declarations and plan-mode sections in `源码/cordis.patch.yml` come from the **DeepSeek Harness 0.3.0-rc.2** standard preset and are retained under the upstream **MIT License**; see [源码/DSH-LICENSE](源码/DSH-LICENSE) for the full text.
- Thanks to DeepSeek Harness for the open plugin mechanism and documentation.

---

If this project helps you, consider giving it a Star ⭐ or opening an Issue / PR.
