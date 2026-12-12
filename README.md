# 空间图鉴 · 3D 户型导览

[下载户型导览.html](./户型导览.html) 后，用支持 WebGL 2 的浏览器打开。单文件离线使用，无需安装 Blender 或 Node.js。

![空间图鉴，原户型客厅与互动平面图](./previews/catalog-modern.jpg)

## 选户型，换风格

左上角切换户型，顶部选择 **样板间、法式、意式、轻奢**。三套设计共用原墙体和门窗，分别在 Blender 制作家具、柜体和灯具。浅木自然与深色胡桃沿用样板间家具，仅更改饰面。

| 户型 | 布局 | 依据 |
| --- | --- | --- |
| 中海云颂玖章 · 2 栋 03 | 3 房 2 厅 2 卫 · 11 个空间 | 建筑面积约 107 m²，按户型图与样板间实拍还原 |
| 两居概念户型 | 2 房 2 厅 1 卫 · 9 个空间 | 由三房模型改编，外轮廓面积约 81 m²，无独立实拍 |

| 法式 | 意式 | 轻奢 |
| --- | --- | --- |
| [![壁炉与软包沙发](./previews/interior-french.jpg)](./previews/interior-french.jpg) | [![胡桃木与皮沙发](./previews/interior-italian.jpg)](./previews/interior-italian.jpg) | [![铜饰与绒面沙发](./previews/interior-luxe.jpg)](./previews/interior-luxe.jpg) |

## 餐厅怎么摆

在三套新设计中选择 **餐厅**，切换 **内嵌原位、外移 12 cm、纵向餐桌**。前两种位置各有两把椅子，长边两侧面对面。两种餐边柜台面都深 45 cm。

![餐厅两人对坐，三种风格同机位截图](./previews/dining-pulled.jpg)

| 位置 | 桌面嵌入 | 桌边距半岛 | 收椅后椅背距半岛 | 拉椅 30 cm 后余量 |
| --- | --- | --- | --- | --- |
| 内嵌原位 | 28.5 cm | 61 cm | 约 32–34 cm | 约 2–4 cm |
| 外移 12 cm，向客厅移 8 cm | 16.5 cm | 69 cm | 约 40–42 cm | 约 10–12 cm |

[同机位与俯视对照](./previews/dining-footprint.jpg) · [纵向餐桌与西侧柜](./previews/dining-long.jpg) · [设计草图与取舍](./docs/design/interiors/prompts.md)

按模型估算，拉椅后厨房侧不宜留作通道。法式西侧柜的球形拉手另凸出约 3 cm。现场需复核入座、开门和柜内支撑空间。

## 浏览与测量

- **看房**　点平面图或房间名，再选机位。全屋支持轴测和俯视。
- **移动**　拖动环视，滚轮缩放，按 `WASD` 行走。
- **核对**　原户型可并排对照原片。底栏可切换图层、测量水平距离，装修下单前请现场复尺。

[新增户型与风格](./docs/catalog.md) · [构建与建模](./docs/development.md) · [性能记录](./docs/viewer-performance.md) · [原始资料](./references/) · [更多截图](./previews/) · [界面设计稿](./docs/design/catalog-concept.png)
