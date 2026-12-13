const db = require('../../../database');

module.exports = {
    SaveLockDate: async(req, response, next) => {
        try {
            const { lock_date } = req.body;
            const qry = `update settings set settings_value = ? where settings_name = 'lock_dates_until'`;
            await db.query(qry, [lock_date]);

            return response.json(true);
        } catch (err) {          
            next(err);
        }
    },
    GetCalendarDashboard: async(request, response, next) => {
        try {
            const {start, end} = request.query;
 
                const qry = `call archem.sp_dashboard_calendar(?,?)`;
                const qryParams = [start, end];

 
                const res = await db.query(qry, qryParams);
                response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetLockedDate: async(request, response, next) => {
        try { 
            const qry = `select settings_value from archem.settings where settings_name = 'lock_dates_until'`;
            const res = await db.query(qry);
            response.json({lockeddate: res[0].settings_value});
     
        } catch (err) {
            next(err);
        }
    },
}