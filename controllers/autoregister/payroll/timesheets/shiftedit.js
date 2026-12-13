const db = require('../../../../database');
const { GenerateUUUID, SelectObjectKeys } = require('../../../../utils/utils');
const { InsertUpdateApprovers } = require('../../../payroll_helpers/requests');

module.exports = {
    GetMasterTable: async(request, response, next) => {
        try {
            const { work_date } = request.query;
            const qry = `
            select bin_to_uuid(shift_uuid, 1) as shift_uuid, 
                shift_name, 
                payroll.fn_display_long_datetime(payroll.fn_concat_date_and_time('${work_date}', s.shift_start), 0)  as shift_start_date_time,
                payroll.fn_display_long_datetime(payroll.fn_get_shift_end_date_time('${work_date}', s.shift_uuid), 0)  as shift_end_date_time 
            from payroll.shifts s where is_cancelled = false;
            `;
    
            const res = await db.query(qry);
            return response.json({shifts: res});
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeShiftForTheDay: async(request, response, next) => {
        try {
            const {employee_uuid, work_date} = request.query;
            const qry = `
            SELECT
                a.full_name, 
                bin_to_uuid(s.shift_uuid, 1) as shift_uuid, s.shift_name, 
                payroll.fn_display_long_datetime(payroll.fn_concat_date_and_time('${work_date}', s.shift_start), 0) as shift_start_date_time,
                payroll.fn_display_long_datetime(payroll.fn_get_shift_end_date_time('${work_date}', s.shift_uuid), 0) as shift_end_date_time 
            FROM payroll.vw_employee_assigned_shift_per_day a
            LEFT JOIN payroll.shifts s ON a.shift_uuid = s.shift_uuid
            WHERE a.employee_uuid = uuid_to_bin(?,1)
                and a.work_date = ?
            `
    
            const res = await db.query(qry, [employee_uuid, work_date]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    SaveEditedShift: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator'); 
            const requests = SelectObjectKeys(params, ['request_uuid','employee_uuid', 'request_type_code', 'request_status_code', 'remarks', 'requested_by']);
            const _uuid = GenerateUUUID();

            const qryRequest = sql.replaceInto('payroll.requests', requests,
                                    {   request_uuid: `uuid_to_bin('${_uuid}',1)`, 
                                        employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)`
                                    });
            
            const sc = SelectObjectKeys(params, ['request_uuid','attendance_start_date','attendance_end_date','shift_uuid'])
            const qryDetails = sql.replaceInto('payroll.requests_for_shift_change', sc, { request_uuid: `uuid_to_bin('${_uuid}',1)`, shift_uuid: `uuid_to_bin('${params.shift_uuid}',1)` });
            
            await conn.query(qryRequest.text, qryRequest.values);
            await conn.query(qryDetails.text, qryDetails.values);
            await InsertUpdateApprovers({ conn, request_type_code: params.request_type_code, request_uuid: _uuid, employee_uuid: params.employee_uuid });
                        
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