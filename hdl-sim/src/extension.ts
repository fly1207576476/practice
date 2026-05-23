import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { getSimConfig, SIM_TIME_PRESETS } from './config';
import { initOutput, disposeOutput, logLine, showLog, showResult, clearLog, clearResult, beginCapture, endCapture } from './output';
import { detectTopModule } from './topDetector';
import { rebuildLib, compileFiles, runConsoleSim, launchWaveform, checkSimulator } from './simulator';
import { generateWaveDo, getWaveDoPath } from './waveDoGenerator';

export function activate(context: vscode.ExtensionContext) {
    initOutput();
    logLine('HDL Simulator extension activated');
    logLine('');

    // ---- Register Commands ----

    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.simulate', () => runSimulation('console'))
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.waveform', () => runSimulation('wave'))
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.compile', () => runSimulation('compile'))
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.switchSimulator', switchSimulator)
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.setSimTime', setSimTime)
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.detectTop', detectAndShowTop)
    );
    context.subscriptions.push(
        vscode.commands.registerCommand('hdl-sim.openWaveConfig', openWaveConfig)
    );

    showLog();
}

// ---- Main simulation flow ----

async function runSimulation(mode: 'console' | 'wave' | 'compile') {
    if (!checkSimulator()) {
        vscode.window.showErrorMessage('Simulator not found. Please check hdlSim settings.');
        return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
    }

    clearLog();
    clearResult();

    const startTime = Date.now();

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: mode === 'compile' ? 'Compiling...' : 'Simulating...',
        cancellable: false,
    }, async (progress) => {
        try {
            // Step 1: Get source files
            const cfg = getSimConfig();
            const svUris = await vscode.workspace.findFiles(
                `{${cfg.includePatterns.join(',')}}`,
                '**/node_modules/**',
                500
            );
            const svFiles = svUris.map(u => path.relative(workspaceRoot, u.fsPath));

            if (svFiles.length === 0) {
                vscode.window.showWarningMessage('No HDL source files found in workspace.');
                return;
            }

            // Step 2: Detect top module
            progress.report({ message: 'Detecting top module...' });
            const topModule = await detectTopModule();
            if (!topModule) {
                vscode.window.showErrorMessage('Could not detect top module. Please set hdlSim.topModule manually.');
                return;
            }
            logLine(`Detected top module: ${topModule}`);
            logLine('');

            // Step 3: Rebuild library
            progress.report({ message: 'Rebuilding library...' });
            const rebuildOk = await rebuildLib(workspaceRoot);
            if (!rebuildOk) {
                logLine('[FAILED] Library rebuild failed.');
                showLog();
                vscode.window.showErrorMessage('Library rebuild failed.');
                return;
            }

            // Step 4: Compile
            progress.report({ message: 'Compiling...' });
            const compileOk = await compileFiles(workspaceRoot, svFiles);
            if (!compileOk) {
                logLine('[FAILED] Compilation failed.');
                showLog();
                vscode.window.showErrorMessage('Compilation failed.');
                return;
            }

            if (mode === 'compile') {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                logLine(`[OK] Compilation successful (${elapsed}s)`);
                showLog();
                vscode.window.showInformationMessage(`Compilation successful (${elapsed}s)`);
                return;
            }

            const simTime = cfg.simTime;

            if (mode === 'console') {
                progress.report({ message: `Running simulation (${simTime})...` });
                beginCapture();
                const simRet = await runConsoleSim(workspaceRoot, topModule, simTime);
                endCapture();

                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                if (simRet === 0) {
                    logLine(`[OK] Simulation completed (${elapsed}s)`);
                    showResult();
                    vscode.window.showInformationMessage(`Simulation completed (${elapsed}s)`);
                } else {
                    logLine(`[DONE] Simulation ended with code ${simRet} (${elapsed}s)`);
                    showResult();
                    vscode.window.showWarningMessage(`Simulation ended with code ${simRet}`);
                }
            } else if (mode === 'wave') {
                progress.report({ message: 'Launching waveform...' });
                const waveContent = generateWaveDo(workspaceRoot, topModule, simTime, cfg.waveRadix);
                const wavePath = getWaveDoPath(workspaceRoot);
                fs.writeFileSync(wavePath, waveContent, 'utf-8');
                logLine(`Generated wave.do at: ${wavePath}`);

                launchWaveform(workspaceRoot, topModule);

                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                logLine(`[OK] Waveform simulation launched (${elapsed}s)`);
                showLog();
                vscode.window.showInformationMessage(
                    `Waveform simulation launched for "${topModule}"`
                );
            }
        } catch (err: any) {
            logLine(`[ERROR] ${err.message || err}`);
            showLog();
            vscode.window.showErrorMessage(`Simulation error: ${err.message || err}`);
        }
    });
}

// ---- Command handlers ----

async function switchSimulator() {
    vscode.commands.executeCommand('workbench.action.openSettings', 'hdlSim.questasim');
}

async function setSimTime() {
    const current = getSimConfig().simTime;
    const items = SIM_TIME_PRESETS.map(t => ({
        label: t,
        description: t === current ? '(current)' : '',
    }));
    items.push({ label: 'Custom...', description: '' });

    const pick = await vscode.window.showQuickPick(items, {
        placeHolder: `Simulation time (current: ${current})`,
    });

    if (!pick) { return; }

    let newTime: string | undefined;
    if (pick.label === 'Custom...') {
        newTime = await vscode.window.showInputBox({
            prompt: 'Enter simulation time (e.g. 100ns, 1us, 10ms)',
            value: current,
            validateInput: (v) => /^\d+(\.\d+)?\s*(fs|ps|ns|us|ms|s)$/i.test(v) ? null : 'Invalid format. Use: 100ns, 1us, 10ms, etc.',
        });
    } else {
        newTime = pick.label;
    }

    if (newTime) {
        await vscode.workspace.getConfiguration('hdlSim').update(
            'simTime', newTime, vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(`Simulation time set to ${newTime}`);
    }
}

async function detectAndShowTop() {
    const top = await detectTopModule();
    if (top) {
        vscode.window.showInformationMessage(`Top module detected: ${top}`);
    } else {
        vscode.window.showWarningMessage('No top module detected. Set hdlSim.topModule manually in settings.');
    }
}

async function openWaveConfig() {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
    }
    const wavePath = getWaveDoPath(workspaceRoot);
    if (fs.existsSync(wavePath)) {
        const doc = await vscode.workspace.openTextDocument(wavePath);
        await vscode.window.showTextDocument(doc);
    } else {
        vscode.window.showWarningMessage('wave.do not found. Run a waveform simulation first to generate it.');
    }
}

export function deactivate() {
    disposeOutput();
}
