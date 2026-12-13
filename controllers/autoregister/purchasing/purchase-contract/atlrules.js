const db = require('../../../../database');
const { IsEmptyNullOrUndefined } = require('../../../../helpers/utils');
const { RemoveObjectKeys, Uuid_To_Bin, GenerateUUUID, GenerateUuidFromDB } = require('../../../../utils/utils');
const { GenerateUuid } = require('../../../_functions/SalesContract');

module.exports = {
  SaveAtlRulePriorityOrder: async (req, response, next) => {
    let conn = null;
    try {
      const { from_index, drop_index, atl_rules_uuid } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      if (from_index < drop_index) {
        await conn.query(`update purchasing.master_purchase_contract_fields_in_atl_rules set priority_order = priority_order - 1 where priority_order >= ? and priority_order <= ?`, [from_index + 1, drop_index]);
      } else if (from_index > drop_index) {
        await conn.query(`update purchasing.master_purchase_contract_fields_in_atl_rules set priority_order = priority_order + 1 where priority_order >= ? and priority_order < ?`, [drop_index, from_index]);
      }
      await conn.query(`update purchasing.master_purchase_contract_fields_in_atl_rules set priority_order = ? where atl_rules_uuid = uuid_to_bin(?,1)`, [drop_index, atl_rules_uuid]);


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
  SaveAtlRules: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../../sql-query-generator');

      const _atlRuleUuid = IsEmptyNullOrUndefined(params?.atl_rules_uuid) ? await GenerateUuidFromDB({ conn }) : params.atl_rules_uuid;

      let rule = RemoveObjectKeys(params, ['fields_to_show']);
      rule.atl_rules_uuid = _atlRuleUuid;

      if (IsEmptyNullOrUndefined(params?.atl_rules_uuid)) {
        const resPriority = await conn.query(`select ifnull(max(priority_order),0) + 1 as next_priority from purchasing.master_purchase_contract_fields_in_atl_rules`);
        rule.priority_order = resPriority[0][0].next_priority;
      }

      const qryRule = sql.insertOnDuplicateUpdate('purchasing.master_purchase_contract_fields_in_atl_rules',
        rule,
        {
          qty_basis_for_billing_uuid: Uuid_To_Bin(rule.qty_basis_for_billing_uuid),
          purchase_type_uuid: Uuid_To_Bin(rule.purchase_type_uuid),
          condition_delivery_mode_uuid: Uuid_To_Bin(rule.condition_delivery_mode_uuid),
          atl_rules_uuid: Uuid_To_Bin(rule.atl_rules_uuid)
        }
      );
      await conn.query(qryRule.text, qryRule.values);

      await conn.query(`delete from purchasing.master_purchase_contract_fields_in_atl_rules_details where atl_rules_uuid = uuid_to_bin(?,1)`, [_atlRuleUuid]);
      const fieldsToShow = params.fields_to_show;
      for (let i = 0, t = fieldsToShow.length; i < t; i++) {
        fieldsToShow[i].atl_rules_uuid = _atlRuleUuid;
        const qryDetails = sql.replaceInto('purchasing.master_purchase_contract_fields_in_atl_rules_details',
          fieldsToShow[i],
          {
            fields_in_atl_uuid: Uuid_To_Bin(fieldsToShow[i].fields_in_atl_uuid),
            value_same_with_fields_in_atl_uuid: Uuid_To_Bin(fieldsToShow[i].value_same_with_fields_in_atl_uuid),
            atl_rules_uuid: Uuid_To_Bin(fieldsToShow[i].atl_rules_uuid)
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
  GetAtlRuleDetails: async (request, response, next) => {
    try {
      const { atl_rules_uuid } = request.query;

      const qry = `
            SELECT 
                purchase_type_uuid_text AS purchase_type_uuid, qty_basis_for_billing_uuid_text as qty_basis_for_billing_uuid, 
                condition_supplier_id, condition_delivery_mode_uuid_text AS condition_delivery_mode_uuid, condition_uom_id 
            FROM purchasing.master_purchase_contract_fields_in_atl_rules
            WHERE atl_rules_uuid = uuid_to_bin(?,1);

            SELECT 
                fields_in_atl_uuid_text as fields_in_atl_uuid, fields_in_atl_uuid_uom_id, 
                value_same_with_fields_in_atl_uuid_text as value_same_with_fields_in_atl_uuid, value_same_with_fields_in_atl_uuid_uom_id
            FROM purchasing.master_purchase_contract_fields_in_atl_rules_details
            WHERE atl_rules_uuid = uuid_to_bin(?,1);
            `

      const res = await db.query(qry, [atl_rules_uuid, atl_rules_uuid]);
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
            select mpt.purchase_type_uuid_text AS purchase_type_uuid, mpt.purchase_type_name from purchasing.master_purchase_types mpt;
            SELECT transaction_type_uuid_text AS transaction_type_uuid, transaction_type_name FROM purchasing.master_sales_conract_transaction_type;
            SELECT supplier_id, trim(business_name) as supplier_name FROM logistics.suppliers order by trim(business_name);
            SELECT uom_id, uom_name, abbreviation  FROM purchasing.vw_master_uom vmu;
            SELECT fields_in_atl_uuid_text as fields_in_atl_uuid, fields_in_atl_name FROM purchasing.master_purchase_contract_fields_in_atl WHERE is_for_final_billing = 1 order by fields_in_atl_name;
            SELECT fields_in_atl_uuid_text as fields_in_atl_uuid, fields_in_atl_name FROM purchasing.master_purchase_contract_fields_in_atl order by fields_in_atl_name;
            `

      const res = await db.query(qry);
      return response.json({
        purchase_types: res[0],
        delivery_modes: res[1],
        suppliers: res[2],
        uoms: res[3],
        qty_basis_for_billing_fields: res[4],
        fields: res[5]
      });
    } catch (err) {
      next(err);
    }
  },
  GetAtlRulesList: async (request, response, next) => {
    try {
      // const {} = request.query;
      const qry = `
            SELECT 
                r.atl_rules_uuid_text AS atl_rules_uuid,
                t.purchase_type_name,
                f.fields_in_atl_name, 
                sup.business_name AS supplier,
                tt.transaction_type_name, 
                u.abbreviation AS uom,
                r.priority_order
            FROM purchasing.master_purchase_contract_fields_in_atl_rules r
            INNER JOIN purchasing.master_purchase_types t ON r.purchase_type_uuid = t.purchase_type_uuid
            INNER JOIN purchasing.master_purchase_contract_fields_in_atl f ON r.qty_basis_for_billing_uuid = f.fields_in_atl_uuid
            LEFT JOIN purchasing.vw_master_uom u ON r.condition_uom_id = u.uom_id
            LEFT JOIN purchasing.master_sales_conract_transaction_type tt ON r.condition_delivery_mode_uuid = tt.transaction_type_uuid
            LEFT JOIN logistics.suppliers sup ON r.condition_supplier_id = sup.supplier_id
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