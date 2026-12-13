const db = require('../../../../database');

module.exports = { 
    GetRequestsListMasterTables: async(request, response, next) => {
        try {
            // const params = request.query;
            const qry = `
            select request_status_code, request_status_name from payroll.master_requests_status;
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false;
            select request_type_code, request_type_name, url_name from payroll.master_request_types;
            SELECT start_date, end_date from payroll.payroll_periods; 
            `
            
            const res=  await db.query(qry);
            return response.json({ leave_status: res[0], employees: res[1], request_types: res[2], current_payroll_period: res[3][0] });
        } catch (err) {
            next(err);
        }
    },
    GetRequestsList: async(request, response, next) => {
        try {
            const { from, to, request_type, status } = request.query;
            const qry = `
            select a.request_uuid_text as request_uuid,
                emp.full_name,
                rt.request_type_name,
                st.request_status_name,
                b.effective_date,
                b.in_out_hours,
                a.remarks,
                emp_requester.full_name as entered_by,
                payroll.fn_display_datetime(a.date_requested, 1) as date_requested
            from payroll.requests a
            inner join payroll.vw_request_details b on a.request_uuid = b.request_uuid
            inner join payroll.vw_employees emp on a.employee_uuid = emp.employee_uuid
            inner join payroll.master_request_types rt on a.request_type_code = rt.request_type_code
            inner join payroll.master_requests_status st on a.request_status_code = st.request_status_code
            left join payroll.vw_employees emp_requester on a.requested_by = emp_requester.ess_user_name
            where a.is_cancelled = false
                and (
                        b.effective_from <= ? and b.effective_to >= ?
                    )
            `;
            const res = await db.query(qry, [to, from]);
            
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}