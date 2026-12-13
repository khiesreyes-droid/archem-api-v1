const db = require('../../../../database');
const { IsEmptyNullOrUndefined } = require('../../../../helpers/utils');
const { RemoveObjectKeys, Uuid_To_Bin, GenerateUUUID, GenerateUuidFromDB } = require('../../../../utils/utils');
const { GenerateUuid } = require('../../../_functions/SalesContract');

module.exports = {
    SaveAtwRulePriorityOrder: async (req, response, next) => {
        let conn = null;
        try {
            const { from_index, drop_index, atw_rules_uuid } = req.body;

            conn = await db.connection();
            await conn.beginTransaction();

            if (from_index < drop_index) {
                await conn.query(`update purchasing.master_sales_contract_fields_in_atw_rules set priority_order = priority_order - 1 where priority_order >= ? and priority_order <= ?`, [from_index + 1, drop_index]);
            } else if (from_index > drop_index) {
                await conn.query(`update purchasing.master_sales_contract_fields_in_atw_rules set priority_order = priority_order + 1 where priority_order >= ? and priority_order < ?`, [drop_index, from_index]);
            }
            await conn.query(`update purchasing.master_sales_contract_fields_in_atw_rules set priority_order = ? where atw_rules_uuid = uuid_to_bin(?,1)`, [drop_index, atw_rules_uuid]);

            // if (from_index > drop_index) {
            //     await conn.query(`update purchasing.master_sales_contract_fields_in_atw_rules set priority_order = priority_order + 1 where priority_order >= ?`, [drop_index]);
            //     await conn.query(`update purchasing.master_sales_contract_fields_in_atw_rules set priority_order = ? where atw_rules_uuid >= uuid_to_bin(?,1)`, [drop_index, atw_rules_uuid]);
            // }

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
    SaveAtwRules: async (req, response, next) => {
        let conn = null;
        try {
            const params = req.body;

            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator');

            const _atwRuleUuid = IsEmptyNullOrUndefined(params?.atw_rules_uuid) ? await GenerateUuidFromDB({ conn }) : params.atw_rules_uuid;

            let rule = RemoveObjectKeys(params, ['fields_to_show']);
            rule.atw_rules_uuid = _atwRuleUuid;

            if (IsEmptyNullOrUndefined(params?.atw_rules_uuid)) {
                const resPriority = await conn.query(`select ifnull(max(priority_order),0) + 1 as next_priority from purchasing.master_sales_contract_fields_in_atw_rules`);
                rule.priority_order = resPriority[0][0].next_priority;
            }
            const qryRule = sql.insertOnDuplicateUpdate('purchasing.master_sales_contract_fields_in_atw_rules',
                rule,
                {
                    condition_transaction_type_uuid: Uuid_To_Bin(rule.condition_transaction_type_uuid),
                    fields_in_atw_uuid: Uuid_To_Bin(rule.fields_in_atw_uuid),
                    sales_type_uuid: Uuid_To_Bin(rule.sales_type_uuid),
                    atw_rules_uuid: Uuid_To_Bin(rule.atw_rules_uuid)
                }
            );
            await conn.query(qryRule.text, qryRule.values);

            await conn.query(`delete from purchasing.master_sales_contract_fields_in_atw_rules_details where atw_rules_uuid = uuid_to_bin(?,1)`, [_atwRuleUuid]);
            const fieldsToShow = params.fields_to_show;
            for (let i = 0, t = fieldsToShow.length; i < t; i++) {
                fieldsToShow[i].atw_rules_uuid = _atwRuleUuid;
                const qryDetails = sql.replaceInto('purchasing.master_sales_contract_fields_in_atw_rules_details',
                    fieldsToShow[i],
                    {
                        fields_in_atw_uuid: Uuid_To_Bin(fieldsToShow[i].fields_in_atw_uuid),
                        value_same_with_fields_in_atw_uuid: Uuid_To_Bin(fieldsToShow[i].value_same_with_fields_in_atw_uuid),
                        atw_rules_uuid: Uuid_To_Bin(fieldsToShow[i].atw_rules_uuid)
                    }
                )

                await conn.query(qryDetails.text, qryDetails.values);
            }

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
    GetAtwRuleDetails: async (request, response, next) => {
        try {
            const { atw_rules_uuid } = request.query;

            const qry = `
            SELECT sales_type_uuid_text AS sales_type_uuid, fields_in_atw_uuid_text as fields_in_atw_uuid, condition_customer_id, condition_transaction_type_uuid_text AS condition_transaction_type_uuid, condition_uom_id 
            FROM purchasing.master_sales_contract_fields_in_atw_rules
            WHERE atw_rules_uuid = uuid_to_bin(?,1);

            SELECT fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_uuid_uom_id, value_same_with_fields_in_atw_uuid_text as value_same_with_fields_in_atw_uuid, value_same_with_fields_in_atw_uuid_uom_id
            FROM purchasing.master_sales_contract_fields_in_atw_rules_details
            WHERE atw_rules_uuid = uuid_to_bin(?,1);
            `

            const res = await db.query(qry, [atw_rules_uuid, atw_rules_uuid]);
            let details = res[0][0];
            details.fields_to_show = res[1];
            return response.json(details);
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async (request, response, next) => {
        try {
            const qry = `
            SELECT sales_type_uuid_text AS sales_type_uuid, sales_type_name FROM purchasing.master_sales_types;
            SELECT transaction_type_uuid_text AS transaction_type_uuid, transaction_type_name FROM purchasing.master_sales_conract_transaction_type;
            SELECT customer_id, business_name as customer_name FROM archem_master.customers;
            SELECT uom_id, uom_name, abbreviation  FROM logistics.uom;
            SELECT fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name FROM purchasing.master_sales_contract_fields_in_atw WHERE is_for_final_billing = 1 ORDER BY fields_in_atw_name;
            SELECT fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name FROM purchasing.master_sales_contract_fields_in_atw ORDER BY fields_in_atw_name;
            `

            const res = await db.query(qry);
            return response.json({
                sales_types: res[0],
                transaction_types: res[1],
                customers: res[2],
                uoms: res[3],
                qty_basis_for_billing_fields: res[4],
                fields: res[5]
            });
        } catch (err) {
            next(err);
        }
    },
    GetAtwRulesList: async (request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
            SELECT r.atw_rules_uuid_text AS atw_rules_uuid,
                t.sales_type_name,
                f.fields_in_atw_name, 
                cust.business_name AS customer,
                tt.transaction_type_name, 
                u.abbreviation AS uom,
                r.priority_order
            FROM purchasing.master_sales_contract_fields_in_atw_rules r
            INNER JOIN purchasing.master_sales_types t ON r.sales_type_uuid = t.sales_type_uuid
            INNER JOIN purchasing.master_sales_contract_fields_in_atw f ON r.fields_in_atw_uuid = f.fields_in_atw_uuid
            LEFT JOIN logistics.uom u ON r.condition_uom_id = u.uom_id
            LEFT JOIN purchasing.master_sales_conract_transaction_type tt ON r.condition_transaction_type_uuid = tt.transaction_type_uuid
            LEFT JOIN archem_master.customers cust ON r.condition_customer_id = cust.customer_id
            ORDER by r.priority_order
            ; 
            `

            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}