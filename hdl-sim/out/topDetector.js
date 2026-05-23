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
exports.detectTopModule = detectTopModule;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const config_1 = require("./config");
/**
 * Auto-detect the top-level testbench module using 4 strategies.
 * Strategies ported from verilog_sim_gui.py _detect_top_module().
 */
async function detectTopModule() {
    const cfg = (0, config_1.getSimConfig)();
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        return null;
    }
    // If user specified a top module, use it
    if (cfg.topModule) {
        return cfg.topModule;
    }
    // Scan all SV files
    const svUris = await vscode.workspace.findFiles(`{${cfg.includePatterns.join(',')}}`, '**/node_modules/**', 100);
    const fileModules = [];
    for (const uri of svUris) {
        const fpath = uri.fsPath;
        const fname = path.relative(workspaceRoot, fpath);
        try {
            const content = fs.readFileSync(fpath, 'utf-8');
            const m = content.match(/module\s+(\w+)/);
            if (m) {
                fileModules.push({ fname, fpath, moduleName: m[1], content });
            }
        }
        catch { /* skip unreadable files */ }
    }
    if (fileModules.length === 0) {
        return null;
    }
    const moduleNames = new Set(fileModules.map(fm => fm.moduleName));
    // Strategy 1: file containing `include → testbench
    for (const fm of fileModules) {
        if (fm.content.includes('`include')) {
            return fm.moduleName;
        }
    }
    // Strategy 2: file containing `initial` keyword → testbench
    for (const fm of fileModules) {
        if (/\binitial\b/.test(fm.content)) {
            return fm.moduleName;
        }
    }
    // Strategy 3: module that instantiates another module
    for (const fm of fileModules) {
        for (const other of moduleNames) {
            if (other === fm.moduleName) {
                continue;
            }
            const re = new RegExp(`\\b${other}\\s+\\w+\\s*\\(`);
            if (re.test(fm.content)) {
                return fm.moduleName;
            }
        }
    }
    // Strategy 4: first module found
    return fileModules[0].moduleName;
}
//# sourceMappingURL=topDetector.js.map