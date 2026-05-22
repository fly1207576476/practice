#!/usr/bin/env python3
"""HDL 仿真平台 — 图形化前端（支持 QuestaSim / ModelSim）"""

import tkinter as tk
from tkinter import ttk, scrolledtext, messagebox, filedialog
import json
import subprocess
import os
import re
import glob
import shutil
import threading

# ============================================================
# 仿真器配置
# ============================================================
SIMULATORS = {
    "QuestaSim": r"F:\QuestaSim\win64",
    "ModelSim":  r"E:\modelsim\win64",
}
CURRENT_SIM = "QuestaSim"  # 默认选中
CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sim_config.json")

def _get_sim_path():
    """返回当前仿真器的可执行文件路径"""
    base = SIMULATORS.get(CURRENT_SIM, "")
    return (
        os.path.join(base, "vlib.exe"),
        os.path.join(base, "vlog.exe"),
        os.path.join(base, "vsim.exe"),
        base,
    )

def _get_vlib(): return _get_sim_path()[0]
def _get_vlog(): return _get_sim_path()[1]
def _get_vsim(): return _get_sim_path()[2]
def _get_bin():  return _get_sim_path()[3]

# ============================================================
# 配色方案（VS Code Dark+ 风格）
# ============================================================
class C:
    """颜色常量 — 浅色主题"""
    BG0      = "#ffffff"   # 编辑区/控制台背景
    BG1      = "#f3f3f3"   # 侧栏/标题栏背景
    BG2      = "#e8e8e8"   # 工具栏背景
    BG3      = "#d0d0d0"   # 边框/分隔
    FG0      = "#1a1a1a"   # 主文字
    FG1      = "#5a5a5a"   # 次要文字
    ACCENT   = "#0078d4"   # 强调色
    GREEN    = "#107c41"   # 成功色
    # 语法高亮
    S_KEYWORD   = "#0000ff"
    S_COMMENT   = "#008000"
    S_STRING    = "#a31515"
    S_DIRECTIVE = "#9b30ff"
    S_NUMBER    = "#098658"
    S_TYPE      = "#267f99"
    S_FUNC      = "#795e26"
    S_OPERATOR  = "#1a1a1a"
    S_LINENUM   = "#999999"

# ============================================================
# SystemVerilog 关键字
# ============================================================
SV_KEYWORDS = {
    # 模块/端口
    "module", "endmodule", "input", "output", "inout", "wire", "reg",
    "logic", "bit", "byte", "shortint", "int", "longint", "integer", "time", "real",
    "signed", "unsigned", "tri", "tri0", "tri1", "wand", "wor",
    # 过程块
    "always", "initial", "always_comb", "always_ff", "always_latch",
    "begin", "end", "fork", "join", "join_any", "join_none",
    "if", "else", "for", "while", "do", "foreach", "repeat", "forever",
    "case", "endcase", "casex", "casez", "default",
    "assign", "posedge", "negedge", "edge",
    "parameter", "localparam", "specparam",
    "generate", "endgenerate", "genvar",
    "disable", "wait", "force", "release",
    # 类/OOP
    "class", "endclass", "function", "endfunction", "task", "endtask",
    "virtual", "extends", "this", "super", "local", "protected",
    "new", "return", "void", "string",
    "typedef", "enum", "struct", "union", "packed",
    # 包
    "package", "endpackage", "import", "export",
    # 约束/断言
    "rand", "randc", "constraint",
    "assert", "assume", "cover", "property", "sequence", "covergroup",
    # 接口
    "interface", "endinterface", "modport", "clocking",
    # 杂项
    "ref", "static", "automatic", "extern", "pure",
}

# 预处理器指令前缀
PP_DIRECTIVES = {
    "include", "define", "undef", "ifdef", "ifndef", "else", "elsif",
    "endif", "timescale", "resetall", "line", "undefineall",
}


