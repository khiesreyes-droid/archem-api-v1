const { isEmptyNullOrUndefined, GenerateUuidFromDB, Uuid_To_Bin, RemoveObjectKeys } = require('../../../utils/utils');
const db = require('../.././../database');

module.exports = {
  SaveCustomerDeliveryAdjustment: async (req, response, next) => {
    let conn = null;
    try {
      const { sales_order_id, purchase_order_id, adjustment_qty, adjustment_type, adjustments_uuid } = req.body;
      let params = req.body;

      // const isSalesContract = adjustment_type?.toLowerCase() === 'sc';
      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const util = require('../../_functions/HelperFunctions');

      let qry = '';

      const details = RemoveObjectKeys(params, ["formatted_balance", "adjustment_type", "product", "customer", "supplier", "point_of_destination_id", "point_of_origin_id"])
      if (adjustment_type.toLowerCase() === 'sc') {
        const __adjustments_uuid = isEmptyNullOrUndefined(adjustments_uuid) ? await GenerateUuidFromDB({ conn }) : params.adjustments_uuid;
        const scqaNo = await util.GetNewSequenceNo({ db: conn, sequence_name: 'scqa', prefix: 'SCQA', padZeroLength: 5 });

        details.scqa_no = scqaNo;
        const qrySC = sql.insertOnDuplicateUpdate('logistics.manual_adjustments', details, {
          adjustments_uuid: Uuid_To_Bin(__adjustments_uuid)
        });

        await conn.query(qrySC.text, qrySC.values);
        qry = `update logistics.sales_order set adjustments = ?, balance = balance + ? where sales_order_id = ?;`
        await conn.query(qry, [adjustment_qty, adjustment_qty, sales_order_id]);

      } else if (adjustment_type.toLowerCase() === 'po') {
        const __adjustments_uuid = isEmptyNullOrUndefined(adjustments_uuid) ? await GenerateUuidFromDB({ conn }) : params.adjustments_uuid;
        const scqaNo = await util.GetNewSequenceNo({ db: conn, sequence_name: 'poqa', prefix: 'POQA', padZeroLength: 5 });

        details.poqa_no = scqaNo;
        const qryPO = sql.insertOnDuplicateUpdate('logistics.manual_adjustments_purchase_contracts', details, {
          adjustments_uuid: Uuid_To_Bin(__adjustments_uuid)
        });

        await conn.query(qryPO.text, qryPO.values);
        qry = `update logistics.purchase_order set adjustments = ?, balance = balance + ? where purchase_order_id = ?;`
        await conn.query(qry, [adjustment_qty, adjustment_qty, purchase_order_id]);

      } else if (adjustment_type.toLowerCase() === 'it') {
        const scqaNo = await util.GetNewSequenceNo({ db: conn, sequence_name: 'itqa', prefix: 'ITQA', padZeroLength: 5 });

        const __adjustments_uuid = isEmptyNullOrUndefined(adjustments_uuid) ? await GenerateUuidFromDB({ conn }) : params.adjustments_uuid;

        details.itqa_no = scqaNo;
        const qryIt = sql.insertOnDuplicateUpdate('interplant.manual_adjustments', details, {
          adjustments_uuid: Uuid_To_Bin(__adjustments_uuid),
          interplant_transfer_uuid: Uuid_To_Bin(details.interplant_transfer_uuid)
        });
        await conn.query(qryIt.text, qryIt.values);
        qry = `update interplant.interplant_transfer set manual_adjustment = ? where interplant_transfer_uuid = uuid_to_bin(?,1);`
        await conn.query(qry, [params.adjustment_qty, params.interplant_transfer_uuid]);

        await conn.query(`delete from interplant.interplant_transfer_transactions where transaction_no like 'ITQA%'`);

        const newUuid = await GenerateUuidFromDB({ conn });
        const itQaToTransactions = {
          transaction_no: scqaNo,
          main_interplant_transfer_uuid: details.interplant_transfer_uuid,
          interplant_transfer_transaction_uuid: newUuid,
          main_supplier: params.supplier,
          main_product: params.product,
          qty_delivered: params.adjustment_qty,
          point_of_origin_id: params.point_of_origin_id,
          point_of_destination_id: params.point_of_destination_id,
          entered_by: params.entered_by,
          date_entered: null
        }
        const qryItQaToTransactions = sql.insert('interplant.interplant_transfer_transactions', itQaToTransactions, {
          main_interplant_transfer_uuid: Uuid_To_Bin(itQaToTransactions.main_interplant_transfer_uuid),
          interplant_transfer_transaction_uuid: Uuid_To_Bin(itQaToTransactions.interplant_transfer_transaction_uuid),
          date_entered: 'now()'
        })
        await conn.query(qryItQaToTransactions.text, qryItQaToTransactions.values);

        const utilUpdate = require('../../_functions/logistics/interplanttransfer');
        await utilUpdate.UpdateInterplantBalance({ conn, main_interplant_transfer_uuid: details.interplant_transfer_uuid });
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
  getAllOpenCustomerDelivery: async (request, response, next) => {
    try {
      const { adjustment_type } = request.query;

      if (adjustment_type === 'sc') {
        const res = await db.query('call logistics.sp_CustomerDelivery_Pending_SO(-1) ');
        return response.json({ open_sales_contracts: res[0] });
      } else if (adjustment_type === 'po') {
        // const res = await db.query('call logistics.sp_SupplierMonitoring_Open_PO(-1, NULL, null) ');
        const res = await db.query('call logistics.sp_ATL_Open_PO(-1) ');

        return response.json({ open_sales_contracts: res[0] });
      } else if (adjustment_type === 'it') {
        const res = await db.query('call interplant.sp_get_all_pending(null)');
        return response.json({ open_sales_contracts: res[0] })
      }
    } catch (err) {
      next(err);
    }
  },
  getFilterMasterTables: async (request, response, next) => {
    try {
      const qry = `
            SELECT customer_id, name FROM archem_master.customers where is_cancelled = false order by name;
            select product_id, name FROM logistics.products  where is_cancelled = false order by name;
            SELECT supplier_id, display_name FROM logistics.suppliers where is_cancelled = false order by display_name;
            select interplant_type_uuid_text AS interplant_type_uuid,concat(from_plant, ' to ', to_plant) as name  FROM interplant.vw_interplant_types ;
            `

      const res = await db.query(qry);
      return response.json({
        customers: res[0],
        products: res[1],
        suppliers: res[2],
        interplants: res[3]
      });
    } catch (err) {
      next(err);
    }
  },
  getAllManualAdjustments: async (request, response, next) => {
    try {
      const { adjustment_type, filter } = request.query;


      let qry = `
            SELECT a.adjustments_uuid_text AS adjustments_uuid,
                b.contract,
                cust.name AS customer,
                p.description AS product,
                a.remarks,
                a.adjustment_qty,
                u.full_name AS entered_by,
                logistics.fn_display_date(a.date_entered) as date_entered,
                a.scqa_no as qa_no
            FROM logistics.manual_adjustments a 
            INNER JOIN logistics.sales_order b ON a.sales_order_id = b.sales_order_id
            INNER JOIN archem_master.customers cust ON b.customer_id = cust.customer_id
            INNER JOIN logistics.vw_products_and_finished_products p ON b.product_id = p.product_id
            LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
            WHERE ${filter}
            ORDER BY a.date_entered desc
            `;

      if (adjustment_type === 'purchase_contract') {
        qry = `
                SELECT 
                    a.adjustments_uuid_text AS adjustments_uuid,
                    b.po_number as contract,
                    sup.business_name AS supplier,
                    p.description AS product,
                    a.remarks,
                    a.adjustment_qty,
                    u.full_name AS entered_by,
                    logistics.fn_display_date(a.date_entered) as date_entered,
                    a.poqa_no as qa_no
                FROM logistics.manual_adjustments_purchase_contracts a 
                INNER JOIN logistics.purchase_order b ON a.purchase_order_id = b.purchase_order_id
                INNER JOIN logistics.suppliers sup ON b.supplier_id = sup.supplier_id
                left JOIN logistics.vw_products p ON b.product_id = p.product_id
                LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                WHERE ${filter}
                ORDER BY a.date_entered desc
                `;
      } else if (adjustment_type === 'interplant') {
        qry = `SELECT 
                            a.adjustments_uuid_text AS adjustments_uuid,
                            b.interplant_no as contract,
                            concat(vit.from_plant, ' to ', vit.to_plant)  AS supplier,
                            p.description AS product,
                            a.remarks,
                            a.adjustment_qty,
                            u.full_name AS entered_by,
                            logistics.fn_display_date(a.date_entered) as date_entered,
                            a.itqa_no as qa_no
                        FROM interplant.manual_adjustments a 
                        INNER JOIN interplant.interplant_transfer b ON a.interplant_transfer_uuid = b.interplant_transfer_uuid
                        inner join interplant.vw_interplant_types vit on b.interplant_type_uuid = vit.interplant_type_uuid 
                        INNER JOIN logistics.vw_products p ON b.product_id = p.product_id
                        LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
                        WHERE ${filter}
                        ORDER BY a.date_entered desc
                        `
      }

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}