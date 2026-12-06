# Cadence — 工程复盘

> 面向代码评审者的 90 秒导读：这个项目解决什么问题、做了什么取舍、哪一段代码最能体现工程质量、还有哪些明确的不足。

## 1. 项目要解决的问题

销售通话录音本身信息密度很高，但团队真正缺的不是「转写」，而是**可执行的教练反馈**：哪句话推进了交易、哪个异议被错过、下一步该问什么。Cadence 把这条链路做成一个可自托管的单一服务：

```
录音/文本 → 说话人分离逐字稿 → 情绪与互动曲线 → 框架化教练卡片 → 导出/跟进问答
```

它不是一个 CRUD 看板：转写、说话人切分、情绪打分、教练要点、时间戳跳转、导出格式、双语界面和键盘操作都要串起来，并且**在没有任何 API Key 的情况下也能完整跑通**。

## 2. 架构边界与取舍

| 取舍     | 选择                                        | 代价 / 理由                                                                                    |
| :------- | :------------------------------------------ | :--------------------------------------------------------------------------------------------- |
| 数据层   | SQLite（默认）+ 可替换的 JSON 适配器        | 单文件、无独立服务，PATCH 只改一条记录；JSON 保留为零原生依赖回退，代价是水平扩展仍需 Postgres |
| 进程模型 | 单个 Express 进程同时提供 API 与静态站点    | 省掉队列、会话存储、跨服务鉴权；代价是无法多实例共享写入                                       |
| AI 接入  | Gemini / OpenAI 兼容 / 本地确定性引擎三选一 | 本地引擎既是零密钥默认路径，也是远端 503 时的降级路径                                          |
| 图表     | 手写 SVG + Catmull-Rom 平滑，不引图表库     | 少一个依赖、包体更小、可键盘与读屏操作；代价是交互能力有限                                     |
| 状态管理 | React 本地状态 + 一个类型化 API 客户端      | 项目规模不需要 Redux/Zustand；所有网络契约集中在一个文件                                       |
| 公网暴露 | 可选 Basic Auth + 同源写校验 + 每 IP 限流   | 单租户演示够用；不是账号体系，多实例下限流需上移到网关                                         |

`server/app.ts` 负责中间件与路由装配，`server/storage/*` 负责持久化（`Store` 接口 + SQLite/JSON 两套实现），`server/localAnalyzer.ts` 是纯函数式的本地分析引擎，`src/utils/*` 是可单测的分析与格式化逻辑，`src/api/client.ts` 是唯一的前端网络出口。

## 3. 一次真实的缺陷复盘：并发写入与半截文件

**现象。** 早期版本每次 `PATCH /api/calls/:id` 都是「读整个 `calls.json` → 改内存 → 覆盖写回」。两个请求并发时会出现两类问题：

1. **丢更新**：两个请求读到同一份快照，后写者覆盖前者的字段；
2. **半截文件**：进程在 `writeFile` 中途崩溃，`calls.json` 只剩半段 JSON，下一次读取直接抛错。

**修复。**

- 写入改为 **temp file + `rename`**：先写 `calls.json.<pid>.<uuid>.tmp`，成功后原子替换；`finally` 清理临时文件。
- 所有「读-改-写」通过 `serialize(key, task)` 进入**按文件串行的 Promise 队列**，同一时刻只有一个变更在跑。
- 读路径增加 **mtime 校验的缓存**，写后主动更新缓存，避免每次列表请求都重新解析 JSON。
- 损坏文件不再被静默覆盖，而是重命名为 `calls.json.corrupt-<timestamp>` 后重新播种，保留人工恢复的可能。
- 顺带修掉一个语义 bug：空数组 `[]` 曾被当成「文件不存在」而重新灌入示例数据，导致用户删光通话后示例又复活。

**验证。** `server/store.test.ts` 新增了四个针对性用例：并发 `addCallRecord` 不丢记录且不残留 `.tmp`、两个字段的并发更新都保留、空数组保持为空、损坏 JSON 被隔离后重新播种。这些用例不是形式化的覆盖率，而是对这个缺陷的直接回归保护。

```ts
// 同一文件的读-改-写串行化，避免两个 PATCH 互相覆盖
function serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const result = previous.then(task, task);
  writeQueues.set(
    key,
    result.then(
      () => undefined,
      () => undefined
    )
  );
  return result;
}
```

还有一个不显眼但会咬人的坑：`addCallRecord` 在写锁内部调用 `readAllCalls`，而后者在文件不存在时也会申请同一把锁，形成自锁。修复方式是在进入写锁前先完成首次播种，锁内只做纯读写。这个问题同样有测试兜底。