# ============================================================
# 语法高亮器
# ============================================================
class SyntaxHighlighter:
    """对 tkinter Text 控件进行 SystemVerilog 语法着色"""

    def __init__(self, text_widget):
        self.text = text_widget
        self._define_tags()

    def _define_tags(self):
        self.text.tag_configure("keyword",    foreground=C.S_KEYWORD,   font=("Consolas", 11, "bold"))
        self.text.tag_configure("comment",    foreground=C.S_COMMENT,   font=("Consolas", 11, "italic"))
        self.text.tag_configure("string",     foreground=C.S_STRING)
        self.text.tag_configure("directive",  foreground=C.S_DIRECTIVE, font=("Consolas", 11, "bold"))
        self.text.tag_configure("number",     foreground=C.S_NUMBER)
        self.text.tag_configure("type",       foreground=C.S_TYPE)
        self.text.tag_configure("func",       foreground=C.S_FUNC)
        self.text.tag_configure("linenum",    foreground=C.S_LINENUM)

    def highlight(self, text_str):
        """按行着色"""
        self.text.delete(1.0, tk.END)
        self.text.insert(1.0, text_str)

        in_block_comment = False
        line_count = int(self.text.index("end-1c").split(".")[0])

        for ln in range(1, line_count + 1):
            line = self.text.get(f"{ln}.0", f"{ln}.end")
            self._highlight_line(ln, line, in_block_comment)

    def _highlight_line(self, ln, line, in_block_comment):
        """对单行应用标签"""
        n = len(line)
        i = 0

        # 延续上一行的块注释
        if in_block_comment:
            end = line.find("*/")
            if end != -1:
                self.text.tag_add("comment", f"{ln}.0", f"{ln}.{end + 2}")
                in_block_comment = False
                i = end + 2
            else:
                self.text.tag_add("comment", f"{ln}.0", f"{ln}.end")
                return in_block_comment

        while i < n:
            # 空白
            if line[i] in " \t":
                i += 1
                continue

            # 单行注释 //
            if line[i:i+2] == "//" and not in_block_comment:
                self.text.tag_add("comment", f"{ln}.{i}", f"{ln}.end")
                return in_block_comment

            # 块注释 /*
            if line[i:i+2] == "/*" and not in_block_comment:
                end = line.find("*/", i + 2)
                if end != -1:
                    self.text.tag_add("comment", f"{ln}.{i}", f"{ln}.{end + 2}")
                    i = end + 2
                    continue
                else:
                    self.text.tag_add("comment", f"{ln}.{i}", f"{ln}.end")
                    in_block_comment = True
                    return in_block_comment

            # 字符串 ""
            if line[i] == '"':
                end = i + 1
                while end < n:
                    if line[end] == '"' and line[end-1] != '\\':
                        end += 1
                        break
                    end += 1
                self.text.tag_add("string", f"{ln}.{i}", f"{ln}.{end}")
                i = end
                continue

            # 预处理器指令 `xxx
            if line[i] == '`':
                j = i + 1
                while j < n and (line[j].isalpha() or line[j] == '_'):
                    j += 1
                self.text.tag_add("directive", f"{ln}.{i}", f"{ln}.{j}")
                i = j
                continue

            # 数字
            if line[i].isdigit() or (line[i] == "'" and i > 0):
                j = i
                if line[i] == "'":
                    i += 1
                    while i < n and (line[i].isalpha() or line[i] == '_'):
                        i += 1
                    # 基数 + 数字
                    if i < n and line[i].isdigit():
                        while i < n and (line[i].isalnum() or line[i] == '_'):
                            i += 1
                    self.text.tag_add("number", f"{ln}.{j}", f"{ln}.{i}")
                    continue
                while i < n and (line[i].isalnum() or line[i] in "_.xXzZ"):
                    i += 1
                self.text.tag_add("number", f"{ln}.{j}", f"{ln}.{i}")
                continue

            # 标识符 / 关键字
            if line[i].isalpha() or line[i] == '_':
                j_start = i
                while i < n and (line[i].isalnum() or line[i] == '_'):
                    i += 1
                word = line[j_start:i]
                if word in SV_KEYWORDS:
                    self.text.tag_add("keyword", f"{ln}.{j_start}", f"{ln}.{i}")
                else:
                    # 检查后面是否跟 ( -> 函数名
                    k = i
                    while k < n and line[k] in " \t":
                        k += 1
                    if k < n and line[k] == '(':
                        self.text.tag_add("func", f"{ln}.{j_start}", f"{ln}.{i}")
                continue

            i += 1

        return in_block_comment


