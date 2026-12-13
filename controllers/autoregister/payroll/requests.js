const db = require('../../../database');

module.exports = {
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
    GetRequestsList: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            select a.request_uuid_text as request_uuid,
                a.employee_uuid_text as employee_uuid,
                emp.full_name,
                stat.request_status_name,
                a.request_type_code,
                b.request_type_name,
                case a.request_type_code
                    when 'OT' then ot.effective_date
                    when 'OB' then ob.effective_date
                    else ''
                end as effective_date,
                case a.request_type_code
                    when 'OT' then ot.in_out_hours
                    when 'OB' then ob.in_out_hours
                    else ''
                end as in_out_hours,
                a.remarks,
                null as no_of_days,
                emp_requester.full_name as entered_by,
                payroll.fn_display_datetime(date_requested, 1) as date_requested
            from payroll.requests a
            inner join payroll.master_request_types b on a.request_type_code = b.request_type_code
            inner join payroll.employees_personal_info emp on a.employee_uuid = emp.employee_uuid
            inner join payroll.master_requests_status stat on a.request_status_code = stat.request_status_code
            left join payroll.vw_requests_details_of_ob ob on a.request_uuid = ob.request_uuid 
            left join payroll.vw_requests_details_of_ot ot on a.request_uuid = ot.request_uuid
            left join payroll.vw_employees emp_requester on a.requested_by = emp_requester.ess_user_name
            where a.is_cancelled = false
            `;
            const res = await db.query(qry)
            
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}