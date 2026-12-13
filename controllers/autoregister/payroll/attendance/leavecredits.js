const db = require('../../../../database');
const { RemoveObjectKeys } = require('../../../../utils/utils');

module.exports = {
    GetLeaveDetails: async(request, response, next) => {
        try {
            const {leave_credit_uuid} = request.query;
            const qry = `
            select  
                b.employee_uuid_text as employee_uuid,
                b.employee_id,
                a.leave_type_code, 
                coalesce(a.remaining_days,'') as remaining_days,
                c.is_leave_credit_required
            from payroll.employee_leave_credits a 
            inner join payroll.vw_employees b on a.employee_uuid = b.employee_uuid
            inner join payroll.master_leave_types c on a.leave_type_code = c.leave_type_code
            where leave_credit_uuid = uuid_to_bin(?,1);
            `;
            const res = await db.query(qry, [leave_credit_uuid]);
            
            return response.json({ details: res[0] });
        } catch (err) {
            next(err);
        }
    },
    GetLeaveCreditsList: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            select bin_to_uuid(leave_credit_uuid,1) as leave_credit_uuid,  
                b.employee_uuid_text as employee_uuid,
                b.employee_id,
                b.full_name,
                c.leave_type_name,
                coalesce(a.remaining_days, 'Unlimited') as remaining_days,
                a.entered_by,
                date_format(a.date_entered, '%d-%b-%y %H:%i %p') as date_updated
            from payroll.employee_leave_credits a 
            inner join payroll.vw_employees b on a.employee_uuid = b.employee_uuid
            inner join payroll.master_leave_types c on a.leave_type_code = c.leave_type_code
            `;
            const res = await db.query(qry);
            
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select bin_to_uuid(a.employee_uuid,1) as employee_uuid, a.full_name, b.employee_id
            from payroll.employees_personal_info a
            inner join payroll.employees_employment_info b on a.employee_uuid = b.employee_uuid;

            select leave_type_code, leave_type_name, is_leave_credit_required from payroll.master_leave_types where is_cancelled = false;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res[0], leave_types: res[1]});
        } catch (err) {
            next(err);
        }
    },
    SaveLeaveCredits: async(request, response, next) => {
        try {
            const moment = require('moment');
            let params = {...request.body};
            params.remaining_days = params.remaining_days === '' ? null : params.remaining_days;
            params.date_entered = moment().format('YYYY-MM-DD HH:mm:ss');
            const sql = require('../../../../sql-query-generator');
            const fieldsForUpdate = RemoveObjectKeys(params, ['leave_credit_uuid','employee_uuid', 'employee_id','unlimited_rem_days']);
            const fieldsForInsert = RemoveObjectKeys(params, ['employee_id','unlimited_rem_days','date_entered']);
            const qry = sql.insert('payroll.employee_leave_credits', 
                            fieldsForInsert, 
                            { leave_credit_uuid: `uuid_to_bin('${params.leave_credit_uuid}',1)`,employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)` })
                            .onDuplicateKeyUpdate(fieldsForUpdate);
            
            await db.query(qry.text, qry.values)
            return response.json();
        } catch (err) {
            next(err);
        }
    },
}