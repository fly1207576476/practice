`include "student.sv"

// 子类：研究生 extends 学生
class Postgraduate extends Student;
    string major;  // 子类新增属性

    // 覆盖父类方法
    function void display();
        super.display();  // 调用父类的display
        $display("专业：%s", major);
    endfunction
endclass

// 测试
module test;
    Postgraduate pg;

    initial begin
        pg = new();
        pg.name  = "李四";   // 继承父类变量
        pg.age   = 24;
        pg.major = "计算机"; // 子类自己的变量
        pg.display();        // 调用子类覆盖后的方法
    end
endmodule
