const db = require('../../../database');
const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { strToNumber } = require('../../../utils');

module.exports = {
  GetMasterTable: async (request, response, next) => {
    try {
      const qry = `
            select hauler_id, name FROM logistics.haulers where is_cancelled = false order by name;
            select currency_id_text AS currency_id, concat(currency_symbol_description, ' (', currency_symbol, ')') AS currency from archem_system.master_currency where is_cancelled = 0 order BY currency;
            select payment_terms_category_id,payment_terms_category_name from archem_master.payment_terms_category where is_cancelled = 0 order by payment_terms_category_name;
            `

      const res = await db.query(qry);
      return response.json({
        haulers: res[0],
        currency: res[1],
        payment_terms_category: res[2]
      });
    } catch (err) {
      next(err);
    }
  },
  GetTableDataSoure: async (request, response, next) => {
    try {
      const { list_type } = request.query;

      let qry = '';
      switch (list_type) {
        case 'deliveryplant':
          qry = `
          select a.deliver_to_id, a.deliver_to, u.full_name AS entered_by, a.date_entered 
          from logistics.master_atl_deliver_to a
          LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
          where a.is_cancelled = 0
          order by a.deliver_to
          `;
          break;
        case 'source':
          qry = `
          select a.source_id, a.source_name, u.full_name AS entered_by, a.date_entered 
          from logistics.master_source a
          LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
          where a.is_cancelled = 0
          order by a.source_name
          `
          break;
        case 'termscategory':
          qry = `
          select
            a.payment_terms_category_id,
            a.payment_terms_category_name, 
            u.full_name AS entered_by, a.date_entered
          from archem_master.payment_terms_category a
          LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
          where a.is_cancelled = 0
          order by payment_terms_category_name
          `
          break;
        case 'currency':
          qry = `
                    SELECT 
                      bin_to_uuid(currency_id, 1) as currency_id, 
                      currency_symbol, 
                      currency_symbol_description 
                    FROM archem_system.master_currency a
                    LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                    where a.is_cancelled = 0;
                  `
          break;
        case 'termsquality':
          qry = `
                    SELECT
                        cast(quality_uuid_text as char) as quality_uuid,
                        quality_name,
                        u.full_name AS entered_by, a.date_entered
                    from purchasing.master_sales_contract_quality a
                    LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                    where a.is_cancelled = 0
                    order by quality_name
                    `
          break;
        case 'taxrate':
          qry = `
                    SELECT CAST(a.tax_rate_id AS char) AS tax_rate_id, a.tax_rate_name, a.tax_rate_value, u.full_name AS entered_by, a.date_entered
                    from purchasing.master_sc_tax_rates a
                    LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                    WHERE a.is_cancelled = 0 
                    ORDER BY a.tax_rate_name;
                    `
          break;
        case 'payment':
          qry = `
              SELECT CAST(a.payment_id AS char) AS payment_id, a.payment_name, c.payment_terms_category_name as payment_terms_category_id, u.full_name AS entered_by, a.date_entered
              from purchasing.master_sc_payment a
              left JOIN archem_master.payment_terms_category c on a.payment_terms_category_id = c.payment_terms_category_id
              LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
              WHERE a.is_cancelled = 0 
              ORDER BY a.payment_name;
                    `
          break;
        case 'method':
          qry = `
                    SELECT CAST(a.method_id AS char) AS method_id, a.method_name, u.full_name AS entered_by, a.date_entered
                    from purchasing.master_sc_method a
                    LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                    WHERE a.is_cancelled = 0 
                    ORDER BY a.method_name;
                    `;
          break;
        case 'quality':
          qry = `
                    SELECT CAST(q.quality_id AS char) AS quality_id, q.quality_name, u.full_name AS entered_by, q.date_entered
                    from purchasing.master_sc_quality q
                    LEFT JOIN archem_system.users u ON q.entered_by = u.user_id
                    WHERE q.is_cancelled = 0 
                    order by q.quality_name;
                    `;
          break;
        case 'tractorplateno':
          qry = `
                    SELECT  cast(pn.plate_number_id as char) as plate_number_id, pn.plate_number, u.full_name as entered_by, pn.date_entered 
                    FROM logistics.plate_numbers pn 
                    left join archem_system.users u ON pn.entered_by = u.user_id
                    WHERE pn.is_tractor_plate_number = 1 and pn.is_cancelled = false
                    order by pn.plate_number;  
                    `
          break;
        case 'trailerplateno':
          qry = `
                    SELECT  cast(pn.plate_number_id as char) as plate_number_id, pn.plate_number, h.name as hauler_id, pn.capacity, pn.tractor_plate_no, pn.hauler_type, pn.vessel_voyage, pn.container_van_no, pn.no_of_compartments, u.full_name as entered_by, pn.date_entered 
                    FROM logistics.plate_numbers pn
                    LEFT JOIN logistics.haulers h ON pn.hauler_id = h.hauler_id
                    left join archem_system.users u ON pn.entered_by = u.user_id
                    where pn.is_tractor_plate_number = 0 and pn.is_cancelled = false
                    order by pn.plate_number;                    
                    `
          break;
        case 'products':
          qry = `select cast(product_id as char) as product_id, p.name, description, sg_conversion, u.full_name as entered_by, p.date_entered
                            from logistics.products p
                            left join archem_system.users u on p.entered_by = u.user_id
                            where p.is_cancelled = false order by p.name;`;
          break;
        case 'drivers':
          qry = `select cast(driver_id as char) as driver_id, d.name, u.full_name as entered_by, d.date_entered
                        from logistics.drivers d
                        left join archem_system.users u on d.entered_by = u.user_id
                        where d.is_cancelled = false order by d.name;`;
          break;
        case 'haulers':
          qry = `
                    SELECT
                        CAST(h.hauler_id AS char) AS hauler_id,
                        h.name,
                        h.representative,
                        h.contact_no, 
                        h.hauling_rate,
                        h.pumping_rate,
                        h.barge_cost,
                        u.full_name AS entered_by,
                        h.date_entered 
                    from logistics.haulers h
                    left join archem_system.users u ON h.entered_by = u.user_id
                    WHERE h.is_cancelled = FALSE
                    ORDER BY h.name
                    `
          break;
        case 'delivery':
          qry = `
                    select cast(a.delivery_id as char) as delivery_id, a.delivery_name,
                        u.full_name AS entered_by,
                        a.date_entered 
                    from purchasing.master_sc_delivery a
                    left join archem_system.users u ON a.entered_by = u.user_id
                    where a.is_cancelled = 0 order by delivery_name;
                    `
          break;
        case 'archembankaccounts':
          qry = `
          SELECT 
              a.archem_bank_account_id,
              a.account_number,
              a.account_name, 
              a.bank_name, 
              a.bank_address_or_branch, 
              concat(c.currency_symbol_description, ' (', c.currency_symbol, ')') AS currency_id,
              a.entered_by, 
              a.date_entered
          FROM archem_master.archem_bank_accounts a
          left join archem_system.master_currency c on a.currency_id = c.currency_id
          where a.is_cancelled = 0
          order BY a.account_name
          `
          break;
        default:
          break;
      }

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveList: async (req, response, next) => {
    let conn = null;
    try {
      const { list_type, added_records, edited_records, deleted_records, entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/SettingsMaintenance');

      let recordsToAdd = added_records;
      let recordsToEdit = edited_records;

      let primaryKey = '', editPrimaryKey = '', table_name = '', field_functions = {};

      switch (list_type) {
        case 'deliveryplant':
          primaryKey = 'deliver_to_id';
          table_name = 'logistics.master_atl_deliver_to';
          break;
        case 'delivery':
          primaryKey = 'delivery_id';
          table_name = 'purchasing.master_sc_delivery';
          break;
        case 'taxrate':
          primaryKey = 'tax_rate_id';
          table_name = 'purchasing.master_sc_tax_rates';
          break;
        case 'payment':
          primaryKey = 'payment_id';
          table_name = 'purchasing.master_sc_payment';

          recordsToAdd = [];
          for (let i = 0, t = added_records.length; i < t; i++) {
            let _add = added_records[i];
            const resT = await conn.query(`select payment_terms_category_id from archem_master.payment_terms_category where payment_terms_category_name = ?`, [_add.payment_terms_category_id])

            _add.payment_terms_category_id = resT[0]?.[0]?.payment_terms_category_id || null;
            recordsToAdd.push(_add);
          }

          recordsToEdit = [];
          for (let i = 0, t = edited_records.length; i < t; i++) {
            let _edit = edited_records[i];
            const resT = await conn.query(`select payment_terms_category_id from archem_master.payment_terms_category where payment_terms_category_name = ?`, [_edit.payment_terms_category_id])
            _edit.payment_terms_category_id = resT[0]?.[0]?.payment_terms_category_id || null;
            recordsToEdit.push(_edit);
          }

          break;
        case 'source':
          primaryKey = 'source_id';
          table_name = 'logistics.master_source';

          recordsToAdd = [];
          for (let i = 0, t = added_records.length; i < t; i++) {
            let _add = added_records[i];
            recordsToAdd.push({ source_name: _add.source_name });
          }

          break;
        case 'method':
          primaryKey = 'method_id';
          table_name = 'purchasing.master_sc_method';
          break;
        case 'quality':
          primaryKey = 'quality_id';
          table_name = 'purchasing.master_sc_quality';
          break;
        case 'termsquality':
          primaryKey = 'quality_uuid';
          editPrimaryKey = 'quality_uuid_text'
          table_name = 'purchasing.master_sales_contract_quality';
          field_functions = {
            quality_uuid: 'uuid_to_bin(uuid(),1)'
          }
          break;
        case 'archembankaccounts':
          primaryKey = 'archem_bank_account_id';
          table_name = 'archem_master.archem_bank_accounts';

          recordsToAdd = [];
          for (let i = 0, t = added_records.length; i < t; i++) {
            let _add = added_records[i];
            if (strToNumber(_add.archem_bank_account_id) === 0) {
              const qryId = `select logistics.snowflake_id() as id`;
              const resId = await conn.query(qryId);
              _add.archem_bank_account_id = resId?.[0]?.[0]?.id || null;
            }

            const resCur = await conn.query(`select bin_to_uuid(currency_id,1) as currency_id from archem_system.master_currency where concat(currency_symbol_description, ' (', currency_symbol, ')') = ?`, [_add.currency_id]);
            _add.currency_id = resCur[0].length === 0 ? null : resCur[0][0].currency_id;

            recordsToAdd.push(_add);

            const qryIns = `
            INSERT INTO archem_master.archem_bank_accounts  (archem_bank_account_id, account_number, account_name, bank_name, bank_address_or_branch, currency_id, entered_by, date_entered)
            values (logistics.snowflake_id(), ?, ?, ?, ?, uuid_to_bin(?,1), ?, now())
            `
            const paramsIns = [_add.account_number, _add.account_name, _add.bank_name, _add.bank_address_or_branch, _add.currency_id, entered_by]

            await conn.query(qryIns, paramsIns);
          }

          for (let i = 0, t = edited_records.length; i < t; i++) {
            let _edit = edited_records[i];

            const resCur = await conn.query(`select bin_to_uuid(currency_id,1) as currency_id from archem_system.master_currency where concat(currency_symbol_description, ' (', currency_symbol, ')') = ?`, [_edit.currency_id]);
            _edit.currency_id = resCur[0].length === 0 ? null : resCur[0][0].currency_id;

            const qryIns = `
            UPDATE archem_master.archem_bank_accounts SET 
              account_number = ?, account_name = ?, bank_name =?, bank_address_or_branch =?, currency_id = uuid_to_bin(?,1) , entered_by = ?, date_entered = now()
            WHERE archem_bank_account_id = ? 
            `
            const paramsIns = [_edit.account_number, _edit.account_name, _edit.bank_name, _edit.bank_address_or_branch, _edit.currency_id, entered_by, _edit.archem_bank_account_id]

            await conn.query(qryIns, paramsIns);
          }
          for (let i = 0, t = deleted_records.length; i < t; i++) {
            const qry = `update archem_master.archem_bank_accounts set is_cancelled = 1, cancelled_by = ?, date_cancelled = now() where archem_bank_account_id= ? `

            await conn.query(qry, [entered_by, deleted_records[i].archem_bank_account_id,])
          }

          break;
        case 'termscategory':
          primaryKey = 'payment_terms_category_id';
          table_name = 'archem_master.payment_terms_category';
          field_functions = {
            payment_terms_category_id: 'logistics.snowflake_id()'
          }
          break;
        case 'currency':
          primaryKey = 'currency_id';
          editPrimaryKey = 'currency_id_text';
          table_name = 'archem_system.master_currency';
          field_functions = {
            currency_id: 'uuid_to_bin(uuid(),1)'
          }
          break;
        case 'haulers':
          primaryKey = 'hauler_id';
          table_name = 'logistics.haulers';
          break;
        case 'products':
          primaryKey = 'product_id';
          table_name = 'logistics.products';
          break;
        case 'drivers':
          primaryKey = 'driver_id';
          table_name = 'logistics.drivers'
          break;
        case 'tractorplateno':
          primaryKey = 'plate_number_id';
          table_name = 'logistics.plate_numbers';
          recordsToAdd = [];
          for (let i = 0, t = added_records.length; i < t; i++) {
            let _add = added_records[i];
            _add.is_tractor_plate_number = true;
            recordsToAdd.push(_add);
          }

          recordsToEdit = [];
          for (let i = 0, t = edited_records.length; i < t; i++) {
            let _edit = edited_records[i];
            _edit.is_tractor_plate_number = true;
            recordsToEdit.push(_edit);
          }
          break;
        case 'trailerplateno':
          primaryKey = 'plate_number_id';
          table_name = 'logistics.plate_numbers'

          recordsToAdd = [];
          for (let i = 0, t = added_records.length; i < t; i++) {
            let _add = added_records[i];
            if (!IsEmptyNullOrUndefined(_add.hauler_id)) {
              const qryHaulerId = `select hauler_id from logistics.haulers where name = ? and is_cancelled = 0`;
              const resHauler = await conn.query(qryHaulerId, [added_records[i].hauler_id]);
              _add.hauler_id = resHauler?.[0]?.[0]?.hauler_id || null;
            } else {
              _add.hauler_id = null;
            }

            if (IsEmptyNullOrUndefined(_add.no_of_compartments)) {
              _add.no_of_compartments = null;
            }
            _add.is_tractor_plate_number = false;
            recordsToAdd.push(_add);
          }

          recordsToEdit = [];
          for (let i = 0, t = edited_records.length; i < t; i++) {
            let _edit = edited_records[i];
            if (!IsEmptyNullOrUndefined(_edit.hauler_id)) {
              const qryHaulerId = `select hauler_id from logistics.haulers where name = ? and is_cancelled = 0`;
              const resHauler = await conn.query(qryHaulerId, [edited_records[i].hauler_id]);
              _edit.hauler_id = resHauler?.[0]?.[0]?.hauler_id || null;
            } else {
              _edit.hauler_id = null;
            }
            if (IsEmptyNullOrUndefined(_add.no_of_compartments)) {
              _add.no_of_compartments = null;
            }
            _edit.is_tractor_plate_number = false;
            recordsToEdit.push(_edit);
          }
          break;
        default:
          break;
      }

      if (list_type !== 'archembankaccounts') {
        await util.SaveList({ conn, added_records: recordsToAdd, deleted_records, edited_records: recordsToEdit, entered_by, primaryKey, table_name, field_functions, editPrimaryKey })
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
}