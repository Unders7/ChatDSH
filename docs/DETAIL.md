# Chat

**中文** · [English](#english)

## 这个插件做什么

DeepSeek Harness 的会话（Agent）会带上工具、技能、系统提示与仓库上下文，适合"让 agent 干活"，但不适合"只想问模型一个问题"。这个插件在 DSH 客户端里加了一个独立的 **聊天** 页面，对齐 DeepSeek 网页版聊天的用法：

- 它是 DSH 的**顶层聊天模式**，和 Agent 并列，而不是插件面板：侧边栏 New Session 上方有 `Agent | 聊天` 切换，Chat 页自己的左栏顶部也有同一个切换。点「聊天」切到 Chat 主面板并收起 Agent 侧栏；点「Agent」或任意会话回到 Agent，并把侧栏恢复到进入 Chat 前的展开/收起状态。没有弹窗，也不占用会话树。
- **和 Agent 相同的双栏骨架**：左栏是 DeepSeek 品牌区、模式切换、「新会话」和按日期分组的对话记录；右栏是当前对话标题、模型选择、消息流和输入框。切换到 Chat 时不会出现一个整宽头部的新页面，观感更像同一个应用换了一种模式。
- **品牌标识和 DSH 外壳一致**：左栏顶部用与 DSH 侧边栏、favicon 相同的官方虎鲸标识，以及 Agent 侧栏自己那套官方 `deepseek` 字标——同一组矢量字形（取自外壳 `BrandWordmark` 里的 d-e-e-p-s-e-e-k 九条路径），而不是用界面字体把名字排出来；后面用一个小标签标出当前模式（聊天），这个标签不会因为左栏变窄而隐藏。品牌区的位置和上下间距也照搬 Agent 侧栏：顶部 6px 内缩、Windows 标题栏下 40px 高的行、macOS 下先预留 40px 系统标题栏区、鱼标与字标相距 5px（Windows 标题栏下鱼标右移 1px、整组下移 1px）、行下再留 6px，所以鲸鱼、模式切换和「新会话」分别落在与 Agent 页的鲸鱼、模式切换、New Session 相同的高度上。空状态延续 DSH 新会话 hero 的鲸鱼与标题同行布局（34×25 鱼标、12px 间距），标题为 28px；每个助手头像和模型选择里的 DeepSeek 路由也用它，所以聊天页看到的是 DSH 自己的品牌语言，而不是另一个通用聊天面板。品牌区和空状态的鱼标跟随主题文字色（深色下自动变白），只有头像和模型选择入口的标识用品牌蓝。
- **点品牌区就是新会话**：和外壳自己的品牌行是「新建会话」快捷方式一样，聊天左栏顶部的这组标识（鲸鱼 + 字标 + 模式标签）本身是一个按钮，在某段对话里按下它就会回到新会话；唯一的提示是鼠标指针，悬停没有任何底色或边框。它和收起按钮是兄弟节点而不是父子节点，自己单独占一行、在模式切换之上，所以既不会盖住下面的「新会话」按钮，也不会和它一起触发；两个入口调用的是同一个新建逻辑，进入的也是**同一个新会话**（先点开旧对话再点它，不会多出空白记录；已经在空白新会话里时只把光标放回输入框）。键盘可以聚焦并用 Enter / 空格触发。
- **左栏可拉宽、也可收起**：左栏和对话之间的边界是一条分隔条，鼠标悬停时出现一条细线，按住拖动即可调整宽度（页面放得下的前提下 220–460px）；对话区始终至少保留 360px，所以页面越窄可设的上限也越低。把焦点移到分隔条上，也可以用 ←/→ 微调（按住 Shift 一次 48px）、Home/End 到两端，双击分隔条恢复默认 280px。拖动、方向键和分隔条上报的都是实际画出来的宽度，拖动结束时保存的也正是这个宽度；页面变窄时左栏会先让位（此时会保留你原来的宽度，页面变宽后再回来），但在这张被挤窄的页面上再拖动，保存的就是你看到的较窄宽度。左栏顶部右侧的收起按钮把整栏隐藏；只要左栏不在（收起了，或页面窄到放不下而自动让位），对话头部左侧就会出现「新对话」和「Agent」，处于收起状态时还多一个展开按钮（自动让位的那次会在页面变宽后自己回来）。宽度和收起状态保存在本地（`dsh-chat.layout.v1`），下次打开还是上次的样子。
- **进入聊天自动收起、离开时恢复 Agent 侧边栏**：切换到聊天主面板时，如果 Agent 的左侧导航栏是展开的，会自动折叠，把宽度让给聊天；离开聊天时再恢复展开。如果它本来就是收起的（包括窄屏抽屉模式），不会被误展开，离开时也保持原状。聊天页自己的左栏不受影响。
- 打开后：左侧顶部是「新会话」，下面是本地保存的对话记录；右侧是消息流与输入框。空的新会话只是草稿，发出第一条消息后才会进入左侧记录，因此反复新建、或先切到旧对话再点「新会话」都不会留下空白条目。草稿里输入的内容会保留：切到别的对话再回来（点「新会话」、点品牌区都一样），甚至刷新页面，输入到一半的内容和开关状态都还在；只有把它发出去，才会换成一段全新的空白草稿。
- **对话列表按日期分组并可置顶**：置顶的对话固定排在最上面，其余按最近一次活动分成「今天 / 昨天 / 最近 7 天 / 更早」四组；不悬停时标题和摘要使用整行宽度，置顶/删除按钮不占位。悬停（或键盘聚焦）时按钮才进入该行，文字区随后收窄；放不下的标题以固定速度横向滚动显示完整内容，下面那行较小的摘要只收窄省略、不滚动；移开后标题恢复省略号。触屏设备没有悬停，按钮常驻显示。置顶状态保存在本地，重新打开后仍然生效。
- **模型与 Agent 完全共用**：列表直接取自 Agent 用的那份模型目录，只在「设置 → 模型」里配置一次。
- **新建对话的默认状态**：每次点「新会话」（以及首次进入、删光后自动新建）都会默认**打开深度思考、强度为「高」**，并默认**打开联网搜索**；之后可以在输入框下方按对话单独改，改动只影响当前这段对话。新对话在发出第一条消息前不会写入对话记录，旧版本留下的空白记录会在打开时清理掉。
- **深度思考开关和思考强度都在输入框下方**：左边是「深度思考」开关，关掉时这条请求显式使用模型的 `off` 档；旁边是「思考强度」按钮，平时显示当前档位，点开后在一个迷你面板里用一条更明显的粗滑动条选档——档位就是模型声明的全部档位（官方 DeepSeek 模型是 关闭 / 低 / 高 / 最高 四档，每档都标在滑块下方），拖动时滑块和填充条连续跟随指针，松手自动吸附到最近的档位；用键盘切换档位时也有同一套滑动过渡。拖到最左即关闭思考；如果适配器没有声明默认档位，滑块最左会多一个「默认」档。模型没有声明 `off` 档时开关不显示，滑块最左就是最低档。开关、按钮和滑块联动；每个对话记住自己的档位，切换模型时按新模型重新解析；重新打开深度思考会回到上一次用的档位。
- **对话标题由模型总结**：一段新对话在第一次问答后，会用同一个模型把开场内容概括成一句**主题短语**（最多 14 字，要求不照抄原话、不带引号与句末标点），替换掉临时用首条消息生成的占位标题。列表里，生成过的标题下面还会用灰色小字显示用户原话的开头，方便一眼分辨"梗概"和"原话"。之前没生成成功的旧对话，打开时也会补生成；每段对话最多尝试两次，失败时保留占位标题。
- 回复是流式输出的；思考过程单独折叠。模型思考时折叠区默认展开全文，收起后标题旁显示**最新一段思考的首行**作为实时预览；答案开始输出时自动收成一行「已深度思考 N 秒」，之后可随时点开回看。思考时间从收到第一段 reasoning 增量算到思考块结束，不把之后的工具调用、检索等待或排队时间算进去；某些适配器输出的 `<signature>` 元数据会被过滤，不会当作正文显示。**联网回合的思考语言跟随对话**：声明 web 工具后 DeepSeek 默认改用英文思考，所以每一轮都会在工具提示的开头和结尾固定带上同一句「思考过程必须使用与用户输入相同的语言」，并把中文、英文、日文列为例子，由模型读本轮消息自己判断；不做语言检测，也没有按语言分支的配置。只写抽象规则会被工具模式忽略，所以保留了这几个具体例子。对回答语言的明确要求（如“翻译成英文”）仍然优先。
- **联网进度是实时的**：检索时气泡上方会显示本轮实际使用的检索词、正在阅读的站点（如「正在阅读 example.com」）、已找到的来源数；来源较少（不超过 3 条）时来源卡片会自动展开，来源较多时保持收起，由你决定何时展开。答案开始后来源卡片收成一行，显示检索轮数、阅读页数与已引用数量。
- 每个助手回复可复制；生成中可随时停止。
- **重新生成也保留旧回答**：点「重新生成」后，原来的回答不会消失，而是作为上一个版本留下来；回答下方同样有一个 `‹ 1/2 ›` 切换器，切回旧回答时会连正文、思考过程、来源和用量一起恢复，不会重新请求模型，正在生成时切换器禁用。重新生成只替换最新一条回答，问题和其他轮次不动；它和问题的版本可以叠加——切回某个问题版本时，那个问题下自己的回答版本也会一起恢复，两个切换器可以同时用。
- **编辑并重发，旧版本可切换**：自己发过的消息可以点「编辑」就地改写（Enter 换行、`Ctrl/Cmd+Enter` 保存、`Esc` 取消）。保存后会从这条改写后的消息重新生成后面的回复，但**原来的问题和它后面的回复不会消失**：它们会作为上一个版本保留下来，问题下方的 `‹ 1/2 ›` 切换器可以在版本之间来回切换——切回旧版本时，旧问题、旧回答以及它后面所有轮次都会原样恢复，不会重新请求模型；正在生成回复时切换器禁用，避免把流式中途换掉。如果改的是开场那条，标题也会重新概括。版本和对话一起保存在本地，刷新或重新打开后仍然可以切换。
- **左侧轮次导航**：从第二轮对话开始，消息流左侧会出现一条轮次刻度，每一轮（你发出的每条消息）对应一枚固定 10px 间距的刻度，和 Agent 会话视图自己的轮次轨道采用同一套比例。滚动时，视口顶部的那一轮会加宽并加深；已经滚到底部时，最新一轮始终是当前轮。悬停或键盘聚焦时显示「第 N 轮」和这一轮提问的第一行；点击刻度（或聚焦轨道后用 ↑/↓、Home/End）会把该轮的提问对齐到消息区顶部（最后一轮只能停在底部），正在生成的回复也不会把视图拉回底部。刻度多到放不下时，轨道在内部滚动、两端渐隐，并在当前轮变化时自动把它居中（指针停在轨道上时不挪动）。从第二轮起轨道始终保留，不再按窗口宽度隐藏；有轨道时左侧会留出一段专用间距，正文和输入卡片使用同一内边距，所以刻度不会压住正文，输入卡片与正文也仍然对齐。它只负责定位，不会修改对话内容。
- **联网搜索（模型自己决定）**：输入框下方的「联网搜索」开关，新建对话默认打开，也可以按对话关掉。打开后这一条消息会把两个工具交给模型——`web_search`（检索）和 `web_fetch`（读网页正文）——由**模型自己判断**：
  - 这个问题**不需要联网时，它可以直接回答**，不产生任何检索；
  - 需要联网时，它自己决定搜什么、搜几次：先搜一轮，看完标题和摘要后觉得不够，可以换检索词再搜，或打开某个网页读正文；
  - 没有固定的“总共几条 / 几轮”上限：每个检索词向提供商请求的条数由 `resultsPerQuery` 控制（默认 8，最多 20），多轮检索的来源按 URL 去重后累积，引用序号在整条回复里保持稳定（`[1]`、`[2]`…）；
  - **同一段回复里重复的检索词不会再次联网**：直接复用已经分配的引用序号，只把新检索词发给提供商，既省时间也避免重复来源；聊天页的状态行会标出复用数量；
  - 只在某几个词失败时，只重试失败的词，成功的来源不会丢；网页读取按规范化 URL 去重（忽略 `utm_*` 等跟踪参数），并跟随最终跳转地址登记来源；
  - 检索结果按**字符预算**交给模型，而不是按总条数截断；搜得再多，模型看到的也只是它上下文装得下的部分。网页正文被截断时会明确告诉模型截断位置。读到的网页会附带该页面最多 8 个按相关性排序的真实内容图（优先正文/文章区域，跳过导航、logo、图标、头像、占位图和跟踪像素，`srcset` 取最大图；正文图不足两张时才补 `og:image` / JSON-LD），每张带 alt、图注和所在小节，供富回答判断图片该放在哪里；插图是可选项，提示词只鼓励在真正合适时使用，普通纯文字回答不会显示图片。
- 回复里用过的来源会列在下方：标题、域名、发布日期、摘要与可点击链接；答案里真正引用到的来源会标上「已引用」，展开还能看到用过的检索词。正文里的 `【1】`、`[1]` 会变成对应来源的链接。
- 某次检索失败会作为工具结果交给模型，它可以换词重试，最终一条来源都没拿到时才会提示“未使用检索结果”。
- **工具调用标记泄漏的兜底**：模型偶尔会把 DeepSeek 原生的 DSML 工具调用标记直接写进正文（例如 `<｜｜DSML｜｜ calls> … web_fetch … </｜｜DSML｜｜ calls>`），这时回复会看起来「突然停止」。插件会在流式阶段识别这些标记：完整、且调用名是 `web_search` / `web_fetch` 的块会被还原成真正的工具调用继续执行；截断的块会被隐藏，在没有正文时自动用不带工具的方式重试一次。原始标记不会作为回答保留；旧版本保存的这类回答在打开对话时也会自动隐藏，并提示重新发送问题。代码围栏里的示例、以及其他工具名的标记按普通正文保留，不会被执行。
- **文件上传**：发送键左侧的回形针按钮可附加文本文件（最多 4 个、每个 64 KB），文件内容随这一条消息一起发出，气泡里显示文件名。
- **富回答（OpenUI）**：输入框下方、联网搜索旁边的「富回答」开关打开后，模型不再写 Markdown，而是输出一段 [OpenUI Lang](https://www.openui.com) 程序，由官方渲染器和官方 chat 组件库（root `Card`，84 个组件：卡片、表格、8 种图表、表单、Tabs、步骤条、提示块、FollowUpBlock、SectionBlock……）直接画成界面，随流式输出逐步出现；每次富回答都是一张 Card，内容简短时就是一张短 Card。插件还加了一个客户端绘制的 `Diagram` 组件，模型给出节点和连线，界面画成 SVG 流程图/架构图，不需要图片地址。模型返回纯文字，或程序画出来是空的时，聊天页仍会走普通 Markdown 或紧凑兜底块（**用纯文本重试**、可展开原始输出）。联网搜索可以同时开：模型用 `[1](https://…)` markdown 链接在组件里标注来源，官方 markdown 渲染器会画成可点链接，气泡下方的来源列表照常显示。抓到网页正文时还会一并交给模型最多 8 个该页面真实存在、按相关性排序的内容图，每张附 alt、图注和所在小节，所以带图的回答可以把图片放在对应内容旁（`ImageBlock`），而不是把图片堆在末尾；提示词鼓励在真正合适时用一两张，不会要求每轮都配图，联网工具也可以为了配图去抓一个看起来有合适图片的页面。之前保存的富回答仍用通用库渲染，历史记录不会受影响。这个选择会记住，新对话沿用上次的状态。
- 输入框下方只留一行很轻的元信息：左边是**上下文占用圆环**（当前版本的上下文约占模型上下文窗口的比例，超过 70% 变黄、90% 变红），旁边是这段对话**至今实际消耗**的 token 与预估花费；空对话不显示这一行。
- **用量与花费**：同一行还会显示这段对话**至今实际消耗**的 token 数和**预估花费**；点开可以看到未缓存输入 / 缓存命中（含命中率）/ 缓存写入 / 输出 / 思考 tokens（已含在输出里）与合计的完整明细，以及模型调用次数和标题调用次数。花费按 `config.prices` 里的单价（每 100 万 token）计算；没配单价的模型只显示 token，并在明细里列出是哪个模型没配。累计消耗覆盖这段对话真正发生过的所有模型调用：联网搜索的每一步（含检索工具调用和失败后的重试）、富回答失败后的纯文本重试、重新生成或编辑后保留的旧版本，以及对话标题的生成；上下文圆环仍只表示当前版本。
- 配色以 DSH 主题里的业务蓝（`--dsw-alias-state-business-primary`）为强调色：发送按钮、当前对话、链接、引用标记、来源序号和上下文圆环共用这组 token，浅色/深色主题都可用；文字色由强调色与主题文字色混合得到，比直接用主色更清楚。低饱和紫只作为渐变与空状态光晕的辅助色，不承担状态语义。品牌标识用官方虎鲸图形（与 DSH favicon 同一条路径），不加底板、不加描边，和外壳自己的侧边栏品牌保持一致。

## 视觉与动效

- **字体与排版**：页面与输入框 15px，回答 15px / 1.78 行高，空状态标题 28px，Markdown 标题、代码、表格各有一档固定字号；用量、版本号等数字使用等宽数字（`tabular-nums`）。中文正文不做夸张字距，只保留很轻的 tracking，长时间阅读更稳。
- **间距与对齐**：消息列与输入卡片共用同一条阅读列，左右边缘始终对齐；列宽随窗口和左栏宽度伸缩，最大 1200px，外层容器在 24px 基础留白之外，会根据是否显示轮次轨道再为左侧补一小段间距（常规值见 CSS 变量）。拖动左栏会真实改变正文、表格和代码块能占用的宽度，而不再被固定 860px 截住。顶部模式小标签在任何左栏宽度下都保留（最窄 220px 时鲸鱼 + 字标 + 标签仍完整放得下）；历史行的操作区只在悬停/聚焦时进入布局，静止时不会被预留空间挤占。消息之间的节奏是 28px，展开的思考/来源、输入框下方工具与用量行有各自的间距档位。圆角收敛为 6 / 9 / 12 / 16 / 22px 五档。
- **色彩角色**：主强调色、文字可用强调色、柔和底色、描边、面板、发丝线、阴影都从 DSH 主题 token 派生；`color-mix` 负责深浅主题下的明度适配。蓝色到紫色的渐变只出现在发送键、助手头像、用户气泡、空状态光晕和主按钮，失败/警告/成功继续使用宿主语义色。
- **动效**：统一使用 `--dsh-chat-ease` 与 `--dsh-chat-ease-out`，时长 160–280ms；消息进入、历史选中条、浮层展开、输入卡片聚焦、发送/停止键、搜索与思考状态、轮次预览分别有独立但同源的运动曲线。动效只作用于 `transform`、`opacity`、背景与颜色；输入卡片聚焦的上浮只移动 1px，不改变布局。
- **切换不卡顿**：宿主切到 Chat 时会用 300ms 的 `grid-template-columns` 过渡收起 Agent 侧栏，主面板每一帧都在变宽。聊天页不会在这段时间里逐帧重渲染或强制读取布局：页面宽度取 ResizeObserver 条目的 `borderBoxSize`，只有跨过 `SIDEBAR_PAGE_MIN` 的窄屏阈值才立即更新、精确宽度与夹紧后的左栏宽度停稳后提交一次；底部锚定只在消息签名变化时写 `scrollTop`，尺寸变化期间的滚动回声不读 `scrollHeight`；轮次轨道在宽度停稳后再量一次。流式回复仍逐帧保持底部锚定，用户上滚后不会被新分片拉回。
- **切换是一次连续运动，两个方向对称（1.21.4，1.21.12 重写）**：Agent 和 Chat 的切换不再是四段各自为政的动画，而是一段**重叠**的运动，两个方向仍然对称，都以"一列侧栏收起"开场。进 Chat：① `layout.toggleSidebar()` 收起 Agent 侧栏（宿主 `--ds-transition-duration-slow`，300ms），主题色遮罩**在这次滑动的最后 130ms 才开始淡入**（`STAGE_WASH_LEAD_MS`），两者同用宿主的 `--ds-ease-in-out`，读起来是一次动作，而不是"滑完了才开始洗"；② 遮罩完全不透明之后 `selectPanel('chat')`，Chat 在最终宽度挂载；③ 遮罩**溶解**（180ms，`cubic-bezier(0.16, 1, 0.3, 1)`）露出已经画好的 Chat 页面——新页面自身的透明度保持 1，交接是**一层全屏图层的 alpha 混合**，不再对聊天页根节点做整页 `opacity`/`transform` 动画：长对话里聊天页是一棵很大的树，整页动画要浏览器把整页合成成一张纹理，超出纹理上限时会退回逐帧重绘，那正是切换时掉帧的来源；④ 只有左栏、页头、输入区这三个小元素在遮罩变薄时滑到自己的位置（`transform`，280ms），落位动作不再牵动正文。退出时：Chat 自己的左栏先滑到 0 宽（同一 300ms 曲线，内容保持原宽并淡出；这是过渡效果，`dsh-chat.layout.v1` 里的收起状态不变，再次进入时左栏照旧；左栏已隐藏时跳过），遮罩压着滑动的尾巴淡入，在完全不透明时 `selectPanel(null)`，**并且就在这一刻、遮罩仍然完全不透明时展开被 Chat 收起的 Agent 侧栏**（展开动作与 Agent 面板的挂载并行，而不是排在它后面），等宿主的栅格过渡结束、Agent 面板也完成自己的会话重放（`data-phase="settling"` 消失，上限 200ms）之后，才让遮罩溶解。遮罩的 `will-change: opacity` 只在它真的在动的时候挂着，不再常驻一块全屏纹理；阶段推进改用 `transitionend` / `animation.finished` 和 `MutationObserver`，不再靠 `setTimeout` 猜时间。期间用一个 busy 状态锁住重复点击并忽略宿主的自动侧栏交接；若面板切换没有生效，会把左栏恢复原状。`prefers-reduced-motion: reduce` 时跳过滑动、遮罩、溶解与等待，直接切换。宿主自己发起的切换（会话列表、新会话、快捷键等没有经过插件按钮的路径）无法提前遮罩，仍由 `watchChatPanel` 兜底直接换面板并恢复侧栏；进入前本来就收起的侧栏不会被退出流程展开。
- **为什么退出比进入更容易"闪"（1.21.13）**：两个方向的差别只有一处：进入时没有任何列在遮罩变薄期间移动，退出时却有——宿主展开 Agent 侧栏靠的是 frame 的 `grid-template-columns` 过渡，**Agent 视图在这个过渡的每一帧都会重新排版**（实测宽度 1280→1278→1271→…→1063，正文逐帧重新折行）。如果这段过渡跑在正在变薄的遮罩下面，读者看到的就是一个半透明、逐帧重排的页面——这就是"闪一下"的来源，而不是掉帧或着色问题。修复方式是把展开挪到**遮罩仍然完全不透明**的时候，并与 Agent 面板的挂载并行；展开结束、面板也稳定之后才让遮罩溶解。修完之后实测：整个溶解期间 Agent 视图宽度恒定为 1000px，溶解窗口内没有任何栅格动画在跑。
- **退出要等 Agent 真的到（1.21.13）**：闪一下还有第二个来源，和列宽无关。进场等的是**新面板出现**（`[data-dsh-chat-page]` 挂上才揭幕），退场却只等**旧面板消失**——而宿主里这两件事不是同一帧：旧面板先卸载，新面板晚一两帧才挂上，中间那一两帧主面板是空的。遮罩在这时揭开，读者看到的既不是 Chat 也不是 Agent，而是上一瞬间的残留。修法是退场也改成**正向等待**：旧面板消失**且**宿主的面板到位（宿主的会话面板用 `data-phase` 标出自己的根：hero / active / settling，这三个取值只有会话根在用）之后才揭幕，等待上限 1.5s（面板真的不来就照旧揭幕，不把交接挂住）。为此预览宿主加了 `agentDelay` 参数，能复现真实的"新面板晚到"，探针确认：修之前揭幕窗口下面既不是 Chat 也不是 Agent，修之后揭幕窗口下面始终是已经到位的 Agent。验证脚本也加了这一场景（`delayed:` 三项），以后再退不会再悄悄退化。
- **真正的元凶：遮罩升了两次（1.21.13）**：上面两条都是按预览宿主推出来的，而预览宿主**同步换面板**，真实宿主不是——所以 38 项检查全过，用户却还是看到闪。最后是直连**正在运行的真实 DSH Web GUI**（用 profile 里存的 browser-session 密钥签一个 cookie，无头 Chrome 打开真实页面，点击真实的切换按钮，逐帧采样）才抓到真相：遮罩在 188→304ms 升到 0.99 之后，**在 307ms 掉回 0.00**，然后 323→423ms 又升了一遍——第一遍白屏刚结束，Chat 页面就全亮着露出来一瞬，这就是"白屏后还是显示了一下聊天的内容"。原因在退场代码里：`Promise.race([washGate, collapsing.then(() => 'none')])` 把**「列滑完了」**和**「根本没有列可滑」**当成了同一件事。真实宿主里列的滑动比遮罩的过渡早结束几毫秒，race 于是判成 'none'，紧接着又调了一次 `showVeil`——而 `showVeil` 会先把 opacity 置 0 再过渡，于是已经升好的遮罩被重置。修法两处：`slideStarted` 标志区分这两种情况（有滑动就等那次遮罩，没有才自己升），并且 `showVeil` 发现遮罩已经在升时**不再重置**，而是等它的不透明度真的到 1。修完实测（真实 app）：遮罩只升一次、没有任何一帧回落到 0，揭幕时下面已经是 Agent（`data-phase="hero"`）。
- **退场时 Agent 侧栏也要看得见地展开（1.21.13）**：进场时宿主侧栏是收起的，读者能看到它**缓动**展开的过程；退场时它却是"啪"一下出现——两个方向观感不一致。原因是退场曾经用 `data-dsh-chat-track='instant'` 把宿主的栅格过渡整个关掉（`transition: none !important`），让侧栏一步到位、藏在不透明的遮罩下面。那样做是为了避免 Agent 视图在过渡的每一帧重新排版，但代价是把读者真正会看的那个动作也一起关掉了。修法是**换顺序而不是关过渡**：Agent 面板先在遮罩下就位并画好，遮罩揭开之后**再**展开侧栏。此时栅格照常缓动，读者看得到侧栏滑开；因为面板已经画好，展开过程中不会重新排版。实测（真实 app）：退场的栅格从 56px 走到 280px，分 17 帧缓动完成，与进场的收起过程同一条曲线；此前是一帧到位。`data-dsh-chat-track` 这套标记连同它的 CSS 一起删掉了。副作用是 Agent 视图会在侧栏展开时从 1384px 收窄到 1160px（这是宿主本身的栅格行为，进场时同样如此），文本随之重排，但读者看到的是一个连贯的推挤过程，而不是半透明的逐帧重排。
- **展开再快一点（1.21.13）**：上一条让退场的侧栏"看得见地"展开了，但和 Chat 那侧比还是慢半拍。原因是两条曲线不同：宿主自己的栅格过渡是 300ms 的**对称**缓动（`--ds-ease-in-out`，慢起→加速→慢收），而 Chat 那一侧的 settle 用的是插件自己的**减速**曲线（`cubic-bezier(0.16,1,0.3,1)`，立刻启动→缓缓收尾）。同样时长，减速曲线明显更利落——这正是"聊天那边看起来更快"的来源。修法：退场的展开单独用 `data-dsh-chat-expand='fast'` 标记，把宿主的轨道过渡换成 **200ms + 同样的减速曲线**，标记只在展开期间存在，宿主的收起和用户自己点侧栏按钮都完全不受影响。实测（真实 app）：56px→280px 从约 300ms 缩到约 194ms，且第一帧就从 56px 跳到 152px（立刻启动），之后一路滑到停——与 Chat 那侧的启动手感一致。
- **退场的侧栏要和内容一起出来，不要有那一顿（1.21.13）**：上一条让侧栏"看得见地"展开了，但读起来还是差半拍：切换到 Agent 后，右侧内容先出现，**顿一下**，左边才开始滑出。原因是退场把两件事**串行**做了——`await fadeVeilOut()` 把溶解整个跑完，才去展开侧栏；而进场是 `Promise.all([fadeVeilOut, settleSurface])`，**溶解和内容就位是同时的**。串行就在两者之间留出一段空档，读者看到的是"内容先到、内容停着、然后侧栏才动"。改成并行：侧栏展开与溶解同时开始，两边合成一个动作。实测（真实 app）：改之前 t=627ms 侧栏才开始动、溶解早已结束；改之后 t=436ms 侧栏和溶解**同一帧**开始，读者看到的是一次连贯的移动而不是两段。上一轮修的闪屏没有复发（Agent 表面在整个溶解过程中都在场，没有出现空面板）——验证脚本里守这一点的判据也从"Agent 视图在溶解期间宽度不变"改成了"**整个溶解过程中 Agent 表面都在**"，因为宽度本来就应该随侧栏一起变；真正要防的是遮罩揭开时下面空着，那条判据仍然在。
- **切换的实测（1.21.12）**：在模拟 AppFrame（300ms 栅格过渡）的预览宿主里，28 轮长对话 + 4 倍 CPU 节流下实测：整段进场从约 1089ms 缩到约 890ms，整段退场从约 1177ms 缩到约 928ms；整段切换的帧数从 42–45 降到 30–33（退场 102–110 降到 72–74），因为各阶段重叠而不是排队。揭幕段在 1 倍节流下没有一帧超过 20ms。剩下的长帧全部来自**挂载**长对话本身（React 渲染 + 布局），发生在不透明的遮罩之下，与动画无关。
- **聊天与 Agent 共用宿主的侧栏按钮和“新建会话”按钮（1.21.5）**：宿主侧栏按钮在点击时调用 `layout.toggleSidebar()`。插件在 `apply` 时把布局服务上的这个方法包一层：Chat 面板挂载期间（`chatColumnStage.toggle` 已安装）调用转为收放 Chat 自己的左栏，Agent 侧栏保持交接后的状态；其余情况原样转给宿主，插件自己的交接（`collapseAgentSidebar` / `restoreAgentSidebar`）通过 WeakMap 保存的原始函数直接到达 Agent 列。赋值后用一次新的 `ctx.layout` 读取确认方法确实被替换（服务代理可能返回绑定副本或拒绝写入），确认失败则恢复原状并保持 `sharedControls.enabled = false`，此时 Chat 继续渲染自己的收起/展开按钮与页头“新对话”按钮作为回退。宿主的“新建会话”按钮本来就是插件通过 `sidebar.session.action` 包住的转发内容：`ChatModeLayer` 在其外层（宽态是 `.dsh-chat-mode-row`，窄轨态是一个 `display: contents` 的包装）挂 `onClickCapture`，Chat 激活时拦截点击并调用 Chat 的 `startNewChat`，阻止宿主原有的新建会话；Chat 未挂载时不拦截。交接动画进行中（`stage.busy`）共用的侧栏按钮不响应，避免两列在编排中途移动。Chat 自己的页头在共用模式下只保留「Agent」切换按钮（左栏收起时显示）。
- **聊天左栏的收起/展开动画**：左栏收起或展开不再瞬间卸载/挂载列，而是用宿主的慢速过渡时长与缓动（`--ds-transition-duration-slow` / `--ds-ease-in-out`）把轨道宽度滑到 0 或从 0 滑回，内容盒在此期间钉在静止宽度并做 150ms 淡出/淡入，和 Agent 侧栏的"滑动 + 交叉淡出"一致。宽度、`min-width` 与内容盒宽度由面板直接写在元素上行内样式里驱动（只在两端经过 React 状态），拖动分隔条调宽仍然即时、不做缓动；页面过窄导致左栏自动让位时仍是即时切换，不做动画。通过共用按钮操作时焦点留在宿主按钮上；回退到 Chat 自己的按钮时，按下即卸载的按钮会把焦点交给对应的还原按钮。
- **减少动态**：`prefers-reduced-motion: reduce` 下，Chat 作用域内的动画与过渡统一压到接近零，轮次轨道的平滑滚动也退回自动。
- **响应式按页面而不是窗口（1.22.0）**：页面本身是查询容器，窄版间距、页头、来源栏、模型选择器宽度都按 Chat 实际拿到的宽度切换（宿主侧栏和拖动左栏都会改变它），弹层的最大宽度也相对页面夹紧；左栏自己的预览行按左栏内容宽度决定是否显示。窗口很大但页面很窄时同样拿到窄版布局。
- **滚动条与对齐（1.22.0）**：转录区和历史列表用 `scrollbar-gutter` 预留滚动条宽度，正文列与输入卡片左右边缘在可滚动和不可滚动时都对齐，也不会在第一次出现滚动条时跳动。滚动条样式只用 WebKit 伪元素（同时设置标准 `scrollbar-width` 会让 Chromium 忽略它们）。
- **对比度与无障碍（1.22.0）**：浅色主题下 11–13px 的次级文字改用 tertiary 与 secondary 的混合色（单独用 tertiary 约 3.7:1），警告文案加深，输入卡片聚焦时是实色强调色描边；转录区是有名称的可聚焦区域，每条消息是带作者标签的 `<article>` 且本身是键盘停靠点（聚焦时显示操作并出现左侧标记），回复开始、结束、停止、失败各播报一句；模式切换完成后焦点交给新页面上的对应控件，编辑结束后焦点回到该行。分隔条命中区 16px、轮次刻度 20px（触屏 24px）。`forced-colors`、`prefers-contrast: more` 和打印各有一组规则。
- **过渡只动 transform / opacity（1.22.0）**：轮次预览卡、思考强度滑块的填充与拇指都改为 transform 驱动。
- **标题栏菜单位置与切换期间不闪现（1.21.8）**：标题栏的“应用 / 编辑”是 Electron 外壳 preload 装进页面的一段 shadow DOM（宿主元素 `[data-windows-menu]`），位置是 `left: var(--dsh-windows-menu-start, 48px)`。`--dsh-windows-menu-start` 只由侧栏插件在 Agent 列收起时定义（`html[data-windows-titlebar]:has([data-sidebar-collapsed=true]) { …: 84px }`），列展开时该变量**未定义**，外壳用自己的 48px 回退——所以“展开时的偏移”不是一个可读取的值（1.21.7 试图在运行时读取它，读到空值后回退到 84px，空白依旧）。现在的做法是：Chat 左栏展开（`data-dsh-chat-column="open"`）或交接进行中（`data-dsh-chat-stage="busy"`）时，常驻样式把该变量设为 `initial !important`——自定义属性的 `initial` 即“保证无效值”，`var()` 因此使用外壳自己的回退，菜单停在与 Agent 列展开时完全相同的位置，没有任何写死或测量。交接进行中标题栏/窄轨/前导座的“新建会话”按钮一并隐藏（`.dsh-chat-newsession-hook` 与前导座非 opener 按钮；宽态 `.dsh-chat-mode-row` 只在 Chat 左栏展开时隐藏，因为交接中它里面是 Agent 侧栏自己的按钮，正随侧栏收起而淡出，与 Agent 页一致），所以从点击到揭幕完成按钮都不会出现，菜单也不移动。
- **品牌区与 Agent 页对齐、点击即新对话（1.21.9）**：品牌行不再用文字排版的名字，而是直接画外壳 `BrandWordmark` 的官方 `deepseek` 字形（viewBox 取字标自己的 `26 0 96 24`，在 HARNESS 徽标之前截断），所以字形与 Agent 页完全一致。几何也按侧栏插件的 `.root` / `.logoRow` / `.brandIdentity` 对齐：左栏内容盒顶部 6px 内缩；行高 60px，Windows 标题栏下 40px 且不带内边距（由品牌按钮自己左内缩 8px）；鱼标与字标间距 5px、同一 24px 高的身份盒，标题栏下鱼标 `translateX(1px)`、身份盒 `translateY(1px)`；Windows 标题栏下品牌行与模式切换之间留 6px（Web 下不留，与侧栏一致），于是模式切换从 y=52 开始、「新会话」从 y=90 开始，与 Agent 页的切换和 New Session 同高。品牌按钮是 `flex: 1` 的整行热区，收起按钮作为兄弟节点留在行尾；点击调用与「新会话」相同的 `startNewChat`，不与它重叠，也不会重复触发。macOS 下 Chat 左栏成为窗口最左缘时，会像外壳侧栏一样预留 40px 顶部标题栏区，品牌行从 y=40 开始、logo 位于 y=58，落在红黄绿窗口按钮下方；该规则只匹配 `data-platform='darwin'`，Windows 仍使用上面的 `data-windows-titlebar` 布局。
- **模式标签不随左栏变窄而消失（1.21.10）**：之前有一条容器查询，左栏内容盒窄于 260px 就把「聊天」标签隐藏（那时字标还是文字排版，需要让位）。现在鲸鱼 + 字标 + 标签在最窄的 220px 左栏里也只占约 170px，所以这条规则删掉了，标签在任何宽度下都完整显示，字标始终是 96×24。只有在聊天页不得不自己画收起按钮的兜底情况下（宿主拒绝共用按钮），最窄宽度时字标会等比缩小约一成给标签让位，不会被裁切。
- **新会话的输入会保留，按钮改为「新会话」（1.21.11）**：新会话在发出第一条消息前不在左侧记录里，之前它只存在于面板的 ref 中，切到别的对话再点「新对话」会重新建一段空白草稿，输入到一半的内容就没了。现在它是**唯一的一段新会话草稿**，保存在 store 里（`data.newChat`，随其余数据一起写入本地存储），`startNewChat` 不再重置它：点「新会话」按钮、点品牌区、宿主标题栏的“新建会话”，进入的都是同一段草稿，输入和开关都还在；刷新页面也还在。只有把第一条消息发出去，草稿才换成新的空白草稿。按钮文案改为「新会话 / New Session」，图标换成外壳自己的 New Session 图标（产品图标 `new-chat-outline` 的 medium 档，14px、1.3px 不随缩放变化的描边），图标与文字居中、间距 6px，与 Agent 侧一致；颜色仍是聊天页自己的强调色。页头里空白新会话的标题仍是「新对话」，没有改。
- **“新建会话”按钮与左栏状态联动、去掉页头「Agent」入口（1.21.6）**：宿主只要检测到 Agent 列收起就会显示自己的“新建会话”（Windows 标题栏、Web 的窄轨、macOS 的 `shell.leading` 前导座），而进入 Chat 时 Agent 列必然是收起的。为了让体验与 Agent 一致，Chat 挂载期间把“当前屏幕上的列是否展开”写在 `<html data-dsh-chat-column="open|closed">` 上；插件常驻样式在 `open` 时隐藏宿主的新建会话按钮——覆盖插件自己包住转发内容的两个包装（宽态 `.dsh-chat-mode-row`、窄轨 `.dsh-chat-newsession-hook`）以及前导座里除 `data-sidebar-opener` 以外的按钮。macOS 前导座的新建会话不是本插件通过 `sidebar.session.action` 包住的内容，因此在 `document` 捕获阶段拦截：Chat 挂载且左栏收起时，该按钮改为新建聊天。页头原有的「Agent」切换按钮已移除：Agent 侧栏收起时同样没有「聊天」入口，Chat 左栏收起时也不应提供「Agent」入口；切回 Agent 需先展开左栏，再使用左栏顶部的模式切换。

## 为什么更省 token

默认情况下，聊天请求只包含**对话消息本身**：没有工具 schema、没有技能目录、没有系统提示、没有仓库或时间上下文，默认连 system prompt 都是空的。新建对话会默认打开联网搜索和深度思考；如果只是普通问答，可以在输入框下方把它们关掉——关掉联网搜索后不会多出两个工具的定义和检索结果，关掉深度思考后模型不会把 token 花在推理上。

插件本身也不注册任何工具或技能，因此不会给 Agent 增加任何提示内容；`web_search` / `web_fetch` 只在这一条聊天请求里临时声明，不会进入 Agent 的工具目录，也不会占用会话。

## 用法

1. 先在「设置 → 模型」里配置一个提供商和模型（与 Agent 共用同一套配置）。
2. 在侧边栏 New Session 上方点「聊天」（或聊天页左栏顶部的「聊天」），中间区域切换到聊天；点「Agent」或会话列表里的任意会话即可切回 Agent，侧栏恢复到进入聊天前的状态。
3. 选好模型，输入消息，回车发送（Shift+Enter 换行）。
4. 新建对话默认已经打开「深度思考（强度高）」和「联网搜索」；需要调整时，用输入框下方的开关和「思考强度」按钮，需要模型读文件时点发送键左边的回形针。
5. 「新会话」回到那段还没发出的草稿（里面输入到一半的内容和开关都还在），发出第一条消息后才会出现在左侧记录里；发出去之后，新的一段会重新回到上述默认状态，左侧列表可切回或删除旧对话。
6. 左栏的搜索框按标题和消息正文过滤对话，命中时在标题下显示命中的那一行；每一行可以重命名（手动起的标题不会被模型覆盖）、置顶、删除。
7. 回复生成期间按 Enter 是换行，按 Esc 或发送键停止；文件可以拖进输入框或直接粘贴。非文本、空文件、读不了的文件会逐条提示，超过 2 MB 的跳过，超过 64K 字符的截断并提示。

对话保存在浏览器本地（`localStorage`），换机器或清缓存后不会保留；左栏的宽度与收起状态同样存在本地（键 `dsh-chat.layout.v1`）。

## 花费是怎么算的

DSH 本身不带文本模型的价目表（只有图片计价），所以花费是按单价估算的，单位是**每 100 万 token**。DSH 的 `TokenUsage` 各计数是**互不重叠**的：`inputTokens` 只含未缓存输入，缓存命中、缓存写入单列，`reasoningTokens` 已包含在 `outputTokens` 里；适配器会把缓存折进 prompt 总数的提供方换算成这个口径。插件按这个口径计价：

`合计 tokens = 未缓存输入 + 缓存命中 + 缓存写入 + 输出`（思考 token 不重复相加）。

插件内已经内置了当前适配器两个模型的参考单价：

| 模型 id | input（未命中） | cacheRead（命中） | output |
|---|---|---|---|
| `deepseek-flash` | 2 | 0.5 | 8 |
| `deepseek-v4-pro` | 4 | 1 | 16 |

单位是每 100 万 token，货币默认 `¥`。**这些是预填的参考值，请以你账号的实际资费为准**；需要覆盖或新增模型时在行 config 里写，键可以是模型 id，也可以是 `provider/model`：

```yaml
- insert:
    - id: dsh-chat
      name: '@local/dsh-chat'
      config:
        currency: '¥'
        prices:
          deepseek-v4-pro:
            input: 4
            cacheRead: 1
            output: 16
          my-provider/custom-model:
            input: 1.5
            output: 6
```

计算方式：`(未缓存输入 × input + 缓存命中 × cacheRead + 缓存写入 × cacheWrite + 输出 × output) / 1e6`。
`input` 与 `output` 是必须配置的；`cacheRead` / `cacheWrite` 不写时按 `input` 价计，适合把缓存写入按普通输入收费的模型。没有配置单价的模型只显示 token、不显示金额，并在明细里列出是哪个模型没配。

**统计口径**：金额和 token 是这段对话的**累计消耗**，不是当前上下文大小。它会计入每一次真正发生的模型调用：联网搜索多步循环里的每一步、失败后的恢复/重试、富回答失败后的纯文本重试、重新生成或编辑后保留的旧版本，以及标题生成。切换版本不会重新请求模型，也不会重复计费；以前保存的对话在打开时会从保留的回答版本补出一条消耗流水（旧版本里没有记录的标题调用无法补算）。上下文圆环和百分比只按当前版本显示。

## 联网搜索怎么调

搜几轮由模型在回复过程中自己决定；`config.search` 里的参数是**安全边界与单项预算**：

```yaml
- insert:
    - id: dsh-chat
      name: '@local/dsh-chat'
      config:
        search:
          maxSteps: 6        # 一次回复最多几次模型调用（含最后不带工具的那次）
          maxQueries: 4      # 一次 web_search 最多几个检索词
          maxFetches: 8      # 一条回复最多尝试读取几个网页（失败也计数）
          resultsPerQuery: 8 # 每个检索词向提供商请求的条数上限（1–20）
          resultChars: 12000 # 一次检索结果交给模型的字符预算
          pageChars: 4000    # 一个网页正文保留的字符数
          totalToolChars: 40000 # 整条回复的工具结果总字符预算
          timeoutMs: 60000   # 单次检索 / 读网页的超时
          streamIdleMs: 90000 # 模型流多久没有新内容就视为停滞并重试
```

几个常用组合：

- **更快更省**：`maxSteps: 3, maxQueries: 3, maxFetches: 4, resultsPerQuery: 5, resultChars: 6000, pageChars: 2000`；模型仍然可以搜，但预算更紧。
- **更深**：`maxSteps: 10, resultChars: 20000, totalToolChars: 60000`，适合调研类问题。
- **担心模型停不下来**：把 `maxSteps` 或 `maxFetches` 调小；到上限时会自动收回工具，要求模型用已有证据作答。同一段回复里已经失败的 URL 不会被再次抓取（包括同一文章的打印/报告参数变体）；最后一次不带工具的回答即使模型又写出工具调用，也不会再执行。模型流如果长时间没有新内容，会按 `streamIdleMs` 中止并重试；模型只思考、没有给出可见回答时，会再要求一次不带工具的最终回答；如果先前的回答步骤已经有可见文字而这次最终回答仍为空，会基于已收集的证据重新生成一次不带工具的回答，仍为空才显示错误。

检索入口按 DSH 的规则选择：先看「设置 → 插件 → Web search and fetch」里显式选的检索提供商；没选时，DeepSeek 模型路由用 DeepSeek 原生检索，其他路由用 DeepSeek Search API。本插件不会改变这个选择，只把模型路由告诉 `ctx.web.search()`。网页正文通过 Host 的 fetch 提供商读取（默认是匿名 HTTP）。

每个检索词请求多少条由 `search.resultsPerQuery` 决定（默认 8），作为提供商自身 `count` 设置的上限；提供商返回更少时以它为准。想一次拿到更多来源，可以提高 `resultsPerQuery`、在提供商设置里调大 `count`，或让模型多给几个检索词。插件不再按总条数截断，只按字符预算交给模型；重复检索词会被复用而不是重新请求。

## 富回答（OpenUI）怎么用、值不值

打开输入框下方的「富回答」再发消息即可；不需要它的对话随手关掉，选择会记住。适合「对比几款方案」「给我看数据」「分步骤说明」「让我选一个」这类问题；寒暄、翻译、写一段话这类只值一句话的问题关掉它更快也更省。

它换来的东西：卡片、表格、图表、表单、Tabs、步骤条、流程图/架构图（`Diagram`），以及可点的选项按钮（点一下就把那句话作为下一轮发出去）。代价：

- **每轮多约 14k tokens 的系统提示**（官方 chat 组件库的完整签名、5 个官方示例和 40 条规则，加上插件的 `Diagram` 与配图规则）。DeepSeek 的上下文缓存会把重复前缀按命中价计，实际边际成本很低，但上下文窗口确实被占用这么多。
- **客户端包约 3.9 MB**（渲染器 + 组件库 + 样式，一次性加载，本地服务）。
- **模型必须写对**：生成失败时不会空白，而是回退到「用纯文本重试」，但那次重试也要花一次调用。
- **可以和联网搜索同时开**：模型会用 `[1](https://…)` 这种 markdown 链接在 `TextContent` / `MarkDownRenderer` 组件里标注来源，由官方库自己的 markdown 渲染器画成可点链接；气泡下方的来源列表照常显示，并给真正引用到的来源打「已引用」。代价是 system prompt 会同时带上界面规则和检索规则（约 14k + 1k tokens），模型写错格式的概率比单开时高一些，兜底仍然有效。
- **图片来自网页**：`web_fetch` 除了正文，还会列出该页面最多 8 个真实内容图（优先文章/正文区域的 `<img>`，跳过导航、logo、图标、头像、占位图和跟踪图，`srcset` 取最大候选；正文图不足两张时才用 `og:image` / JSON-LD 补位），每项带 alt、图注和所在小节。模型可以用 `ImageBlock("<url>", "说明")` 把图片放到对应文字旁边，用几张由回答需要决定——提示词鼓励在真正合适时用，不强制每轮配图。没有联网/没有抓到页面时就没有图片来源；聊天本身不生成照片，也不会凭空给你一个图片地址。
- **图示（Diagram）**：插件在富回答里加了一个客户端渲染的流程图/架构图组件。模型给 `DiagramNode` 和 `DiagramEdge`，界面用 SVG 画成方框和箭头，支持上下/左右两种方向，颜色跟随主题；不需要图片地址，也不依赖外部服务。图按自然尺寸绘制，不会在宽列里被放大，只有容器更窄时才等比缩小；画布边界按节点、连线和连线标签的实际范围计算，回边和长标签不会被裁掉。它适合流程、依赖和架构关系；照片仍用 `ImageBlock`，数量比较仍用图表，简单线性步骤仍用 `Steps`。

富回答的提示词由客户端生成并放在请求的 `system` 字段里；Host 只额外读取一个 `rich` 标志，让联网工具说明在富回答里可以为了配图而抓页面，渲染仍全部在客户端解析并绘制。失败的错误码会写进 `config.diagLog`（`kind: openui-errors`）。

宿主和 OpenUI 官方应用不同，没有全局的 `border-box` reset，而官方 `OverviewCard` 样式只写了 `width: 100%` 和内外边距，没有自己声明 `box-sizing`；插件因此在富回答作用域内为 `OverviewCard` 补上 `box-sizing: border-box`，否则三列卡片每张都会比网格轨道宽 22px，压到相邻卡片上。

## 已知限制

- 对话记录只存在本机浏览器里（`localStorage`），不进入 Session 日志，也不会参与 fork、搜索或导出；清缓存会一并丢失。
- **轮次导航始终保留在左侧**：从第二轮起出现轮次轨道，不再因为窗口或左栏宽度而隐藏；有轨道时正文区和输入卡片左侧会预留一段专用间距，刻度不会压住正文，输入卡片与正文仍保持同一条左右边缘。刻度按固定 10px 间距排列，轨道最高 420px，更多轮次在轨道内部滚动、两端渐隐。触屏设备上每个刻度的可点高度扩大到 24px，轨道会因此更早开始内部滚动。
- 聊天页的左栏是插件自己的导航，不会替换 DSH 的 Agent 会话列表：`sidebar.workspaces` 是单占位，归 Agent 的 workspace 浏览器所有。因此聊天记录不会出现在 Agent 会话搜索、fork 或导出里，也没有和会话列表合并成一个列表。
- 文件上传只支持**文本**（最多 4 个、每个 64K 字符），不支持图片、PDF 或二进制附件；更长的文本文件会被截断并提示，超过 2 MB 的文件直接跳过。
- **富回答依赖模型写对 OpenUI Lang**：官方基准里成功率也不是 100%，所以必须保留兜底；聊天页只在「流结束 + 没画出任何内容」时回退，不会打断流式输出。
- **富回答的照片来自网页**：只有 `web_fetch` 抓到的页面才会提供照片地址（每页最多 8 个内容图候选），而且页面可能禁止外链（防盗链）或图片已被删除，这时卡片位置会显示空白图；插件不会自己生成照片，也不会用占位图冒充内容。流程图/架构图由 `Diagram` 在客户端绘制，不依赖外部图片。
- **富回答的引用靠 markdown 链接**：模型把来源写成 `[1](https://…)`，由官方 markdown 渲染器画成链接；OpenUI 自带的 `Citation` / `Sources` 组件是给 AgentInterface 的聊天壳用的展示组件，不在生成契约里，所以没有采用。模型偶尔会漏引用或写错 URL，这时正文里的 `[n]` 仍会被来源列表的「已引用」逻辑识别，但不会是可点链接。
- **富回答的表单状态不持久化**：`OptionCards` / `Buttons` 的点击会作为下一条用户消息发出，但表单里填了一半的值在刷新后不会保留。
- **富回答会多花约 14k tokens/请求的系统提示**：缓存命中后成本很低，但上下文占用是实打实的；长对话里如果富回答一直开着，留给正文的窗口会少这么多。
- **富回答的客户端包约 4.6 MB**：`client.js` 由 `build.mjs` 生成，内联了渲染器与组件库（约 3.4 MB）、OpenUI 样式（约 0.35 MB）、KaTeX 样式与字体（约 0.36 MB）和 34 种代码高亮语法（约 0.13 MB）。渲染器被包成一个函数，第一次打开聊天页时才编译求值；改插件源码要改 `client.src.js` 并重新构建，不要直接编辑 `client.js`。
- **存储写满时**：`localStorage` 写满时先丢弃旧版本（重新生成、编辑留下的），再丢弃较早的一半对话（保留当前对话），并在输入框上方提示；仍然写不进去就提示未保存。浏览器拒绝存储时同样提示。
- **Markdown 图片只画 http(s) 地址**，加载失败时显示替代文字；公式由 KaTeX 排版，解析不了的公式按代码显示。代码块只高亮内置的 34 种语言，其他语言按纯文本显示。
- **长对话**：一次请求最多携带 400 条消息；到 360 条时输入框上方会出现提示。
- **富回答里的折叠小节（`Accordion`）由插件自己实现**：官方渲染器在**渲染过程中**决定哪一节展开，只要组件在它看到点击之前又渲染一次，就会把第一节重新撑开，所以「圈 1」收不起来；插件在 `vendor-entry.js` 里用同样的 schema、样式和提示词签名替换了这个组件，展开状态放进 state、只在新小节流式到达时移动，并按小节列表记住读者的选择（重挂载也不会被自动展开覆盖）。另外官方库的退场动画放完后面板并不会被卸载，收起后正文会重新露出来（看起来像「收起又自己弹开」），所以插件里收起的面板直接 `display: none` 并取消退场动画，关闭是瞬时的。
- **模型在程序前后留下的句子会被保留**：有时回复是「一句话 + 围栏里的程序 + 一句话总结」，现在围栏里只取程序交给渲染器，围栏前后的文字仍按 Markdown 画在上下方，不会被静默丢掉。如果联网过程中某个步骤先显示了开场白，最后又直接给出没有围栏的程序，也会在第一条程序语句处分开，开场白继续按 Markdown 显示。
- **深度思考开关只在模型声明了推理档位时出现**：如果提供商只声明 `off`（例如在配置里关闭了 thinking），或者根本没有推理元数据，这个开关和思考强度都不会显示，请求按提供商的默认行为执行。
- 联网搜索用的是 Host 已配置的检索提供商；没有配置或检索失败时，这一条回复会照常生成，并在气泡里提示未使用检索结果（有具体原因时会一并显示）。搜索结果先按 `resultsPerQuery` 限制每个词的数量，再由提供商自身的 `count` 设置封顶；插件不按总条数截断，只按字符预算交给模型。
- 思考时长来自浏览器实际收到 reasoning 增量的时段，会随消息一起保存在本地；由旧版本保存、当时没有计时的回复只显示「思考过程」，不会补算时长。
- 模型是否真的联网取决于模型本身：它可以选择完全不搜；不支持工具调用的提供商在第一次调用被拒绝时会自动退回"不带工具直接回答"，不会把回复卡死。
- 网页正文读取由模型决定：页面打不开、返回 4xx、正文过短或被反爬拦截时，这次 `web_fetch` 会作为失败结果返回给模型，它可以改用摘要或换一个来源。
- 如果某个带工具的模型请求失败（例如网络或提供商临时错误），插件会自动退回一次**不带工具、只带已检索来源**的回答，尽量不让整条回复失败；真正的错误链会写进 `config.diagLog`（不配置时写进宿主日志），气泡里也会显示具体原因。
- 上下文用量在收到模型返回的 usage 之前是字符数估算值（界面在比例前加 `~` 表示估算），之后使用 provider 报告的实际 token 数；带工具的回复用最后一步的上下文大小来显示占用，而不是把多次请求累加。
- 用量与花费只统计 provider 回报了 usage 的调用；带联网搜索的回复会把这一轮所有模型调用（含检索工具调用、重试以及失败前已经收到的 usage）的 token 合计进去，标题调用与旧版本也计入对话的累计消耗。模型上下文窗口取自 provider 声明的元数据，未声明时按 64K 显示。
- 缓存命中率按 DSH 规范化后的互不重叠计数计算：`cacheReadTokens / (inputTokens + cacheReadTokens + cacheWriteTokens)`。
- 标题概括会让每段新对话多一次极小的模型请求（约几十 token），只在第一次问答后触发一次（失败最多再试一次）；这次调用的 usage 也计入累计消耗。标题提示词在客户端，改措辞不需要重启 Host。
- 若要让每次请求都带上一句固定 system prompt，可在此行 config 中设置 `systemPrompt`；默认为空，以保证额外 token 消耗为零。

---

## English

This plugin adds a **Chat** page to the DSH client as a first-class mode beside Agent conversations, not as a plugin panel. An **Agent / Chat** switch sits above New Session in the sidebar, and the same switch sits at the top of Chat's own left column: selecting Chat opens the Chat main panel and collapses the Agent column; selecting Agent (or any Agent session) returns and restores the column to the state it had before Chat. There is no overlay and no separate window. Chat uses the same two-column shell as Agent—the left column carries the DeepSeek brand lockup, the mode switch, New session and the grouped history, while the main column carries the conversation title, model picker, transcript and composer—so switching reads as another mode of the same app. The lockup uses the official DeepSeek whale and the official `deepseek` wordmark from the DSH shell's own brand row — the same nine vector letterforms the Agent sidebar draws, not the name set in the UI font — followed by a small tag for the current mode, and it sits in a row with the Agent sidebar's own geometry (6px top inset, a 40px row under the Windows titlebar, mark and wordmark 5px apart, 6px to the next row), so the whale, the mode switch and New session land level with the Agent column's whale, switch and New Session. The lockup is itself a New session shortcut, as the shell's brand row is a New Session shortcut: the pointer is its only affordance, it is a sibling of the collapse toggle rather than its parent, and it lives in its own row above the mode switch, so it can neither overlap nor double-fire the New session button; in a blank new chat it only focuses the composer. The empty state follows the same whale-on-the-headline composition as DSH's own New Session hero (34×25 fish, 12px gap; the Chat greeting is 28px), and every assistant avatar carries it too, while a DeepSeek route in the model picker is marked with it as well. The brand row and the hero fish follow the surrounding text color in both themes; only the avatars and the model-picker trigger take the brand blue.

Chat reuses the Agent's own model catalog, so a provider configured once under **Settings → Models** serves both. The left column is also a splitter: drag its border to set any width the page can hold, between 220 and 460px (the conversation always keeps 360px, so a narrow page lowers the maximum too), or focus the splitter and use ←/→ (16px, 48px with Shift) and Home/End; double-click resets it to 280px. The width drawn, the width the arrow keys move and the value the splitter announces are one value, and a finished drag stores exactly that width; a page that cannot hold the column makes it give way while keeping the stored width, and dragging on such a squeezed page stores the narrower width you see. A toggle at the column's top right collapses it; whenever the column is absent—collapsed, or stepped aside because the page is too narrow—the conversation header leads with New chat and Agent, plus an expand control while it was collapsed (a stepped-aside column returns by itself when the page widens). Both the width and the collapsed state persist in `localStorage`. Replies stream directly from the model; the reasoning block opens while the model thinks; folding it shows a one-line preview of the latest completed paragraph. It folds to `Thought for 12s` when the answer starts, and can be reopened; adapter `<signature>` metadata is filtered out. On web-search turns the reasoning language follows the conversation: the English tool prompt is bracketed at both ends with the same rule — "think in the language the user wrote in", naming Chinese, English, and Japanese as examples — and the model applies it from the user's message. There is no language detection or per-language branch; the wording is concrete because the abstract rule alone is ignored in tool mode. Conversations are listed on the left under a full-width **New session** button and stored in `localStorage`: they are grouped by last activity (Pinned, Today, Yesterday, Previous 7 days, Earlier), and any row can be pinned to stay on top or deleted; the pin flag persists with the conversation. At rest each row uses its full width; hovering it (or moving keyboard focus into it) reveals the pin and delete actions in flow, narrows the text cell, and marquees the clipped title while the smaller preview line below only clips, until the pointer leaves. Touch devices keep the actions visible. An empty new chat is only a draft: it joins the list when its first message is sent, so clicking New chat repeatedly — or after opening an old conversation — never leaves extra blank entries, and empty records saved by earlier builds are dropped on load.

From the second turn on, a **turn rail** on the left of the transcript mirrors the Agent view's own turn navigation: one fixed-pitch tick per user turn, the turn at the top of the viewport — or, at the bottom, the newest turn — widened and inked, a hover/focus preview carrying the turn number and the first line of the question that opened it, and a click — or ↑/↓ and Home/End once the rail has focus — that scrolls that turn to the top (the last turn stops at the bottom). The ladder scrolls inside itself with faded ends when a conversation has more turns than fit, centers the active tick whenever the active turn changes unless the pointer is on the rail. From the second turn on the rail is always present; while it is shown, the scroll area and composer reserve a left gutter so the ticks never cover the reading column and the composer keeps the same edges. Touch devices get a 24px-tall target per tick. It only navigates; it never edits the conversation.

The composer carries the per-reply opt-ins: a **Deep thinking** switch turns the model's reasoning on or off (off sends the model's explicit `off` effort), and the **effort** button beside it shows the current level and opens a mini panel whose thick slider spans every level the model declares—Off, Low, High, and Max for the bundled DeepSeek models—so sliding all the way left is another way to turn thinking off. The thumb and fill follow a drag continuously and snap to the nearest stop on release; keyboard changes animate between stops. A provider-default stop appears ahead of the levels when the adapter declares no default. The switch, the button and the slider stay in sync and remember the last level when the switch is flipped back on. **Every new chat starts with deep thinking on at High and web search on**, and each conversation keeps its own effort and search state. **Web search** is model-driven: turning it on lends the model the `web_search` and `web_fetch` tools for that reply, and the model decides whether the question needs the web, what to search, how many times to search, and which pages to read. Nothing is searched up front, there is no fixed round count, and citation numbers stay stable across every tool call. Each query requests at most `resultsPerQuery` results, a repeated query reuses its existing citations without another provider call, and only the queries that failed are retried through the fallback route. The transcript shows the actual queries, the site being read and the growing source count while the model works; the finished reply lists each source's domain and date and badges the ones the answer actually cites. `config.search` bounds the loop and each tool result (`maxSteps`, `maxQueries`, `maxFetches`, `resultsPerQuery`, `resultChars`, `pageChars`, `totalToolChars`, `timeoutMs`, `streamIdleMs`). A URL that failed in this reply is not fetched again (including a print/report URL variant), and tool calls written as text after tools are withdrawn are ignored rather than executed. A model stream that goes silent for `streamIdleMs` is aborted and retried; a reasoning-only finish is asked again for a tool-free final answer. If that final answer is still empty after an earlier step already emitted visible text, a fresh no-tools answer is built from the gathered evidence; an error is shown if it remains empty. **Text-file attachments** are the fourth: a paperclip inside the composer, immediately left of Send, adds up to 4 files of 64 KB each. A single quiet line under the composer carries a context-usage ring for the active version plus the conversation's cumulative token consumption and estimated cost; expanding it reveals the full breakdown (uncached input, cache hit/write, output, reasoning, total, model/title call counts, and unpriced routes), and an empty chat shows no meta line at all. Consumption is the sum of every model call the chat actually made — all web-search steps and retries, rich-reply plain-text retries, old versions kept by regenerate/edit, and title requests — while the ring stays on the current version. DSH's usage counters are disjoint, so total tokens are uncached input + cache read + cache write + output, with reasoning already inside output; `config.prices` prices each bucket per million tokens (input and output are required, cache prices default to input) and unpriced routes are listed rather than showing a partial amount as complete.

**Editing a sent question does not discard the old exchange.** Saving a rewrite regenerates the replies after it, while the replaced question and every reply that followed it are kept as the previous version. A `‹ 1/2 ›` switcher under the question flips between versions — the restored version brings its own answer (and any later turns) back without another model request — and it is disabled while a reply streams, so a half-written answer is never swapped out. Versions are part of the stored conversation, so they survive a reload; only the version currently shown counts toward the context figure, while the consumption total still includes every version that was generated.

**Regenerating keeps the old answer too.** Asking again for the newest reply turns the answer on screen into a stored version and streams the new one into the same reply row; a `‹ 1/2 ›` switcher under the answer flips between them, restoring that version's text, reasoning, sources and usage without another request. Regeneration only touches the newest answer — the question and any later turns stay put — and it composes with question versions: switching a question version stashes the answers that belonged to it and brings them back when that question version returns. Both switchers can be used at once; context follows the version on screen, while the consumption total includes every generation, including the ones kept as versions.

DeepSeek's native **DSML** tool-call markup occasionally leaks into the reply text (`<｜｜DSML｜｜ calls> … web_fetch … </｜｜DSML｜｜ calls>`) instead of a structured call, which used to end a web-search reply on raw markup. The web loop now gates the text stream: a complete block whose calls name `web_search` or `web_fetch` is recovered into real tool calls, executed, and the model is asked to continue; a truncated block is hidden and, when no answer text was shown, the turn retries without tools. Raw markup is never kept as the answer, and a reply saved by an earlier build is cleaned when the conversation opens with a note to resend. Fenced examples and other tool names stay prose.

By default a request carries only the chat messages: no repository or time context, no skill catalog, and no system prompt unless one is configured. New chats start with deep thinking at High and web search on, so turning both off gives the leanest request: no tool schemas, no reasoning tokens, and far fewer tokens than the same question in an Agent session. The plugin registers no tools or skills of its own. Because the host sidebar's `sidebar.workspaces` region is a single slot owned by the Agent browser, Chat keeps its own left column; chat threads are not Agent sessions and do not appear in session search, fork, or export.

**Rich reply** is the other per-reply opt-in, next to Web search. With it on, the model answers with an [OpenUI](https://www.openui.com) program instead of Markdown and the official renderer draws it with the official chat library (root Card, 84 components, including FollowUpBlock and SectionBlock) — cards, tables, eight chart types, forms, tabs, steps and callouts — plus the plugin's own `Diagram` component for compact flow/architecture diagrams drawn as SVG from nodes and edges, progressively as the stream arrives. Each rich reply is one Card: a short answer is a short Card rather than a separate prose mode, and a plain-text reply or a rootless program still falls back to the ordinary Markdown renderer or the compact retry block. A reply whose program cannot be rooted (invalid output, or an empty tree) shows a compact fallback with **retry in plain text** and the raw output. Web search can stay on: the model cites the sources it used inside a text component as markdown links (`[1](https://…)`), which the library's own markdown renderer draws as clickable links, and the source list below the reply still badges the cited ones. A fetched page also hands the model up to eight ranked content-image candidates from that page with their alt text, caption and section, so a rich answer can place one or two relevant `ImageBlock`s next to the content they illustrate when that genuinely helps; the prompt encourages images only where they fit, never on every turn, and a plain-text reply never shows images. The choice is sticky for new chats. Replies saved before the chat-library switch keep using the general-purpose renderer, so history does not break. The cost is real: roughly 14k tokens of system prompt per request (the full component signatures; DeepSeek's prefix cache makes the marginal cost small, but the context window is spent either way) and a ~4.6 MB client bundle (the renderer is compiled and evaluated the first time the Chat page opens, not at app start). The prompt is generated in the client and sent in the request's `system` field; the host reads one additional `rich` flag so the web-tool guidance can mention fetching a page for a picture, while rendering stays in the client. Renderer errors are reported to `config.diagLog` as `kind: openui-errors`.

`client.js` is generated by `node build.mjs` from `client.src.js`, which inlines the vendored renderer, its component library, the library stylesheet and KaTeX's stylesheet (with its woff2 fonts as data URLs) into the single module the client loader expects. Edit `client.src.js` (and `diagram.js` / `vendor-entry.js` for the library) and rebuild; do not edit `client.js` directly.

`vendor-entry.js` exports both the official chat library (used by new replies) and the general-purpose library (kept for replies saved before the switch), each with `Accordion` replaced and the plugin's `Diagram`, `DiagramNode` and `DiagramEdge` components added; `diagram.js` holds their layout and SVG renderer, and `vendor-entry.js` adds the `Diagram` ref to both libraries' content unions so it can sit inside their `Card`, `Tabs`, `Accordion`, `Carousel` and `SectionItem`/`Modal` containers. The stock renderer picks the open section *during render* and re-asserts the first section on any render it sees before a click, so the first section could not be folded away; the replacement keeps the same schema, styles and prompt signature but owns the open section in state, only moves it when a new section streams in, and remembers the reader's fold per section list so a remount cannot undo it. The library's exit animation also ends without unmounting the panel, which left a folded section drawn again; the panel's closed state is now hidden with no exit animation, so closing is instant. Under the confined sandbox, `build.mjs` cannot spawn esbuild's service over pipes; run `node build-vendor.mjs` (the binary with inherited stdio) and then `node build.mjs --assemble`.

A reply may also keep a sentence before the fenced program and a summary after it. `splitProgram()` hands only the fenced block to the renderer and draws the surrounding prose with the normal Markdown renderer above and below the interface, so an answer no longer loses its opening line and its conclusion. It also splits at the first bare program statement when a tool step left a preamble before the final program, so the preamble stays prose even without a fence.

**Plain Markdown answers (1.22.0).** The plugin's own renderer now draws nested lists of either kind, task lists, tables with column alignment, `http(s)` images (alt text when one fails), bare URLs as links, and fenced code with syntax highlighting (34 common languages) and a wrap toggle beside Copy; formulas are typeset with KaTeX (`$…$` and `$$…$$`); a `【n】`/`[n]` citation shows a small source card on hover or focus. While an answer streams, everything before the last blank line is parsed once and reused.

**Composer, history and the rest (1.22.0).** Files can be dropped onto the composer or pasted; a file that is not text, is empty, cannot be read or is larger than 2 MB is skipped with a line saying so, and a longer one is cut to 64K characters with a note. A message with only attachments can be sent, Send explains why it is disabled, and a token estimate appears for a long draft. While a reply streams Enter is a newline and Escape stops it. The history column has a search box (title and message text, with the matching line) and in-place rename (a name you choose is never replaced by the model). A "back to the latest reply" button appears once you scroll up, and opening another conversation starts at its newest turn. The transcript is a named, focusable region, each message is a labelled article and a keyboard stop, reply state changes are announced, focus is handed over after a mode switch, small text meets AA contrast in the light theme, and forced-colours, `prefers-contrast` and print have their own rules. Message rows are memoized, the draft is kept in the composer and in its own small storage entry, usage figures and the turn rail recompute only when what they show changes, and a full `localStorage` is trimmed (old versions first, then older conversations) with a notice instead of losing the newest turns silently.
