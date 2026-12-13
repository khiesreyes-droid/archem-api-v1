const db = require('../../../../database');
const moment = require('moment');
const { SelectObjectKeys, isEmptyNullOrUndefined, GenerateUUUID } = require('../../../../utils/utils');
const { GetEmployeeApproversFieldForRequest, InsertUpdateApprovers } = require('../../../payroll_helpers/requests');

module.exports = { 
    SaveApproveRequests: async(req, response, next) => {
        let conn = null;
        try {
            const { request_uuids, approved_by } = req.body;
            let requestUuids = request_uuids;
            if (!Array.isArray(request_uuids)) {
                requestUuids = [request_uuids];
            }

            conn = await db.connection();
            await conn.beginTransaction();

            for (let request_uuid of requestUuids) {
                // const qry = `update payroll.requests set request_status_code = 'A' where request_uuid = uuid_to_bin(?,1);`;
                // await conn.query(qry, [request_uuid]);

                await conn.query(`call payroll.sp_request_approve(?,?);`, [request_uuid, approved_by]);
            } 
            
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
    SaveBatchCancelRequests: async(req, response, next) => {
        let conn = null;
        try {
            const { request_uuids, cancelled_by } = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator'); 
            for (let req_uuid of request_uuids) {
                const qry = `update payroll.requests set is_cancelled = true, date_cancelled = now(), cancelled_by = ? where request_uuid = uuid_to_bin(?,1)`;
                await conn.query(qry, [cancelled_by, req_uuid]);
            } 
            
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
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select employee_uuid_text as employee_uuid, full_name, employee_id from payroll.vw_employees where is_cancelled = false order by full_name;
            select bin_to_uuid(shift_uuid, 1) as shift_uuid, shift_name, shift_start, shift_end from payroll.shifts where is_cancelled = false;
            select leave_type_code, leave_type_name from payroll.master_leave_types where is_cancelled = false order by leave_type_name;
            select by_day_code, by_day_name from payroll.master_leave_types_by_day;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res[0], shifts: res[1], leave_types: res[2], by_day: res[3] }) 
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
    GetTimeSheetRequestDetails: async(request, response, next) => {
        try {
            const {employee_uuid, work_date, request_type} = request.query;
            let qry = '';
            let qryParams = [];
            let results = {}, res = null;
            switch (request_type) {
                case 'timecorrection':
                    qry = `call payroll.sp_timings_edit(?,?)`;
                    qryParams = [employee_uuid, work_date];
                    res = await db.query(qry, qryParams);
                    result = res[0][0];
                    break;
            
                case 'shiftchange':
                    qry = `
                        SELECT
                            bin_to_uuid(a.employee_uuid,1) as employee_uuid,
                            a.work_date,
                            a.full_name, 
                            bin_to_uuid(s.shift_uuid, 1) as shift_uuid, s.shift_name, 
                            payroll.fn_display_long_datetime(payroll.fn_concat_date_and_time(a.work_date, s.shift_start), 0) as shift_start_date_time,
                            payroll.fn_display_long_datetime(payroll.fn_get_shift_end_date_time(a.work_date, s.shift_uuid), 0) as shift_end_date_time,
                            a.is_rest_day,
                            s.shift_start,
                            s.shift_end,
                            a.work_date as attendance_start_date,
                            a.work_date as attendance_end_date
                        FROM payroll.vw_employee_assigned_shift_per_day a
                        LEFT JOIN payroll.shifts s ON a.shift_uuid = s.shift_uuid
                        WHERE a.employee_uuid = uuid_to_bin(?,1)
                            and a.work_date = ?
                        `;
                    qryParams = [employee_uuid, work_date];
                    res = await db.query(qry, qryParams);
                    result = res[0];
                    break;
            }
     
            return response.json(result);
        } catch (err) {
            next(err);
        }
    }, 
    GetRequestDetails: async(request, response, next) => {
        try {
            const { request_uuid } = request.query;
            const rowsRequest = await db.query(`
            SELECT 
                bin_to_uuid(a.employee_uuid,1) as employee_uuid, 
                b.full_name, 
                a.request_type_code, 
                a.request_status_code, 
                a.remarks,
                CONCAT_WS(' / ', app.main_approver, app.alternate_approver) AS approvers
            from payroll.requests a 
            inner join payroll.vw_employees b on a.employee_uuid = b.employee_uuid 
            LEFT JOIN payroll.vw_requests_approval app ON a.request_uuid = app.request_uuid
            WHERE a.request_uuid = uuid_to_bin(?,1)`, [request_uuid]);

            let qryDetails = '';
            switch (rowsRequest[0].request_type_code.toLowerCase()) {
                case 'ot':
                    qryDetails = 'select effective_date, ot_start_time,ot_end_time,total_hours from payroll.requests_for_overtime where request_uuid = uuid_to_bin(?,1)';
                    break;
                case 'ob':
                    qryDetails = `select actual_start_date,actual_end_date,
                                    payroll.fn_concat_date_and_time(actual_start_date, start_time) as start_time,
                                    case when timediff(end_time, start_time) < 0 
                                        then payroll.fn_concat_date_and_time(date_add(actual_start_date, interval 1 day), end_time)
                                        else payroll.fn_concat_date_and_time(actual_start_date, end_time)
                                    end as end_time
                                from payroll.requests_for_ob where request_uuid = uuid_to_bin(?,1)`; 
                    break;
                case 'sc':
                    qryDetails = `select   
                                    a.attendance_start_date as work_date,
                                    a.attendance_start_date,
                                    a.attendance_end_date, 
                                    bin_to_uuid(a.shift_uuid,1) as shift_uuid,
                                    payroll.fn_display_long_datetime(payroll.fn_concat_date_and_time(a.attendance_start_date, s.shift_start), 0) as shift_start_date_time,
                                    payroll.fn_display_long_datetime(payroll.fn_get_shift_end_date_time(a.attendance_start_date, s.shift_uuid), 0) as shift_end_date_time,
                                    s.shift_start,
                                    s.shift_end
                                 from payroll.requests req
                                 inner join payroll.requests_for_shift_change a on a.request_uuid = req.request_uuid
                                 inner join payroll.shifts s on a.shift_uuid = s.shift_uuid
                                 inner join payroll.vw_employees e on req.employee_uuid = e.employee_uuid
                                 where req.request_uuid = uuid_to_bin(?,1)`;  
                    break;
                case 'loa':
                    qryDetails = 'select leave_start_date,leave_end_date,leave_type_code,by_day_code from payroll.requests_for_leave where request_uuid = uuid_to_bin(?,1)'; 
                    break;
                case 'out':
                    qryDetails = 'select effective_date,start_time,end_time,total_hours from payroll.requests_for_undertime where request_uuid = uuid_to_bin(?,1)';
                    break;
                case 'tc':
                    qryDetails = 'select effective_date,start_time,end_time,total_hours from payroll.requests_for_time_correction where request_uuid = uuid_to_bin(?,1)';
                    break;   
                case 'fts':
                    qryDetails = 'select attendance_date, time_entry_type,attendance_time from payroll.requests_for_fts where request_uuid = uuid_to_bin(?,1)';
                    break;   
                default:
                    break;
            }

            const rowDetails = await db.query(qryDetails, [request_uuid]);
            return response.json({...rowsRequest[0], ...rowDetails[0] });
        } catch (err) {
            next(err);
        }
    },
    SaveEmployeeDynamicRequest: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator');
            const requests = SelectObjectKeys(params, ['request_uuid', 'employee_uuid', 'request_type_code', 'request_status_code', 'remarks', 'requested_by']);

            const _uuid = isEmptyNullOrUndefined(params.request_uuid) ? GenerateUUUID() : params.request_uuid;
            const qryRequest = sql.replaceInto('payroll.requests', requests,
                                    {   request_uuid: `uuid_to_bin('${_uuid}',1)`, 
                                        employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)`
                                    });

            let qryDetails = null;
            switch (params.request_type_code.toLowerCase()) {
                case 'ot':
                    const ot = SelectObjectKeys(params, ['request_uuid','effective_date','ot_start_time','ot_end_time','total_hours'])
                    qryDetails = sql.replaceInto('payroll.requests_for_overtime', ot,  { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'ob':
                    const ob = SelectObjectKeys(params, ['request_uuid','actual_start_date','actual_end_date','start_time','end_time'])
                    qryDetails = sql.replaceInto('payroll.requests_for_ob', ob,  { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'sc':
                    const sc = SelectObjectKeys(params, ['request_uuid','attendance_start_date','attendance_end_date','shift_uuid'])
                    qryDetails = sql.replaceInto('payroll.requests_for_shift_change', sc, { request_uuid: `uuid_to_bin('${_uuid}',1)`, shift_uuid: `uuid_to_bin('${params.shift_uuid}',1)` });
                    break;
                case 'loa':
                    const loa = SelectObjectKeys(params, ['request_uuid','leave_start_date','leave_end_date','leave_type_code', 'by_day_code'])
                    qryDetails = sql.replaceInto('payroll.requests_for_leave', loa, { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'out':
                    const out = SelectObjectKeys(params, ['request_uuid','effective_date','start_time','end_time','total_hours'])
                    qryDetails = sql.replaceInto('payroll.requests_for_undertime', out,  { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'tc':
                    const tc = SelectObjectKeys(params, ['request_uuid','effective_date','start_time','end_time','total_hours'])
                    qryDetails = sql.replaceInto('payroll.requests_for_time_correction', tc,  { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'fts':
                    const fts = SelectObjectKeys(params, ['request_uuid','attendance_date','time_entry_type','attendance_time'])
                    qryDetails = sql.replaceInto('payroll.requests_for_fts', fts,  { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                case 'rc':
                    const rc = SelectObjectKeys(params, ['request_uuid','attendance_start_date','attendance_end_date','is_rest_day']);
                    qryDetails = sql.replaceInto('payroll.requests_for_restday_change', rc, { request_uuid: `uuid_to_bin('${_uuid}',1)` });
                    break;
                default:
                    break;
            }        
            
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