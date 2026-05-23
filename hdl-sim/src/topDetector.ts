import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { getSimConfig } from './config';

interface FileModule {
    fname: string;
    fpath: string;
    moduleName: string;
    content: string;
}

/**
 * Auto-detect the top-level testbench module using 4 strategies.
 * Strategies ported from verilog_sim_gui.py _detect_top_module().
 */
export async function detectTopModule(): Promise<string | null> {
    const cfg = getSimConfig();
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) { return null; }

    // If user specified a top module, use it
    if (cfg.topModule) { return cfg.topModule; }

    // Scan all SV files
    const svUris = await vscode.workspace.findFiles(
        `{${cfg.includePatterns.join(',')}}`,
        '**/node_modules/**',
        100
    );

    const fileModules: FileModule[] = [];

    for (const uri of svUris) {
        const fpath = uri.fsPath;
        const fname = path.relative(workspaceRoot, fpath);
        try {
            const content = fs.readFileSync(fpath, 'utf-8');
            const m = content.match(/module\s+(\w+)/);
            if (m) {
                fileModules.push({ fname, fpath, moduleName: m[1], content });
            }
        } catch { /* skip unreadable files */ }
    }

    if (fileModules.length === 0) { return null; }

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
            if (other === fm.moduleName) { continue; }
            const re = new RegExp(`\\b${other}\\s+\\w+\\s*\\(`);
            if (re.test(fm.content)) {
                return fm.moduleName;
            }
        }
    }

    // Strategy 4: first module found
    return fileModules[0].moduleName;
}
