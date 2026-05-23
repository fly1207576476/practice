import * as vscode from 'vscode';

let logChannel: vscode.OutputChannel;
let resultChannel: vscode.OutputChannel;

export function initOutput() {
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

function isSystemLine(line: string): boolean {
    for (const pat of SYS_PATTERNS) {
        if (pat.test(line)) {
            return true;
        }
    }
    return false;
}

let captureSim = false;

export function beginCapture() { captureSim = true; }
export function endCapture() { captureSim = false; }

export function log(text: string) {
    logChannel.append(text);

    if (!captureSim) { return; }

    // Split into lines and filter each independently
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) { continue; }

        // Strip leading "# " prefix that QuestaSim adds in batch mode
        const cleaned = trimmed.replace(/^#\s*/, '');

        // Skip system messages (check both original and cleaned)
        if (isSystemLine(trimmed) || isSystemLine(cleaned)) {
            continue;
        }

        resultChannel.appendLine(cleaned);
    }
}

export function logLine(text: string) {
    logChannel.appendLine(text);

    if (!captureSim) { return; }

    // Check the line itself (without trailing newline)
    const trimmed = text.trim();
    if (!trimmed) { return; }

    const cleaned = trimmed.replace(/^#\s*/, '');

    if (!isSystemLine(trimmed) && !isSystemLine(cleaned)) {
        resultChannel.appendLine(cleaned);
    }
}

export function showLog() { logChannel.show(true); }
export function showResult() { resultChannel.show(true); }
export function clearLog() { logChannel.clear(); }
export function clearResult() { resultChannel.clear(); }

export function disposeOutput() {
    logChannel.dispose();
    resultChannel.dispose();
}
