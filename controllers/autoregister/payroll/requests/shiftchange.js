const db = require('../../../../database');
const moment = require('moment');
const { SelectObjectKeys } = require('../../../../utils/utils');
const { InsertUpdateApprovers, SaveRequestsAndApprovers } = require('../../../payroll_helpers/requests');

module.exports = {
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false;
            select bin_to_uuid(work_schedule_uuid, 1) as work_schedule_uuid, schedule_name from payroll.work_schedules where is_cancelled = false;
            select bin_to_uuid(shift_uuid, 1) as shift_uuid, 
                shift_name, 
                s.shift_start,
                s.shift_end
            from payroll.shifts s where is_cancelled = false;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res[0], work_schedule: res[1], shifts: res[2] }) 
        } catch (err) {
            next(err);
        }
    },
    SaveShiftChangeRequest: async(request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator');

            await SaveRequestsAndApprovers({ conn, params }); 
            const sc = SelectObjectKeys(params, ['request_uuid','attendance_start_date','attendance_end_date','work_schedule_uuid'])
            const qrySC = sql.replaceInto('payroll.requests_for_shift_change', sc, { request_uuid: `uuid_to_bin('${params.request_uuid}',1)`, work_schedule_uuid: `uuid_to_bin('${params.work_schedule_uuid}',1)` });
            await conn.query(qrySC.text, qrySC.values);
                    
            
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