# ============================================================
# 带行号的代码编辑区
# ============================================================
class CodeEditor(ttk.Frame):
    """左侧行号 + 右侧代码，共享垂直滚动"""

    def __init__(self, parent):
        super().__init__(parent)
        self._build()

    def _build(self):
        self.vsb = ttk.Scrollbar(self, orient=tk.VERTICAL)
        self.hsb = ttk.Scrollbar(self, orient=tk.HORIZONTAL)

        # 行号
        self.linenum = tk.Text(
            self, width=4, padx=4, pady=0,
            takefocus=False, border=0,
            bg=C.BG1, fg=C.S_LINENUM, font=("Consolas", 11),
            selectbackground=C.BG1, state=tk.DISABLED,
            wrap=tk.NONE, cursor="arrow",
        )
        # 代码
        self.code = tk.Text(
            self, padx=8, pady=0,
            border=0,
            bg=C.BG0, fg=C.FG0, font=("Consolas", 11),
            insertbackground=C.FG0, selectbackground="#cce5ff",
            tabs=("1.5c",), wrap=tk.NONE, undo=True,
        )

        # 同步滚动
        self.linenum.configure(yscrollcommand=self._on_linenum_scroll)
        self.code.configure(yscrollcommand=self._on_code_scroll)

        self.hsb.configure(command=self._on_hscroll, orient=tk.HORIZONTAL)

        # 布局
        self.linenum.grid(row=0, column=0, sticky="ns")
        self.code.grid(row=0, column=1, sticky="nsew")
        self.vsb.grid(row=0, column=2, sticky="ns")
        self.hsb.grid(row=1, column=0, columnspan=2, sticky="ew")

        self.rowconfigure(0, weight=1)
        self.columnconfigure(1, weight=1)

        self.highlighter = SyntaxHighlighter(self.code)

    def _on_linenum_scroll(self, *args):
        self.code.yview_moveto(args[0])
        self.vsb.set(*args)

    def _on_code_scroll(self, *args):
        self.linenum.yview_moveto(args[0])
        self.vsb.set(*args)

    def _on_hscroll(self, *args):
        self.code.xview(*args)

    def set_code(self, text_str):
        """设置代码并着色，更新行号"""
        self.code.configure(state=tk.NORMAL)
        self.highlighter.highlight(text_str)

        # 更新行号
        line_count = text_str.count('\n') + 1
        nums = "\n".join(str(i) for i in range(1, line_count + 1))
        self.linenum.configure(state=tk.NORMAL)
        self.linenum.delete(1.0, tk.END)
        self.linenum.insert(1.0, nums)
        self.linenum.configure(state=tk.DISABLED)

        self.code.configure(state=tk.NORMAL)

    def clear(self):
        self.code.configure(state=tk.NORMAL)
        self.code.delete(1.0, tk.END)
        self.linenum.configure(state=tk.NORMAL)
        self.linenum.delete(1.0, tk.END)
        self.linenum.configure(state=tk.DISABLED)