### 3.1 另一类缺陷：SVG 被等比放大，吃掉了首屏

`viewBox="0 0 760 236"` 配 `class="w-full h-auto"`，在 1440 宽的容器里会被等比放大到约 419px 高；加上标题、图例与里程碑，整张卡片接近 500px —— 首屏 60% 被一张图占掉，逐字稿和教练卡全被推到折叠线以下。

修复不是简单写死高度：`preserveAspectRatio="none"` 会把线宽和文字横向拉扁。正确做法是用 `ResizeObserver` 测量容器宽度，把 `viewBox` 的宽度当成真实像素，配合固定 200px 高度做 1:1 映射。线宽、字号、刻度全部保持原样，同时首屏能露出逐字稿的前两轮和教练卡结论。

## 4. 健壮性与安全清单

- **上传**：扩展名 + MIME 双重校验，25 MB 上限，文件名白名单化，磁盘路径再做 `path.basename` 与目录前缀校验，阻断路径穿越。
- **音频流**：自己实现 HTTP `Range`（206 / 416），支持播放器拖动进度，不依赖额外中间件。
- **Provider 降级**：Gemini / OpenAI 兼容接口返回 503 或 `UNAVAILABLE` 时自动回落到本地引擎，而不是把错误抛给前端。
- **API 契约**：未知 `/api/*` 返回 JSON 404，而不是落进 SPA 的 `index.html`；错误统一为 `{ error }`。
- **响应头**：`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`、`X-Request-Id`，API 一律 `no-store`；生产构建另有 CSP 与 `X-Frame-Options: DENY`。
- **生命周期**：`SIGINT` / `SIGTERM` 关闭监听并等待在途请求，10 秒兜底退出，适配容器编排。

明确没做的：**没有账号体系**。1.6.0 提供了可选的 HTTP Basic 单口令（常量时间比较）、同源写校验与每 IP 限流，足以挡住公开 URL 上的路人；但它不区分用户，也不做数据隔离。对公网暴露真实客户录音前，仍建议在反向代理层再挂一层认证与审计。

## 5. 前端工程

- **类型化 API 客户端**：`src/api/client.ts` 把前端依赖的全部端点收口到一个 `request<T>()`，统一 `ApiError`（含 `status` 与 `offline` 标记），组件里不再出现 `fetch` + `response.ok` + `as` 的重复三元组。
- **严格类型**：`strict: true`、`noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`，零错误。
- **Hooks 质量**：修复了 `useEffect` 依赖缺失、闭包引用未声明函数、无意义初始赋值等问题；`rules-of-hooks` 与 `exhaustive-deps` 作为 ESLint 错误/警告保留。
- **可访问性**：对话框 `aria-modal` + 焦点陷阱（`useDialogFocus`）、Tab 在首尾循环、关闭后焦点归还触发者、图表 `aria-label`、快捷键在输入框内自动抑制、`prefers-reduced-motion` 降级。
- **包体**：Vite `manualChunks` 拆出 React 与图标 vendor，入口从 ~345 kB 降到 ~121 kB（gzip 32 kB），部署后应用壳可长期缓存。

## 6. 后端重构：把 1300 行拆成 10 个模块

最初所有后端逻辑都堆在 `server.ts`：三套 Provider 适配、响应归一化、六组路由、静态托管和优雅关闭。1300 行的问题不是"写不下"，而是**任何改动都要先读完一屏无关代码**——这也是面试里"讲讲你的架构"最容易被追问的软肋。

拆分只遵守两条原则：

1. **按变化原因分层，不按文件长度切。** `config`（环境探测与能力判定）、`analysis/normalize`（模型输出的统一修缮）、`analysis/{gemini,openai}`（两种协议）、`routes/{calls,analysis}`（资源边界）、`app`（组装与中间件顺序）。
2. **行为零变化。** 拆分前先让 `npm run verify` 全绿，拆完逐字核对路由注册顺序与中间件链；11 项 smoke 契约检查原样通过，构建产物字节数未变（`index-*.js` 124.17 kB / gzip 33.40 kB），证明没有夹带功能改动。

结果是 `server.ts` 从 1300 行降到 34 行，只留 boot / listen / SIGTERM 优雅关闭。第一轮拆分后最大的模块是 317 行的 `routes/analysis.ts`，于是 1.3.1 又按端点把它拆成 `transcribe` / `analyzeCall` / `coachChat` 三个文件，最长的只剩 150 行；同时把散在三条路由里的「503 降级」收成一个 `withLocalFallback()` 策略，配 5 个用例。

