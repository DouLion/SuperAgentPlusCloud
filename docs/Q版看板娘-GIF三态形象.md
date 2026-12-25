# Q 版看板娘 GIF 三态形象（鲸鱼娘 + 小太阳娘）

给 SuperAgentPlusCloud 右下角 AI 助手做的两套 Q 版看板娘，每套三态，全部是**透明背景循环 GIF**。
形象语言参考 dsh-pet 的桌面宠物动画（[youxian-hengga.gif](https://github.com/PC2005-cloud/dsh-pet)），
角色设定为本项目重写，未直接使用他人素材。

## 成品

| 文件 | 状态 | 用在哪 |
|---|---|---|
| `web/public/pets/mascot-idle.gif` | 鲸鱼娘坐着打瞌睡：闭眼低头、双手搭膝，**鼻子下方一个忽大忽小的半透明鼻涕泡**，头顶飘 Zzz | 没事的时候 |
| `web/public/pets/mascot-busy.gif` | 鲸鱼娘站着思考：**「食指抵下巴」和「挠头」两个造型来回切换**，头顶一个上下浮动的问号 | 正在干活 |
| `web/public/pets/mascot-done.gif` | 鲸鱼娘站得拽拽的：**邪魅坏笑、单侧嘴角高扬、半眯眼**，右手比「八」贴下巴、左手叉腰，星星环绕 | 活干完了 |
| `web/public/pets/mascot-claude-idle.gif` | 小太阳娘坐着打瞌睡，同样的鼻涕泡 + Zzz | 没事的时候 |
| `web/public/pets/mascot-claude-busy.gif` | 小太阳娘站着思考，抵下巴 ↔ 挠头切换 + 问号 | 正在干活 |
| `web/public/pets/mascot-claude-done.gif` | 小太阳娘站得拽拽的，坏笑 + 星星环绕 | 活干完了 |

静态版（同一角色、透明 PNG）也留着，GIF 不想要动画时可以直接换：
`mascot-{idle,busy,done}.png`、`mascot-claude-{idle,busy,done}.png`。

规格：440×440、60 帧、10fps、循环 6 秒、透明背景，单文件 1.7–2.1 MB。

## 预览

- 浏览器打开 [Q版看板娘-GIF预览.html](Q版看板娘-GIF预览.html)（要放在 `web` 目录下跑，才能读到 `/pets/`）
- 六套静帧对比：[Q版看板娘-六套预览.png](Q版看板娘-六套预览.png)

## 两套角色的差别

| | 鲸鱼娘（DeepSeek 二创语言） | 小太阳娘（Claude 二创语言） |
|---|---|---|
| 头发 | 深海蓝 → 亮海蓝 → 浅青蓝渐变 | 焦糖棕 → 浅奶茶色 → 暖杏色渐变 |
| 头饰 | 白色层叠蕾丝女仆发箍 + 亮蓝小蝴蝶结 | 奶油色贝雷帽 + 金色星形胸针 |
| 特征 | 鲸鳍状耳朵、厚实鲸尾 | 无兽耳无尾，气质更人类 |
| 服装 | 深蓝 + 白色女仆裙，金色十字星 | 奶油白 + 暖橘背心裙，小太阳与星芒 |
| 配色 | 深海蓝 / 钴蓝 / 浅海蓝 / 白 + 少量金 | 焦糖棕 / 奶油白 / 暖橘 / 浅金 |

两套的动作和特效完全对应，切主题时只换角色、不换状态。

## 效果是怎么做的

GIF 不是视频模型生成的——MiniMax H3 图生视频会把闭眼改成睁眼、姿势也会漂（见
[Q版看板娘-视频生成参考.cjs](Q版看板娘-视频生成参考.cjs)）。现在的做法：

1. **角色完全按原图不动**，只叠加一个平滑位移场（呼吸起伏 + 轻微左右摇摆），
   用 numpy 双线性重采样实现，所以每一帧都是同一个人；
2. **特效是画上去的精灵图**，跟着角色一起动：
   - 打瞌睡：`--kind sleepy`，鼻子下方一个半透明鼻涕泡按 `sin` 脉动（大小 ±35%），
     头顶三个 `Zzz` 依次升起并淡出；
   - 思考：`--kind busy`，传两张立绘（抵下巴 / 挠头），每半个循环换一张，
     头顶一个问号上下浮动，旁边三个小圆点往头顶飘；
   - 完成：`--kind done`，四颗金色星芒绕角色转圈，亮度呼吸式明暗。

首尾帧相位相同，循环接缝看不出来。

## 怎么重新生成

### 1）出静态立绘（ComfyUI，Z-Image-Turbo）

工作流已存进 ComfyUI：`工作流` 面板 → `Q版鲸鱼娘看板娘-三态生成.json`。
改 `CLIPTextEncode` 里的提示词，换 `KSampler` 的 seed 就是另一个版本。
提示词见 [Q版鲸鱼娘看板娘-三态形象.md](Q版鲸鱼娘看板娘-三态形象.md)（鲸鱼娘角色锁定段），
小太阳娘把角色锁定段换成上表格里的特征描述即可。

### 2）白底抠成透明（用 rembg，不要自己写抠图）

```bash
pip install --target pylibs rembg onnxruntime
python docs/Q版看板娘-去背-rembg.py        # 批量处理 output 下的 *_color_*.png
```

用 `u2net` 模型 + alpha matting（前景阈值 240、背景阈值 10、腐蚀 10）。
这是业界标准做法，边缘是真正的软蒙版，不会出现自写泛洪抠图那种毛边。

> 踩过的坑：自己写「边缘泛洪去白」边缘偏硬，放大看有一圈白边；
> 改成「逐像素按距白色远近算 alpha」又会把白色围裙和发箍吃成半透明
> （背景 JPEG 噪点让泛洪填不满，alpha 反算时把背景色除了进去）。
> 结论是别自己抠，直接用 rembg。

另外**缩放一定要走预乘 alpha**：先把 RGB 乘上 alpha 再 resize，
缩放完再除回来。不这么做的话，透明区域的白色会在缩小到 120px 时渗进边缘，
变成一圈看不掉的毛边——这是之前那版在页面上显脏的真正原因。

### 3）做成 GIF

```bash
# 打瞌睡（单张立绘）
python docs/Q版看板娘-做GIF.py 输出.gif --kind sleepy --src 睡.png --frames 60 --size 440
# 思考（两张立绘，自动来回切换）
python docs/Q版看板娘-做GIF.py 输出.gif --kind busy --src 抵下巴.png --src 挠头.png
# 完成
python docs/Q版看板娘-做GIF.py 输出.gif --kind done --src 拽.png
```

## 以后换图怎么换（只动资源，不写代码）

文件名是代码里写死的，**换图必须沿用原名**，否则页面加载不到：

| 状态 | 鲸鱼娘（醒目主题） | 小太阳娘（护眼主题） |
|---|---|---|
| 没事 | `mascot-idle.gif` | `mascot-claude-idle.gif` |
| 干活 | `mascot-busy.gif` | `mascot-claude-busy.gif` |
| 干完 | `mascot-done.gif` | `mascot-claude-done.gif` |

步骤：

1. 把新 GIF 按上面的名字覆盖 `web/public/pets/` 里的同名文件；
2. 打开 `web/src/components/AssistantPetSprite.vue`，把 `ASSET_VERSION` 的数字 +1；
3. `npm --prefix web run build`，让 `web/dist/pets/` 更新。

第 2 步不能省：Center 给静态图发 `Cache-Control: public, max-age=3600`，
不换 URL 的话浏览器会继续用旧图，最长一小时内看不到新图。

图片规格不用卡死：代码里是 `object-fit: contain`，方图、竖图、横图都能放，
只是角色会按长边缩放。建议还是 1:1、440×440 左右，跟现在一致。

## 相关文件

| 文件 | 作用 |
|---|---|
| `docs/Q版看板娘-去背-rembg.py` | 白底立绘 → 透明背景（rembg + alpha matting） |
| `docs/Q版看板娘-做GIF.py` | 静态立绘 → 透明循环 GIF（含三种特效、预乘缩放） |
| `docs/Q版看板娘-去白底.py` | 早期的泛洪抠图脚本，已被 rembg 取代，留作对照 |
| `docs/Q版看板娘-视频生成参考.cjs` | MiniMax H3 图生视频（已验证不可用，留作参考） |
| `docs/Q版鲸鱼娘看板娘-三态形象.md` | 鲸鱼娘提示词与工作流说明 |
| `docs/Q版鲸鱼娘看板娘-工作流.json` | ComfyUI 工作流（可直接拖进界面） |
| `web/public/pets/*.gif` | 六套成品 GIF |
