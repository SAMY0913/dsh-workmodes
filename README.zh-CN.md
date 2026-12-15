# 鲸队 · DSH 工作模式

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/English-README-blue?style=for-the-badge" alt="English"></a>
  <a href="README.zh-CN.md"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-README-red?style=for-the-badge" alt="简体中文"></a>
</p>

![DSH NEXT](https://img.shields.io/badge/DSH%20NEXT-2.0.28-blue)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933)
![License](https://img.shields.io/badge/License-MIT-green)

为 DeepSeek Harness（DSH）增加「个人 / 团队 / 公司」三种工作模式的插件。它在 DSH 原生模式菜单中加入三个预设，按角色层级固定推理档位，约束真实的逐级派单与验收，并在对话内提供可视化的模式面板。

> 适配基线：**DSH NEXT 2.0.28**，宿主 **0.3.0-rc.2**。本项目为社区/个人项目，非 DeepSeek 官方发布。

## 界面预览

| 公司模式 · 浅色 | 公司模式 · 深色 |
| --- | --- |
| ![公司模式 · 浅色](源码/docs/panel-light.png) | ![公司模式 · 深色](源码/docs/panel-dark.png) |
| 对话内切换模式 | 窄窗口适配 |
| ![对话内切换](源码/docs/switched.png) | ![窄窗口](源码/docs/mobile.png) |

## 功能特性

- **三种工作模式**：个人、团队、公司，对应不同的角色层级与职责边界。
- **固定推理档位**：角色固定使用 High / Low，不改全局模型或提供商；沿用当前会话的模型与提供商。
- **逐级强制派单**：总经理只能创建部门，部门只能创建工作组，团队负责人只能创建执行成员；个人模式和末级禁止继续委派。
- **结构化任务书**：自定义 `subagent` 工具必须提供 `name`、`description`、`goal`、`scope`、`deliverable`、`acceptance`，禁止附加参数或改写档位。
- **防止绕过**：屏蔽 `subagent_fork`、`workflow`、`run_workflow` 等绕过入口；`send_message` 仅可在当前工作模式的成员间使用；公司模式为工作组预留并发名额。
- **对话内切换**：输入框旁的模式按钮展示当前分工，支持空闲切换；窄窗口自动收起文字。
- **命令与回放**：支持 `/workmode 个人|团队|公司`；会话状态从 DSH 的命令记录中只读回放，不写项目文件、不增设独立服务。
- **离线安装套件**：随仓库附带插件包与 Zod 依赖归档，提供一键离线安装脚本和校验和。

## 三种工作模式

| 模式 | 角色层级 | 推理档位 | 职责要点 |
| --- | --- | --- | --- |
| 个人模式 | 个人执行者 | High | 独立规划、执行、检查并交付，禁止委派。 |
| 团队模式 | 团队负责人 → 执行成员 | High → Low | 负责人拆解任务、明确验收并集成复验；成员按任务书执行自检。 |
| 公司模式 | 总经理 → 部门负责人 → 工作组 | High → High → Low | 总经理决策与最终审批；部门负责人拆解工作包并派出工作组；工作组执行并提交证据。 |

> 层级名称与职责同时写入系统提示词，指导模型按角色行为；具体是否派单、部门数量与返工由模型根据指令判断。组织结构图展示的是当前模式下的**可用角色**。

## 安装（Windows 离线套件）

### 环境要求

- Windows 上兼容 DSH NEXT 2.0.28（宿主 0.3.0-rc.2）的 DSH 桌面版
- Node.js 22 或更高版本
- 系统自带 `tar`（用于解压随附的 Zod 归档）

### 安装步骤

1. 将完整 ZIP 解压到本地，保持目录结构（不要只拷贝其中一个 `.tgz`）。
2. 启动一次 DSH 完成初始化，然后**退出 DSH**。
3. 双击根目录的 `离线安装.cmd`。
4. 脚本检查 Node.js 版本后调用 `node 源码/offline.mjs`：
   - 校验随附 Zod 归档的 SHA-256；
   - 检测是否已有安装记录，已安装则停止，不覆盖现有版本；
   - 将原配置备份到 `$DSH_HOME/workmodes-backups/<时间戳>/`（未设置 `DSH_HOME` 时为 `~/.dsh`）；
   - 将插件复制到 DSH 的 `profiles/desktop/plugins/dsh-workmodes`，并创建 `node_modules/dsh-workmodes` 链接；
   - 更新 profile 的 `package.json` 与锁文件，将 `dsh-workmodes` 加入 bundle 列表；任一步失败会回滚已修改的配置。
5. 安装完成后重新打开 DSH。

> 备份仅保存在本机。若需停用插件，请先在 DSH 中结束相关任务，再通过 DSH 插件管理停用；依赖这些预设的旧会话需要重新启用插件才能继续。

## 使用

1. 在 DSH 新建会话并选择工作区。
2. 在原生「模式」菜单（预设选择处）选择 **个人模式**、**团队模式** 或 **公司模式**。
3. 选择支持 High 和 Low 档位的模型，例如 **DeepSeek Flash**。
4. 进入会话后，点击输入框旁的模式按钮：
   - 查看当前模式、角色职责与思考强度；
   - 查看本会话已创建的角色树，并可手动刷新；
   - 在空闲时一键切换工作模式（任务运行中或存在运行中的子代理时锁定）。
5. 也可以输入命令：`/workmode 个人`、`/workmode 团队`、`/workmode 公司`；单独输入 `/workmode` 查询当前模式。只有主对话可以切换模式。

**注意**：

- 公司模式需要 DSH 的最大递归深度至少为 **2**，并发上限至少为 **2**；所有后代共享宿主并发上限，插件不会擅自提高上限。
- 插件沿用当前对话的模型和提供商，不使用 Max 档位，不切换模型提供商。
- 当前模型若不支持 High / Low，宿主可能拒绝执行；请从模型菜单选择支持的模型。
- 顶栏保留初始预设名，切换后另标当前模式；旧成员保留在原模式中，不会随切换改变。

## 试用与验收

在公司模式下输入：

> 请用一个部门和两个工作组，分别计算 1 到 100 的整数和与平方和。部门负责人复算，总经理验收后给我结果和实际分工。全程只读。

预期结果为：整数和 **5050**，平方和 **338350**。面板下方会按当前模式列出本会话已创建的成员，可点击刷新。`completed` 只表示运行结束，空闲也不代表验收合格；请以实际产物与验收结论为准。

## 工作原理

- `源码/index.js`：向 DSH 注册只读会话投影 `workmodesV1`，从 `command/run` 与 `command/done` 事件恢复当前模式，不写入任何项目文件或独立日志。
- `源码/policy.js`：定义三种模式、角色、固定档位与职责提示词；注册自定义 `subagent` 工具，校验任务书字段、父子层级与并发名额；拦截绕过派单限制的工具；实现 `/workmode` 命令与 `agent/status`、`agent/inbox/claimed`、`agent/pre-step` 的档位固定逻辑。
- `源码/client.js`：DSH Web 客户端插件，渲染输入框旁的模式按钮、模式面板与成员树，复用宿主注入的会话与命令能力。
- `源码/cordis.patch.yml`：插件包入口，插入宿主插件 `dsh-workmodes` 与三个独立预设 `wm-solo`、`wm-team`、`wm-company`（order 21–23）；不设置默认预设，不修改全局模型路由或宿主最大深度。
- `源码/build.mjs`：根据 DSH 0.3.0-rc.2 标准预设重新生成 `cordis.patch.yml`（保留上游标准工具与计划模式段落）。
- `源码/install.mjs` / `源码/offline.mjs`：本地 profile 安装与离线安装脚本；后者附带 Zod 归档校验与解压逻辑。

## 仓库结构

```text
.
├─ 安装包/                       # 插件包与独立 Zod 依赖归档
├─ 界面预览/                     # 明暗主题、对话内切换、窄窗口截图
├─ 源码/                         # 完整源码、文档、测试与安装脚本
│  ├─ docs/                      # README 使用的界面截图
│  ├─ test/                      # 单元测试与隔离宿主场景测试
│  ├─ index.js                   # 会话投影（模式状态回放）
│  ├─ policy.js                  # 模式/角色策略、派单工具与命令
│  ├─ client.js                  # 对话内 UI
│  ├─ cordis.patch.yml           # 插件包与三个预设声明
│  ├─ build.mjs                  # 预设生成脚本
│  ├─ install.mjs                # 本地 profile 安装脚本
│  ├─ offline.mjs                # 离线安装与测试依赖解压脚本
│  ├─ package.json
│  ├─ README.md                  # 源码说明
│  └─ DSH-LICENSE                # DSH 上游 MIT 许可
├─ 离线安装.cmd                  # Windows 一键安装入口
├─ 先读我.txt                    # 快速上手与恢复安装说明
├─ SHA256SUMS.txt                # 发行文件校验和
├─ README.md                     # English README
├─ README.zh-CN.md               # 简体中文说明（本文件）
├─ LICENSE                       # MIT 许可
└─ .gitignore
```

## 边界与注意事项

- **首轮锁定预设**：DSH 在会话首轮后锁定原生预设。已有的标准模式与 Codex 协作会话不会自动变成插件会话；不要把这三个预设设为全局默认，避免新建协作会话继承它们。
- **权限边界**：任务书中的 `scope` 是交付约定，不是额外的文件系统沙箱；实际读写仍遵循 DSH 原有的权限和审批机制。
- **真实派单与验收**：插件强制任务字段、层级和等待下级返回，但具体任务拆分质量、是否派单、返工与验收结论仍取决于模型表现和用户指令；`completed` 不等于验收通过。
- **模型档位**：角色档位固定；运行中手动改档可能导致该步中止，下次运行会恢复角色档位。
- **不修改宿主默认**：插件不覆盖标准模式、不切换提供商、不使用 Max、不修改默认预设或最大递归深度；仅注册自己的预设与一个只读会话投影。
- **移除插件**：移除前先结束相关任务；在 DSH 插件管理中停用后，旧会话需要重新启用插件才能继续。
- **社区项目**：本项目非 DeepSeek 官方项目，DSH 名称与相关商标归其权利人所有。

## 开发与测试

在仓库根目录执行（需要 Node.js 22+）：

```powershell
# 1. 解压随附 Zod 到 源码/node_modules（仅测试用；已存在时会报错）
node 源码/offline.mjs --deps-only

# 2. 运行策略与预设测试
cd 源码
node --test test/policy.test.js
# 或 npm test
```

- `test/host-scenario.mjs` 用于注入隔离的 DSH 测试宿主，模型适配器只返回脚本化响应，**不要在正式桌面宿主中执行**。
- `build.mjs` 生成预设时需要传入 DSH 0.3.0-rc.2 的标准预设文件路径：`node build.mjs <标准预设文件>`。
- 修改 `cordis.patch.yml` 后，请同步更新 `SHA256SUMS.txt` 中对应文件的校验值（如重新发布分发包）。

## 许可证与致谢

- 本项目代码以 **MIT License** 发布，见 [LICENSE](LICENSE)。
- `源码/cordis.patch.yml` 中的标准工具声明和计划模式段落来自 **DeepSeek Harness 0.3.0-rc.2** 的标准预设，依上游 **MIT License** 保留，许可全文见 [源码/DSH-LICENSE](源码/DSH-LICENSE)。
- 感谢 DeepSeek Harness 提供的开放插件机制与文档。

---

如果这个项目对你有帮助，欢迎 Star ⭐ 或提交 Issue / PR。