重构顺带暴露了一个真实的测试盲区：`normalizeParsedAnalysis` 是所有 Provider 输出的必经之路，却没有任何单元测试。补了 7 个用例（垃圾输入、越界时间戳、乱序时间线、空 transcript、模型自带 `speakerLabel`、`nextStepRecommendation` 保留、空对象兜底），行覆盖率 92.11% → 92.51%，分支 79.43% → 80.00%。

一个刻意的取舍：没有引入 DI 容器。Provider 是**函数 + 运行时环境探测**，不是需要注入的类；为了"看起来架构化"多加一层 `Container`，只会让 `getGeminiClient()` 多绕两跳。`registerCallRoutes(app)` 已经把依赖收敛到参数上，够用即可。

## 7. 测试策略

60 个单测用例、行覆盖率约 91.9%，11 项 API 契约检查与 13 项浏览器交互检查：

| 层                          | 覆盖内容                                                            |
| :-------------------------- | :------------------------------------------------------------------ |
| `server/store`              | CRUD、原子写、并发、损坏隔离、空数组语义、路径穿越                  |
| `server/localAnalyzer`      | 说话人切分、情绪分类、教练卡片结构、追问回复                        |
| `server/analysis/normalize` | 垃圾输入兜底、分数与时间戳夹紧、时间线排序、空 transcript、字段保留 |
| `server/analysis/fallback`  | 503 / UNAVAILABLE 降级到本地引擎，鉴权与校验错误照常抛出不吞掉      |
| `src/api/client`            | 响应解包、JSON/multipart 分支、离线与错误映射                       |
| `src/utils`                 | 话术比例、互动摘要、对话指标、导出格式、快捷键解析、i18n 字典完整性 |
| `src/utils/focus`           | Tab/Shift+Tab 在对话框边界循环、逃逸后拉回                          |
| `scripts/e2e.mjs`           | 生产构建下的真实交互：入库、搜索、书签、删除、概览、焦点、断点      |

**刻意没测什么：** React 组件的像素快照、真实 Provider 的网络调用（需要密钥且不稳定）。浏览器级
流程曾是一条明确的欠账，1.4.0 用 `scripts/e2e.mjs` 补上：它起生产构建 + 临时数据目录，用真实
Chrome 跑 13 项检查 —— 首屏渲染、粘贴文本入库并回读 API、库搜索与清空、书签 PATCH 落盘、书签
筛选、下一步状态落盘、删除后 PATCH 返回 404、团队概览与下一步追踪、快捷键对话框的焦点陷阱、
六档视口（1440→390）无横向溢出、移动抽屉、控制台零错误与零 5xx。CI 里独立成一个 job。

仍然不做像素级回归：视觉靠 `capture-docs.mjs` 的固定视口截图人工比对，而不是自动 diff。理由是
字体与抗锯齿在不同机器上必然有差异，自动 diff 会变成噪声门禁。另外，`scripts/smoke.mjs` 继续用
真实进程 + 临时数据目录跑 API 契约检查（静态托管、资源可达、健康检查、CRUD 往返、零密钥
分析链路、JSON 404、路径穿越拒绝、请求 ID 回显）；1.6.0 为它补了鉴权状态、跨站 403、413/400
错误映射与超长备注拒绝，检查数从 11 增到 15。

## 8. 把持久化收进一个 `Store` 接口

1.4.0 之前，存储的细节是漏的：路由直接 `import { deleteCallRecord, resolveSafeAudioPath }`，音频路径拼接写在 `calls.ts` 里，"temp 文件 + rename" 与写队列写在模块级 `Map` 里。想换 SQLite，得同时改路由、改路径拼接、再猜一遍并发语义。

1.5.0 的处理：

- **定义契约**（`server/storage/types.ts`）：`readAll` / `writeAll` / `add` / `update` / `delete` / `saveAudio` / `resolveAudioPath`。七个方法，没有一个是"读文件"的措辞。
- **实现搬进类**（`JsonFileStore`）：`paths`、mtime 缓存、写队列都变成实例字段。原来它们是按 `calls.json` 路径做键的模块级 `Map`，现在"一个 dataDir 对应一个实例"表达了同一件事，但缓存与队列的生命周期有了明确归属。
- **门面保持兼容**（`server/store.ts`）：`getStore(baseDir?)` 是唯一入口，按解析后的 dataDir 缓存实例；旧的 `readAllCalls(dir)` 等函数保留为一行委托，所以既有测试、脚本、路由都不需要同时改。
- **路由只认接口**：`calls.ts` 与 `analyzeCall.ts` 现在拿的是 `store.readAll()` / `store.update()` / `store.delete()` / `store.saveAudio()` / `store.resolveAudioPath()`。
- **契约测试**（`storeContract.test.ts`）：9 个用例写在接口上 —— 首次播种只播一次、`writeAll([])` 重启后仍为空、增改删往返、未知 id 返回 `null`、8 路并发 add 不丢记录、删除连带清音频且不留 `.tmp`、路径穿越被拒。1.7.0 接上 SQLite 时，只加了第二个工厂，同一套断言原样跑两遍。

