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
exports.SIM_TIME_PRESETS = void 0;
exports.getSimConfig = getSimConfig;
exports.getSimulatorPath = getSimulatorPath;
const vscode = __importStar(require("vscode"));
function getSimConfig() {
    const cfg = vscode.workspace.getConfiguration('hdlSim');
    return {
        get simTime() { return cfg.get('simTime', '1us'); },
        get topModule() { return cfg.get('topModule', ''); },
        get workLib() { return cfg.get('workLib', 'practice'); },
        get includePatterns() { return cfg.get('includePatterns', ['**/*.sv', '**/*.v', '**/*.svh', '**/*.vh']); },
        get waveRadix() { return cfg.get('waveRadix', 'binary'); },
    };
}
function getSimulatorPath() {
    const cfg = vscode.workspace.getConfiguration('hdlSim');
    const base = cfg.get('questasim.path', 'F:\\QuestaSim\\win64');
    const sep = base.includes('\\') ? '\\' : '/';
    return {
        binDir: base,
        vlib: base + sep + 'vlib.exe',
        vlog: base + sep + 'vlog.exe',
        vsim: base + sep + 'vsim.exe',
    };
}
exports.SIM_TIME_PRESETS = ['100ns', '200ns', '500ns', '1us', '2us', '5us', '10us', '100us', '1ms', '10ms', '100ms', '1s'];
//# sourceMappingURL=config.js.map