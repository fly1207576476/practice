"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const config_1 = require("./config");
const output_1 = require("./output");
const topDetector_1 = require("./topDetector");
const simulator_1 = require("./simulator");
const waveDoGenerator_1 = require("./waveDoGenerator");
function activate(context) {
    (0, output_1.initOutput)();
    (0, output_1.logLine)('HDL Simulator extension activated');
    (0, output_1.logLine)('');
    // ---- Register Commands ----
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.simulate', () => runSimulation('console')));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.waveform', () => runSimulation('wave')));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.compile', () => runSimulation('compile')));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.switchSimulator', switchSimulator));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.setSimTime', setSimTime));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.detectTop', detectAndShowTop));
    context.subscriptions.push(vscode.commands.registerCommand('hdl-sim.openWaveConfig', openWaveConfig));
    (0, output_1.showLog)();
}
// ---- Main simulation flow ----
async function runSimulation(mode) {
    if (!(0, simulator_1.checkSimulator)()) {
        vscode.window.showErrorMessage('Simulator not found. Please check hdlSim settings.');
        return;
    }
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
    }
    (0, output_1.clearLog)();
    (0, output_1.clearResult)();
    const startTime = Date.now();
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: mode === 'compile' ? 'Compiling...' : 'Simulating...',
        cancellable: false,
    }, async (progress) => {
        try {
            // Step 1: Get source files
            const cfg = (0, config_1.getSimConfig)();
            const svUris = await vscode.workspace.findFiles(`{${cfg.includePatterns.join(',')}}`, '**/node_modules/**', 500);
            const svFiles = svUris.map(u => path.relative(workspaceRoot, u.fsPath));
            if (svFiles.length === 0) {
                vscode.window.showWarningMessage('No HDL source files found in workspace.');
                return;
            }
            // Step 2: Detect top module
            progress.report({ message: 'Detecting top module...' });
            const topModule = await (0, topDetector_1.detectTopModule)();
            if (!topModule) {
                vscode.window.showErrorMessage('Could not detect top module. Please set hdlSim.topModule manually.');
                return;
            }
            (0, output_1.logLine)(`Detected top module: ${topModule}`);
            (0, output_1.logLine)('');
            // Step 3: Rebuild library
            progress.report({ message: 'Rebuilding library...' });
            const rebuildOk = await (0, simulator_1.rebuildLib)(workspaceRoot);
            if (!rebuildOk) {
                (0, output_1.logLine)('[FAILED] Library rebuild failed.');
                (0, output_1.showLog)();
                vscode.window.showErrorMessage('Library rebuild failed.');
                return;
            }
            // Step 4: Compile
            progress.report({ message: 'Compiling...' });
            const compileOk = await (0, simulator_1.compileFiles)(workspaceRoot, svFiles);
            if (!compileOk) {
                (0, output_1.logLine)('[FAILED] Compilation failed.');
                (0, output_1.showLog)();
                vscode.window.showErrorMessage('Compilation failed.');
                return;
            }
            if (mode === 'compile') {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                (0, output_1.logLine)(`[OK] Compilation successful (${elapsed}s)`);
                (0, output_1.showLog)();
                vscode.window.showInformationMessage(`Compilation successful (${elapsed}s)`);
                return;
            }
            const simTime = cfg.simTime;
            if (mode === 'console') {
                progress.report({ message: `Running simulation (${simTime})...` });
                (0, output_1.beginCapture)();
                const simRet = await (0, simulator_1.runConsoleSim)(workspaceRoot, topModule, simTime);
                (0, output_1.endCapture)();
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                if (simRet === 0) {
                    (0, output_1.logLine)(`[OK] Simulation completed (${elapsed}s)`);
                    (0, output_1.showResult)();
                    vscode.window.showInformationMessage(`Simulation completed (${elapsed}s)`);
                }
                else {
                    (0, output_1.logLine)(`[DONE] Simulation ended with code ${simRet} (${elapsed}s)`);
                    (0, output_1.showResult)();
                    vscode.window.showWarningMessage(`Simulation ended with code ${simRet}`);
                }
            }
            else if (mode === 'wave') {
                progress.report({ message: 'Launching waveform...' });
                const waveContent = (0, waveDoGenerator_1.generateWaveDo)(workspaceRoot, topModule, simTime, cfg.waveRadix);
                const wavePath = (0, waveDoGenerator_1.getWaveDoPath)(workspaceRoot);
                fs.writeFileSync(wavePath, waveContent, 'utf-8');
                (0, output_1.logLine)(`Generated wave.do at: ${wavePath}`);
                (0, simulator_1.launchWaveform)(workspaceRoot, topModule);
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                (0, output_1.logLine)(`[OK] Waveform simulation launched (${elapsed}s)`);
                (0, output_1.showLog)();
                vscode.window.showInformationMessage(`Waveform simulation launched for "${topModule}"`);
            }
        }
        catch (err) {
            (0, output_1.logLine)(`[ERROR] ${err.message || err}`);
            (0, output_1.showLog)();
            vscode.window.showErrorMessage(`Simulation error: ${err.message || err}`);
        }
    });
}
// ---- Command handlers ----
async function switchSimulator() {
    vscode.commands.executeCommand('workbench.action.openSettings', 'hdlSim.questasim');
}
async function setSimTime() {
    const current = (0, config_1.getSimConfig)().simTime;
    const items = config_1.SIM_TIME_PRESETS.map(t => ({
        label: t,
        description: t === current ? '(current)' : '',
    }));
    items.push({ label: 'Custom...', description: '' });
    const pick = await vscode.window.showQuickPick(items, {
        placeHolder: `Simulation time (current: ${current})`,
    });
    if (!pick) {
        return;
    }
    let newTime;
    if (pick.label === 'Custom...') {
        newTime = await vscode.window.showInputBox({
            prompt: 'Enter simulation time (e.g. 100ns, 1us, 10ms)',
            value: current,
            validateInput: (v) => /^\d+(\.\d+)?\s*(fs|ps|ns|us|ms|s)$/i.test(v) ? null : 'Invalid format. Use: 100ns, 1us, 10ms, etc.',
        });
    }
    else {
        newTime = pick.label;
    }
    if (newTime) {
        await vscode.workspace.getConfiguration('hdlSim').update('simTime', newTime, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`Simulation time set to ${newTime}`);
    }
}
async function detectAndShowTop() {
    const top = await (0, topDetector_1.detectTopModule)();
    if (top) {
        vscode.window.showInformationMessage(`Top module detected: ${top}`);
    }
    else {
        vscode.window.showWarningMessage('No top module detected. Set hdlSim.topModule manually in settings.');
    }
}
async function openWaveConfig() {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
    }
    const wavePath = (0, waveDoGenerator_1.getWaveDoPath)(workspaceRoot);
    if (fs.existsSync(wavePath)) {
        const doc = await vscode.workspace.openTextDocument(wavePath);
        await vscode.window.showTextDocument(doc);
    }
    else {
        vscode.window.showWarningMessage('wave.do not found. Run a waveform simulation first to generate it.');
    }
}
function deactivate() {
    (0, output_1.disposeOutput)();
}
//# sourceMappingURL=extension.js.map