// test_top.sv
`timescale 1ns / 1ps
`include "student_class.sv"  // 包含类文件

module test_top;

    Student s = new();

    initial begin
        s.set_name("张三");
        s.set_age(20);
        s.display();
        
        // s.name = "李四";  // 错误！被封装，不能直接访问
    end

endmodule