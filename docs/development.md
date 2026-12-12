# 工程与构建指南

Blender 负责场景、家具、家电和材质制作；Three.js 负责网页渲染、空间导览和测距。已打包的离线 HTML 不依赖 Blender 或 Node.js。

多套户型、独立 GLB、材质方案和参考资料的注册方法见 [扩展指南](catalog.md)。下文的 Blender 工程与完整重建脚本对应 2 栋 03 原户型。

## 工程文件

| 文件 | 用途 |
| --- | --- |
| [整屋样板间.blend](../blender/整屋样板间.blend) | 可编辑的整屋场景，包含家具、灯具和相机 |
| [样板间软装.blend](../blender/样板间软装.blend) | 可独立编辑的家具库 |
| [room-fittings.json](../blender/room-fittings.json) | 各房间的柜体、家电和陈设参数 |
| [plan.js](../src/plan.js) | 户型注册入口，默认数据见 [original.js](../src/plans/original.js) |
| [apartment-fittings.glb](../src/media/apartment-fittings.glb) | 网页使用的 Blender 场景导出文件 |

两份 Blender 工程均已打包纹理。

窗光使用 [冷白光方案](../src/light-palette.json)。依据实拍分别校准餐厅吊灯、客餐厅贯通灯槽及客厅壁灯、矮柜灯带和落地灯。灯槽的色调过渡烘焙在 Blender 贴图中，不增加网页光源或阴影计算。修改后重新导出整屋模型和构建离线页；家具固有色和原片保持不变。

## 构建方式

在仓库根目录运行命令。

### 仅修改网页

需要 Node.js，不需要 Blender。

```sh
npm ci
npm run build
```

### 编辑整屋模型后更新网页

需要 Blender 和 Node.js。保存整屋工程后，先导出模型，再生成 `户型导览.html`。

```sh
npm ci
blender -b blender/整屋样板间.blend --python-exit-code 1 --python blender/export-apartment.py
npm run build
```

### 从脚本完整重建

先准备 [小盆栽](https://polyhaven.com/a/potted_plant_04)和[茶具](https://polyhaven.com/a/tea_set_01)的 glTF 及其附带文件。素材根目录内需有 `potted_plant_04/potted_plant_04.gltf` 和 `tea_set_01/tea_set_01.gltf`。仅修改整屋摆放参数时，可复用仓库现有的家具库，不必重建家具。

```sh
npm ci
blender -b --python-exit-code 1 --python blender/grade-reference-textures.py
blender -b --python-exit-code 1 --python blender/build-furnishings.py -- /path/to/assets
blender -b --python-exit-code 1 --python blender/build-apartment.py
npm run build
```

## 还原说明

- [原始资料](../references/)包含户型图、两段样板间视频和实拍照片；[对照图](../previews/)保留各空间的核对结果。
- 户型图总体轴线为 11.60 m × 10.60 m，模型净高采用 2.75 m。门窗、家具、柜体、石材拼缝与遮挡处按可见信息估算；两点测距反映模型尺度。
- 样板间摆放以实拍和用户补充为准。多功能房利用北侧飘窗做榻榻米，床头靠南墙、床尾朝窗；客厅电视背景墙以 [IMG_7195.JPG](../references/IMG_7195.JPG) 为准。

辅助素材来自 Poly Haven（CC0）：[石材](https://polyhaven.com/a/marble_01)、[布料](https://polyhaven.com/a/fabric_pattern_07)、[盆栽](https://polyhaven.com/a/potted_plant_01)、[小盆栽](https://polyhaven.com/a/potted_plant_04)、[茶具](https://polyhaven.com/a/tea_set_01)。
