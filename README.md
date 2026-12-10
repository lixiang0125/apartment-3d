# 4 栋 03 户型 · 3D 样板间

根据户型图、两段样板间视频和实拍照片制作的交互式 3D 户型导览。建筑面积约 107 m²，3 房 2 厅 2 卫。

## 快速使用

下载并用支持 WebGL 2 的浏览器打开 [户型导览.html](户型导览.html)，即可离线浏览。HTML 已包含 Three.js、模型、材质、户型图节选和原片参考画面。完整视频和照片位于 [references/](references/)。

浏览页面无需安装 Blender。编辑 Blender 模型并重新导出时需要 Blender，重新打包 HTML 时需要 Node.js。

## 操作方式

| 操作 | 使用方法 |
| --- | --- |
| 切换空间和机位 | 在右侧「空间导览」选择房间，再选择室内机位 |
| 切换视角 | 选择「室内」「轴测」或「俯视」 |
| 环视与移动 | 拖动环视，室内使用 WASD 移动，滚轮或双指缩放 |
| 原片对照 | 点击「镜头对照」，并排查看模型和对应照片或视频画面 |
| 显示与测量 | 按需显隐活动家具、固定柜体和承重结构，或使用「两点测距」 |

## 页面截图

全屋俯视与客厅实拍对照

![全屋俯视页面](previews/screenshot-plan.png)

![客厅与实拍对照页面](previews/screenshot-living.png)

多功能房与主卧的视频机位对照

![多功能房与视频对照页面](previews/screenshot-study.png)

![主卧与视频对照页面](previews/screenshot-primary.png)

更多模型与原片对照见 [previews/](previews/)。

## 户型与还原依据

- 以 [户型图、视频和实拍照片](references/) 为依据。户型图的总体轴线约为 11.60 m × 10.60 m。
- 样板间家具以视频及用户补充为准。多功能房使用北侧飘窗榻榻米，床头靠南墙，床尾朝窗。客厅电视背景墙以 `IMG_7195.JPG` 为依据。
- 模型净高采用 2.75 m。门窗、家具和柜体的尺寸、石材拼缝及遮挡处细节按影像估算，测距结果反映模型尺度，装修下单前需现场复尺。

## 开发与导出

| 文件 | 用途 |
| --- | --- |
| [blender/整屋样板间.blend](blender/整屋样板间.blend) | 可编辑的整屋模型、家具、灯具和相机 |
| [blender/样板间软装.blend](blender/样板间软装.blend) | 可编辑家具库 |
| [blender/room-fittings.json](blender/room-fittings.json) | 分房间的柜体、家电和陈设参数 |
| [src/plan.js](src/plan.js) | 户型边线、房间和机位 |
| [src/media/apartment-fittings.glb](src/media/apartment-fittings.glb) | 网页加载的 Blender 导出场景 |

两份 Blender 工程已打包纹理。运行以下命令从整屋工程导出模型并重新生成 HTML。

```sh
npm ci
blender -b blender/整屋样板间.blend --python-exit-code 1 --python blender/export-apartment.py
npm run build
```

仅修改网页代码时，运行 `npm ci` 和 `npm run build`。从脚本完整重建时，先运行 `blender/grade-reference-textures.py`，再运行 `blender/build-furnishings.py` 和 `blender/build-apartment.py`。重建家具库需要提供外部盆栽和茶具素材目录。

## 素材

石材、布料、盆栽和茶具的辅助素材来自 Poly Haven CC0。素材包括[石材](https://polyhaven.com/a/marble_01)、[布料](https://polyhaven.com/a/fabric_pattern_07)、[盆栽](https://polyhaven.com/a/potted_plant_01)、[小盆栽](https://polyhaven.com/a/potted_plant_04)和[茶具](https://polyhaven.com/a/tea_set_01)。
