# HDL Simulator — VS Code 扩展用户手册

一键在 VS Code 中完成 SystemVerilog / Verilog 的编译、仿真和波形查看。基于 QuestaSim。

## 安装

1. 确保已安装 **QuestaSim**（默认路径 `F:\QuestaSim\win64`）
2. 在 VS Code 中，`Ctrl+Shift+X` → `...` → `Install from VSIX...` → 选择 `hdl-sim-1.0.0.vsix`
3. 重新加载 VS Code

## 快速开始

1. `File → Open Folder` 打开包含 `.sv` / `.v` 文件的工程目录
2. 打开任意文件，编辑器右上角出现 5 个图标按钮
3. 点击 ▶ 按钮，一键编译 + 仿真
4. 在底部输出面板查看结果

## 按钮说明

编辑器右上角 5 个按钮（从左到右）：

| 图标 | 功能 | 快捷键 |
|------|------|--------|
| 🔲 | 配置仿真器路径 | — |
| ⌚ | 设置仿真时间 | — |
| 🐛 | 仅编译（不仿真） | `Ctrl+Shift+H C` |
| ▶ | 控制台仿真 | `Ctrl+Shift+H S` |
| 📶 | 波形仿真（启动 QuestaSim GUI） | `Ctrl+Shift+H W` |

右键菜单中也有 ▶ 和 📶 快捷入口。

## 输出面板

- **HDL Simulator**：完整编译日志和仿真过程
- **HDL Simulation Results**：仅显示 `$display` 等用户输出，过滤掉系统信息

## 配置项

`Ctrl+,` 打开设置 → 搜索 `hdlSim`：

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `questasim.path` | `F:\QuestaSim\win64` | QuestaSim bin 目录 |
| `simTime` | `1us` | 默认仿真时间 |
| `workLib` | `practice` | 工作库名称 |
| `topModule` | 空（自动检测） | 手动指定顶层模块名 |
| `includePatterns` | `**/*.sv, **/*.v, ...` | 源文件搜索模式 |
| `waveRadix` | `binary` | 波形显示进制 |

## 顶层模块自动检测

扩展会自动识别 testbench 顶层模块，策略如下：

1. 包含 `` `include `` 的文件 → testbench
2. 包含 `initial` 块的模块 → testbench
3. 实例化了其他模块的模块 → testbench
4. 兜底：第一个 `module` 定义

如果自动检测不正确，可在设置中手动指定 `hdlSim.topModule`。

## 跨电脑移植

1. 复制 `hdl-sim-1.0.0.vsix` 到目标电脑
2. 在 VS Code 扩展面板中通过 `Install from VSIX...` 安装
3. 进设置修改 `hdlSim.questasim.path` 为实际的 QuestaSim 安装路径
