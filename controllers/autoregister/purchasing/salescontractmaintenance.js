const db = require('../../../database');
const SaveTable = require('../../../helpers/SaveTable');

const IsNullOrEmptyOrUndefined = (v) => {
    return (v === undefined || v === null || (v || '').toString().trim() === '');
}

module.exports = {
    SaveMailSettings: async (request, response, next) => {
        try {
            const params = request.body;
            const qry = `
                update purchasing.settings set settings_value = ? where settings_name = 'sc_mail_${params.mailtype}_cc';
                update purchasing.settings set settings_value = ? where settings_name = 'sc_mail_${params.mailtype}_subject';
                update purchasing.settings set settings_value = ? where settings_name = 'sc_mail_${params.mailtype}_body';
            `
            await db.query(qry, [params.cc, params.subject, params.body]);
            response.json(true);
        } catch (err) {
            next(err);
        }
    },
    GetMailSettings: async (request, response, next) => {
        try {
            const mailtype = request.query.mailtype;
            const qry = `
                select
                    ifnull(max(case when settings_name = 'sc_mail_${mailtype}_cc' then settings_value else null end), '')  as cc,
                    ifnull(max(case when settings_name = 'sc_mail_${mailtype}_subject' then settings_value else null end), '')  as subject,
                    ifnull(max(case when settings_name = 'sc_mail_${mailtype}_body' then settings_value else null end), '')  as body
                from purchasing.settings
                where settings_name in ('sc_mail_${mailtype}_cc','sc_mail_${mailtype}_subject','sc_mail_${mailtype}_body');`

            const res = await db.query(qry);
            response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetFieldMappings: async (request, response, next) => {
        try {
            const params = request.query;
            const qry = `select field_id, upper(field_name) as field_name from purchasing.purchase_order_field_mappings where is_purchase = false order by field_name`;

            const res = await db.query(qry);
            response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetSupplierMappings: async (request, response, next) => {
        try {
            const _customerid = request.query.customerid;
            const qry = `
                select product_id from purchasing.master_sc_mapping_product where customer_id = ?;
                select method_id from purchasing.master_sc_mapping_method where customer_id = ?;
                select bin_to_uuid(currency_id,1) as currency_id from purchasing.master_sc_mapping_currency where customer_id = ?;
                select payment_id from purchasing.master_sc_mapping_payment where customer_id = ?;
                select tax_rate_id from purchasing.master_sc_mapping_tax_rates where customer_id = ?;
                select quality_id from purchasing.master_sc_mapping_quality where customer_id = ?;
            `;

            const res = await db.query(qry, [_customerid, _customerid, _customerid, _customerid, _customerid, _customerid]);
            response.json({
                products: res[0],
                method: res[1],
                currency: res[2],
                payment: res[3],
                tax_rate: res[4],
                quality: res[5]
            });
        } catch (err) {
            next(err);
        }
    },
    GetSettingsAndDropDownSources: async (request, response, next) => {
        try {
            // const params = request.query;
            const qry = `select customer_id, business_name, address, contact_person, mobile_no, tin_number from archem_master.customers where is_cancelled = false order by business_name;
            select product_id, name, description from logistics.products where is_cancelled = false order by description;
            select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_sc_tax_rates where is_cancelled = 0;
            select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description from archem_system.master_currency order by currency_symbol_description;
            select method_id, method_name from purchasing.master_sc_method where is_cancelled = 0;
            select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = 0;
            select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = 0;
 
            select
                max(case when settings_name = 'sc_send_from_email' then settings_value else null end) as sc_send_from_email,
                max(case when settings_name = 'sc_send_from_email_password' then settings_value else null end) as sc_send_from_email_password,
                max(case when settings_name = 'sc_confirm_to' then settings_value else null end) as sc_confirm_to,
                max(case when settings_name = 'sc_confirm_cc' then settings_value else null end) as sc_confirm_cc
            from purchasing.settings 
            where settings_name in 
            ('sc_send_from_email', 'sc_confirm_to', 'sc_confirm_cc', 'sc_send_from_email_password');
            `;

            const res = await db.query(qry);
            response.json({
                customers: res[0], products: res[1], taxrates: res[2], currency: res[3], method: res[4],
                payment: res[5], quality: res[6], mainsettings: res[7][0]
            });
        } catch (err) {
            next(err);
        }
    },
    GetAllMaintenanceLists: async (request, response, next) => {
        try {
            const params = request.query;
            const qry = `
                select method_id, method_name from purchasing.master_sc_method where is_cancelled = 0 union all select UUID(), '';
                select delivery_id, delivery_name from purchasing.master_sc_delivery where is_cancelled = 0 union all select UUID(), '';
                select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = 0 union all select UUID(), '';
                select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = 0 union all select UUID(), '';
                select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_sc_tax_rates where is_cancelled = 0 union all select UUID(), '', null;
            `;

            const res = await db.query(qry);

            response.json({
                method: res[0],
                delivery: res[1],
                quality: res[2],
                payments: res[3],
                taxrates: res[4],
            });
        } catch (err) {
            next(err);
        }
    },
    GetArchemSystemUsers: async (request, response, next) => {
        try {
            const res = await db.query(`select user_id, full_name, 2 as sort_order from archem_system.users where is_cancelled = false union all select 'default', 'Default Approver', 1 as sort_order order by sort_order, full_name;`);

            return response.json({ users: res });
        } catch (err) {
            next(err);
        }
    },
    GetApproversList: async (request, response, next) => {
        try {
            const { user_id } = request.query;

            const qry = `
            select BIN_TO_UUID(approvers_id,1) as approvers_id, first.full_name, second.full_name as alternative_approver, third.full_name as third_approver_user_id, a.approver_order 
            from purchasing.master_sc_approvers a 
            left join archem_system.users first on a.approver_user_id = first.user_id
            left join archem_system.users second on a.alternate_approver_user_id = second.user_id
            left join archem_system.users third on a.third_approver_user_id = third.user_id
            where (a.user_id ${user_id === 'default' ? ' is null ' : ` = '${user_id}'`})
            union all
            select uuid() as approvers_id, '','','', (select count(*) + 1 from purchasing.master_sc_approvers)
            order by approver_order;
            select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_cancelled = false order by full_name;`;

            const res = await db.query(qry);
            response.json({ list: res[0], approvers: res[1] });
        } catch (err) {
            next(err);
        }
    },
    SaveApprovers: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            conn = await db.connection();
            await conn.beginTransaction();

            const _approverForUserid = params.approver_for_user_id || 'default';
            await conn.query(`delete from purchasing.master_sc_approvers where ifnull(user_id, 'default') = ?`, [_approverForUserid]);

            for (let i = 0, t = params.approvers.length; i < t; i++) {
                const _approver = params.approvers[i];
                const qryApprover = `call purchasing.sp_maintenance_sc_save_approvers(?,?,?,?,?)`;
                await conn.query(qryApprover, [_approver.full_name, _approver.alternative_approver, _approver.third_approver_user_id, i + 1, (_approverForUserid === 'default' ? null : _approverForUserid)]);
            }

            await conn.commit();
            await conn.release();
            response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    SaveSettingsPerSupplier: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            conn = await db.connection();
            await conn.beginTransaction();

            let _pwdToSave = '';
            if (params.hasOwnProperty('email_password') && !IsNullOrEmptyOrUndefined(params.email_password)) {
                _pwdToSave = `update purchasing.settings set settings_value = '${params.email_password}' where settings_name = 'sc_send_from_email_password';`
            }

            let qry = `
            update purchasing.settings set settings_value = ? where settings_name = 'sc_send_from_email';
            update purchasing.settings set settings_value = ? where settings_name = 'sc_confirm_to';
            update purchasing.settings set settings_value = ? where settings_name = 'sc_confirm_cc';
            ${_pwdToSave}
            `;
            await conn.query(qry, [params.email_address, params.receipt_to, params.receipt_cc]);

            const _customerid = params.customer_id;
            if (_customerid !== -1) {
                const listTables = [
                    { tableName: 'purchasing.master_sc_mapping_currency', grid: params.mapping_currency, oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, dbfunction: [{ field: 'currency_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['currency_symbol', 'currency_symbol_description'] },
                    { tableName: 'purchasing.master_sc_mapping_method', grid: params.mapping_method, autoIncrementField: 'method_id', oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['method_name'] },
                    { tableName: 'purchasing.master_sc_mapping_quality', grid: params.mapping_quality, autoIncrementField: 'quality_id', oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['quality_name'] },
                    { tableName: 'purchasing.master_sc_mapping_payment', grid: params.mapping_payment, autoIncrementField: 'payment_id', oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['payment_name'] },
                    { tableName: 'purchasing.master_sc_mapping_product', grid: params.mapping_product, autoIncrementField: 'product_id', oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['name', 'description'] },
                    { tableName: 'purchasing.master_sc_mapping_tax_rates', grid: params.mapping_tax_rates, autoIncrementField: 'tax_rate_id', oldrecords: { delete: true, criteria: ` customer_id = ${_customerid}` }, additionalFieldValues: [{ fieldName: 'customer_id', fieldValue: _customerid }], excludeFields: ['tax_rate_name', 'tax_rate_value'] },
                ];

                const _save = await SaveTable.SaveTableList(conn, listTables, next);
                if (!_save) {
                    return;
                }
            }

            await conn.commit();
            await conn.release();
            response.json(true);
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    SaveMaintenanceLists: async (request, response, next) => {
        try {
            const params = request.body;
            const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';
            const moment = require('moment');
            const _date_entered = moment().format("YYYY-MM-DD HH:mm:ss")

            const listTables = [
                { tableName: 'purchasing.master_sc_delivery', grid: params.delivery, autoIncrementField: 'delivery_id', canceloldrecords: { cancel: true, criteriaField: 'entry_date', criteriaValue: _date_entered }, additionalFieldValues: [{ fieldName: 'entry_date', fieldValue: _date_entered }] },
                { tableName: 'purchasing.master_sc_method', grid: params.method, autoIncrementField: 'method_id', canceloldrecords: { cancel: true, criteriaField: 'entry_date', criteriaValue: _date_entered }, additionalFieldValues: [{ fieldName: 'entry_date', fieldValue: _date_entered }] },
                { tableName: 'purchasing.master_sc_quality', grid: params.quality, autoIncrementField: 'quality_id', canceloldrecords: { cancel: true, criteriaField: 'entry_date', criteriaValue: _date_entered }, additionalFieldValues: [{ fieldName: 'entry_date', fieldValue: _date_entered }] },
                { tableName: 'purchasing.master_sc_payment', grid: params.payment_terms, autoIncrementField: 'payment_id', canceloldrecords: { cancel: true, criteriaField: 'entry_date', criteriaValue: _date_entered }, additionalFieldValues: [{ fieldName: 'entry_date', fieldValue: _date_entered }] },
                { tableName: 'purchasing.master_sc_tax_rates', grid: params.taxrates, autoIncrementField: 'tax_rate_id', canceloldrecords: { cancel: true, criteriaField: 'entry_date', criteriaValue: _date_entered }, additionalFieldValues: [{ fieldName: 'entry_date', fieldValue: _date_entered }] },
            ]

            conn = await db.connection();
            await conn.beginTransaction();

            const _save = await SaveTable.SaveTableList(conn, listTables, next); // (conn, listTables, next, _transactiontype, -1);
            if (_save) {
                await conn.commit();
                await conn.release();
                // await db.ReleaseConnectionForTransaction();
                response.json(true);
            } else {
                response.json(false);
            }
        } catch (err) {
            next(err);
        }
    },
}