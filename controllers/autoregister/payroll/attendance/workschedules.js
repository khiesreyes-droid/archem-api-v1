const db = require('../../../../database');

module.exports = {
    GetWorkScheduleDetailsForEditing: async(request, response, next) => {
        try {
            const { work_schedule_uuid } = request.query;
    
            const qry = `
            SELECT  
                schedule_name,
                is_default_schedule,
                is_fixed, days_of_the_week, sun_is_rest_day, 
                sun_from, sun_to, sun_flexi_hour, sun_flexi_min,  
                mon_is_rest_day, mon_from, mon_to, mon_flexi_hour, mon_flexi_min, 
                tue_is_rest_day, tue_from, tue_to, tue_flexi_hour, tue_flexi_min,
                wed_is_rest_day, wed_from, wed_to, wed_flexi_hour, wed_flexi_min,
                thu_is_rest_day, thu_from, thu_to, thu_flexi_hour, thu_flexi_min,
                fri_is_rest_day, fri_from, fri_to, fri_flexi_hour, fri_flexi_min,
                sat_is_rest_day, sat_from, sat_to, sat_flexi_hour, sat_flexi_min,
                grace_period_minutes, break_is_flexi, break_hour, break_minute, break_is_paid, break_start, break_end 
            FROM payroll.work_schedules
            where work_schedule_uuid = uuid_to_bin(?,1)`;
            const res = await db.query(qry, [work_schedule_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetWorkScheduleDetails: async(request, response, next) => {
        try {
            const {work_schedule_uuid} = request.query;
    
            const qry = `
            SELECT
                bin_to_uuid(work_schedule_uuid,1) AS work_schedule_uuid,
                schedule_name,
                is_default_schedule,
                is_fixed,
                days_of_the_week,
                CASE WHEN sun_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(sun_from), ' - ', payroll.fn_display_readable_time(sun_to))
                     WHEN is_fixed = 0 THEN CONCAT(sun_flexi_hour, ' hours', CASE WHEN sun_flexi_min > 0 THEN CONCAT(', ', sun_flexi_min, ' minutes') ELSE '' END)
                END AS sunday,
                CASE WHEN mon_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(mon_from), ' - ', payroll.fn_display_readable_time(mon_to))
                     WHEN is_fixed = 0 THEN CONCAT(mon_flexi_hour, ' hours', CASE WHEN mon_flexi_min > 0 THEN CONCAT(', ', mon_flexi_min, ' minutes') ELSE '' END)
                END AS monday,
                CASE WHEN tue_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(tue_from), ' - ', payroll.fn_display_readable_time(tue_to))
                     WHEN is_fixed = 0 THEN CONCAT(tue_flexi_hour, ' hours', CASE WHEN tue_flexi_min > 0 THEN CONCAT(', ', tue_flexi_min, ' minutes') ELSE '' END)
                END AS tuesday,
                CASE WHEN wed_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(wed_from), ' - ', payroll.fn_display_readable_time(wed_to))
                     WHEN is_fixed = 0 THEN CONCAT(wed_flexi_hour, ' hours', CASE WHEN wed_flexi_min > 0 THEN CONCAT(', ', wed_flexi_min, ' minutes') ELSE '' END)
                END AS wednesday,
                CASE WHEN thu_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(thu_from), ' - ', payroll.fn_display_readable_time(thu_to))
                     WHEN is_fixed = 0 THEN CONCAT(thu_flexi_hour, ' hours', CASE WHEN thu_flexi_min > 0 THEN CONCAT(', ', thu_flexi_min, ' minutes') ELSE '' END)
                END AS thursday,
                CASE WHEN fri_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(fri_from), ' - ', payroll.fn_display_readable_time(fri_to))
                     WHEN is_fixed = 0 THEN CONCAT(fri_flexi_hour, ' hours', CASE WHEN fri_flexi_min > 0 THEN CONCAT(', ', fri_flexi_min, ' minutes') ELSE '' END)
                END AS friday,
                CASE WHEN sat_is_rest_day = 1 THEN 'Rest day'
                     WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(sat_from), ' - ', payroll.fn_display_readable_time(sat_to))
                     WHEN is_fixed = 0 THEN CONCAT(sat_flexi_hour, ' hours', CASE WHEN sat_flexi_min > 0 THEN CONCAT(', ', sat_flexi_min, ' minutes') ELSE '' END)
                END AS saturday,
                grace_period_minutes, 
                CASE WHEN break_hour > 0 OR break_minute > 0 THEN 
                    CONCAT(CASE WHEN break_is_paid = 1 THEN 'Paid ' ELSE 'Unpaid ' END, 
                           (IFNULL(break_hour,0) * 60) + IFNULL(break_minute,0), ' minutes',
                           CASE WHEN break_start IS NOT NULL THEN CONCAT(' between ', payroll.fn_display_readable_time(break_start), ' - ', payroll.fn_display_readable_time(break_end)) END
                    )
                else '' END AS break_time,
                break_minute,
                break_total_minutes,
                break_is_paid,
                break_start 
            FROM payroll.work_schedules
            where work_schedule_uuid = uuid_to_bin(?,1)`;
            const res = await db.query(qry, [work_schedule_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetAllWorkSchedule: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `SELECT bin_to_uuid(work_schedule_uuid,1) AS work_schedule_uuid, schedule_name, is_default_schedule FROM payroll.work_schedules WHERE is_cancelled = false order by schedule_name`;
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    }, 
    SaveWorkSchedule: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            conn = await db.connection();
            await conn.beginTransaction();

            const sql = require('../../../../sql-query-generator'); 
            const qry = sql.replaceInto('payroll.work_schedules', params, {
                work_schedule_uuid: `uuid_to_bin('${params.work_schedule_uuid}',1)`
            });

            if (params.is_default_schedule) {
                await conn.query('update payroll.work_schedules set is_default_schedule = false where is_cancelled = false;')
            }
            await conn.query(qry.text, qry.values);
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
    SaveDeleteWorkSchedule: async(req, response, next) => {
        try {
            const { work_schedule_uuid, cancelled_by } = req.body;
                        
            await db.query('update payroll.work_schedules set is_cancelled = true, cancelled_by = ?, cancelled_date = now() where work_schedule_uuid = uuid_to_bin(?,1)', 
                            [cancelled_by, work_schedule_uuid]);
             
            return response.json(true);
        } catch (err) { 
            next(err);
        }
    },
}