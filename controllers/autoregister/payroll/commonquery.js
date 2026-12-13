const db = require('../../../database');

module.exports = {
    GetCurrentPayrollPeriod: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `call payroll.sp_current_payroll_period();`;
    
            const res = await db.query(qry);
            return response.json({start_date: res[0][0].start_date, end_date: res[0][0].end_date});
        } catch (err) {
            next(err);
        }
    },
}