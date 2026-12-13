const db = require('../../../../database');
const moment = require('moment');
const { GenerateQueryFieldsAndParameters } = require('../../../../helpers/SaveTable');

module.exports = {
    GetPayrollSettings: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `SELECT 
                            payroll.fn_display_date(start_date) AS start_date,
                            payroll.fn_display_date(end_date) AS end_date
                        FROM payroll.payroll_periods
                        WHERE is_locked = false;`
            const res = await db.query(qry);
            return response.json({settings: res[0]});
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            select bin_to_uuid(employee_uuid,1) as employee_uuid, full_name from payroll.employees_personal_info order by full_name;
            `;
            
            const res = await db.query(qry);
            return response.json({ employees: res});
        } catch (err) {
            next(err);
        }
    },
    DailyTimeRecordGetDetails: async(request, response, next) => {
        try {
            const { employee_uuid, date_from, date_to } = request.query;
            
            const res = await db.query('call payroll.sp_daily_time_record(?,?,?)', [employee_uuid, date_from, date_to]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    DailyTimeRecordGetRawData: async(request, response, next) => {
        try {
            const { employee_uuid, date_from, date_to } = request.query;

            const qry = `
            SELECT 
                bin_to_uuid(upload_uuid,1) as upload_uuid, 
                payroll.fn_display_date(work_date) AS work_date, 
                DATE_FORMAT(work_date, '%a') AS week_day, 
                payroll.fn_display_long_datetime(time_in_out,1) as punch_time, 
                case when is_time_in = 1 then 'In' else 'Out' end as time_in_out, 
                raw_data, 
                payroll.fn_display_long_datetime(upload_time,1) as upload_time, 
                upload_by 
            FROM payroll.uploaded_time_logs a
            INNER JOIN payroll.vw_employees ve ON a.employee_id = ve.employee_id
            where ve.employee_uuid = uuid_to_bin(?,1)
                AND a.work_date between ? and ?;
            `

            const res = await db.query(qry, [employee_uuid, date_from, date_to]);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}