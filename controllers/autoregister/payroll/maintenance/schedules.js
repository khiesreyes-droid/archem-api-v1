const db = require('../../../../database');

module.exports = {
    GetScheduleDetails: async(request, response, next) => {
        try {
            const {scheduleid} = request.query;
            const qry = ` 
                SELECT
                    schedule_name,
                    bin_to_uuid(mon_shift_uuid,1) as mon_shift_uuid,
                    bin_to_uuid(mon_day_type_uuid,1) as mon_day_type_uuid,
                    bin_to_uuid(tue_shift_uuid,1) as tue_shift_uuid,
                    bin_to_uuid(tue_day_type_uuid,1) as tue_day_type_uuid,
                    bin_to_uuid(wed_shift_uuid,1) as wed_shift_uuid,
                    bin_to_uuid(wed_day_type_uuid,1) as wed_day_type_uuid,
                    bin_to_uuid(thu_shift_uuid,1) as thu_shift_uuid,
                    bin_to_uuid(thu_day_type_uuid,1) as thu_day_type_uuid,
                    bin_to_uuid(fri_shift_uuid,1) as fri_shift_uuid,
                    bin_to_uuid(fri_day_type_uuid,1) as fri_day_type_uuid,
                    bin_to_uuid(sat_shift_uuid,1) as sat_shift_uuid,
                    bin_to_uuid(sat_day_type_uuid,1) as sat_day_type_uuid,
                    bin_to_uuid(sun_shift_uuid,1) as sun_shift_uuid,
                    bin_to_uuid(sun_day_type_uuid,1) as sun_day_type_uuid
                FROM payroll.master_weekly_schedule
                where schedule_uuid = uuid_to_bin(?,1)
            `;
            const { validate: uuidValidate, v4: uuidv4 } = require('uuid')
            let id = scheduleid;
            if (!uuidValidate(scheduleid)){
                id = uuidv4();
            }
            const res = await db.query(qry, [id]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetScheduleList: async(request, response, next) => {
        try {
            const qry =`            
                select
                    bin_to_uuid(schedule_uuid,1) as schedule_uuid,
                    schedule_name,
                    case when a.mon_shift_uuid is null then 'Rest Day' else mon.shift_name end as mon,
                    case when a.tue_shift_uuid is null then 'Rest Day' else tue.shift_name end as tue,
                    case when a.wed_shift_uuid is null then 'Rest Day' else wed.shift_name end as wed,
                    case when a.thu_shift_uuid is null then 'Rest Day' else thu.shift_name end as thu,
                    case when a.fri_shift_uuid is null then 'Rest Day' else fri.shift_name end as fri,
                    case when a.sat_shift_uuid is null then 'Rest Day' else sat.shift_name end as sat,
                    case when a.sun_shift_uuid is null then 'Rest Day' else sun.shift_name end as sun
                from payroll.master_weekly_schedule a
                left join payroll.master_shifts mon on a.mon_shift_uuid = mon.shift_uuid
                left join payroll.master_shifts tue on a.tue_shift_uuid = tue.shift_uuid
                left join payroll.master_shifts wed on a.wed_shift_uuid = wed.shift_uuid
                left join payroll.master_shifts thu on a.thu_shift_uuid = thu.shift_uuid
                left join payroll.master_shifts fri on a.fri_shift_uuid = fri.shift_uuid
                left join payroll.master_shifts sat on a.sat_shift_uuid = sat.shift_uuid
                left join payroll.master_shifts sun on a.sun_shift_uuid = sun.shift_uuid
                where is_deleted = false;`
            
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
                select
                    bin_to_uuid(day_type_uuid,1) as day_type_uuid, 
                    day_type_name
                from payroll.master_day_type
                where is_deleted = false;

                select 
                    bin_to_uuid(shift_uuid,1) as shift_uuid, 
                    shift_name,
                    shift_start,
                    shift_end,
                    shift_break_start,
                    shift_break_end,
                    total_hours
                from payroll.master_shifts
                where is_cancelled = false;
            `
            const res = await db.query(qry);
            
            return response.json({ daytype: res[0], shifts: res[1]});
        } catch (err) {
            next(err);
        }
    },
    SaveSchedule: async(request, response, next) => {
        let conn = null;
        try {
            const { schedule_uuid, schedules:sched, entered_by } = request.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            
            const qry = ` 
                REPLACE INTO payroll.master_weekly_schedule
                SET
                    schedule_uuid = uuid_to_bin(?,1), 
                    schedule_name = ?, 
                    mon_shift_uuid = uuid_to_bin(?,1), 
                    mon_day_type_uuid = uuid_to_bin(?,1), 
                    tue_shift_uuid = uuid_to_bin(?,1),
                    tue_day_type_uuid = uuid_to_bin(?,1), 
                    wed_shift_uuid = uuid_to_bin(?,1), 
                    wed_day_type_uuid = uuid_to_bin(?,1), 
                    thu_shift_uuid = uuid_to_bin(?,1), 
                    thu_day_type_uuid = uuid_to_bin(?,1), 
                    fri_shift_uuid = uuid_to_bin(?,1), 
                    fri_day_type_uuid = uuid_to_bin(?,1), 
                    sat_shift_uuid = uuid_to_bin(?,1), 
                    sat_day_type_uuid = uuid_to_bin(?,1), 
                    sun_shift_uuid = uuid_to_bin(?,1), 
                    sun_day_type_uuid = uuid_to_bin(?,1), 
                    entered_by = ?
                ;
            `; 

            const qryParams = [
                  schedule_uuid
                , sched.schedule_name
                , sched.mon_shift_uuid
                , sched.mon_day_type_uuid 
                , sched.tue_shift_uuid
                , sched.tue_day_type_uuid
                , sched.wed_shift_uuid
                , sched.wed_day_type_uuid
                , sched.thu_shift_uuid
                , sched.thu_day_type_uuid
                , sched.fri_shift_uuid
                , sched.fri_day_type_uuid
                , sched.sat_shift_uuid
                , sched.sat_day_type_uuid
                , sched.sun_shift_uuid
                , sched.sun_day_type_uuid 
                , entered_by 
            ];

            await conn.query(qry, qryParams);
            
            
            await conn.commit();
            await conn.release(); 
            return response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
}