const db = require('../../../../database');
const moment = require('moment');
const { GenerateQueryFieldsAndParameters } = require('../../../../helpers/SaveTable');

module.exports = {
    GetMasterTable: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `select bin_to_uuid(employee_uuid,1) as employee_uuid, full_name, employee_id FROM payroll.vw_employees where is_cancelled = false order by full_name;`
            const res = await db.query(qry);
            return response.json({employees: res});
        } catch (err) {
            next(err);
        }
    },
    CheckWithPreviousUploadsBefore_save: async(request, response, next) => {
        try {
            const { date_from, date_to, is_all_employee, employee_ids } = request.body;

            let filterEmployees = [];
            if (!is_all_employee) {
                let _employees = Array.isArray(employee_ids) ? employee_ids : [employee_ids];
                for (let empuuid of _employees) {
                    filterEmployees.push(`(employee_uuid = uuid_to_bin('${empuuid}',1))`);
                }
            }
            const res = await db.query(`
            with cte_loaded_dates as
            (
                select distinct work_date 
                from payroll.employee_dtr 
                where work_date >= ? and work_date <= ? 
                    ${filterEmployees.length > 0 ? `and (${filterEmployees.join(' or ')})` : ''}
                order by work_date
            )
            select group_concat(date_format(work_date, '%d-%b-%y') separator ', ') as work_date
            from  cte_loaded_dates `, [date_from, date_to]);
                        
            return response.json({ dates_already_uploaded: res[0].work_date });
        } catch (err) {
            next(err);
        }
    },
    UploadTimeInsFromCSV: async(request, response, next) => {
        let conn = null;
        try {
            const { time_ins, upload_by, date_from, date_to, is_all_employee, employee_uuids, employee_ids } = request.body;

            let filterEmployeeUuid = [], filterEmployeeId = [];
            if (!is_all_employee) {
                let _employees = Array.isArray(employee_uuids) ? employee_uuids : [employee_uuids];
                for (let empuuid of _employees) {
                    filterEmployeeUuid.push(`(employee_uuid = uuid_to_bin('${empuuid}',1))`);
                }

                _employees = Array.isArray(employee_ids) ? employee_ids : [employee_ids];
                for (let empid of _employees) {
                    filterEmployeeId.push(`(employee_id = ${empid})`);
                }
            }

            conn = await db.connection();
            await conn.beginTransaction();
            const _uploadTime = moment().format("YYYY-MM-DD HH:mm:ss");

            let qryDelete = `delete from payroll.uploaded_time_logs where work_date >= ? and work_date <= ? ${filterEmployeeId.length > 0 ? `and (${filterEmployeeId.join(' or ')})` : ''}`;
            await conn.query(qryDelete, [date_from, date_to]);
            for (const timeIn of time_ins) {
                const scriptGenerated = GenerateQueryFieldsAndParameters({ params: timeIn, excludeFields: ['inout_uuid','week_day','week_date','type']  });
                const qry = `insert into payroll.uploaded_time_logs set ` + scriptGenerated.sql + ', upload_time = ?, upload_by = ?';
                let qryParams =  scriptGenerated.sqlParamValues;
                qryParams.push(_uploadTime);
                qryParams.push(upload_by);

                const resIns = await conn.query(qry,qryParams);
                const a = resIns;
            }
            
            qryDelete = `delete from payroll.employee_dtr where work_date >= ? and work_date <= ? ${filterEmployeeUuid.length > 0 ? `and (${filterEmployeeUuid.join(' or ')})` : ''}`;

            await conn.query(qryDelete, [date_from, date_to]);
            await conn.query('call payroll.sp_process_uploaded_csv_time_ins(?,?)', [date_from, date_to]);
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