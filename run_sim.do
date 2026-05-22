# run_sim.do - QuestaSim 一键仿真脚本
# 用法: 在 QuestaSim Tcl 控制台中输入: do run_sim.do

# 关闭上一次仿真
quit -sim

# 清理并重建 practice 库
if {[file exists practice]} { vdel -all -lib practice }
vlib practice

# 收集当前目录下所有 .sv 文件
set sv_files [glob -nocomplain *.sv]
if {[llength $sv_files] == 0} {
    error "未找到 .sv 文件，请确认脚本放在正确的目录"
}

puts "========================================="
puts "编译文件: $sv_files"

# QuestaSim 编译所有 .sv 文件
vlog -work practice -vopt -stats=none {*}$sv_files

# ---- 自动识别顶层模块 ----
set top_module ""

# 优先：查找包含 `include` 的模块（通常是 testbench）
foreach f $sv_files {
    set fh [open $f r]
    set content [read $fh]
    close $fh
    if {[regexp {`include} $content] && [regexp {module\s+(\w+)} $content -> name]} {
        set top_module $name
        break
    }
}

# 兜底：找带有 initial 块的模块
if {$top_module eq ""} {
    foreach f $sv_files {
        set fh [open $f r]
        set content [read $fh]
        close $fh
        if {[regexp {initial\s+begin} $content] && [regexp {module\s+(\w+)} $content -> name]} {
            set top_module $name
            break
        }
    }
}

# 最终兜底：取第一个 module
if {$top_module eq ""} {
    foreach f $sv_files {
        set fh [open $f r]
        set content [read $fh]
        close $fh
        if {[regexp {module\s+(\w+)} $content -> name]} {
            set top_module $name
            break
        }
    }
}

if {$top_module eq ""} {
    error "未找到顶层模块"
}

puts "顶层模块: $top_module"
puts "========================================="

# QuestaSim 启动仿真
vsim -lib practice $top_module -c -do "run -all; quit"
