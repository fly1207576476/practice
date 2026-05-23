# HDL Simulator for VS Code

一键编译、仿真 SystemVerilog / Verilog 代码，支持 QuestaSim 和 ModelSim。

## 功能

- ▶ **控制台仿真**：编译 + batch 运行，`$display` 输出独立显示
- 📊 **波形仿真**：自动启动仿真器 GUI + 加载波形
- 🔍 **智能顶层检测**：自动识别 testbench 模块
- 🔄 **仿真器切换**：QuestaSim / ModelSim 一键切换

## 使用

1. 打开包含 `.sv` / `.v` 文件的文件夹
2. 点击状态栏的 `$(play) 仿真` 按钮，或按 `Ctrl+Shift+H S`
3. 在输出面板查看结果

## 快捷键

| 快捷键 | 命令 |
|--------|------|
| `Ctrl+Shift+H S` | 控制台仿真 |
| `Ctrl+Shift+H W` | 波形仿真 |
| `Ctrl+Shift+H C` | 仅编译 |

## 配置

在 VS Code 设置中搜索 `hdlSim`：

| 设置 | 默认值 | 说明 |
|------|--------|------|
| `hdlSim.questasim.path` | `F:\QuestaSim\win64` | QuestaSim 安装路径 |
| `hdlSim.modelsim.path` | `E:\modelsim\win64` | ModelSim 安装路径 |
| `hdlSim.simTime` | `1us` | 默认仿真时间 |
| `hdlSim.topModule` | (空) | 手动指定顶层模块（留空自动检测） |
| `hdlSim.waveRadix` | `binary` | 波形默认进制 |
