// student_class.sv
`ifndef STUDENT_CLASS_SV
`define STUDENT_CLASS_SV

class Student;
    // 封装：私有变量，外部不能直接访问
    local string name;
    local int    age;

    // 对外提供方法（接口）
    function void set_name(string n);
        name = n;
    endfunction

    function string get_name();
        return name;
    endfunction

    function void set_age(int a);
        age = a;
    endfunction

    function void display();
        $display("Name: %s, Age: %0d", name, age);
    endfunction

endclass

`endif // STUDENT_CLASS_SV