# GitLab Issues + Labels · 26.4.3.10

独立的 Orca 插件，非 Orca 官方插件。本地安装标识为 `local.simple-gitlab-issues`。面向使用公司 GitLab 的 Windows、macOS 和 Linux 用户，三种系统使用同一个包，无需安装 npm 依赖。

26.4.3.10 用于验证插件内升级，功能和权限与 26.4.3.9 相同。使用 GitHub 版 26.4.3.9 时，点击 **Issues → Check now → Update to 26.4.3.10**，升级后核对面板版本号。

26.4.3.9 为从 GitHub 安装的插件增加 **Update to 版本号** 按钮。点击后通过本机 Orca CLI 安装对应版本，保留手动安装链接。

26.4.3.8 打开面板或切换 Orca 本地工作区时，优先按当前仓库的 GitLab `origin` 完整路径选择项目并加载 Issue。

26.4.3.7 合并项目搜索和选择。点击项目框直接展开列表，在同一个框内输入关键词筛选，选中后显示项目路径。

26.4.3.6 将项目搜索框放在项目下拉框上方，修复暗色主题下项目菜单白底浅色字的问题。项目、标签、截止日期、视图和排序选项均使用主题配色。支持自定义下拉菜单的 Orca 版本还会在窄侧栏中自动换行显示长项目名。

