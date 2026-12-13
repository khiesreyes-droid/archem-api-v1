const db = require('../../../../database');

module.exports = {
    GetBasicPayAdjustmentDetails: async(request, response, next) => {
        try {
            const { basic_pay_adjustments_uuid } = request.query;
            const qry = `
            SELECT  
                ebpa.basic_salary, 
                ebpa.effective_date, 
                ebpa.reason_for_adjustment
            FROM payroll.employee_basic_pay_adjustments ebpa
            WHERE ebpa.basic_pay_adjustments_uuid = uuid_to_bin(?,1);
            `
    
            const res = await db.query(qry, [basic_pay_adjustments_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetAllBasicPayAdjustmentsOfEmployee: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            
            const qry = `
            SELECT 
                bin_to_uuid(ebpa.basic_pay_adjustments_uuid,1) as basic_pay_adjustments_uuid, 
                ebpa.basic_salary, 
                payroll.fn_display_date(ebpa.effective_date) AS effective_date, 
                ebpa.reason_for_adjustment, 
                ebpa.entered_by, 
                payroll.fn_display_datetime(ebpa.date_entered, 1) AS date_entered
            FROM payroll.employee_basic_pay_adjustments ebpa
            WHERE ebpa.employee_uuid = uuid_to_bin(?,1);
            `;

            const res = await db.query(qry, [employee_uuid]);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveBasicPayAdjustment: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator');

            const qry = `call payroll.sp_employee_payroll_info_save_basic_salary(?,?,?,?,?)`;
            const qryParams = [params.employee_uuid, params.basic_salary, params.effective_date, params.reason_for_adjustment, params.entered_by];
            
            await conn.query(qry, qryParams);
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