# DSH Workmodes

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/English-README-blue?style=for-the-badge" alt="English"></a>
  <a href="README.zh-CN.md"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-README-red?style=for-the-badge" alt="简体中文"></a>
</p>

![DSH NEXT](https://img.shields.io/badge/DSH%20NEXT-2.0.28-blue)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933)
![License](https://img.shields.io/badge/License-MIT-green)

A plugin for DeepSeek Harness (DSH) that adds three work modes — Solo, Team, and Company. It registers three presets in DSH's native mode menu, pins reasoning effort by role, enforces structured delegation and acceptance across the hierarchy, and provides an in-conversation mode panel.

> Baseline: **DSH NEXT 2.0.28**, host **0.3.0-rc.2**. This is a community project and is not an official DeepSeek release.

## Screenshots

| Company mode · Light | Company mode · Dark |
| --- | --- |
| ![Company mode · Light](源码/docs/panel-light.png) | ![Company mode · Dark](源码/docs/panel-dark.png) |
| Switching modes in a conversation | Narrow-window layout |
| ![Switching modes in a conversation](源码/docs/switched.png) | ![Narrow-window layout](源码/docs/mobile.png) |

## Features

- **Three work modes**: Solo, Team, and Company, each with its own role hierarchy and responsibility boundaries.
- **Fixed reasoning effort**: roles use fixed High / Low effort levels without changing the global model or provider; the plugin inherits the current conversation's model and provider.
- **Enforced layered delegation**: the general manager can only create departments, departments can only create work groups, and a team lead can only create execution members; solo mode and leaf roles cannot delegate further.
- **Structured briefs**: the custom `subagent` tool requires `name`, `description`, `goal`, `scope`, `deliverable`, and `acceptance`, and rejects extra parameters or effort overrides.
- **Guardrails against bypassing**: blocks `subagent_fork`, `workflow`, and `run_workflow`; `send_message` only works between members of the current work mode; Company mode reserves concurrency slots for work groups.
- **In-conversation switching**: the mode button next to the input box shows the current division of labor and supports idle switching; narrow windows collapse the label to an icon.
- **Command and replay**: supports `/workmode 个人|团队|公司`; session state is replayed read-only from DSH command records, with no project files written and no separate service added.
- **Offline installer bundle**: ships the plugin package and a bundled Zod archive, with a one-click offline installer and checksums.

## Work modes

| Mode | Role hierarchy | Reasoning effort | Responsibilities |
| --- | --- | --- | --- |
| Solo mode | Individual executor | High | Plans, executes, checks, and delivers independently; delegation is disabled. |
| Team mode | Team lead → Execution member | High → Low | The lead breaks down tasks, defines acceptance criteria, and integrates and re-checks; members execute their brief and self-check. |
| Company mode | General manager → Department lead → Work group | High → High → Low | The general manager makes decisions and gives final approval; the department lead splits work packages and dispatches work groups; work groups execute and provide evidence. |

> Role names and duties are also written into the system prompt to guide model behavior. Whether a model delegates, how many departments it creates, and whether it reworks deliverables are determined by the model from the instructions. The organization chart shows the **available roles** for the current mode.

## Installation (Windows offline bundle)

### Requirements

- DSH desktop for Windows compatible with DSH NEXT 2.0.28 (host 0.3.0-rc.2)
- Node.js 22 or later
- System `tar` (used to extract the bundled Zod archive)

### Steps

1. Extract the full ZIP locally and keep the directory structure (do not copy only one `.tgz`).
2. Start DSH once to complete initialization, then **quit DSH**.
3. Double-click `离线安装.cmd` in the repository root.
4. The script checks the Node.js version and runs `node 源码/offline.mjs`:
   - verifies the SHA-256 of the bundled Zod archive;
   - detects an existing installation and stops without overwriting it;
   - backs up the original configuration to `$DSH_HOME/workmodes-backups/<timestamp>/` (`~/.dsh` when `DSH_HOME` is not set);
   - copies the plugin to `profiles/desktop/plugins/dsh-workmodes` in DSH and creates a `node_modules/dsh-workmodes` link;
   - updates the profile's `package.json` and lockfile to add `dsh-workmodes` to the bundle list; if any step fails, modified configuration is rolled back.
5. Restart DSH after installation.

> Folder names in this repository (such as `源码`, `安装包`, and `离线安装.cmd`) are part of the distribution; keep them unchanged. Integrations and commands use these paths. Backups stay local. To disable the plugin, end related tasks in DSH first and disable it in DSH's plugin manager; old sessions that depend on these presets must re-enable the plugin to continue.

## Usage

1. Create a new session in DSH and choose a workspace.
2. In the native mode / preset menu, select **个人模式 (Solo Mode)**, **团队模式 (Team Mode)**, or **公司模式 (Company Mode)**.
3. Choose a model that supports both High and Low effort, such as **DeepSeek Flash**.
4. In the session, click the mode button next to the input box:
   - view the current mode, role responsibilities, and reasoning effort;
   - view the role tree created in this session and refresh it manually;
   - switch modes with one click while idle (locked while a task or any child agent is running).
5. Alternatively, use the command `/workmode 个人`, `/workmode 团队`, or `/workmode 公司`; run `/workmode` alone to query the current mode. Only the main conversation can switch modes.

**Notes**:

- Company Mode requires a DSH maximum recursion depth of at least **2** and a concurrency limit of at least **2**; all descendants share the host concurrency limit, and the plugin does not raise it on its own.
- The plugin inherits the current conversation's model and provider, does not use the Max effort level, and does not switch model providers.
- If the current model does not support High / Low, the host may reject execution; choose a supported model from the model menu.
- The top bar keeps the initial preset name and marks the current mode after switching. Existing members stay in their original mode after a switch.
- The built-in UI labels, role names, and `/workmode` arguments are currently in Chinese (个人 / 团队 / 公司); the preset names are 个人模式 / 团队模式 / 公司模式.

## Try it out

In Company Mode, enter:

> Please use one department and two work groups to compute the sum and the sum of squares of the integers from 1 to 100. Have the department lead re-check the results, and the general manager verify them and return the results along with the actual division of labor. Read-only throughout.

Expected results: sum **5050**, sum of squares **338350**. The panel lists the members created in the current session by mode and can be refreshed. `completed` only means a run has finished; idle does not mean accepted. Judge by actual artifacts and acceptance results.

## How it works

- `源码/index.js`: registers the read-only session projection `workmodesV1` with DSH, restores the current mode from `command/run` and `command/done` events, and does not write project files or separate logs.
- `源码/policy.js`: defines the three modes, roles, fixed effort levels, and duty prompts; registers the custom `subagent` tool, validates task fields, parent-child levels, and concurrency budgets; blocks tools that could bypass delegation limits; implements the `/workmode` command and pins effort through `agent/status`, `agent/inbox/claimed`, and `agent/pre-step`.
- `源码/client.js`: DSH web client plugin rendering the mode button, mode panel, and member tree beside the input box, reusing session and command capabilities injected by the host.
- `源码/cordis.patch.yml`: plugin bundle entry that inserts the host plugin `dsh-workmodes` and three independent presets `wm-solo`, `wm-team`, `wm-company` (order 21–23); sets no default preset and changes neither global model routing nor host maximum depth.
- `源码/build.mjs`: regenerates `cordis.patch.yml` from the DSH 0.3.0-rc.2 standard preset (keeping upstream standard tools and plan-mode sections).
- `源码/install.mjs` / `源码/offline.mjs`: local profile installer and offline installer; the latter verifies and extracts the bundled Zod archive.

## Repository layout

```text
.
├─ 安装包/                       # Plugin package and standalone Zod dependency archive
├─ 界面预览/                     # Light/dark, in-conversation switching, and narrow-window screenshots
├─ 源码/                         # Full source, docs, tests, and installer scripts
│  ├─ docs/                      # Screenshots used by the READMEs
│  ├─ test/                      # Unit tests and isolated-host scenario test
│  ├─ index.js                   # Session projection (mode state replay)
│  ├─ policy.js                  # Mode/role policy, delegation tool, and command
│  ├─ client.js                  # In-conversation UI
│  ├─ cordis.patch.yml           # Plugin bundle and three preset declarations
│  ├─ build.mjs                  # Preset generation script
│  ├─ install.mjs                # Local profile installer
│  ├─ offline.mjs                # Offline installer and test dependency extractor
│  ├─ package.json
│  ├─ README.md                  # Source-level README
│  └─ DSH-LICENSE                # Upstream DSH MIT license
├─ 离线安装.cmd                  # Windows one-click installer entry
├─ 先读我.txt                    # Quick start and restore-install notes
├─ SHA256SUMS.txt                # Checksums for distribution files
├─ README.md                     # English README (this file)
├─ README.zh-CN.md               # Simplified Chinese README
├─ LICENSE                       # MIT license
└─ .gitignore
```

## Boundaries and caveats

- **Preset locked after the first turn**: DSH locks the native preset after the first turn of a session. Existing Standard Mode and Codex collaboration sessions do not automatically become plugin sessions; do not set these three presets as the global default, or new collaboration sessions will inherit them.
- **Permission boundary**: `scope` in a brief is a delivery contract, not an additional filesystem sandbox; actual reads and writes still follow DSH's existing permission and approval mechanisms.
- **Real delegation and acceptance**: the plugin enforces task fields, hierarchy, and waiting for children, but the quality of task breakdown, whether delegation happens, rework, and acceptance conclusions still depend on the model and user instructions; `completed` does not mean accepted.
- **Model effort**: role effort is fixed; manually changing it during a run may abort that step, and the next run restores the role's effort.
- **Host defaults untouched**: the plugin does not override Standard Mode, switch providers, use Max, or change the default preset or maximum recursion depth; it only registers its own presets and one read-only session projection.
- **Removing the plugin**: end related tasks first; after disabling it in DSH's plugin manager, old sessions must re-enable the plugin to continue.
- **Community project**: this is not an official DeepSeek project; the DSH name and related trademarks belong to their respective owners.

## Development and testing

Run from the repository root (requires Node.js 22+):

```powershell
# 1. Extract the bundled Zod into 源码/node_modules (tests only; fails if it already exists)
node 源码/offline.mjs --deps-only

# 2. Run policy and preset tests
cd 源码
node --test test/policy.test.js
# or npm test
```

- `test/host-scenario.mjs` injects an isolated DSH test host whose model adapter only returns scripted responses; **do not run it in the production desktop host**.
- `build.mjs` needs the DSH 0.3.0-rc.2 standard preset file to regenerate presets: `node build.mjs <standard-preset-file>`.
- After modifying `cordis.patch.yml`, update its checksum in `SHA256SUMS.txt` (when republishing the distribution).

## License and acknowledgements

- This project's code is released under the **MIT License**; see [LICENSE](LICENSE).
- The standard tool declarations and plan-mode paragraphs in `源码/cordis.patch.yml` come from the **DeepSeek Harness 0.3.0-rc.2** standard preset and are retained under the upstream **MIT License**; see [源码/DSH-LICENSE](源码/DSH-LICENSE) for the full text.
- Thanks to DeepSeek Harness for its open plugin mechanism and documentation.

---

If this project helps you, please Star ⭐ or open an Issue / PR.
