import * as path from 'path';
import * as fs from 'fs';
import { spawn, SpawnOptions } from 'child_process';
import { getSimConfig, getSimulatorPath } from './config';
import { log, logLine, showLog, clearLog } from './output';

function getEnv(): NodeJS.ProcessEnv {
    const env = { ...process.env };
    const simPath = getSimulatorPath();
    env.PATH = simPath.binDir + ';' + (env.PATH || '');

    // Fix license: VS Code may inherit wrong license env var paths
    // Try common locations and set both MGLS_LICENSE_FILE and LM_LICENSE_FILE
    const candidatePaths = [
        env.MGLS_LICENSE_FILE || '',
        env.LM_LICENSE_FILE || '',
        'C:\\MentorGraphics\\License\\license.dat',
        'C:\\ProgramData\\MentorGraphics\\License\\license.dat',
    ];
    for (const p of candidatePaths) {
        if (p && fs.existsSync(p)) {
            env.MGLS_LICENSE_FILE = p;
            env.LM_LICENSE_FILE = p;
            break;
        }
    }

    return env;
}

function decodeOutput(data: Buffer): string {
    // Try UTF-8 first, fall back to GBK (common on Chinese Windows)
    const utf8 = data.toString('utf8');
    if (utf8.indexOf('�') === -1) { return utf8; }
    try {
        const iconv = require('iconv-lite');
        return iconv.decode(data, 'gbk');
    } catch {
        return data.toString('utf8');
    }
}

function runCmd(cmd: string, args: string[], cwd: string): Promise<number> {
    return new Promise((resolve) => {
        logLine('');
        logLine(`[CMD] ${cmd} ${args.join(' ')}`);
        logLine('');

        const proc = spawn(cmd, args, {
            cwd,
            env: getEnv(),
            shell: false,
            windowsHide: true,
        } as SpawnOptions);

        proc.stdout?.on('data', (data: Buffer) => {
            const text = decodeOutput(data);
            log(text);
        });

        proc.stderr?.on('data', (data: Buffer) => {
            const text = decodeOutput(data);
            log(text);
        });

        proc.on('close', (code) => {
            resolve(code || 0);
        });

        proc.on('error', (err) => {
            logLine(`[ERROR] Failed to start ${cmd}: ${err.message}`);
            resolve(-1);
        });
    });
}

/** Rebuild the work library. Returns true on success. */
export async function rebuildLib(workDir: string): Promise<boolean> {
    const simPath = getSimulatorPath();
    const cfg = getSimConfig();
    const libPath = path.join(workDir, cfg.workLib);

    logLine('='.repeat(50));
    logLine('  Step 1/3  Rebuilding work library');
    logLine('='.repeat(50));

    // Remove existing library
    if (fs.existsSync(libPath)) {
        try {
            fs.rmSync(libPath, { recursive: true, force: true });
        } catch { /* ignore */ }
    }

    const ret = await runCmd(simPath.vlib, [cfg.workLib], workDir);
    return ret === 0;
}

/** Compile all source files. Returns true on success. */
export async function compileFiles(workDir: string, svFiles: string[]): Promise<boolean> {
    const simPath = getSimulatorPath();
    const cfg = getSimConfig();

    logLine('');
    logLine('='.repeat(50));
    logLine('  Step 2/3  Compiling source files');
    logLine('='.repeat(50));

    if (svFiles.length === 0) {
        logLine('[ERROR] No HDL source files (.v / .sv) found');
        return false;
    }

    logLine(`Files: ${svFiles.join(', ')}`);
    logLine('');

    const args = ['-work', cfg.workLib, '-vopt', '-stats=none', ...svFiles];
    const ret = await runCmd(simPath.vlog, args, workDir);
    return ret === 0;
}

/** Run console (batch) simulation. Returns the exit code. */
export async function runConsoleSim(workDir: string, topModule: string, simTime: string): Promise<number> {
    const simPath = getSimulatorPath();
    const cfg = getSimConfig();

    logLine('');
    logLine('='.repeat(50));
    logLine(`  Step 3/3  Console simulation (run ${simTime})`);
    logLine('='.repeat(50));
    logLine('');

    const doScript = `run ${simTime}; quit`;

    const ret = await runCmd(
        simPath.vsim,
        ['-lib', cfg.workLib, '-batch', topModule, '-do', doScript],
        workDir
    );

    logLine('');
    logLine('='.repeat(50));
    return ret;
}

/** Launch waveform simulation (GUI, non-blocking). */
export function launchWaveform(workDir: string, topModule: string): void {
    const simPath = getSimulatorPath();
    const cfg = getSimConfig();

    logLine('');
    logLine('='.repeat(50));
    logLine(`  Step 3/3  Launching waveform simulation (${topModule})`);
    logLine('='.repeat(50));
    logLine('');

    const proc = spawn(
        simPath.vsim,
        ['-lib', cfg.workLib, '-voptargs=+acc', topModule, '-do', 'wave.do'],
        {
            cwd: workDir,
            env: getEnv(),
            detached: true,
            stdio: 'ignore',
        } as SpawnOptions
    );
    proc.unref();

    proc.on('error', (err) => {
        logLine(`[ERROR] Failed to launch waveform: ${err.message}`);
    });
}

/** Check if the simulator executable exists */
export function checkSimulator(): boolean {
    const simPath = getSimulatorPath();
    if (!fs.existsSync(simPath.vsim)) {
        logLine(`[ERROR] Simulator not found: ${simPath.vsim}`);
        logLine(`Please configure the path in VS Code settings (hdlSim.questasim.path / hdlSim.modelsim.path)`);
        return false;
    }
    return true;
}
