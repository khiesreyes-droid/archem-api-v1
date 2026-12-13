const db = require('../../../../database');
const moment = require('moment');
const { SelectObjectKeys } = require('../../../../utils/utils');
const { GetEmployeeApproversFieldForRequest, InsertUpdateApprovers } = require('../../../payroll_helpers/requests');

module.exports = {
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res }) 
        } catch (err) {
            next(err);
        }
    },
    GetOverTimeRequestDetails: async(request, response, next) => {
        try {
            const { request_uuid } = request.query;
            const qry = `select 
                            effective_date, 
                            ot_start_time, 
                            ot_end_time
                        from payroll.requests_for_overtime
                        where request_uuid = uuid_to_bin(?,1);
                        `;

            const res = await db.query(qry, [request_uuid]);
            return response.json({details: res[0]});
        } catch (err) {
            next(err);
        }
    },
    SaveOvertimeRequest: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator');
            const requests = SelectObjectKeys(params, ['request_uuid', 'employee_uuid', 'request_type_code', 'request_status_code', 'remarks', 'requested_by']);
            const qryRequests = sql.replaceInto('payroll.requests', requests,
                                    { request_uuid: `uuid_to_bin('${params.request_uuid}',1)`, 
                                     employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)`
                                    }
                                  );
            
            const ot = SelectObjectKeys(params, ['request_uuid','effective_date','ot_start_time','ot_end_time','total_hours'])
            const qryOT = sql.replaceInto('payroll.requests_for_overtime', ot,  { request_uuid: `uuid_to_bin('${params.request_uuid}',1)` });

            await conn.query(qryRequests.text, qryRequests.values);
            await conn.query(qryOT.text, qryOT.values);
            await InsertUpdateApprovers({ conn, request_type_code: params.request_type_code, request_uuid: params.request_uuid, employee_uuid: params.employee_uuid });
            
            await conn.commit();
            await conn.release(); 
            return response.json(true);
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
}