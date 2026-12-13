const db = require('../../../../database');

module.exports = {
    GetEmployeeLists: async(request, response, next) => {
        try { 
            const qry = ` 
                        SELECT row_number() over (order by full_name) as id,  bin_to_uuid(employee_uuid, 1) AS employeeuuid, employee_id as empid, full_name FROM payroll.vw_employees;
                `;
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeShifts: async(request, response, next) => {
        try {
            const { from, to} = request.query;
            // const qry = `CALL payroll.sp_shifts_get_all(?,?);`
            const qry = `CALL payroll.sp_shifts_get_weekly(?,?);  
                `;
    
            const res = await db.query(qry, [from, to]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
}