1.5.0 时刻意没有先写 SQLite 实现：接口的价值是**让替换成本可度量**，不是先造一个没人用的适配器。这个判断在 1.7.0 兑现了——`SqliteStore` 没有改路由、没有改前端，只是实现了同一个 `Store`，并让同一个契约套件通过。

结果：67 个单测（+7 契约），覆盖率 92.39% 行 / 83.24% 分支 / 92.83% 函数；11 项 smoke 与 13 项浏览器检查原样通过，证明是零行为变化的重构。

## 9. 公网部署之后：一次真实的线上事故

1.5.0 的产物部署到一个 FaaS 平台后，本地全绿的测试没有任何一项报警。线上探测（`curl` 三个端点）暴露了两个问题：

```text
GET /api/health  → 200 {"ok":true,"uptimeSec":1186}      # 没有 version / provider
GET /api/calls   → 500 {"error":"ENOENT: no such file or directory,
                              mkdir '/opt/bytefaas/data'"}
```

第一行说明部署的是 1.2 之前的老构建，第二行说明**通话库在线上完全不可用**：FaaS 的工作目录只读，`resolveDataDir` 里的 `mkdir('<cwd>/data')` 直接抛错，错误中间件又把原始异常原样回给了客户端 —— 平台路径、文件名、目录结构一起泄漏。

这不是一个"少配了环境变量"的问题，而是三处设计假设同时失效：

1. **假设工作目录可写。** 本地与 Docker 都成立，Serverless 不成立。
2. **假设内网可信，因此不需要鉴权。** 一旦有公网 URL，任何人都能读到全部逐字稿、删掉全部记录；`multipart/form-data` 属于 CORS "简单请求"，浏览器可以跨站直接 POST，连预检都没有。
3. **假设错误可以原样返回。** 开发期这样最省事，线上等于把绝对路径和栈信息送出去。

### 处理顺序

**先止血，再加固，最后才谈体验。** 数据目录改成"探测可写 → 失败回落 `$TMPDIR/cadence-data` → 启动日志与 `/api/health` 同时暴露 `ephemeral: true`"。回落不是修复，但它把"静默 500"降级成"能跑但会丢数据"，且这个事实对运维可见 —— 演示场景可以接受，真要留存就必须挂卷。

**错误契约重写。** `extractErrorDetails` 返回 `{ status, message, expose }`：`ProviderError` 显式标记可暴露；`multer` 的体积超限映射 413、`entity.parse.failed` 映射 400、超时映射 504；其余一律 500 + 通用文案，堆栈连同 `X-Request-Id` 写日志。客户端拿到的永远是可行动的信息，不是内部结构。

**鉴权做成可选而不是默认。** `CADENCE_AUTH_USER` / `CADENCE_AUTH_PASSWORD` 同时存在才启用 Basic Auth，密码比较走 `sha256` + `timingSafeEqual`（避免逐字符比较的时序侧信道），`/api/health` 豁免给平台探活。不默认开启是因为本地开发与 Docker 单机场景不需要它；但不配时启动日志会明确警告"this instance is publicly readable"。

**跨站写与限流。** 非 GET 请求检查 `Sec-Fetch-Site: cross-site` 与 `Origin` host，不匹配直接 403。三个消耗 token 的端点（analyze / transcribe / coach-chat）加固定窗口限流，默认 30 次/分钟/IP，超限 429 + `Retry-After`；`CADENCE_TRUST_PROXY=1` 时才信任代理头，否则反向代理后面所有人共享一个 IP。

**Provider 调用加超时。** `fetchProvider` 统一包 `AbortSignal.timeout`（默认 120s），超时 504、不可达 502，上游响应体只进日志。之前一次挂起的上游请求可以把连接一直占住。

### 一个被顺手修掉的并发缺陷

`POST /api/analyze-call` 原来用 `call-${Date.now()}` 做 id。同一毫秒内的两次入库会拿到同一个 id，第二次静默覆盖第一条记录 —— 单测里永远碰不到，因为测试是串行的。改成 `randomUUID()`，并补了"失败分析要删掉已落盘的孤儿音频"的清理路径。