# ============================================================
# 主应用
# ============================================================
class VerilogSimulator:
    def __init__(self, root):
        self.root = root
        self.root.title("HDL 仿真平台")
        self.root.geometry("1200x850")
        self.root.minsize(900, 600)

        # 读取上次关闭时的配置
        cfg = self._load_config()
        self.work_dir = cfg.get("last_dir", os.getcwd())
        self.sv_files = []
        self.recursive = tk.BooleanVar(value=cfg.get("recursive", True))
        self._capture_sim = False  # 仅 vsim 阶段才捕获用户输出

        self._setup_theme()
        self._setup_ui()
        self.refresh_files()

        # 关闭窗口时保存配置
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)

    def _setup_theme(self):
        style = ttk.Style()
        style.theme_use("clam")

        # 全局默认
        style.configure(".", background=C.BG2, foreground=C.FG0, font=("Microsoft YaHei UI", 9))
        style.configure("TFrame", background=C.BG2)
        style.configure("TLabel", background=C.BG2, foreground=C.FG0)
        style.configure("TButton", font=("Microsoft YaHei UI", 9), padding=(12, 4),
                        background=C.BG2, foreground=C.FG0)
        style.map("TButton", background=[("active", C.BG3)])
        style.configure("TEntry", fieldbackground=C.BG0, foreground=C.FG0, insertcolor=C.FG0)
        style.configure("TLabelframe", background=C.BG1, foreground=C.FG0, bordercolor=C.BG3)
        style.configure("TLabelframe.Label", background=C.BG1, foreground=C.FG0)
        style.configure("TPanedwindow", background=C.BG3)
        style.configure("Vertical.TScrollbar", background=C.BG3, troughcolor=C.BG1,
                        arrowcolor=C.FG1)
        style.configure("Horizontal.TScrollbar", background=C.BG3, troughcolor=C.BG1,
                        arrowcolor=C.FG1)
        style.configure("TCombobox", fieldbackground=C.BG0, foreground=C.FG0,
                        arrowcolor=C.FG1)

        # 仿真按钮
        style.configure("Sim.TButton", font=("Microsoft YaHei UI", 10, "bold"),
                        background=C.GREEN, foreground="white", padding=(18, 6))
        style.map("Sim.TButton", background=[("active", "#0e7a3e")])

        # 工具栏框架
        style.configure("Toolbar.TFrame", background=C.BG1)

        self.root.configure(bg=C.BG2)

    def _setup_ui(self):
        # ---------- 顶部标题栏 ----------
        title_bar = tk.Frame(self.root, bg=C.BG1, height=36)
        title_bar.pack(fill=tk.X)
        title_bar.pack_propagate(False)

        tk.Label(title_bar, text="▣  HDL 仿真平台", bg=C.BG1, fg=C.FG0,
                 font=("Microsoft YaHei UI", 11, "bold")).pack(side=tk.LEFT, padx=12, pady=6)

        self.title_sim_label = tk.Label(title_bar, text="", bg=C.BG1, fg=C.S_LINENUM,
                                        font=("Microsoft YaHei UI", 8))
        self.title_sim_label.pack(side=tk.RIGHT, padx=12, pady=8)
        self._update_title()

        # ---------- 工具栏 ----------
        toolbar = tk.Frame(self.root, bg=C.BG1, height=42)
        toolbar.pack(fill=tk.X, pady=(0, 0))
        toolbar.pack_propagate(False)

        tk.Label(toolbar, text="  📁", bg=C.BG1, fg=C.FG0,
                 font=("Consolas", 11)).pack(side=tk.LEFT, pady=6)

        self.dir_var = tk.StringVar(value=self.work_dir)
        dir_entry = tk.Entry(toolbar, textvariable=self.dir_var, width=50,
                             bg=C.BG0, fg=C.FG0, insertbackground=C.FG0,
                             relief=tk.FLAT, font=("Consolas", 10), highlightthickness=1,
                             highlightbackground=C.BG3, highlightcolor=C.ACCENT)
        dir_entry.pack(side=tk.LEFT, padx=6, pady=6, ipady=2)

        for text, cmd in [("浏览", self._browse_dir), ("刷新", self.refresh_files)]:
            btn = tk.Button(toolbar, text=text, command=cmd,
                            bg=C.BG2, fg=C.FG0, relief=tk.FLAT, padx=14, pady=4,
                            font=("Microsoft YaHei UI", 9),
                            activebackground=C.BG3, activeforeground=C.FG0,
                            borderwidth=0, cursor="hand2")
            btn.pack(side=tk.LEFT, padx=2, pady=6)

        # 子目录复选框
        sub_cb = tk.Checkbutton(toolbar, text="子目录", variable=self.recursive,
                                command=self.refresh_files,
                                bg=C.BG1, fg=C.FG0, selectcolor=C.BG2,
                                activebackground=C.BG1, activeforeground="white",
                                font=("Microsoft YaHei UI", 9))
        sub_cb.pack(side=tk.LEFT, padx=4, pady=6)

        # 波形仿真按钮
        self.wave_btn = tk.Button(toolbar, text="📊 波形仿真", command=self._run_wave_sim,
                                  bg=C.ACCENT, fg="white", relief=tk.FLAT, padx=20, pady=5,
                                  font=("Microsoft YaHei UI", 10, "bold"),
                                  activebackground="#106ebe", activeforeground="white",
                                  borderwidth=0, cursor="hand2")
        self.wave_btn.pack(side=tk.RIGHT, padx=6, pady=6)

        # 控制台仿真按钮
        self.sim_btn = tk.Button(toolbar, text="▶  控制台仿真", command=self._run_console_sim,
                                 bg=C.GREEN, fg="white", relief=tk.FLAT, padx=20, pady=5,
                                 font=("Microsoft YaHei UI", 10, "bold"),
                                 activebackground="#1a9e54", activeforeground="white",
                                 borderwidth=0, cursor="hand2")
        self.sim_btn.pack(side=tk.RIGHT, padx=6, pady=6)

        # 仿真时间
        tk.Label(toolbar, text="  ⏱", bg=C.BG1, fg=C.FG0,
                 font=("Consolas", 10)).pack(side=tk.RIGHT, pady=6)

        TIME_PRESETS = ("100ns", "200ns", "500ns", "1us", "2us", "5us",
                        "10us", "100us", "1ms", "10ms", "100ms", "1s")
        self.time_var = tk.StringVar(value="1us")
        time_cb = ttk.Combobox(toolbar, textvariable=self.time_var,
                               values=TIME_PRESETS, width=7,
                               font=("Consolas", 10))
        time_cb.pack(side=tk.RIGHT, padx=2, pady=6, ipady=1)

        tk.Label(toolbar, text=" 仿真时间:", bg=C.BG1, fg=C.FG0,
                 font=("Microsoft YaHei UI", 9)).pack(side=tk.RIGHT, pady=6)

        # 仿真器切换
        tk.Label(toolbar, text="  仿真器:", bg=C.BG1, fg=C.FG0,
                 font=("Microsoft YaHei UI", 9)).pack(side=tk.RIGHT, pady=6)

        self.sim_var = tk.StringVar(value=CURRENT_SIM)
        sim_cb = ttk.Combobox(toolbar, textvariable=self.sim_var,
                              values=list(SIMULATORS.keys()),
                              state="readonly", width=12, font=("Microsoft YaHei UI", 9))
        sim_cb.pack(side=tk.RIGHT, padx=4, pady=6)
        sim_cb.bind("<<ComboboxSelected>>", self._on_sim_change)

        # 分隔线
        tk.Frame(self.root, bg=C.BG3, height=1).pack(fill=tk.X)

        # ---------- 主内容区 ----------
        paned = ttk.PanedWindow(self.root, orient=tk.HORIZONTAL)
        paned.pack(fill=tk.BOTH, expand=True, padx=3, pady=3)

        # 左侧：文件列表
        left = tk.Frame(paned, bg=C.BG1)
        paned.add(left, weight=1)

        tk.Label(left, text="  文件列表", bg=C.BG1, fg=C.FG0,
                 font=("Microsoft YaHei UI", 9, "bold"), anchor=tk.W, height=2).pack(fill=tk.X)

        self.file_listbox = tk.Listbox(
            left, selectmode=tk.SINGLE, exportselection=False,
            bg=C.BG1, fg=C.FG0, font=("Consolas", 10),
            selectbackground="#cce5ff", selectforeground=C.FG0,
            relief=tk.FLAT, borderwidth=0,
            activestyle=tk.NONE, highlightthickness=0,
        )
        self.file_listbox.pack(fill=tk.BOTH, expand=True, padx=2, pady=(0, 2))
        self.file_listbox.bind("<<ListboxSelect>>", self._on_file_select)

        # 右侧：代码编辑区
        right = tk.Frame(paned, bg=C.BG0)
        paned.add(right, weight=4)

        tk.Label(right, text="  代码预览", bg=C.BG0, fg=C.FG0,
                 font=("Microsoft YaHei UI", 9, "bold"), anchor=tk.W, height=2).pack(fill=tk.X)

        self.editor = CodeEditor(right)
        self.editor.pack(fill=tk.BOTH, expand=True, padx=2, pady=(0, 2))

        # ---------- 分隔线 ----------
        tk.Frame(self.root, bg=C.BG3, height=1).pack(fill=tk.X)

        # ---------- 底部：输出区 ----------
        bottom = tk.Frame(self.root, bg=C.BG1)
        bottom.pack(fill=tk.BOTH, expand=True, padx=3, pady=(0, 0))

        # ---- 上半：仿真结果（固定高度，始终可见） ----
        self.sim_frame = tk.Frame(bottom, bg=C.BG0, height=120)
        self.sim_frame.pack(fill=tk.X, padx=2, pady=(4, 0))
        self.sim_frame.pack_propagate(False)

        tk.Label(self.sim_frame, text="  📋 仿真结果", bg="#f8fff8", fg=C.GREEN,
                 font=("Microsoft YaHei UI", 10, "bold"), anchor=tk.W).pack(fill=tk.X, padx=4, pady=(4, 0))

        self.console_sim = tk.Text(
            self.sim_frame, padx=10, pady=4,
            bg="#f8fff8", fg="#1a3a1a", font=("Consolas", 12, "bold"),
            insertbackground=C.FG0, relief=tk.FLAT,
            borderwidth=0, wrap=tk.WORD,
        )
        s2 = ttk.Scrollbar(self.sim_frame, orient=tk.VERTICAL, command=self.console_sim.yview)
        self.console_sim.configure(yscrollcommand=s2.set)
        self.console_sim.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=4, pady=(0, 4))
        s2.pack(side=tk.RIGHT, fill=tk.Y, pady=(0, 4))

        # ---- 下半：完整日志（占满剩余空间） ----
        self.log_frame = tk.Frame(bottom, bg=C.BG0)
        self.log_frame.pack(fill=tk.BOTH, expand=True, padx=2, pady=(2, 0))

        tk.Label(self.log_frame, text="  📜 完整日志", bg=C.BG0, fg=C.FG1,
                 font=("Microsoft YaHei UI", 9, "bold"), anchor=tk.W).pack(fill=tk.X, padx=4, pady=(4, 0))

        self.console = tk.Text(
            self.log_frame, padx=10, pady=4,
            bg=C.BG0, fg=C.FG0, font=("Consolas", 10),
            insertbackground=C.FG0, relief=tk.FLAT,
            borderwidth=0, wrap=tk.WORD,
        )
        s1 = ttk.Scrollbar(self.log_frame, orient=tk.VERTICAL, command=self.console.yview)
        self.console.configure(yscrollcommand=s1.set)
        self.console.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=2, pady=(0, 6))
        s1.pack(side=tk.RIGHT, fill=tk.Y, pady=(0, 6))

        # ---------- 状态栏 ----------
        self.status_frame = tk.Frame(self.root, bg=C.BG1, height=26)
        self.status_frame.pack(fill=tk.X, side=tk.BOTTOM)
        self.status_frame.pack_propagate(False)

        self.status_var = tk.StringVar(value="就绪")
        tk.Label(self.status_frame, textvariable=self.status_var, bg=C.BG1, fg=C.S_LINENUM,
                 font=("Microsoft YaHei UI", 8), anchor=tk.W).pack(side=tk.LEFT, padx=12, pady=4)

        self.status_right = tk.StringVar(value="")
        tk.Label(self.status_frame, textvariable=self.status_right, bg=C.BG1, fg=C.S_LINENUM,
                 font=("Microsoft YaHei UI", 8), anchor=tk.E).pack(side=tk.RIGHT, padx=12, pady=4)

    # ---- 目录 / 文件管理 ------------------------------------------

    def _browse_dir(self):
        path = filedialog.askdirectory(initialdir=self.dir_var.get(), title="选择工作目录")
        if path:
            self.dir_var.set(path)
            self.refresh_files()

    def refresh_files(self):
        d = self.dir_var.get()
        if not os.path.isdir(d):
            return

        patterns = ["*.sv", "*.v", "*.svh", "*.vh"]
        files = []
        if self.recursive.get():
            for pat in patterns:
                files.extend(glob.glob(os.path.join(d, "**", pat), recursive=True))
        else:
            for pat in patterns:
                files.extend(glob.glob(os.path.join(d, pat)))

        self.sv_files = sorted([os.path.relpath(f, d) for f in files])
        self.file_listbox.delete(0, tk.END)
        for f in self.sv_files:
            self.file_listbox.insert(tk.END, f"  {f}")

        self.editor.clear()
        n = len(self.sv_files)
        mode = "递归" if self.recursive.get() else "当前"
        self._set_status(f"已扫描 {n} 个文件 ({mode})")
        self._log(f"[INFO] 已扫描 {n} 个文件 ({mode}): "
                  f"{', '.join(self.sv_files) or '(无)'}\n")

    def _on_file_select(self, event):
        sel = self.file_listbox.curselection()
        if not sel:
            return
        fname = self.file_listbox.get(sel[0]).strip()
        fpath = os.path.join(self.dir_var.get(), fname)
        try:
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
        except Exception as e:
            content = f"// [无法读取] {e}"

        self.editor.set_code(content)
        self._set_status(f"已打开: {fname}")

    # ---- 顶层模块自动识别 ------------------------------------------

    def _detect_top_module(self):
        """智能识别顶层 testbench 模块"""
        d = self.dir_var.get()
        file_modules = {}  # {fname: module_name}

        # 先收集每个文件定义的模块名
        for fname in self.sv_files:
            fpath = os.path.join(d, fname)
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
            m = re.search(r"module\s+(\w+)", content)
            if m:
                file_modules[fname] = m.group(1)

        if not file_modules:
            return None

        module_names = set(file_modules.values())

        # 策略1: 包含 `include 的文件 → testbench
        for fname in self.sv_files:
            fpath = os.path.join(d, fname)
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
            if "`include" in content and fname in file_modules:
                return file_modules[fname]

        # 策略2: 包含 initial 关键字的模块 → testbench（不要求 begin）
        for fname in self.sv_files:
            fpath = os.path.join(d, fname)
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
            if re.search(r"\binitial\b", content) and fname in file_modules:
                return file_modules[fname]

        # 策略3: 实例化其他模块的模块 → testbench
        for fname, mod_name in file_modules.items():
            fpath = os.path.join(d, fname)
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
            for other in module_names:
                if other == mod_name:
                    continue
                # 匹配 other_module inst_name ( 形式
                if re.search(r"\b" + other + r"\s+\w+\s*\(", content):
                    return mod_name

        # 策略4: 取第一个模块
        return list(file_modules.values())[0]

    # ---- 仿真（共享编译逻辑） --------------------------------------

    def _check_tools(self):
        if not os.path.isfile(_get_vsim()):
            messagebox.showerror("错误", f"未找到 {CURRENT_SIM}\n路径: {_get_bin()}")
            return False
        return True

    def _get_env(self):
        env = os.environ.copy()
        env["PATH"] = _get_bin() + ";" + env.get("PATH", "")
        return env

    def _on_sim_change(self, event=None):
        global CURRENT_SIM
        CURRENT_SIM = self.sim_var.get()
        self._update_title()
        self._set_status(f"已切换到 {CURRENT_SIM}")

    def _update_title(self):
        self.title_sim_label.config(text=f"引擎: {CURRENT_SIM}")

    def _get_sim_time(self):
        """获取用户输入的仿真时间，默认 1us"""
        t = self.time_var.get().strip()
        return t if t else "1us"

    def _do_compile(self, env, d):
        """编译并返回 (success, top_module_or_none)"""
        # Step 1: 重建库
        self._log("=" * 50 + "\n")
        self._log("  Step 1/3  重建 practice 库\n")
        self._log("=" * 50 + "\n")
        lib_path = os.path.join(d, "practice")
        if os.path.isdir(lib_path):
            shutil.rmtree(lib_path)
        if self._run_cmd_raw([_get_vlib(), "practice"], d, env) != 0:
            return False, None

        # Step 2: 编译
        self._log("\n" + "=" * 50 + "\n")
        self._log("  Step 2/3  编译源文件\n")
        self._log("=" * 50 + "\n")
        sv_paths = [os.path.join(d, f) for f in self.sv_files]
        if not sv_paths:
            self._log("[ERROR] 未找到 Verilog 源文件 (.v / .sv)\n")
            return False, None
        if self._run_cmd_raw([_get_vlog(), "-work", "practice", "-vopt", "-stats=none"] + sv_paths, d, env) != 0:
            return False, None

        # Step 3: 识别顶层
        self._log("\n" + "=" * 50 + "\n")
        self._log("  Step 3/3  识别顶层模块\n")
        self._log("=" * 50 + "\n")
        top = self._detect_top_module()
        if not top:
            self._log("[ERROR] 未找到顶层模块\n")
            return False, None
        self._log(f"  顶层模块: {top}\n")
        return True, top

    # ---- 控制台仿真 -------------------------------------------------

    def _run_console_sim(self):
        if not self._check_tools():
            return
        self.sim_btn.config(state=tk.DISABLED, text="⏳ 仿真中...")
        self.console.delete(1.0, tk.END)
        self.console_sim.delete(1.0, tk.END)
        self._set_status("控制台仿真运行中...")
        threading.Thread(target=self._console_sim_thread, daemon=True).start()

    def _console_sim_thread(self):
        d = self.dir_var.get()
        env = self._get_env()

        ok, top = self._do_compile(env, d)
        if not ok:
            self._done_console("编译失败", False)
            return

        sim_time = self._get_sim_time()
        self._log("\n" + "=" * 50 + "\n")
        self._log(f"  控制台仿真 (run {sim_time})\n")
        self._log("=" * 50 + "\n\n")

        self._capture_sim = True  # 开始捕获用户输出
        ret = self._run_cmd_raw(
            [_get_vsim(), "-lib", "practice", "-batch", top,
             "-do", f"run {sim_time}; quit"],
            d, env
        )
        self._capture_sim = False

        self._log("\n" + "=" * 50 + "\n")
        self._done_console("仿真完成" if ret == 0 else f"仿真结束 (code={ret})", ret == 0)

    def _done_console(self, msg, success):
        icon = "ok" if success else "error"
        self.root.after(0, lambda: self._set_status(f"{icon} {msg}"))
        self.root.after(0, lambda: self.sim_btn.config(
            state=tk.NORMAL, text="▶  控制台仿真"))

    # ---- 波形仿真 ---------------------------------------------------

    def _run_wave_sim(self):
        if not self._check_tools():
            return
        self.wave_btn.config(state=tk.DISABLED, text="⏳ 编译中...")
        self._set_status("波形仿真：编译中...")
        threading.Thread(target=self._wave_sim_thread, daemon=True).start()

    def _wave_sim_thread(self):
        d = self.dir_var.get()
        env = self._get_env()

        ok, top = self._do_compile(env, d)
        if not ok:
            self._done_wave("编译失败", False)
            return

        # 生成 wave.do 脚本
        wave_do = os.path.join(d, "wave.do")
        sim_time = self._get_sim_time()
        wave_script = f"""\
# wave.do - Auto-generated by HDL Simulator
onerror {{resume}}
quietly WaveActivateNextPane {{}} 0
add wave -noupdate -divider {{TOP}}
add wave -noupdate -radix binary -recursive *
configure wave -signalnamewidth 1
configure wave -gridoffset 50
configure wave -gridperiod 100
configure wave -timelineunits ns
run {sim_time}
"""
        with open(wave_do, "w", encoding="utf-8") as f:
            f.write(wave_script)

        self.root.after(0, lambda: self._set_status(f"波形仿真: 启动 {CURRENT_SIM} GUI ({top})"))
        self.root.after(0, lambda: self.wave_btn.config(state=tk.NORMAL, text="📊 波形仿真"))

        # 启动仿真器 GUI（非阻塞，+acc 保留所有信号可观测）
        try:
            subprocess.Popen(
                [_get_vsim(), "-lib", "practice", "-voptargs=+acc", top, "-do", "wave.do"],
                cwd=d, env=env,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
        except Exception as e:
            self.root.after(0, lambda: self._set_status(f"error 启动失败: {e}"))

    def _done_wave(self, msg, success):
        icon = "ok" if success else "error"
        self.root.after(0, lambda: self._set_status(f"{icon} {msg}"))
        self.root.after(0, lambda: self.wave_btn.config(
            state=tk.NORMAL, text="📊 波形仿真"))

    # ---- 底层命令执行 -----------------------------------------------

    def _run_cmd_raw(self, cmd, cwd, env):
        """执行命令，实时输出到控制台，返回 exit code"""
        try:
            proc = subprocess.Popen(
                cmd, cwd=cwd, env=env,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            for raw in proc.stdout:
                # 自动检测编码：UTF-8 优先（有严格校验），失败回退 GBK
                try:
                    line = raw.decode("utf-8")
                except UnicodeDecodeError:
                    try:
                        line = raw.decode("gbk")
                    except UnicodeDecodeError:
                        line = raw.decode("utf-8", errors="replace")
                self.root.after(0, self._log, line)
            proc.wait()
            return proc.returncode
        except Exception as e:
            self.root.after(0, self._log, f"\n[ERROR] {e}\n")
            return -1

    # 仿真系统消息的典型前缀
    _SYS_PATTERNS = [
        r"^\s*$",                          # 空行
        r"^#\s*$",                         # 空的 # 行
        r"^#\s*Loading\b",                 # # Loading ...
        r"^#\s*run\b",                     # # run ...
        r"^#\s*End time:",
        r"^#\s*Errors:",
        r"^#\s*Warnings:",
        r"^#\s*\*\* ",                     # # ** Note/Warning/Error
        r"^#\s*do\b",                      # # do ...
        r"^#\s*Start time:",
        r"^quit",                          # quit
        r"^\d{4}\.\d",                     # version number like 2024.1
        r"^vsim\b",                        # vsim command echo
        r"^vlog\b",                        # vlog command echo
        r"^vlib\b",                        # vlib command echo
        r"^//",                            # copyright banner
        r"^Support of",                    # license warnings
        r"^Please contact",                # license warnings
        r"^This material",                 # copyright text
        r"^SISW",                          # copyright text
        r"^limited as",                    # copyright text
        r"^of the Customer",               # copyright text
    ]

    def _is_user_output(self, line):
        """判断一行是否是用户 $display 输出"""
        # $display 在 batch 模式下无 # 前缀，在 -c 模式下有前缀
        stripped = line.lstrip("#").lstrip()
        if not stripped:
            return False
        for pat in self._SYS_PATTERNS:
            if re.match(pat, line) or re.match(pat, stripped):
                return False
        return True

    def _clean_user_output(self, line):
        """去掉 # 前缀，返回干净的显示文本"""
        return line.lstrip("#").lstrip()

    def _log(self, text):
        """写入完整日志；仿真阶段自动过滤用户输出到结果面板"""
        self.console.insert(tk.END, text)
        self.console.see(tk.END)

        if self._capture_sim and self._is_user_output(text):
            clean = self._clean_user_output(text)
            self.console_sim.insert(tk.END, clean + "\n")
            self.console_sim.see(tk.END)

    def _set_status(self, msg):
        self.status_var.set(msg)

    # ---- 持久化配置 -------------------------------------------------

    def _load_config(self):
        """加载 sim_config.json"""
        try:
            if os.path.isfile(CONFIG_FILE):
                with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception:
            pass
        return {}

    def _save_config(self):
        """保存当前配置到 sim_config.json"""
        cfg = {
            "last_dir": self.dir_var.get(),
            "recursive": self.recursive.get(),
        }
        try:
            with open(CONFIG_FILE, "w", encoding="utf-8") as f:
                json.dump(cfg, f, ensure_ascii=False, indent=2)
        except Exception:
            pass

    def _on_close(self):
        """窗口关闭时保存配置并退出"""
        self._save_config()
        self.root.destroy()


# ============================================================
if __name__ == "__main__":
    root = tk.Tk()
    app = VerilogSimulator(root)
    root.mainloop()
