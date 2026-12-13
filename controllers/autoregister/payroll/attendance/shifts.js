const db = require('../../../../database');
const { GenerateUUUID } = require('../../../../utils/utils');

module.exports = {
    GetShiftDetailsForEditing: async(request, response, next) => {
        try {
            const {shift_uuid} = request.query;
    
            const qry = `
                SELECT 
                    shift_name,
                    is_fixed,
                    shift_start,
                    shift_end,
                    shift_flexi_hour,
                    shift_flexi_min, 
                    grace_period_minutes,
                    break_is_flexi,
                    break_hour,
                    break_minute, 
                    break_is_paid,
                    break_start,
                    break_end
                FROM payroll.shifts
                where shift_uuid = uuid_to_bin(?,1) 
            `;
            const res = await db.query(qry, [shift_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetShiftDetails: async(request, response, next) => {
        try {
            const {shift_uuid} = request.query;

            const qry = `
            
            SELECT
                shift_name,
                is_fixed,
                CASE  
                    WHEN is_fixed = 1 THEN CONCAT(payroll.fn_display_readable_time(shift_start), ' - ', payroll.fn_display_readable_time(shift_end))
                    WHEN is_fixed = 0 THEN CONCAT(shift_flexi_hour, ' hours', CASE WHEN shift_flexi_min > 0 THEN CONCAT(', ', shift_flexi_min, ' minutes') ELSE '' END)
                END AS shift_details,
                grace_period_minutes, 
                CASE WHEN break_hour > 0 OR break_minute > 0 THEN 
                    CONCAT(CASE WHEN break_is_paid = 1 THEN 'Paid ' ELSE 'Unpaid ' END, 
                        (IFNULL(break_hour,0) * 60) + IFNULL(break_minute,0), ' minutes',
                        CASE WHEN break_start IS NOT NULL THEN CONCAT(' between ', payroll.fn_display_readable_time(break_start), ' - ', payroll.fn_display_readable_time(break_end))
                            else ''
                        END
                    )
                else '' END AS break_time,
                break_minute,
                break_total_minutes,
                break_is_paid,
                break_start 
            FROM payroll.shifts
            where shift_uuid = uuid_to_bin(?,1) 
            `;
    
            const res = await db.query(qry, [shift_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetAllShifts: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `SELECT bin_to_uuid(shift_uuid,1) AS shift_uuid, shift_name FROM payroll.shifts  WHERE is_cancelled = false order by shift_name`;
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    }, 
    SaveShift: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            conn = await db.connection();
            await conn.beginTransaction(); 
            const uuid = params.shift_uuid === null ? GenerateUUUID() : params.shift_uuid;

            const sql = require('../../../../sql-query-generator'); 
            const qry = sql.replaceInto('payroll.shifts', params, {
                shift_uuid: `uuid_to_bin('${uuid}',1)`
            });

            const res = await conn.query(qry.text, qry.values);
            
            await conn.commit();
            await conn.release(); 
            return response.json({ uuid });
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    SaveDeleteShift: async(req, response, next) => {
        try {
            const { shift_uuid, cancelled_by } = req.body;
                        
            await db.query('update payroll.shifts set is_cancelled = true, cancelled_by = ?, cancelled_date = now() where shift_uuid = uuid_to_bin(?,1)', 
                            [cancelled_by, shift_uuid]);
             
            return response.json(true);
        } catch (err) { 
            next(err);
        }
    },
}