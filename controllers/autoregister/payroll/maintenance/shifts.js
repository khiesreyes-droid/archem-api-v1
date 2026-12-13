const db = require('../../../../database');
const { NullIfEmpty } = require('../../../../utils');

module.exports = {
    urlprefix: 'payroll/maintenance/shifts',
    GetShiftDetail: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
                select shift_name, is_flexible, total_minutes_to_fulfill,
                    addtime(curdate(), shift_start) as shift_start, 
                    addtime(curdate(), shift_end) as shift_end, 
                    break_no_specific_time, break_time_total_minutes,
                    addtime(curdate(), shift_break_start) as shift_break_start, 
                    addtime(curdate(), shift_break_end) as shift_break_end, 
                    grace_period_minutes
                from payroll.master_shifts
                where shift_uuid = uuid_to_bin(?,1);
            `;
            const res = await db.query(qry, [params.shiftid]);
            
            response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetAllShifts: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
                select 
                    bin_to_uuid(shift_uuid,1) as shift_uuid, shift_name, is_flexible, total_minutes_to_fulfill,
                    shift_start, shift_end
                from payroll.master_shifts where is_cancelled = false;
            `;

            const res = await db.query(qry);
            response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveShift: async(request, response, next) => {
        try {
            const params = request.body;

            const qry = `
            replace into payroll.master_shifts SET
                  shift_uuid = ${(params.shift_uuid === -1 ? 'default' : "uuid_to_bin('" + params.shift_uuid + "',1)")}
                , shift_name = ?
                , is_flexible = ?
                , total_minutes_to_fulfill = ?
                , shift_start = ?
                , shift_end = ?
                , break_no_specific_time = ?
                , break_time_total_minutes = ?
                , shift_break_start = ?
                , shift_break_end = ?
                , grace_period_minutes = ?
                , entered_by = ?
                , date_entered = NOW();
            `;

            const qryParams = [params.shift_name, params.is_flexible, params.flexible_total_minutes, NullIfEmpty(params.shift_start), NullIfEmpty(params.shift_end),
                    params.break_time_no_specific_time, params.break_time_total_minutes, NullIfEmpty(params.break_start), NullIfEmpty(params.break_end), params.grace_period, params.entered_by
              ];
            
            await db.query(qry, qryParams);
            response.json(true);
        } catch (err) {
            next(err);
        }
    },
}