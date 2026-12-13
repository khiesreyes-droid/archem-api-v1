const db = require('../../../../database');
const { GenerateUUUID, isEmptyNullOrUndefined } = require('../../../../utils/utils');

module.exports = {
    GetScheduleDetails: async(request, response, next) => {
        try {
            const { schedule_uuid } = request.query;
            const qry = `
            SELECT  
                s.schedule_name,
                s.is_default_schedule,
                case WHEN s.sun_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vsun.shift_name 
                END AS sun,
                case WHEN s.mon_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vmon.shift_name 
                END AS mon,
                case WHEN s.tue_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vtue.shift_name 
                END AS tue,
                case WHEN s.wed_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vwed.shift_name 
                END AS wed,
                case WHEN s.thu_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vthu.shift_name 
                END AS thu,
                case WHEN s.fri_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vfri.shift_name 
                END AS fri,
                case WHEN s.sat_is_rest_day = 1 THEN 'Rest day'
                    ELSE  vsat.shift_name 
                END AS sat
            FROM payroll.schedules s 
            LEFT JOIN payroll.vw_shifts vsun ON s.sun_shift_uuid = vsun.shift_uuid
            LEFT JOIN payroll.vw_shifts vmon ON s.mon_shift_uuid = vmon.shift_uuid
            LEFT JOIN payroll.vw_shifts vtue ON s.tue_shift_uuid = vtue.shift_uuid
            LEFT JOIN payroll.vw_shifts vwed ON s.wed_shift_uuid = vwed.shift_uuid
            LEFT JOIN payroll.vw_shifts vthu ON s.thu_shift_uuid = vthu.shift_uuid
            LEFT JOIN payroll.vw_shifts vfri ON s.fri_shift_uuid = vfri.shift_uuid
            LEFT JOIN payroll.vw_shifts vsat ON s.sat_shift_uuid = vsat.shift_uuid 
            WHERE schedule_uuid = uuid_to_bin(?,1);
            `;
    
            const res = await db.query(qry, [schedule_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetScheduleDetailsForEditing: async(request, response, next) => {
        try {
            const { schedule_uuid } = request.query;
            const qry = `
            SELECT
                schedule_name,
                days_of_the_week,
                is_default_schedule,
                bin_to_uuid(sun_shift_uuid,1) as sun_shift_uuid, 
                bin_to_uuid(mon_shift_uuid,1) as mon_shift_uuid, 
                bin_to_uuid(tue_shift_uuid,1) as tue_shift_uuid, 
                bin_to_uuid(wed_shift_uuid,1) as wed_shift_uuid, 
                bin_to_uuid(thu_shift_uuid,1) as thu_shift_uuid, 
                bin_to_uuid(fri_shift_uuid,1) as fri_shift_uuid, 
                bin_to_uuid(sat_shift_uuid,1) as sat_shift_uuid
            FROM payroll.schedules
            WHERE schedule_uuid = uuid_to_bin(?,1);
            `;
    
            const res = await db.query(qry, [schedule_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
            select bin_to_uuid(shift_uuid,1) AS shift_uuid, shift_name, shift_details, grace_period_minutes, break_time FROM payroll.vw_shifts where is_cancelled = FALSE;
            select * FROM payroll.vw_employees where is_cancelled = false;
            `
            const res = await db.query(qry);
            return response.json({ shifts: res[0] });
        } catch (err) {
            next(err);
        }
    },
    SaveSchedule: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            conn = await db.connection();
            await conn.beginTransaction();

            const uuid = params.schedule_uuid === null ? GenerateUUUID() : params.schedule_uuid;

            const sql = require('../../../../sql-query-generator'); 
            let func = { schedule_uuid: `uuid_to_bin('${uuid}',1)`};
            func.sun_shift_uuid = isEmptyNullOrUndefined(params.sun_shift_uuid) ? null : `uuid_to_bin('${params.sun_shift_uuid}',1)`;
            func.mon_shift_uuid = isEmptyNullOrUndefined(params.mon_shift_uuid) ? null : `uuid_to_bin('${params.mon_shift_uuid}',1)`;
            func.tue_shift_uuid = isEmptyNullOrUndefined(params.tue_shift_uuid) ? null : `uuid_to_bin('${params.tue_shift_uuid}',1)`;
            func.wed_shift_uuid = isEmptyNullOrUndefined(params.wed_shift_uuid) ? null : `uuid_to_bin('${params.wed_shift_uuid}',1)`;
            func.thu_shift_uuid = isEmptyNullOrUndefined(params.thu_shift_uuid) ? null : `uuid_to_bin('${params.thu_shift_uuid}',1)`;
            func.fri_shift_uuid = isEmptyNullOrUndefined(params.fri_shift_uuid) ? null : `uuid_to_bin('${params.fri_shift_uuid}',1)`;
            func.sat_shift_uuid = isEmptyNullOrUndefined(params.sat_shift_uuid) ? null : `uuid_to_bin('${params.sat_shift_uuid}',1)`;

            const qry = sql.replaceInto('payroll.schedules', params, func);

            if (params.is_default_schedule) {
                await conn.query('update payroll.schedules set is_default_schedule = false where is_cancelled = false;')
            }
            await conn.query(qry.text, qry.values);
            await conn.commit();
            await conn.release(); 
            return response.json({uuid });
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    GetAllSchedules: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `SELECT bin_to_uuid(schedule_uuid,1) AS schedule_uuid, schedule_name, is_default_schedule FROM payroll.schedules s WHERE s.is_cancelled = FALSE;`;
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveDeleteSchedule: async(req, response, next) => {
        try {
            const { schedule_uuid, cancelled_by } = req.body;
                        
            await db.query('update payroll.schedules set is_cancelled = true, cancelled_by = ?, cancelled_date = now() where schedule_uuid = uuid_to_bin(?,1)', 
                            [cancelled_by, schedule_uuid]);
             
            return response.json(true);
        } catch (err) { 
            next(err);
        }
    },
}