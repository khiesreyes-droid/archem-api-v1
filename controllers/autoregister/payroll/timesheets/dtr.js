const db = require('../../../../database');

module.exports = {
    GetMasterTable: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
                select bin_to_uuid(employee_uuid,1) as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false order by full_name;
            `
    
            const res = await db.query(qry);
            return response.json({employees: res});
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeDTR: async(request, response, next) => {
        try {
            const {employee_uuid, date_from, date_to} = request.query;
            const qry = `call payroll.sp_employee_dtr(?,?,?)`;
    
            const res = await db.query(qry, [employee_uuid, date_from, date_to]);
            // return response.json(res[0]);
            return response.json({ Items: res[0], Count: res[0].length });
        } catch (err) {
            next(err);
        }
    },
}