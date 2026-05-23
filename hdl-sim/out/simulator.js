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
exports.rebuildLib = rebuildLib;
exports.compileFiles = compileFiles;
exports.runConsoleSim = runConsoleSim;
exports.launchWaveform = launchWaveform;
exports.checkSimulator = checkSimulator;
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const child_process_1 = require("child_process");
const config_1 = require("./config");
const output_1 = require("./output");
function getEnv() {
    const env = { ...process.env };
    const simPath = (0, config_1.getSimulatorPath)();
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
function decodeOutput(data) {
    // Try UTF-8 first, fall back to GBK (common on Chinese Windows)
    const utf8 = data.toString('utf8');
    if (utf8.indexOf('�') === -1) {
        return utf8;
    }
    try {
        const iconv = require('iconv-lite');
        return iconv.decode(data, 'gbk');
    }
    catch {
        return data.toString('utf8');
    }
}
function runCmd(cmd, args, cwd) {
    return new Promise((resolve) => {
        (0, output_1.logLine)('');
        (0, output_1.logLine)(`[CMD] ${cmd} ${args.join(' ')}`);
        (0, output_1.logLine)('');
        const proc = (0, child_process_1.spawn)(cmd, args, {
            cwd,
            env: getEnv(),
            shell: false,
            windowsHide: true,
        });
        proc.stdout?.on('data', (data) => {
            const text = decodeOutput(data);
            (0, output_1.log)(text);
        });
        proc.stderr?.on('data', (data) => {
            const text = decodeOutput(data);
            (0, output_1.log)(text);
        });
        proc.on('close', (code) => {
            resolve(code || 0);
        });
        proc.on('error', (err) => {
            (0, output_1.logLine)(`[ERROR] Failed to start ${cmd}: ${err.message}`);
            resolve(-1);
        });
    });
}
/** Rebuild the work library. Returns true on success. */
async function rebuildLib(workDir) {
    const simPath = (0, config_1.getSimulatorPath)();
    const cfg = (0, config_1.getSimConfig)();
    const libPath = path.join(workDir, cfg.workLib);
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)('  Step 1/3  Rebuilding work library');
    (0, output_1.logLine)('='.repeat(50));
    // Remove existing library
    if (fs.existsSync(libPath)) {
        try {
            fs.rmSync(libPath, { recursive: true, force: true });
        }
        catch { /* ignore */ }
    }
    const ret = await runCmd(simPath.vlib, [cfg.workLib], workDir);
    return ret === 0;
}
/** Compile all source files. Returns true on success. */
async function compileFiles(workDir, svFiles) {
    const simPath = (0, config_1.getSimulatorPath)();
    const cfg = (0, config_1.getSimConfig)();
    (0, output_1.logLine)('');
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)('  Step 2/3  Compiling source files');
    (0, output_1.logLine)('='.repeat(50));
    if (svFiles.length === 0) {
        (0, output_1.logLine)('[ERROR] No HDL source files (.v / .sv) found');
        return false;
    }
    (0, output_1.logLine)(`Files: ${svFiles.join(', ')}`);
    (0, output_1.logLine)('');
    const args = ['-work', cfg.workLib, '-vopt', '-stats=none', ...svFiles];
    const ret = await runCmd(simPath.vlog, args, workDir);
    return ret === 0;
}
/** Run console (batch) simulation. Returns the exit code. */
async function runConsoleSim(workDir, topModule, simTime) {
    const simPath = (0, config_1.getSimulatorPath)();
    const cfg = (0, config_1.getSimConfig)();
    (0, output_1.logLine)('');
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)(`  Step 3/3  Console simulation (run ${simTime})`);
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)('');
    const doScript = `run ${simTime}; quit`;
    const ret = await runCmd(simPath.vsim, ['-lib', cfg.workLib, '-batch', topModule, '-do', doScript], workDir);
    (0, output_1.logLine)('');
    (0, output_1.logLine)('='.repeat(50));
    return ret;
}
/** Launch waveform simulation (GUI, non-blocking). */
function launchWaveform(workDir, topModule) {
    const simPath = (0, config_1.getSimulatorPath)();
    const cfg = (0, config_1.getSimConfig)();
    (0, output_1.logLine)('');
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)(`  Step 3/3  Launching waveform simulation (${topModule})`);
    (0, output_1.logLine)('='.repeat(50));
    (0, output_1.logLine)('');
    const proc = (0, child_process_1.spawn)(simPath.vsim, ['-lib', cfg.workLib, '-voptargs=+acc', topModule, '-do', 'wave.do'], {
        cwd: workDir,
        env: getEnv(),
        detached: true,
        stdio: 'ignore',
    });
    proc.unref();
    proc.on('error', (err) => {
        (0, output_1.logLine)(`[ERROR] Failed to launch waveform: ${err.message}`);
    });
}
/** Check if the simulator executable exists */
function checkSimulator() {
    const simPath = (0, config_1.getSimulatorPath)();
    if (!fs.existsSync(simPath.vsim)) {
        (0, output_1.logLine)(`[ERROR] Simulator not found: ${simPath.vsim}`);
        (0, output_1.logLine)(`Please configure the path in VS Code settings (hdlSim.questasim.path / hdlSim.modelsim.path)`);
        return false;
    }
    return true;
}
//# sourceMappingURL=simulator.js.map