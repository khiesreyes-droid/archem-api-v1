const db = require('../../../database');

module.exports = {
    OvertimeGetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res })
            return response.json();
        } catch (err) {
            next(err);
        }
    },
    GetRequestsListMasterTables: async(request, response, next) => {
        try {
            // const params = request.query;
            const qry = `
            select request_status_code, request_status_name from payroll.master_requests_status;
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false;
            select request_type_code, request_type_name, url_name from payroll.master_request_types;
            `
            
            const res=  await db.query(qry);
            return response.json({ leave_status: res[0], employees: res[1], request_types: res[2] });
        } catch (err) {
            next(err);
        }
    },
    GetFiledLeaveRequests: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            select 
                bin_to_uuid(a.leave_request_uuid,1) as leave_request_uuid,
                b.leave_type_name,
                s.request_status_name,
                date_format(a.leave_start_date, '%d-%b-%Y') as leave_start_date,
                date_format(a.leave_end_date, '%d-%b-%Y') as leave_end_date,
                du.days_used,
                a.remarks,
                a.entered_by, 
                date_format(a.date_entered, '%d-%b-%Y %H:%i %p') as date_entered
            from payroll.requests_leave a
            inner join payroll.vw_leave_requests_days_used du on a.leave_request_uuid = du.leave_request_uuid
            inner join payroll.master_leave_types b on a.leave_type_code = b.leave_type_code
            inner join payroll.master_requests_status s on a.leave_status_code = s.request_status_code
            where a.is_cancelled = false;
            `;
            
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetLeaveTypesOfEmployee: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            const qry = ` 
            select a.leave_credit_uuid, a.leave_type_code, coalesce(a.remaining_days, 'Unlimited') as remaining_days, b.leave_type_name
            from payroll.employee_leave_credits a
            inner join payroll.master_leave_types b on a.leave_type_code = b.leave_type_code
            where 
                    a.employee_uuid = uuid_to_bin(?, 1)
                and a.is_cancelled = false
                and (a.remaining_days > 0 or a.remaining_days is null)
            
            `;
            const res = await db.query(qry, [employee_uuid]);
            return response.json({ leave_types: res });
        } catch (err) {
            next(err);
        }
    },
    RequestsGetMasterTables: async(request, response, next) => {
        try {
            // const params = request.query;
            const qry = `select leave_type_code, leave_type_name from payroll.master_leave_types where is_cancelled = false order by leave_type_name;
            select by_day_code, by_day_name from payroll.master_leave_types_by_day;
            select bin_to_uuid(employee_uuid,1) as employee_uuid, full_name from payroll.employees_personal_info order by full_name;
            `;
            
            const res = await db.query(qry);
            return response.json({ leave_types: res[0], by_day: res[1], employees: res[2] });
        } catch (err) {
            next(err);
        }
    },
    SaveLeaveRequest: async(request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../sql-query-generator');
            const qry = sql.insert('payroll.requests_leave', params, { employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)`, leave_request_uuid: `uuid_to_bin('${params.leave_request_uuid}', 1)` });
            await conn.query(qry.text, qry.values);

            const qryApprovers = `
            insert into payroll.requests_leave_approvers (leave_request_uuid, approver_employee_user_id, alternate_approver_employee_user_id)
            select uuid_to_bin('${params.leave_request_uuid}', 1), approver_employee_user_id, alternate_approver_employee_user_id
            from payroll.employee_attendance_info a
            inner join payroll.master_approver_set_details b on b.approver_set_uuid = a.leaves_approver_set_uuid 
            where a.employee_uuid = uuid_to_bin('${params.employee_uuid}',1);
            `;
            await conn.query(qryApprovers);
        
            await conn.commit();
            await conn.release(); 
            return response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
}