const db = require('../../../../database');

module.exports = {
    GetAllLeaveCreditsOfEmployee: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            
            const qry = `
            SELECT elc.leave_credit_uuid_text as leave_credit_uuid, mlt.leave_type_name, coalesce(elc.remaining_days, 'Unlimited') AS earned, 0 AS used, 0 as remaining_days
            FROM payroll.employee_leave_credits elc
            INNER JOIN payroll.master_leave_types mlt ON elc.leave_type_code = mlt.leave_type_code
            WHERE elc.employee_uuid = uuid_to_bin(?,1);
            `;

            const res = await db.query(qry, [employee_uuid]);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}