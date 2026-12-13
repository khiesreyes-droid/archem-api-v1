const db = require('../../../../database');
const { NullIfEmpty } = require('../../../../utils');
const { isEmptyNullOrUndefined, RemoveObjectKeys } = require('../../../../utils/utils');

module.exports = {
    GetLeaveTypeDetails: async(request, response, next) => {
        try {
            const {leavetypecode} = request.query;
            const qry = `SELECT
                            leave_type_code,
                            leave_type_name,
                            is_payable,
                            is_leave_credit_required
                        FROM payroll.master_leave_types
                        where leave_type_code = ?
                            and is_cancelled = false;`
            
            const res = await db.query(qry, [leavetypecode]);
            return response.json({ details: res[0] });
        } catch (err) {
            next(err);
        }
    },
    LeaveTypeGetList: async(request, response, next) => {
        try {
            const params = request.query;
            
            const qry = `
            SELECT
                leave_type_code,
                leave_type_name,
                is_payable,
                is_leave_credit_required,
                entered_by,
                date_entered,
                is_cancelled,
                date_cancelled,
                cancelled_by
            FROM payroll.master_leave_types
            WHERE is_cancelled = false;
            `;
            const res = await db.query(qry);
            
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveLeaveType: async(request, response, next) => {
        try {
            const params = request.body;
            const qryParams = RemoveObjectKeys(params, ['leavetypecode']);
            const sql = require('../../../../sql-query-generator');
            let qry = '';
            if (!isEmptyNullOrUndefined(params.leavetypecode)) {
                qry = sql.update("payroll.master_leave_types",qryParams).where({leave_type_code: params.leavetypecode, is_cancelled: false});
            } else {
                qry = sql.replaceInto("payroll.master_leave_types", qryParams); 
            }

            console.log(qry.text);
            await db.query(qry.text, qry.values);
            return response.json();
        } catch (err) {
            next(err);
        }
    },
}