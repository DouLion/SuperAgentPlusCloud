# Q 版看板娘 GIF 形象（8 个 AI 角色 × 4 态）

给 SuperAgentPlusCloud 右下角 AI 助手做的 Q 版看板娘，**8 个角色 × 4 态 = 32 个透明循环 GIF**。
形象语言参考 dsh-pet 的桌面宠物动画（[youxian-hengga.gif](https://github.com/PC2005-cloud/dsh-pet)），
角色设定为本项目重写，未直接使用他人素材。

## 八个角色

| 角色 | 对应 | 外观语言 | 品牌依据 |
|---|---|---|---|
| **鲸鱼娘** | DeepSeek | 深海蓝→亮海蓝→浅青蓝渐变长发、白色蕾丝女仆发箍、鲸鳍耳、鲸尾、深蓝白女仆裙 | DeepSeek 蓝鲸 logo 的民间二创「蓝色大肥鱼 / 鲸鱼娘」 |
| **小太阳娘** | Claude | 焦糖棕→浅奶茶→暖杏渐变长发、奶油贝雷帽 + 金色星形胸针、奶油白 + 暖橘背心裙、小太阳图案 | Claude 的珊瑚橘 / 暖色系配色语言 |
| **星芒娘** | Gemini | 谷歌蓝 `#4285F4` → 紫罗兰 `#9B72CB` → 珊瑚粉 `#D96570` 渐变长发、四角星芒发饰 | Gemini 的招牌四段渐变 + ✦ 星芒 logo |
| **月见娘** | Kimi | 深海蓝 `#002F5B` → 品牌蓝 `#007CFF` → 亮青 `#00F6FF` 渐变长发、月牙发饰、月牙图案围裙 | Kimi 品牌蓝 + 月之暗面（Moonshot）的月亮意象 |
| **图谱娘** | GLM / 智谱 | 深蓝 `#1B2A6B` → 科技蓝 `#3859FF` → 蓝紫 `#7B6BFF` 利落短发、节点连线构成的 Z 形发饰 | 智谱「智谱」= 知识图谱，logo 是节点与连线构成的抽象 Z |
| **斜线娘** | Grok | 纯黑→深灰长发、斜杠发饰、黑白灰严格三色、斜杠图案围裙 | Grok 标志是一道斜杠，且全品牌不用彩色渐变 |
| **结绳娘** | OpenAI | 墨绿 `#0D3B2E` → 青绿 `#10A37F` 长发、六瓣结发饰、黑白极简 | OpenAI 的六瓣结 logo，配色极简克制 |
| **对话娘** | ChatGPT | 深青绿 `#0B4A3A` → 亮青绿 `#34D399` → 薄荷 `#A7F3D0` 长发、对话气泡发饰 | ChatGPT 的青绿配色 + 对话气泡意象 |

四态完全对应，切角色只换形象、不换状态：

| 状态 | 动作 | 特效 |
|---|---|---|
| `idle` | 坐着打瞌睡，闭眼低头、双手搭膝 | 鼻下鼻涕泡忽大忽小 + 头顶飘 Zzz |
| `busy` | 站着思考，「抵下巴」↔「挠头」来回切换 | 头顶问号上下浮动 + 小圆点飘向头顶 |
| `done` | 站得拽拽的，邪魅坏笑、右手比「八」贴下巴、左手叉腰 | 同色系星芒环绕 + 呼吸明暗 |
| `fail` | 搞砸了，肩垮头低、八字眉、嘴角下撇、双手无力垂着 | 头顶小叉号 + 灰色星星往下掉 + 脸侧汗珠 |

`fail` 态在两种情况下触发：会话跑完但状态是 `error`，或者发消息时请求直接失败（`fetch failed` 这类）。
触发后蔫 20 秒自动回到打瞌睡。

## 成品

全部在 `web/public/pets/`，命名规则 `mascot-<角色>-<状态>.gif`：

| 角色 id | 没事 | 干活 | 干完 |
|---|---|---|---|
| `whale` | `mascot-whale-idle.gif` | `mascot-whale-busy.gif` | `mascot-whale-done.gif` | `mascot-whale-fail.gif` |
| `claude` | `mascot-claude-idle.gif` | `mascot-claude-busy.gif` | `mascot-claude-done.gif` | `mascot-claude-fail.gif` |
| `gemini` | `mascot-gemini-idle.gif` | `mascot-gemini-busy.gif` | `mascot-gemini-done.gif` | `mascot-gemini-fail.gif` |
| `kimi` | `mascot-kimi-idle.gif` | `mascot-kimi-busy.gif` | `mascot-kimi-done.gif` | `mascot-kimi-fail.gif` |
| `glm` | `mascot-glm-idle.gif` | `mascot-glm-busy.gif` | `mascot-glm-done.gif` | `mascot-glm-fail.gif` |
| `grok` | `mascot-grok-idle.gif` | `mascot-grok-busy.gif` | `mascot-grok-done.gif` | `mascot-grok-fail.gif` |
| `openai` | `mascot-openai-idle.gif` | `mascot-openai-busy.gif` | `mascot-openai-done.gif` | `mascot-openai-fail.gif` |
| `chatgpt` | `mascot-chatgpt-idle.gif` | `mascot-chatgpt-busy.gif` | `mascot-chatgpt-done.gif` | `mascot-chatgpt-fail.gif` |

同名的 `.png` 是静态版，不想要动画时直接换。

规格：440×440、60 帧、10fps、循环 6 秒、透明背景，单文件 1.6–2.1 MB。

## 怎么用

**默认按主题选角色**（代码里写死，不用管）：

| 主题 | 角色 |
|---|---|
| 护眼 `paper` | 小太阳娘 `claude` |
| 醒目 `contrast` | 鲸鱼娘 `whale` |

**想临时换成别的角色**：不用改代码，往 `localStorage` 写一个键就行——

```js
localStorage.setItem('sap.pet.character', 'gemini');  // gemini / kimi / glm / grok / openai / chatgpt / claude / whale
location.reload();
```

清掉就回到主题默认：

```js
localStorage.removeItem('sap.pet.character');
```

别名也认：`deepseek` → `whale`、`zhipu` / `z.ai` / `zai` → `glm`、`open-ai` → `openai`。

## 换图流程（只动资源，不写代码）

1. 新 GIF 按 `mascot-<角色>-<状态>.gif` 覆盖 `web/public/pets/` 里的同名文件；
2. 打开 `web/src/components/AssistantPetSprite.vue`，把 `ASSET_VERSION` 加 1；
3. `npm --prefix web run build`。

第 2 步不能省：Center 给静态图发 `Cache-Control: public, max-age=3600`，
不换 URL 浏览器会继续用旧图，最长一小时内看不到新图。

**加新角色**也一样：只要新文件叫 `mascot-<新id>-<状态>.gif`，
把 `<新id>` 写进 `localStorage['sap.pet.character']` 就能用，代码一行不用改。

图片规格不用卡死：代码里是 `object-fit: contain`，方图竖图横图都能放，按长边缩放。
建议还是 1:1、440×440 左右。

## 预览

浏览器打开 [Q版看板娘-GIF预览.html](Q版看板娘-GIF预览.html)，
要放在 `web` 目录下跑才能读到 `/pets/`（本地预览：
`Copy-Item docs/Q版看板娘-GIF预览.html web/dist/pets-check.html` 然后访问
`http://127.0.0.1:8787/sap-cloud/pets-check.html`）。

## 怎么重新生成

### 1）出静态立绘（ComfyUI，Z-Image-Turbo）

工作流在 ComfyUI 的 `工作流` 面板里：`Q版鲸鱼娘看板娘-三态生成.json`。
改 `CLIPTextEncode` 里的提示词，换 `KSampler` 的 seed 就是另一个版本。

提示词的组织方式：**一段固定的「角色锁定」+ 一段动作描述**，三张图共用同一段角色锁定，
只换动作。角色锁定写清发色渐变（带品牌色值）、头饰、服装、图案、配色，
这样同一个角色的三张图不会走形。八套提示词在 `docs/Q版看板娘-提示词/` 下。

品牌语言来源（都只取配色与图形母题，角色设定是重写的）：
[Gemini 设计系统](https://github.com/Meliwat/awesome-ios-design-md/blob/5d3aeca239caef3ea4080034eb22ab87cc77fa24/design-md/misc/gemini/DESIGN.md)、
[Kimi 品牌手册](https://www.kimi.com/resources/kimi-brand)、
[Grok logo 设计解析](https://www.designrush.com/best-designs/logo/grok-ai)、
[智谱 AI 标志设计解析](https://www.3wen.com/wenzhang/id/18912.html)、
[OpenAI 设计系统](https://github.com/kwakseongjae/oh-my-design/blob/52afddb3d362b61952abc23fab99b4dff3e7b4b4/web/references/openai/DESIGN.md)。

### 2）白底抠成透明（用 rembg，不要自己写抠图）

```bash
pip install --target pylibs rembg onnxruntime
python docs/Q版看板娘-去背-rembg.py
```

`u2net` + alpha matting（前景阈值 240、背景阈值 10、腐蚀 10）。

> 踩过的坑：自己写「边缘泛洪去白」边缘偏硬、放大有一圈白边；
> 改成「逐像素按距白色远近算 alpha」又会把白色围裙和发箍吃成半透明。
> 结论是别自己抠，直接用 rembg。

另外**缩放一定要走预乘 alpha**（RGB 先乘 alpha 再 resize，缩完再除回来）。
不这么做，透明区域的白色会在缩到 120px 时渗进边缘，形成一圈去不掉的毛边——
这是「放大看有毛边」最常见的真实原因。

### 3）做成 GIF

```bash
python docs/Q版看板娘-做GIF.py 输出.gif --kind sleepy --src 睡.png
python docs/Q版看板娘-做GIF.py 输出.gif --kind busy  --src 抵下巴.png --src 挠头.png
python docs/Q版看板娘-做GIF.py 输出.gif --kind done  --src 拽.png
```

角色**完全按原图不动**，只叠加平滑位移场（呼吸起伏 + 轻微摇摆，双线性重采样），
再合成特效精灵。首尾帧相位相同，循环接缝看不出来。

> 试过用 MiniMax H3 图生视频直接生成动画：模型会把闭眼改成睁眼、姿势也会漂，
> 所以改成「静态立绘 + 本地形变」。参考实现留在 `docs/Q版看板娘-视频生成参考.cjs`。

## 相关文件

| 文件 | 作用 |
|---|---|
| `docs/Q版看板娘-去背-rembg.py` | 白底立绘 → 透明背景（rembg + alpha matting） |
| `docs/Q版看板娘-做GIF.py` | 静态立绘 → 透明循环 GIF（含四种特效、预乘缩放） |
| `docs/Q版看板娘-提示词/` | 八个角色的 24 段提示词 |
| `docs/Q版看板娘-失败态提示词/` | 八个角色的失败态提示词 |
| `docs/Q版看板娘-去白底.py` | 早期泛洪抠图脚本，已被 rembg 取代，留作对照 |
| `docs/Q版看板娘-视频生成参考.cjs` | MiniMax H3 图生视频（已验证不可用，留作参考） |
| `web/public/pets/*.gif` | 32 个成品 GIF |
