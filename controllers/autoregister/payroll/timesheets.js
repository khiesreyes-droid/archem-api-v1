const db = require('../../../database');

module.exports = {
    GetAllTimeSheets: async(request, response, next) => {
        try {
            const { from, to } = request.query;
            const qry = `CALL payroll.sp_timesheets_get_all(?,?)`;
    
            const res = await db.query(qry, [from, to]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
}