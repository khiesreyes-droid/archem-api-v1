const db = require('../../../../database');
const moment = require('moment');
const { SelectObjectKeys } = require('../../../../utils/utils');
const { InsertUpdateApprovers } = require('../../../payroll_helpers/requests');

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
    SaveObRequest: async(req, response, next) => {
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
            
            const ob = SelectObjectKeys(params, ['request_uuid','actual_start_date','actual_end_date','start_time','end_time'])
            const qryOB = sql.replaceInto('payroll.requests_for_ob', ob,  { request_uuid: `uuid_to_bin('${params.request_uuid}',1)` });
            
            await conn.query(qryRequests.text, qryRequests.values);
            await conn.query(qryOB.text, qryOB.values);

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