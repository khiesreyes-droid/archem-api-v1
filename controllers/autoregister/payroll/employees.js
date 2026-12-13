const db = require('../../../database');
const { GenerateSqlScriptAndValuesFromParams, GenerateQueryFieldsAndParameters } = require('../../../helpers/SaveTable');
const { RemoveObjectKeys } = require('../../../utils/utils');

module.exports = {
    PayrollInformationGetEmployeeDetails: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            const qry = `SELECT basic_salary, hours_per_day, tax_status_code, tin_no, sss_no, philhealth_no, pagibig_no, is_RH_OT_credit_to_leave, is_ND_OT_credit_to_leave from payroll.employee_payroll_info WHERE employee_uuid = uuid_to_bin(?,1)`;
    
            const res = await db.query(qry, [employee_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    PayrollInformationSave: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../sql-query-generator');
            const functions = {
                employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)` 
            }
            
            const qry = sql.replaceInto('payroll.employee_payroll_info', params, functions);
            await conn.query(qry.text, qry.values);

            const _effDate = new Date().toJSON().slice(0,10);
            await conn.query(`call payroll.sp_employee_payroll_info_save_basic_salary(?,?,?,?,?)`,[params.employee_uuid, params.basic_salary, _effDate, '', params.updated_by]);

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
    PayrollInformationGetMasterTables: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
            select tax_status_code,tax_status_name,no_of_dependents  from payroll.master_tax_status;
            SELECT mps.total_working_hours from payroll.master_payroll_settings mps LIMIT 1;
            `;
    
            const res = await db.query(qry);
            return response.json({ tax_status: res[0], default_working_hours: res[1][0].total_working_hours });
        } catch (err) {
            next(err);
        }
    },
    GetEmploymentInfoMasterTables: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            select bin_to_uuid(location_uuid,1) as location_uuid, location_name from payroll.master_locations where is_deleted = false;
            select bin_to_uuid(employment_type_uuid,1) as employment_type_uuid, employment_type_name from payroll.master_employment_type where is_cancelled = false;
            select bin_to_uuid(position_uuid,1) as position_uuid, position_name from payroll.master_positions where is_cancelled = false;
            select bin_to_uuid(department_uuid,1) as department_uuid, department_name from payroll.master_departments where is_cancelled = false;
            
            `;
            // select bin_to_uuid(approver_set_uuid,1) as approver_set_uuid, approver_set_name from payroll.master_approver_set a where is_cancelled = false;
            
            const res = await db.query(qry);
            return response.json({ locations: res[0], employment_types: res[1], positions: res[2], departments: res[3] });
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeList: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            select bin_to_uuid(a.employee_uuid,1) as employee_uuid, b.employee_id, a.full_name, a.email_address, a.mobile_no 
            from payroll.employees_personal_info a
            left join payroll.employees_employment_info b on a.employee_uuid = b.employee_uuid
            order by a.full_name
            `;
            
            const res = await db.query(qry);
            return response.json(res);
            // return response.json({ Items: res, Count: res.length });
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
                select * from payroll.master_marital_status;
                select * from payroll.master_gender; 
            `;  
            
            const res = await db.query(qry);
            return response.json({ marital_status: res[0], gender: res[1] });
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeEmploymentInfo: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            
            const qry = `
                SELECT 
                    employee_id,
                    bin_to_uuid(location_uuid,1) as location_uuid,
                    bin_to_uuid(employment_type_uuid,1) as employment_type_uuid,
                    bin_to_uuid(department_uuid,1) as department_uuid,
                    bin_to_uuid(position_uuid,1) as position_uuid,
                    date_hired,
                    date_regular,
                    is_timesheet_required,
                    is_pay_overtime,
                    is_pay_nightdiff,
                    is_pay_unworked_legal_holiday,
                    is_previous_day_required_for_legal_holiday,
                    is_pay_unworked_special_holiday,
                    is_previous_day_required_for_special_holiday
                FROM payroll.employees_employment_info
                WHERE employee_uuid = uuid_to_bin(?,1);
            `;

            const res = await db.query(qry, [employee_uuid]);
            return response.json(res[0]); 
        } catch (err) {
            next(err);
        }
    },
    SaveEmployeeEmploymentInformation: async(request, response, next) => {
        try {
            const params = request.body;
            const fieldToFunctions = [
                {name: 'employee_uuid', function: 'employee_uuid =  uuid_to_bin(?,1)' },
                {name: 'location_uuid', function: 'location_uuid =  uuid_to_bin(?,1)' },
                {name: 'employment_type_uuid', function: 'employment_type_uuid =  uuid_to_bin(?,1)' },
                {name: 'department_uuid', function: 'department_uuid =  uuid_to_bin(?,1)' },
                {name: 'position_uuid', function: 'position_uuid =  uuid_to_bin(?,1)' },
            ]

            const scriptGenerated = GenerateQueryFieldsAndParameters({ params: params, fieldFunctions: fieldToFunctions });
            const qry =  `REPLACE INTO payroll.employees_employment_info  SET ` + scriptGenerated.sql;
            
            const res = await db.query(qry, scriptGenerated.sqlParamValues);
            const empuuid = params.employee_uuid;
            return response.json({empuuid});
        } catch (err) {
            next(err);
        }
    },
    SaveEmployeePersonalInformation: async(request, response, next) => {
        try {
            const params = request.body; 

            const scriptGenerated = GenerateQueryFieldsAndParameters({ params: params, fieldFunctions: [{name: 'employee_uuid', function: 'employee_uuid =  uuid_to_bin(?,1)' }] });
            const qry =  `REPLACE INTO payroll.employees_personal_info  SET ` + scriptGenerated.sql;
            
            const res = await db.query(qry, scriptGenerated.sqlParamValues);
            const empuuid = params.employee_uuid;
            return response.json({empuuid});
        } catch (err) {
            next(err);
        }
    },
    GetEmployeeGeneralInformation: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            const qry = ` 
            SELECT
                bin_to_uuid(a.employee_uuid,1) as employee_uuid,
                a.full_name,
                a.mobile_no,
                a.email_address,
                c.position_name
            FROM payroll.employees_personal_info a
            left join payroll.employees_employment_info b on a.employee_uuid = b.employee_uuid
            left join payroll.master_positions c on b.position_uuid = c.position_uuid 
            where a.employee_uuid = uuid_to_bin(?,1); 
            `;
            
            const res = await db.query(qry, [employee_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetEmployeePersonalInformation: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            const qry = ` 
            SELECT
                bin_to_uuid(employee_uuid,1) as employee_uuid,
                last_name,
                first_name,
                middle_name,
                gender_id,
                marital_status_id,
                date_of_birth,
                email_address,
                mobile_no,
                address_1,
                address_2,
                city,
                country,
                zip_code,
                emergency_contact_name,
                emergency_mobile_no,
                emergency_email_address,
                emergency_relationship,
                emergency_address,
                now() as fetchtime
            FROM payroll.employees_personal_info
            where employee_uuid = uuid_to_bin(?,1); 
            `;
            
            const res = await db.query(qry, [employee_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    attendance_info_get_master_tables: async(request, response, next) => {
        try {
            const qry = `
            select bin_to_uuid(employee_uuid,1) as employee_uuid, full_name from payroll.employees_personal_info;
            select bin_to_uuid(schedule_uuid,1) as schedule_uuid, schedule_name from payroll.schedules where is_cancelled = false;
            
            `
            // select bin_to_uuid(approver_set_uuid,1) as approver_set_uuid, approver_set_name from payroll.master_approver_set a where is_cancelled = false;
            const res = await db.query(qry);
            
            return response.json({ approvers: res[0], schedules: res[1]  });
        } catch (err) {
            next(err);
        }
    },
    attendance_info_get_emp_details: async(request, response, next) => {
        try {
            const { employee_uuid } = request.query;
            const qry = `select 
                            bin_to_uuid(schedule_uuid,1) as schedule_uuid, 
                            bin_to_uuid(primary_approver_employee_uuid,1) as primary_approver_employee_uuid, 
                            bin_to_uuid(alternate_approver_employee_uuid,1) as alternate_approver_employee_uuid,
                            bin_to_uuid(time_correction_approver_set_uuid,1) as time_correction_approver_set_uuid, 
                            bin_to_uuid(leaves_approver_set_uuid,1) as leaves_approver_set_uuid, 
                            bin_to_uuid(overtime_approver_set_uuid,1) as overtime_approver_set_uuid,
                            bin_to_uuid(shift_change_approver_set_uuid,1) as shift_change_approver_set_uuid, 
                            bin_to_uuid(undertime_approver_set_uuid,1) as undertime_approver_set_uuid, 
                            bin_to_uuid(official_business_trip_approver_set_uuid,1) as official_business_trip_approver_set_uuid,
                            ess_user_name                        
                        from payroll.employees_attendance_info
                        where employee_uuid = uuid_to_bin(?,1);

                        select full_name from payroll.vw_employees where is_cancelled = false order by full_name;
                        
                        SELECT uuid() AS record_uuid, b.full_name AS primary_approver, c.full_name AS alternate_approver, a.approver_sequence_no, 1 AS sortby
                        FROM payroll.employee_requests_approval_set a
                        left JOIN payroll.vw_employees b ON a.approver_employee_uuid = b.employee_uuid
                        left join payroll.vw_employees c ON a.alternate_approver_employee_uuid = c.employee_uuid 
                        WHERE a.employee_uuid = uuid_to_bin(?,1)
                        UNION ALL 
                        SELECT uuid() AS record_uuid, '' AS primary_approver, '' AS alternate_approver, -1 AS approver_sequence_no, 2 AS sortby
                        order BY sortby, approver_sequence_no;
                        `;
             
            
            const res = await db.query(qry, [employee_uuid,employee_uuid]);
            return response.json({ details: res[0][0], approvers: res[1], approverslist:res[2] });
        } catch (err) {
            next(err);
        }
    },
    dadf: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator'); 
             
            
            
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
    attendance_info_save: async(request, response, next) => {
        let conn = null;
        try {
            const params = request.body; 
            conn = await db.connection();
            await conn.beginTransaction();

            const sql = require('../../../sql-query-generator');
            let functions = {};
            functions.employee_uuid = `uuid_to_bin('${params.employee_uuid}',1)`;
            functions.schedule_uuid = `uuid_to_bin('${params.schedule_uuid}',1)`;
            
            const paramsToSave = RemoveObjectKeys (params, 'approvers');
            const qry = sql.replaceInto('payroll.employees_attendance_info', paramsToSave, functions)
            
            const res = await conn.query(qry.text, qry.values);
            const empuuid = params.employee_uuid;

            await conn.query(`delete from payroll.employee_requests_approval_set where employee_uuid = uuid_to_bin(?,1)`, [empuuid ]);
            let ctr = 0;
            for (let approver of params.approvers) {
                const qryApprover = `call payroll.sp_employee_approver_set(?,?,?,?);`;
                ctr++;
                await conn.query(qryApprover, [empuuid, approver.primary_approver, approver.alternate_approver, ctr]);
            }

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