### 前端同期修的三个真实缺陷

- **删除没有确认。** hover 才出现的删除按钮紧挨着标题，误点即永久删除。补 `ConfirmDialog`：Cancel 在前（初始焦点落在安全项）、Escape 与遮罩可关闭、打开时锁 body 滚动、关闭后焦点回到触发按钮。
- **删空后刷新会复活三条种子数据。** hydration 里 `if (persisted.length === 0) return;` 把"空库"当成"还没加载"，于是重新播种，随后所有 PATCH 404。空数组现在是一个合法且持久化的状态，并配了独立的首屏空状态（含入库 CTA，而不是一片空白）。
- **`Space` 会从按钮手里抢走焦点。** 快捷键处理器不判断当前元素，聚焦在"Delete call"上按空格会开始播放音频。抽出 `isInteractiveTarget`，BUTTON / A / `role=button` / 带 tabindex 的元素一律豁免。

顺带修了 SRT 导出可能产出 `,1000` 毫秒（先 `Math.round(sec*1000)` 再拆分）、超过一小时显示 `1h 5m`、以及 Google Fonts 在国内不可达导致整站字体回落 —— 三个 woff2 latin 子集（约 118KB）自托管，`index.html` 里的 `googleapis` / `gstatic` preconnect 全部删除。

### 验证

单测 93（新增 auth / CSRF / 限流 / 校验 / `sendError`），smoke 15（新增"health 报告 auth 与存储状态"、"跨站 POST 403"、"37MB JSON → 413 且响应仍是 JSON"、"畸形 coach-chat → 400"、"超长备注 → 400"），浏览器检查 15（删除确认框的焦点与滚动锁、Space 激活按钮、删空后的首屏状态）。三套门禁在 CI 与本地同时通过；覆盖率 91.79% 行 / 82.65% 分支。

### 仍然没解决的

- **FaaS 上没有持久卷，数据就是会丢。** 代码只能保证"不崩、且如实上报"，持久化是部署配置的责任。
- **Basic Auth 是单一口令，不是账号体系。** 适合演示与内网，不适合多租户。
- **限流是进程内内存。** 多实例横向扩展时每实例各算一份；真正的网关级限流应该在反向代理做。
- **TLS 不在应用内。** 依赖平台或反代终止，应用只负责 `trust proxy` 与安全响应头。

## 10. 已知不足与下一步

1. ~~`server.ts` 仍然偏大~~ 已在 1.3.0 拆成 `config` / `analysis` / `routes` / `app`，1.3.1 再把路由按端点拆开、把 503 降级收成 `withLocalFallback()`，入口只剩 34 行、最长文件 150 行。
2. ~~没有浏览器级 E2E~~ 已在 1.4.0 补上 `scripts/e2e.mjs`：13 项真实交互检查进 CI 独立 job（1.6.0 扩到 15 项）。仍未覆盖的是像素级视觉回归（有意不做，字体渲染跨机不稳定）与真实 Provider 的联网调用。
3. ~~`store.ts` 没有接口~~ 已在 1.5.0 收成 `Store` + `JsonFileStore` + 契约测试；1.7.0 补上 `SqliteStore`，同一套契约跑两遍。剩下的仍是**单进程语义**：多实例同时写需要 Postgres 级别的事务与连接管理，SQLite 只解决单机持久化。
4. 没有流式转写，长音频只能等整段完成；这需要 Provider 侧的流式 API 与前端增量渲染配合。
5. 没有账号体系与团队多租户；演示场景够用，但不是产品形态。1.6.0 的 Basic Auth 只解决"别让路人进来"，不解决"每个人只看自己的数据"。
6. 公网部署的数据持久化依赖平台提供可写卷；只读文件系统下服务能跑，但记录会在重启后消失（`/api/health` 会如实报告）。
7. 限流是进程内内存，多实例部署时形同虚设；没有请求体级别的审计日志，只有状态码与耗时。

## 11. 如果重来一次

- 会先定义 `Store` 接口再写实现，让「JSON 文件」和「SQLite」成为可替换的适配器，而不是把文件语义泄漏到路由层。
- 会把「Provider 降级」抽成显式的策略对象（`analyzeWithFallback`），而不是在三个分支里各写一次 `if (msg.includes('503'))`。
- 会在第一次提交就接入 ESLint 与 `package-lock.json`，避免后期一次性格式化产生大 diff。

---

相关文档：[README](../README.md) · [贡献指南](../CONTRIBUTING.md) · [安全策略](../SECURITY.md) · [变更记录](../CHANGELOG.md)
