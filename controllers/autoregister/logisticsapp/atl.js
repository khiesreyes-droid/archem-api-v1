const db = require('../../../database');
const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { strToNumber } = require('../../../utils');

module.exports = {
  SaveATLTimelineTask: async (req, response, next) => {
    try {
      const { authority_to_load_id, atl_task_id, by, is_start } = req.body;

      const sql = require('../../../sql-query-generator');

      const fields = {
        authority_to_load_id,
        atl_task_id,
        [is_start ? 'start_by' : 'end_by']: by,
        [is_start ? 'start_date' : 'end_date']: ''
      }
      const qry = sql.insertOnDuplicateUpdate('logistics.atl_tasks', fields, {
        [is_start ? 'start_date' : 'end_date']: 'now()'
      })

      await db.query(qry.text, qry.values);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveATLTimelineRemarks: async (req, response, next) => {
    try {
      const { atl_task_id, authority_to_load_id, remarks, by } = req.body;
      const qry = `
      insert into logistics.atl_timeline_remarks (authority_to_load_id, atl_task_id, remarks, entered_by, date_entered)
      values (?, ?, ?, ?, now())
      `;

      await db.query(qry, [authority_to_load_id, atl_task_id, remarks, by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetATLTimeline: async (request, response, next) => {
    try {
      const { authority_to_load_id } = request.query;
      const qry = `CALL logistics.sp_atl_timeline(?)`

      const res = await db.query(qry, [authority_to_load_id]);

      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  SaveATLTraderApproved: async (req, response, next) => {
    try {
      const { atl_id, approved_by } = req.body;

      const qry = `call logistics.sp_atl_approve(?,?)`;

      const res = await db.query(qry, [atl_id, approved_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveATLVerified: async (req, response, next) => {
    try {
      const { atl_id, verified_by } = req.body;

      const qry = `
          update logistics.atl set
            is_verified = 1,
            verified_by = ?,
            verified_date = now()
          where authority_to_load_id = ?;


          set @task4_id = null;
            SELECT atl_task_id INTO @task4_id FROM logistics.master_atl_tasks WHERE task_order = 4;
            insert INTO logistics.atl_timeline (authority_to_load_id, atl_task_id, end_date, end_by)
            VALUES (?, @task4_id, now(), ?)
            ON DUPLICATE KEY UPDATE
                end_date = now(),
                end_by = ?; 
          `;

      await db.query(qry, [verified_by, atl_id, atl_id, verified_by, verified_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  PrintATL: async (request, response, next) => {
    try {
      const { atl_id } = request.query;
      const util = require('../../_functions/logistics/atl')
      await util.DowloadATL({ atl_id, response });

      console.log('end')
    } catch (err) {
      next(err);
    }
  },
  GetATLDetails: async (request, response, next) => {
    try {
      const { atl_id } = request.query;
      const qry = `call logistics.sp_ATL_Get_Details(?)`

      const res = await db.query(qry, [atl_id]);
      return response.json(res[0][0]);
    } catch (err) {
      next(err);
    }
  },
  GetATLList: async (request, response, next) => {
    try {
      const { filter } = request.query;
      const util = require('../../_functions/logistics/atl')

      const res = await util.GetATLS({ conn: db, filter })
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  CancelATL: async (req, response, next) => {
    try {
      const { atl_id, cancelled_by } = req.body;
      const util = require('../../_functions/logistics/atl');
      await util.CancelATL({ conn: db, authority_to_load_id: atl_id, cancelled_by });
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveATL: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/logistics/atl');
      let _details = JSON.parse(JSON.stringify(params));
      let cleaned = await util.SetToNullEmptyFields({ details: _details });
      cleaned = await util.RemoveExtraFields({ details: _details });

      const atlNo = await util.GetNewATLNoForMain({ conn, is_editing: (_details.authority_to_load_id || -1) > -1, atl_no: _details.atl_no || '' })

      _details.atl_no = atlNo;
      cleaned.atl_no = atlNo;
      const atlIdOfMain = await util.SaveATL({ conn, details: cleaned });
      await util.UpdatePurchaseOrderBalance({ conn, purchase_order_id: _details.main_purchase_order_id })

      if ((!IsEmptyNullOrUndefined(params.excess_on_purchase_order_id) && strToNumber(params.excess_on_purchase_order_id) > 0 && strToNumber(params?.excess_on_purchase_contract?.quantity_delivered) > 0)) {
        cleaned.main_purchase_order_id = params.excess_on_purchase_order_id;
        cleaned.excess_on_purchase_order_id = params.main_purchase_order_id;
        cleaned.qty_delivered = params.excess_qty_delivered;
        cleaned.qty_delivered_on_allowable_for_main = params.qty_delivered_on_allowable_for_excess;
        cleaned.authority_to_load_id = params.excess_on_authority_to_load_id || null;

        const atlIdOfExcess = await util.SaveATL({ conn, details: cleaned });
        await util.UpdatePurchaseOrderBalance({ conn, purchase_order_id: params.excess_on_purchase_order_id })
        await util.UpdateMainAndExcessAtlIds({ conn, main_authority_to_load_id: atlIdOfMain, excess_on_authority_to_load_id: atlIdOfExcess })
      }
      await conn.commit();
      await conn.release();
      return response.json({ atl_no: atlNo });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetFieldsToShow: async (request, response, next) => {
    try {
      const { purchase_order_id } = request.query;
      const qry = `
      SELECT f.atl_field_name, f.value_same_with_fields_in_atl_name, f.atl_field_uom_id, f.value_same_with_fields_in_atl_uom_id, UPPER(u.abbreviation) AS uom_name
      from logistics.purchase_order po
      inner join purchasing.purchase_order ppo ON po.purchasing_purchase_order_id = ppo.purchase_order_id
      inner join purchasing.purchase_contract_atl_fields f ON ppo.purchase_order_id = f.purchase_order_id
      left JOIN logistics.uom u ON f.atl_field_uom_id = u.uom_id
      WHERE po.purchase_order_id = ?;
      `

      const res = await db.query(qry, [purchase_order_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetAllPendingPO: async (request, response, next) => {
    try {
      const { atl_id } = request.query;
      const rows = await db.query(`call logistics.sp_ATL_Open_PO(?)`, [atl_id || null]);
      return response.json(rows[0]);
    } catch (err) {
      next(err);
    }
  },
  GetAllPendingPOForExcess: async (request, response, next) => {
    try {
      const { main_atl_id, main_purchase_order_id } = request.query;
      const rows = await db.query(`call logistics.sp_ATL_Open_PO_On_Excess(?,?)`, [main_atl_id || -1, main_purchase_order_id || null]);
      return response.json(rows[0]);
    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const { atl_id } = request.query;
      const util = require('../../_functions/logistics/atl');
      const tables = await util.MasterTables(atl_id || -1);
      return response.json(tables);
    } catch (err) {
      next(err);
    }
  },
}