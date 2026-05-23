import * as vscode from 'vscode';

export function getSimConfig() {
    const cfg = vscode.workspace.getConfiguration('hdlSim');
    return {
        get simTime(): string { return cfg.get<string>('simTime', '1us'); },
        get topModule(): string { return cfg.get<string>('topModule', ''); },
        get workLib(): string { return cfg.get<string>('workLib', 'practice'); },
        get includePatterns(): string[] { return cfg.get<string[]>('includePatterns', ['**/*.sv', '**/*.v', '**/*.svh', '**/*.vh']); },
        get waveRadix(): string { return cfg.get<string>('waveRadix', 'binary'); },
    };
}

export function getSimulatorPath(): { binDir: string; vlib: string; vlog: string; vsim: string } {
    const cfg = vscode.workspace.getConfiguration('hdlSim');
    const base = cfg.get<string>('questasim.path', 'F:\\QuestaSim\\win64');
    const sep = base.includes('\\') ? '\\' : '/';
    return {
        binDir: base,
        vlib: base + sep + 'vlib.exe',
        vlog: base + sep + 'vlog.exe',
        vsim: base + sep + 'vsim.exe',
    };
}

export const SIM_TIME_PRESETS = ['100ns', '200ns', '500ns', '1us', '2us', '5us', '10us', '100us', '1ms', '10ms', '100ms', '1s'];
