const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { Uuid_To_Bin } = require('../../../utils/utils');
const db = require('../.././../database');

module.exports = {
  CancelInterplantTransfer: async (req, response, next) => {
    let conn = null;
    try {
      const { interplant_transfer_uuid, cancelled_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const qry = ` 
            update interplant.interplant_transfer set is_cancelled = 1, cancelled_by = ?, date_cancelled = now()  where interplant_transfer_uuid = uuid_to_bin(?,1);
            select interplant_no from interplant.interplant_transfer  where interplant_transfer_uuid = uuid_to_bin(?,1);
            `;

      const res = await conn.query(qry, [cancelled_by, interplant_transfer_uuid, interplant_transfer_uuid]);
      const interplant_no = res[0][1][0].interplant_no;
      await conn.commit();
      await conn.release();
      return response.json({ interplant_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  ApproveTransfer: async (req, response, next) => {
    let conn = null;
    try {
      const { interplant_transfer_uuid, approved_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const qry = `
            update interplant.interplant_transfer_approvers set approved_by = ?, date_approved = now() where interplant_transfer_uuid = uuid_to_bin(?,1);
            update interplant.interplant_transfer set status_code = 'A' where interplant_transfer_uuid = uuid_to_bin(?,1);
            `;

      await conn.query(qry, [approved_by, interplant_transfer_uuid, interplant_transfer_uuid]);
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
  getInterPlantTransferDetails: async (request, response, next) => {
    try {
      const { interplant_transfer_uuid } = request.query;

      const qry = `
            SELECT 
                a.interplant_transfer_uuid_text AS interplant_transfer_uuid, a.interplant_type_uuid_text AS interplant_type_uuid, a.interplant_no, a.quantity, a.product_id, a.uom_id ,
                a.hauler_company_id, a.hauler_representative, a.hauler_contact_no, a.allowable_lead_time, a.hauling_rate_amount, bin_to_uuid(a.hauling_rate_type_uuid,1) AS hauling_rate_type_uuid,
                a.p_o_company_id, a.p_o_address, a.p_o_representative, a.p_o_contact_no, a.p_d_company_id, a.p_d_address, a.p_d_representative, cast(a.sg AS DOUBLE) AS sg, a.p_d_contact_no, a.source_plant 
            FROM interplant.interplant_transfer a
            where interplant_transfer_uuid = uuid_to_bin(?,1);
            `;
      const res = await db.query(qry, [interplant_transfer_uuid]);
      const details = res[0];
      if (details) {
        details.hauler_company_id = Array.isArray(details.hauler_company_id) ? details.hauler_company_id : details.hauler_company_id.split(',')
      }

      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  SaveInterPlantTransfer: async (req, response, next) => {
    let conn = null;
    try {
      let params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const utilInterPlant = require('../../_functions/interplanttransfer');
      const _interplant_transfer_uuid = IsEmptyNullOrUndefined(params.interplant_transfer_uuid) ? await utilInterPlant.GenerateNewUuid({ conn }) : params.interplant_transfer_uuid;

      params.interplant_no = await utilInterPlant.GenerateInterplantNo({ conn, details: params });
      params.interplant_transfer_uuid = _interplant_transfer_uuid;
      params.balance = params.quantity;

      // if (!IsEmptyNullOrUndefined(params.hauler_company_id)) {
      //     params.hauler_company_id = JSON.stringify(!Array.isArray(params.hauler_company_id) ? params.hauler_company_id.split(',') : params.hauler_company_id);
      // }

      params.hauler_company_id = JSON.stringify(params.hauler_company_id);
      const qry = sql.replaceInto('interplant.interplant_transfer', params, {
        interplant_transfer_uuid: Uuid_To_Bin(_interplant_transfer_uuid),
        interplant_type_uuid: Uuid_To_Bin(params.interplant_type_uuid),
        hauling_rate_type_uuid: Uuid_To_Bin(params.hauling_rate_type_uuid)
      });

      await utilInterPlant.SaveApprovers({ conn, interplant_transfer_uuid: _interplant_transfer_uuid });

      await conn.query(qry.text, qry.values);

      await conn.commit();
      await conn.release();
      return response.json({ interplant_no: params.interplant_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const qry = `
            SELECT bin_to_uuid(a.interplant_type_uuid,1) AS interplant_type_uuid, f.plant_name AS from_plant, t.plant_name AS to_plant, a.prefix, a.sequence_no,
                CONCAT('From ', f.plant_name, ' To ', t.plant_name) AS inter_plant_name,
                f.customer_supplier_id as from_customer_supplier_id, 
                t.customer_supplier_id as to_customer_supplier_id
            FROM interplant.interplant_types a
            INNER JOIN archem_system.archem_plants f ON a.from_plant_uuid = f.plant_uuid
            inner join archem_system.archem_plants t ON a.to_plant_uuid = t.plant_uuid;

            SELECT product_id, name, description as product, sg_conversion FROM logistics.products WHERE is_cancelled = false;
            SELECT uom_id, uom_name FROM logistics.uom; 
            SELECT hauler_id, name FROM logistics.haulers where is_cancelled = 0 ORDER BY name;
            select hauling_rate_uuid_text AS hauling_rate_uuid, hauling_rate_name FROM purchasing.master_hauling_rates;
            select customer_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, buyer_email as email, buyer_signatory as buyer_signatory_name from archem_master.customers where is_cancelled = false order by business_name;
            `;

      // select customer_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, buyer_email as email, buyer_signatory as buyer_signatory_name from archem_master.customers where is_cancelled = false order by business_name;

      const res = await db.query(qry);
      return response.json({
        types: res[0],
        products: res[1],
        uoms: res[2],
        haulers: res[3],
        hauling_rates: res[4],
        customers: res[5]
      });
    } catch (err) {
      next(err);
    }
  },
  GetAllInterPlantTransfers: async (request, response, next) => {
    try {
      // const {} = request.query;

      const qry = `
            SELECT a.interplant_transfer_uuid_text AS interplant_transfer_uuid, 
                a.interplant_no,
                b.inter_plant_name,
                prod.description AS product,
                concat(format(a.quantity, 0), ' ', UPPER(u.abbreviation)) as quantity,
                ifnull(us.full_name, a.entered_by) as entered_by,
                logistics.fn_display_date(a.date_entered) AS date_entered,

                CASE WHEN a.status_code = 'F' THEN CONCAT(s.status_name, ' of ', ita.approvers_name)
                    ELSE s.status_name
                end AS status,
                ita.approvers_user_ids as approver_user_ids
            FROM interplant.interplant_transfer a 
            INNER JOIN interplant.vw_interplant_types b ON a.interplant_type_uuid = b.interplant_type_uuid
            INNER JOIN logistics.products prod ON a.product_id = prod.product_id
            inner JOIN logistics.uom u ON a.uom_id = u.uom_id
            left join archem_system.users us on a.entered_by = us.user_id
            LEFT JOIN interplant.master_status s ON a.status_code = s.status_code
            LEFT JOIN interplant.vw_interplant_transfer_approvers ita ON ita.interplant_transfer_uuid = a.interplant_transfer_uuid AND ita.approver_sequence = 1
            WHERE a.is_cancelled = 0
            ; 
            `;

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}