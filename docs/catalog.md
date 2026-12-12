# 扩展户型与装修风格

离线链接示例为 `户型导览.html?layout=compact#style=oak`。切换户型会重新载入页面，切换风格会保留当前相机。目标户型支持当前风格时沿用，否则使用其 `styles` 首项。

| 内置户型 | 来源 | 参考资料 |
| --- | --- | --- |
| [original](../src/plans/original.js) | 2 栋 03，建筑面积约 107 m²，三房两厅两卫 | 户型图、视频帧和照片 |
| [compact](../src/plans/compact.js) | 从原户型移除东侧主卧和主卫，封闭过道尽端的两居概念方案。约 81 m² 按模型外轮廓估算 | 无独立实拍，关闭原片对照 |

## 注册户型

在 `src/plans/` 新增模块。下面的 `studio.js` 复用两居模型和布局，默认从餐厅看深色胡桃方案。

```js
import compact from './compact.js';

export default {
  ...compact,
  id:'studio', title:'两居 · 餐厅视角',
  defaultRoom:'dining', styles:['walnut','modern'],
};
```

在 [src/plan.js](../src/plan.js) 添加 `import studio from './plans/studio.js'`，将注册数组改为 `[original, compact, studio]`。保留 `original` 在首位，Blender 构建脚本和无效链接都使用首项。户型 ID 以小写英文字母开头，后续可用小写字母、数字和连字符，不能重复。

真正调整布局时，参照 `original.js` 设置以下字段。平面坐标 `[x,z]` 以米为单位，向右、向下为正，竖直方向为 Y。

| 数据 | 一起核对 |
| --- | --- |
| `width/depth/height/center/outline`、`walls`、`structuralBays` | 外轮廓、墙和门窗、飘窗、测距边界。大户型可用大于 1 的 `overviewScale` 扩大全屋取景范围。固定障碍 `obstacles` 每项为 `[x,z,朝向弧度,长度,进深]` |
| `rooms`、`viewpoints`、`defaultRoom` | 每个房间提供唯一 ID、名称、图标、地面类型、可行走的 `shape`、内部标注点 `label` 和 `eye/look`。机位按房间 ID 分组。省略 `uploadOrder` 会按房间顺序预热 |
| `balconySun/livingWindowSun`、`planSymbols` | 按窗位校准日光。小地图默认画墙和房间，各房间的家具符号可选。需要时设置 `planSymbols:'studio'`，在 [mini-plan.js](../src/mini-plan.js) 的 `symbols.studio.paths` 中按房间 ID 填写 SVG 路径，单位为厘米 |

**共用模型**时保持原坐标系。参照 `compact.js` 的 `includeFitting(node,parent)` 排除不适用的节点。返回 `false` 会移除整个子树。同步检查地面、门、灯光和跨房间饰面，避免删房后留下悬空物件。

## 接入独立 Blender 模型

1. 以 [export-apartment.py](../blender/export-apartment.py) 为导出参考。该脚本固定写入原模型，给新工程单独指定输出路径，例如 `src/media/studio.glb`。导出自包含的 GLB 2.0，启用 Y 向上、自定义属性和灯光，使用单个二进制缓冲区并内嵌贴图。
2. 给五个根对象分别写入自定义属性 `layer`。必需值为 `moveable`（活动家具）、`fixed`（固定柜体）、`interior`（室内饰面）、`interior-fixed`（仅室内可见的固定柜体）和 `floor`（地面）。属性需进入 glTF 的 `extras`。
3. 在层下按房间分组，直接子组设置 `room`。在 `floor` 下每个房间的地面网格设置 `roomSurface`，例如 `floor["roomSurface"] = "living"`。这些值与户型房间 ID 对齐。相关门、灯光、镜面分别核对 `doorId`、`lightingRoom`、`mirrorRoom`。
4. 在户型中设置 `model:'studio.glb'`。独立模型通常无需 `includeFitting`，从两居示例派生时要移除继承的过滤器和不适用的 `planSymbols`。[打包程序](../scripts/layout-assets.mjs) 按文件名去重。离线页包含全部模型，只解码选中户型的模型。

普通灯光无需填写 `lightingRoom`。使用项目的矩形面光源时，在挂点上同时提供 `lightingRoom`、`areaColor`、`areaIntensity` 和以米为单位的 `areaSize:[宽,高]`。分房间控制的聚光灯需导出为 glTF 聚光灯，并提供 `lightingRoom`、`spotPower`、`spotRange`。构建时会检查灯光标记是否匹配。

## 更换家具与布局

原户型和两居概念户型共用 `designCollection:'yunSong'`。在 [interiors.js](../src/interiors.js) 登记风格、机位以及需要让位的样板间构件，在对应户型的 `styles` 中启用。异形新户型应单独适配坐标和构件清单。