26.4.3.5 将侧栏旗帜替换为 [GitLab 官方单色 Tanuki 标志](https://about.gitlab.com/images/press/gitlab-logo-600-rgb.svg)，颜色跟随 Orca 主题。插件由社区独立开发。

26.4.3.4 增加 GitHub 新版本提醒。点击面板左上角的 **Issues** 查看版本、手动检查更新或打开发布页。

26.4.3.3 增加 macOS 和 Linux 的 GitLab CLI 查找和调用逻辑，支持 Homebrew 软链接和带空格的安装路径。Windows 继续使用 `glab.exe`。

26.4.3.1 增加排期和里程碑视图、截止日期和未指派筛选、负责人和里程碑搜索、排序、任务进度与快捷操作。沿用现有 GitLab 查询接口、写入范围和 Orca 权限。

26.4.3.2 修复后台进程被回收后打开标签、详情、编辑和指派时出现的项目校验错误。保存标签前会重新读取 Issue，发现标签已变动时停止保存，保留当前选择供核对。请关闭编辑器并重新打开，按最新标签重新选择。

本版分支为 `26.4.3`，发布包为 `gitlab-issues-labels-26.4.3.10.zip`。Orca 清单显示为 `26.4.3+10`。最后一位是构建号，SemVer 排序会忽略它。插件自行逐段比较四个数字，能识别 `26.4.3.10` 比 `26.4.3.9` 更新。

0.2.1：关闭/重开前重新只读校验项目 membership、Issue IID、标题和状态，恢复 Orca 空闲回收 worker 后丢失的内存校验记录；目标变化时停止，请求用户刷新确认，目标已达状态时不重复写入。未扩大权限或写入范围。

0.2.2：优化界面，包括主题自适应顶部、分段控件、连续列表、状态徽标、圆角标签、SVG 操作图标与详情/表单层次；保留 0.2.1 的关闭/重开修复和全部功能、权限及 GitLab 接入。

## 安装

Git 安装可在 Orca 的 Settings → Plugins → Add plugin → From a Git URL 中粘贴 `https://github.com/scstc/orca-gitlab-issue-plugin`，检查发布者 `scstc`、解析出的提交和权限后确认。Git 安装与本地文件夹安装共用下方的 glab 环境要求。

自定义侧栏图标需要 Orca **1.4.274** 或更新版本。Orca 1.4.247 至 1.4.273 可以继续使用 [26.4.3.4](https://github.com/scstc/orca-gitlab-issue-plugin/releases/tag/26.4.3.4)。在运行 Orca 插件的电脑上安装 GitLab CLI，使用个人账号登录并确认能访问公司 GitLab。若通过 ZIP 安装，请先解压，选择**直接包含 `orca-plugin.json` 的 `orca-gitlab-issue-plugin` 文件夹**。

### 检查与安装更新

26.4.3.4 开始提供更新提醒。要使用升级按钮，请先通过 Git URL 安装 [GitHub Releases](https://github.com/scstc/orca-gitlab-issue-plugin/releases) 的 26.4.3.9 或更高版本。使用本地文件夹安装时只能手动更新，切换到 GitHub 来源时请停用重复的本地副本。

1. 打开面板时，插件在后台检查 GitHub 最新正式发布。发现新版后，左上角 **Issues** 会出现红点和 **Update available**。点击标题即可查看当前版本和可用版本。
2. 点击 **View release** 查看发布说明。结束当前 Issue 编辑或提交后，点击 **Update to 版本号** 即开始升级，面板可能重新加载。若未收到明确结果，请先在 **Settings → Plugins** 核对版本。
3. 如果 Orca 要求重新授权或找不到 CLI，可点击链接框全选地址，按 Ctrl+C 或 ⌘C 复制。在 Orca 的 **Settings → Plugins → Add plugin → From a Git URL** 粘贴，核对版本、发布者和权限后确认。
4. 如需立即复查，点击 **Check now**。自动检查的成功结果在内存中缓存 6 小时，失败后缓存 5 分钟，到期后再次显示面板时复查。后台进程重启会清空其缓存。GitHub 不可用时仍可使用 GitLab 功能。

### macOS 和 Linux

macOS 已安装 Homebrew 时，可用 [`brew install glab`](https://formulae.brew.sh/formula/glab) 安装。Linux 请按 [GitLab CLI 安装说明](https://docs.gitlab.com/cli/) 安装。已有可用登录的用户可以跳过登录命令。

```sh
command -v glab
glab --version
glab auth login --hostname 223.112.233.194 --api-host 223.112.233.194:8888 --api-protocol http
GITLAB_HOST=223.112.233.194:8888 glab api --method GET 'projects?membership=true&simple=true&per_page=1' --silent
```

最后一条命令只读，退出码为 0 表示请求成功。首次安装后完全退出并重启 Orca。如果从 Dock 启动时找不到 `glab`，请确认使用的是 26.4.3.3 或更新版本。插件会检查 `/opt/homebrew/bin`、`/usr/local/bin` 和 `/opt/local/bin`。自定义安装路径需要出现在 Orca 进程的 PATH 中。macOS 和 Linux 也会查找 `/usr/bin`、`/bin`、`~/.local/bin` 和 `~/bin`。

### Windows

在 PowerShell 中检查 glab 登录。最后两条命令适用于本地解压目录。

```powershell
orca --version
glab --version
Get-Command glab
$env:GITLAB_HOST = '223.112.233.194:8888'
glab api --method GET 'projects?membership=true&simple=true&per_page=1' --silent
orca plugin validate . --json
orca plugin inspect . --json
```

其中 `.` 为解压后包含 manifest 的目录。在 Orca Settings → Plugins → Local folder 选该目录，审阅 **trusted-worker** 权限后由本人确认安装/启用。已有旧版时，由本人先确认新版允许的写操作，再执行安装/更新；不要复用旧的批准 fingerprint。安装命令为 `orca plugin install . --json`，按照 Orca 实际返回的批准提示操作。启用后从右侧栏打开 GitLab Issues + Labels，或 `orca plugin open local.simple-gitlab-issues --panel simple-gitlab-issues`。

### glab 登录说明

插件仅使用固定公司 GitLab：`http://223.112.233.194:8888`。每位用户使用现有个人 glab 登录，首次登录可查 `glab auth login --help` 并通过其交互式登录；1.131.0 支持 `glab auth login --hostname 223.112.233.194 --api-host 223.112.233.194:8888 --api-protocol http` 作为自建带端口实例的配置示例，登录后用上述 GET 验证。不同版本 CLI 登录行为可能差异；不要将 token 传给插件、同事或聊天工具，不要使用 `--show-token`。需要读取项目和 Issue 的 API 权限；如果要进行 Issue 操作，个人 glab 登录须有相应的写权限，GitLab 服务端最终判定。

Windows 优先从 Program Files 和 Local AppData 常见安装目录查找 `glab.exe`。各平台均检查 PATH 中的绝对目录，解析软链接后仅运行名为 `glab` 或 Windows 下 `glab.exe` 的可执行文件。插件拒绝相对路径和 UNC 路径，不接受面板提供的二进制、命令或环境变量。已有凭据由 [glab 自行管理](https://docs.gitlab.com/cli/auth/login/)。插件不读取、复制、存储或输出 token，不接入 Orca 内置 GitLab 账户。

### Local folder 提示「orca-plugin.json 无效」

在解压后的插件目录运行 `orca --version` 和 `orca plugin validate . --json`，保存错误中的 `code` / `errors`（无需提供认证信息），并核对 `orca-plugin.json` 在文件夹根部、文件名没有 `.txt` 后缀。现版清单为 UTF-8 无 BOM、manifestVersion 2、pluginApi 1、由安装来源推导 publisher，路径均相对。

## 使用

- 点击文件夹旁的项目框，在框内输入项目名，停顿 300 毫秒后自动搜索。点击结果，或用 ↑ ↓ 选中后按回车切换项目。按 Esc 或点击框外保留原项目。清空关键词可恢复项目列表，点击 **More projects** 加载下一页，点击 **Clear selection** 取消当前项目选择。下方 **Search issues** 单独筛选当前项目的 Issue。
- 打开面板或切换本地工作区时，插件用 Git 读取当前目录所属仓库的 `origin`，按项目名搜索最多 5 页成员项目，再核对完整群组、子群组和项目路径。匹配成功时显示 **Matched GitLab remote**。支持公司 GitLab HTTP 和 SSH 地址，包括 `git@主机:群组/项目.git` 写法。
- 未安装 Git 或未读到 `origin` 时，沿用工作区名称唯一匹配，并提示核对。其他站点、未匹配到的仓库或远程工作区可手选项目。手选只在切换工作区或重新打开面板后重置。正在编辑或提交时，插件等操作结束后再跟随最新工作区。
- 列表左上角可切换 List、Schedule 和 Milestones。Schedule 依次列出逾期、今天、接下来 7 天、以后、无截止日期和已关闭。按本机日历日计算，跨天后刷新即可更新。Milestones 按里程碑分组。点击组名折叠或展开，每组数字和 loaded 只统计已加载的匹配项，Load more 会合并后续结果。
- 右侧排序可选择最近更新、最久未更新、最新创建、最早创建。排序作用于 GitLab 查询的所有页，组内沿用所选顺序。
- Open / Closed / All 切换状态。Filters 可按负责人、截止时间和标签组合筛选。Assigned to me 与 Unassigned 互斥，截止时间仅筛选未关闭事项，选择 Closed 会清除这一条件。点击条件标签可单独移除，Clear filters 一次清除多个条件，保留搜索和状态。
- 搜索支持标题、编号（`#IID` 精确）、标签名、负责人姓名、`@用户名` 和里程碑标题。点击标签即筛选。搜索、截止时间和未指派条件可跨页查找。
- 列表提供截止日期、里程碑和任务完成进度（有数据时显示）。文档图标直接打开详情和评论历史，气泡图标旁显示评论数，点击可写评论。只有点击 Send comment 才会发送。
- 连续 Issue 行展示编号、标题、状态、标签原色圆点及淡色背景、时间和负责人。标题长至三行、标签单行截断，完整内容可通过 tooltip 或详情查看。标题点击经 Orca 外部浏览器权限打开 GitLab URL。
- 行尾 `···` 打开管理菜单：Issue details（标题、原始 Markdown 文本、标签、负责人、创建/更新时间、截止日期、里程碑及分页评论历史）；Comment（明确输入并发送）；Assign（姓名/用户名搜索、成员分页、多选/解除后保存）；Edit title & description；Edit labels；Close / Reopen（目标 Issue 明示，另需点击确认）。
- New 新建 Issue，标题必填，描述、现有项目标签和成员可选。界面单次只展开一个操作，取消或提交后恢复列表控制。提交进行中禁用重复操作；失败保留输入/选择，不会自动重试；响应成功后刷新当前筛选列表。请求超时或结果不确定时，先检查 GitLab 再手动重试。GitLab Free 可能只接受一名负责人，若响应和期望不同会提示；服务端权限决定能否编辑。截止日期与里程碑在列表和详情均可查看，编辑请使用 GitLab。

## 数据与权限（请在批准新版前阅读）

只有点击升级按钮才会调用本机 Orca CLI。后台重新查询最新正式版，使用 `plugin list` 核对 Git 安装来源、版本和内容哈希，再用 `plugin install` 指定本仓库的版本链接。固定到提交的安装执行 `plugin update` 可能保持原版本。插件不传入 `--approve`，不会代替用户批准新权限。命令直接执行，不经过 shell，不会向终端输入文字。

工作区匹配使用 Orca 提供的本地工作区目录，在后台只读执行 `git config --local --no-includes --get remote.origin.url`。该命令不连接远端。插件不会把原始远端地址或本地目录发到面板、GitHub 或日志。GitLab 搜索沿用当前用户的 glab 登录，只发送项目查询条件。建议使用 SSH 或 Git 凭据管理器，避免在远端地址中放入凭据。

Orca 插件 SDK 不提供内置 GitLab 连接/Issue API，也不允许 HTML panel 直接联网。插件通过受支持的 `orca.plugin.request` 与已有 **trusted-worker** 通信。此执行级别是拥有本机用户账户访问权限的独立 Node 进程，而非由 Orca 强制限制 HTTP GET 的沙箱。额外的 Orca 能力仍仅为 `workspace:read`（尝试在本地上下文匹配项目）。没有 `terminal:send`、storage、secrets 或 Orca 工作区写能力。

更新检测由后台进程匿名请求 `GET https://api.github.com/repos/scstc/orca-gitlab-issue-plugin/releases/latest`，不携带 GitLab 令牌、账号、项目、Issue 或本机版本号。插件只读取正式发布的版本标签，在本地比较版本，忽略草稿和预发布版。只有点击发布页按钮才会请求 Orca 打开此仓库的 GitHub 发布页。

以下为 GitLab API 范围。各动作独立校验，写入只在用户明确提交后执行。

| 方法与路径 | 用途 / 唯一允许的写入字段 |
| --- | --- |
| GET `projects` | membership 项目搜索分页 |
| GET `projects/{id}/labels` | 项目及继承标签元数据 |
| GET `projects/{id}/members/all` | 可见有效成员姓名/用户名查询分页 |
| GET `projects/{id}/issues` | 列表、范围、状态、翻页 |
| GET `projects/{id}/issues/{iid}` | 已读取的同项目 Issue 详情 |
| GET `projects/{id}/issues/{iid}/notes` | 评论历史分页 |
| POST `projects/{id}/issues/{iid}/notes` | 仅 `body`（评论） |
| POST `projects/{id}/issues` | 仅 `title`, `description`，可选 `labels`, `assignee_ids` |
| PUT `projects/{id}/issues/{iid}` | 每次独立操作：`state_event=close/reopen` 或 `assignee_ids` 或 `title,description` 或 `add_labels,remove_labels` |

不支持 Issue 删除、批量操作、任意端点/方法/字段、GitLab 管理员操作或自动发布。项目必须来自该 worker 已返回的 membership 列表，Issue 必须由同项目读取返回且 `project_id` 匹配；新增成员/标签必须来自同项目已加载的有效记录（可保留当前已有的人/标签）。ID、文本长度、状态及数组数量严格验证。评论/描述拒绝以 `/` 开头的行（包括前置空白），因为 GitLab Quick Actions 可间接修改其它字段。含逗号或无法安全表示的特殊标签不能改变，以免被 GitLab 解析成多个标签或意外移除；其余标签采用增删差量保留其他当前标签。

执行 `glab api` 使用 `shell:false`，固定 host、固定 HTTP method/path 和固定 JSON 字段。写入 payload 通过 `--input -` 的 stdin 传递，不进入 argv 或日志。进程有超时和输出限制；只转发 UI 必要字段，不打印 API 内容或 CLI stderr，不持久化草稿、项目或业务数据。真实 Markdown/HTML 一律以 textContent 纯文本呈现，不执行其中的脚本/HTML。HTTP 是公司 GitLab 当前配置，插件并未转换或绕过认证。

限制：列表 30 条/页，筛选每次扫描至多 5 源页；可继续加载。标签元数据 2,000 项上限，成员 30 条/页，评论 20 条/页，最多 100 标签及 20 个负责人可编辑，标题 255 字符，评论和编辑描述各 10,000 字符，读取评论每条预览 4,096 字符。对于超过编辑限制的原数据，禁止覆盖，使用 GitLab 原界面完整编辑。

## 验证和版本凭据

- 26.4.3.1 的验证命令为 `orca plugin test . --json`、`tsc -p .`、`orca plugin check . --json` 和 `python tests/browser_preview.py`。浏览器脚本用合成数据验证浅色和暗色的 250、320、400 px 面板，所有写入均使用模拟响应。真实 Orca 内嵌面板和 GitLab 写权限需在安装后另行验证。

- 0.2.0 UI 在真实 Chromium 的浅/暗主题、250/320/400px 全部通过浏览及交互测试，截图均为明确标注的合成夹具；旧版到新版顶部默认空间约减少 55%。所有写入（评论、关闭/重开、新建、编辑、人员/标签分配）仅用模拟/桩传输测试，**没有对真实 GitLab 执行任何写操作**。
- 使用本机现有 glab 登录验证真实只读列表、标签、成员、详情、评论读取。未用真实用户项目测试任何写入，不声称真实环境写权限已经验证。
- 0.2.2 改版在相同的 6 种主题/宽度及 2 种完整管理场景通过 Chromium 回归，未改变后端权限、API 或数据逻辑。此包发布准备阶段未安装或启用 0.2.2；原生 Orca 内嵌面板、主题注入及实际 API 写权限仍待验证。

官方参考：[Orca plugin manifest](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-manifest.md)、[Orca Host API](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-host-api.md)、[GitLab Issues API](https://docs.gitlab.com/api/issues/)、[Project members API](https://docs.gitlab.com/api/project_members/)、[Notes API](https://docs.gitlab.com/api/notes/)、[Quick Actions](https://docs.gitlab.com/user/project/quick_actions/)。
