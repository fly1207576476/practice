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
exports.initOutput = initOutput;
exports.beginCapture = beginCapture;
exports.endCapture = endCapture;
exports.log = log;
exports.logLine = logLine;
exports.showLog = showLog;
exports.showResult = showResult;
exports.clearLog = clearLog;
exports.clearResult = clearResult;
exports.disposeOutput = disposeOutput;
const vscode = __importStar(require("vscode"));
let logChannel;
let resultChannel;
function initOutput() {
    logChannel = vscode.window.createOutputChannel('HDL Simulator');
    resultChannel = vscode.window.createOutputChannel('HDL Simulation Results');
}
// Patterns matching system messages (not user $display output)
const SYS_PATTERNS = [
    /^#\s*Loading\b/,
    /^#\s*run\b/,
    /^#\s*End time:/,
    /^#\s*Errors:/,
    /^#\s*Warnings:/,
    /^#\s*\*\* /,
    /^#\s*do\b/,
    /^#\s*Start time:/,
    /^#\s*Reading\b/,
    /^\d{4}\.\d/,
    /^vsim\b/i,
    /^vlog\b/i,
    /^vlib\b/i,
    /^\/\//,
    /^quit\b/i,
    /^={3,}$/,
    /^-{3,}$/,
    /^Support of/,
    /^Please contact/,
    /^This material/,
    /^SISW/,
    /^limited as/,
    /^of the Customer/,
    /^\[CMD\]/,
    /^Unpublished/,
    /^owned by/,
    /^its affiliates/,
    /^Customer's/,
    /^and may not/,
    /^$/,
];
function isSystemLine(line) {
    for (const pat of SYS_PATTERNS) {
        if (pat.test(line)) {
            return true;
        }
    }
    return false;
}
let captureSim = false;
function beginCapture() { captureSim = true; }
function endCapture() { captureSim = false; }
function log(text) {
    logChannel.append(text);
    if (!captureSim) {
        return;
    }
    // Split into lines and filter each independently
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            continue;
        }
        // Strip leading "# " prefix that QuestaSim adds in batch mode
        const cleaned = trimmed.replace(/^#\s*/, '');
        // Skip system messages (check both original and cleaned)
        if (isSystemLine(trimmed) || isSystemLine(cleaned)) {
            continue;
        }
        resultChannel.appendLine(cleaned);
    }
}
function logLine(text) {
    logChannel.appendLine(text);
    if (!captureSim) {
        return;
    }
    // Check the line itself (without trailing newline)
    const trimmed = text.trim();
    if (!trimmed) {
        return;
    }
    const cleaned = trimmed.replace(/^#\s*/, '');
    if (!isSystemLine(trimmed) && !isSystemLine(cleaned)) {
        resultChannel.appendLine(cleaned);
    }
}
function showLog() { logChannel.show(true); }
function showResult() { resultChannel.show(true); }
function clearLog() { logChannel.clear(); }
function clearResult() { resultChannel.clear(); }
function disposeOutput() {
    logChannel.dispose();
    resultChannel.dispose();
}
//# sourceMappingURL=output.js.map