| 文件 | 作用 |
| --- | --- |
| [Blender 构建脚本](../blender/interiors/build.py) | 按房间、图层、餐厅方案和材质合并几何。保留法线和米制 UV |
| [一体柜](../blender/interiors/hutch.py) 与 [嵌入餐桌](../blender/interiors/integrated.py) | 东侧柜深 450 mm，桌椅使用同一个柜口基准。两把椅子分置长边两侧 |
| [西侧柜](../blender/interiors/sideboard.py) 与 [纵向配置](../blender/interiors/dining.py) | 450 mm 深的台面与靠墙卡座相对，另设两把独立餐椅 |
| [设计加载器](../src/design-model.js) | 按需解压 GLB，复用纹理，按当前户型过滤房间并挂载图层 |
| [平面索引](../src/mini-plan.js) | 按原位、外移和纵向三种摆法更新餐桌与座椅符号 |

`designRoom` 和 `designLayer` 对应户型房间及原有图层。餐厅组件追加 `diningVariant`，区分 `nested` 与 `long`。外移位置 `pulled` 复用 `nested` 网格，按 Blender 导出的 `pullOffset` 绝对定位。桌面和北椅向西 120 mm、向南 80 mm，南椅只向西 120 mm。切换是方案预览，未设计五金滑轨或承重结构。

碰撞检查会在每种风格的外移路径上采样 81 个位置，再分别在原位和外移位置将两椅向外拉 300 mm，按 10 mm 步长检查网格。北椅以半岛外缘为界，测量最后剩余的净距。测试未模拟人体或柜门开启。

在仓库根目录使用已安装的 Blender 运行以下命令。查看离线页面无需执行。

```sh
blender -b --factory-startup --python-exit-code 1 --python blender/interiors/check-dining.py
blender -b --factory-startup --python-exit-code 1 --python blender/interiors/build.py
npm run build
node --test
node scripts/check-interiors.mjs 户型导览.html /tmp/interior-views
node scripts/dining-previews.mjs /tmp/interior-views
```

## 添加材质方案

`modern` 保留 Blender 原貌。`oak` 和 `walnut` 使用已有实拍木纹，调整柜体、地面、石材、织物等材质的颜色与粗糙度。家具造型、布局和灯光保持不变。更换家具模型时另导出 GLB。

在 [finishes.js](../src/finishes.js) 的 `schemes` 中加入一项，并将其 ID 添加到目标户型的 `styles`。可在 [catalog-ui.js](../src/catalog-ui.js) 的 `samples` 中登记样片。

```js
moss:{
  name:'苔绿亚麻', description:'浅木柜体 · 苔绿织物',
  veneer:{grain:'studyJoinery',color:0xfff6de,gain:1.2,roughness:.6},
  upholstery:{color:0x87ab90},
},
```

新模型的材质名在 `surfaces` 中按用途登记，去掉 `材质 · ` 或 `MAT_` 前缀。有贴图时 `color` 用于着色，`gain` 调节线性亮度。纯色材质直接使用 `color`。木纹来源与目标需有贴图且 UV 通道一致。未指定的类别保留原貌。

## 绑定参考图

无对应实拍时用 `referenceSet:null`。有资料时将 JPG 放入 `src/media/`，文件名用英文字母、数字、下划线和连字符。在 [reference-sets.js](../src/reference-sets.js) 的 `referenceSets` 中登记，户型填写 `referenceSet:'studio'`。

```js
studio:{
  plan:'studio-plan.jpg',
  photos:{table:['studio-table.jpg','餐厅实拍','餐桌正面']},
  video:{12:'studio-12.jpg'}, videoLabels:{12:'餐厅'},
  extra:{}, extraLabels:{}, defaultAlt:{},
},
```

机位用 `photo:'table'` 指向照片，`video:12` 指向原视频第 12 秒的帧，`alt` 指向补充视频帧。无对应画面的机位设置 `reference:false`。沿用概念户型的机位时需移除该标记才能显示参考图。

## 验证

改动前保存已验证版本的离线页为 `基线.html`。更新 [测试](../test/) 中相关户型、模型与风格清单的断言，在仓库根目录执行以下命令。

```sh
npm ci
npm run build
node --test
node scripts/check-catalog.mjs 户型导览.html
node scripts/check-viewer.mjs 基线.html 户型导览.html
```

浏览器脚本使用本机 Chrome，可用 `CHROME_BIN` 指定可执行文件。功能脚本按注册表逐户型测试，性能脚本覆盖默认户型。新户型另测直达链接、逐房切换、跨门移动、测距和原片归属。固定机位切换所有风格再还原，核对材质、镜面与相机。按 [项目规范](../AGENTS.md) 记录各场景的画质及性能回归。
