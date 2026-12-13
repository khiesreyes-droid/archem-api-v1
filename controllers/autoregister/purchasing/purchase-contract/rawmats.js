const db = require('../../../../database');
const { IsTrue } = require('../../../../helpers/utils');

module.exports = {
  SaveInitialVerified: async (req, response, next) => {
    let conn = null;
    try {
      const { purchase_order_id, noa_uuid, verified_by, is_noa } = req.body;

      const util = require('../../../_functions/PurchaseOrder');
      conn = await db.connection();
      await conn.beginTransaction();

      await util.ChangeStatus({ conn, noa_uuid, status_name: IsTrue(is_noa) ? "Temp Contract - For Archem Approval" : "For Archem Approval" });
      await util.SendEmailToApproverForRawMats({ poid: purchase_order_id, noa_uuid, entered_by: verified_by });
      await util.LogToHistory({ conn, purchase_order_id, noa_uuid, transaction_by: verified_by, transaction_description: 'Purchase contract verified and sent to Archem approvers' });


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
  SaveResyncAtlRules: async (req, response, next) => {
    try {
      const { purchase_order_id } = req.body;

      const qry = `call purchasing.sp_raw_purchase_contract_sync_atl_rules(?)`;

      const res = await db.query(qry, [purchase_order_id]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetDetailsOfSelectedAtlRule: async (request, response, next) => {
    try {
      const { } = request.query;

      const res = await db.query(qry);
      return response.json({});
    } catch (err) {
      next(err);
    }
  },
  GetRawMaterialsQualities: async (request, response, next) => {
    try {
      const { product_id } = request.query;

      const qry = ` 
            select row_number() over(order by raw_material_quality_id) as purchase_order_raw_materials_quality_id, raw_material_quality_id, unit, test_description, specification from archem_master.raw_material_qualities where raw_material_id = ?;
        `
      const res = await db.query(qry, [product_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetSelectedSupplierMasterTables: async (request, response, next) => {
    try {
      const { supplier_id } = request.query;

      const qryLists = ` 
          select delivery_id as shipping_terms_id, delivery_name as shipping_terms 
          from purchasing.master_sc_delivery a
          inner JOIN archem_master.supplier_shipping_terms b on a.delivery_id = b.shipping_terms_id 
          where is_cancelled = 0 and b.supplier_id = ${supplier_id} order by delivery_name;

          select a.payment_id as shipping_payment_terms_id, a.payment_name as shipping_payment_terms 
          from purchasing.master_sc_payment a
          inner JOIN archem_master.supplier_payment_terms b on a.payment_id = b.payment_term_id
          where is_cancelled = 0 and b.supplier_id = ${supplier_id}
          order by payment_name;

          select a.method_id as shipping_method_id, method_name as shipping_method 
          from purchasing.master_sc_method a
          inner join archem_master.supplier_shipping_methods b on a.method_id = b.method_id
          where is_cancelled = 0 and b.supplier_id = ${supplier_id}
          order by method_name;
      `

      const qryGrids = `
                select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as comments_id, booking_note, description as comments, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as instructions_id, booking_note, description as other_instructions, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                 
                select b.raw_material_id, a.raw_material_code, a.raw_material_name, a.sg, true as is_rawmats
                FROM archem_master.raw_materials a
                inner join archem_master.supplier_raw_materials b ON a.raw_material_id = b.raw_material_id
                where a.is_cancelled = 0 and b.supplier_id = ${supplier_id}
                order by a.raw_material_code;
                `;

      const qryOtherTerms = `
                select other_terms from purchasing.master_other_terms where transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select documents_required from purchasing.master_documents_required where transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
            `;

      const qryTaxCurrency = `
                select bin_to_uuid(a.currency_id,1) as currency_id, b.currency_symbol, b.currency_symbol_description, concat_ws(' - ', b.currency_symbol, b.currency_symbol_description) as currency_description, is_local_currency 
                from archem_master.supplier_currencies a 
                inner join archem_system.master_currency b on a.currency_id = b.currency_id 
                where supplier_id = ${supplier_id};
                
                select a.tax_rate_id, b.tax_rate_name, b.tax_rate_value from archem_master.supplier_tax_rates a inner join purchasing.master_sc_tax_rates b on a.tax_rate_id = b.tax_rate_id where supplier_id = ${supplier_id};
                
                select a.quality_id, a.quality_name 
                from purchasing.master_sales_contract_quality a
                inner JOIN archem_master.supplier_terms_quality b on a.quality_id = b.quality_id
                where b.supplier_id = ${supplier_id}
                order BY quality_name;
            `;

      const res = await db.query(qryLists + qryGrids + qryOtherTerms + qryTaxCurrency);
      return response.json({
        list_shipping_terms: res[0],
        list_shipping_payment_terms: res[1],
        list_shipping_method: res[2],
        grid_qty: res[3],
        grid_qly: res[4],
        grid_com: res[5],
        grid_ins: res[6],
        products: res[7],
        otherterms: res[8].length > 0 ? res[8][0].other_terms : '',
        documentsrequired: res[9].length > 0 ? res[9][0].documents_required : '',
        currencymapping: res[10],
        taxmapping: res[11],
        terms_quality: res[12]
      });

    } catch (err) {
      next(err);
    }
  },
  GetMasterTablesForFilter: async (request, response, next) => {
    try {
      const qry = `
            select  supplier_id, business_name
            from logistics.suppliers where is_cancelled = false 
            union all
            select supplier_id, supplier_name as business_name
            from purchasing.suppliers_nonraw where is_cancelled = false 
            order by business_name; 

                select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method order by shipping_method;
                select distinct coalesce(status_abbreviation, status_name) as status_name from purchasing.master_purchase_order_status where is_cancelled = false order by status_name;
                `;

      const res = await db.query(qry);
      return response.json({
        suppliersfilter: res[0],
        shippingmethod: res[1],
        status: res[2]
      });

    } catch (err) {
      next(err);
    }
  },
  GetAllRawMaterials: async (request, response, next) => {
    try {
      let { filter, plant_uuid, user_name } = request.query;

      if (filter) {
        filter = filter.replace(/pot.purchase_order_type = \'All Transactions\'/g, '-1 = -1');
      }
      filter = filter.replace(/\"/g, '');

      if (filter.trim().length > 0) {
        filter = ' AND (' + filter + ')';
      }

      const qry = `
      SET SESSION sql_mode = REPLACE(@@SESSION.sql_mode, 'ONLY_FULL_GROUP_BY', '');
      with cte_latest_noa AS
      (
          SELECT a.purchase_order_id, a.noa_uuid, ROW_NUMBER() OVER (PARTITION BY a.purchase_order_id ORDER BY a.purchase_order_date desc) AS rnk
          from purchasing.purchase_order_noa  a
      ), cte_latest_noa_details AS 
      (
          select a.purchase_order_id, a.noa_uuid, a.unit_price, a.quantity, a.tax_rate_id, a.hauler_company_id, h.name as hauler, a.currency_id
          FROM purchasing.purchase_order_noa a
          inner JOIN cte_latest_noa b on a.noa_uuid = b.noa_uuid AND b.rnk = 1,
          json_table(IFNULL(a.hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
          left join logistics.haulers h on t.id = h.hauler_id 
      )
    
          select
              bin_to_uuid(po.purchase_order_id,1) as purchase_order_id,
              null as noa_uuid,
              pot.purchase_order_type,
              po.purchase_order_no,
              date_format(po.purchase_order_date, '%a, %d-%b-%Y') as purchase_order_date,
              s.business_name as vendor,
              sm.method_name as shipping_method,
              u.full_name,
              date_format(po.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
              cu.currency_symbol,
              po.total,
              CASE WHEN st.status_name = 'For Archem Approval' THEN CONCAT('For Approval of ', coalesce(poa.first_approvers, '')) ELSE st.status_name END AS status_name,
              st.status_abbreviation as status_name_for_grouping,
              st.status_color,
              po.transaction_paid,
              po.transaction_served,
              po.remarks,
              coalesce(poa.total_pending_approval,0) as total_pending_approval,
              coalesce(poa.first_approver_user_ids, '') as first_approver_user_ids,
              coalesce(poa.first_approvers, '') as first_approvers, 
              ap.plant_name,
              prd.product,
              prd.quantity,
              prd.unit_price,
              prd.uom,
              vattypes.vat_type_name AS vat_type_name,
              terms.shipping_payment_terms as credit_terms,
              po.date_entered as date_entered_sort,
              st.status_abbreviation,
              st.badge_color,
              '' as hauler,
              tdc.report_name as trade_position
          from purchasing.purchase_order po
          LEFT JOIN purchasing.purchase_order_noa noa on po.purchase_order_id = noa.purchase_order_id
          left join purchasing.vw_suppliers_raw_non_raw s on po.supplier_id = s.supplier_id            
          left join purchasing.master_sc_method sm on sm.method_id = noa.shipping_method_id
          -- left join purchasing.master_shipping_method sm on po.shipping_method_id = sm.shipping_method_id
          left join archem_system.master_currency cu on po.currency_id = cu.currency_id
          left join purchasing.master_purchase_order_type pot on po.purchase_order_type_id = pot.purchase_order_type_id
          left join archem_system.users u on po.entered_by = u.user_id
          left join purchasing.master_purchase_order_status st on po.status_id = st.status_id
          left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
          LEFT JOIN purchasing.master_shipping_payment_terms terms ON po.payment_mode_id = terms.shipping_payment_terms_id
          LEFT JOIN purchasing.master_shipping_method method ON po.shipping_method_id = method.shipping_method_id
          left join trade_summary.trading_dashboard_categories tdc on tdc.report_category_id = po.trade_position_id
          LEFT JOIN 
          (
              SELECT pop1.purchase_order_id, pop1.description AS product, pop1.unit AS uom, pop1.quantity, pop1.unit_price
              FROM purchasing.purchase_order_products pop1
              inner join purchasing.purchase_order po1 ON pop1.purchase_order_id = po1.purchase_order_id
              INNER join purchasing.master_purchase_order_type mpot1 ON po1.purchase_order_type_id = mpot1.purchase_order_type_id AND mpot1.prefix_type = 'raw_materials'
              WHERE pop1.type_of_data = 'PRD'
          ) prd ON po.purchase_order_id = prd.purchase_order_id
          LEFT JOIN purchasing.master_unit_price_vat_types vattypes ON po.unit_price_vat_type_id = vattypes.vat_types_id
          left join logistics.purchase_order lpo on lpo.purchasing_purchase_order_id = po.purchase_order_id
          left join 
          (select purchase_order_id, group_concat(description separator ', ') as description from purchasing.purchase_order_products where type_of_data = 'PRD' and description is not null) pop on po.purchase_order_id = pop.purchase_order_id -- and pop.type_of_data = 'PRD'
          left join
          (
              select a.purchase_order_id, count(*) as total_pending_approval, b.first_approver_user_ids, b.first_approvers
              from purchasing.purchase_order_approvers a
              inner join
              (
                  -- get first approval id
                  SELECT
                      x.purchase_order_id, concat_ws(';',approver_user_id, alternate_approver_user_id, third_approver_user_id) as first_approver_user_ids, concat_ws(' / ', u.full_name, au.full_name, th.full_name) as first_approvers
                  FROM purchasing.purchase_order_approvers x
                  INNER JOIN
                  (
                      select purchase_order_id, min(approver_sequence) as first_approver_sequence
                      from purchasing.purchase_order_approvers
                      where date_approved is null
                      group by purchase_order_id
                  ) y on x.purchase_order_id = y.purchase_order_id and x.approver_sequence  = y.first_approver_sequence
                  INNER JOIN archem_system.users u on x.approver_user_id = u.user_id
                  LEFT JOIN archem_system.users au on x.alternate_approver_user_id = au.user_id
                  LEFT JOIN archem_system.users th on x.third_approver_user_id = th.user_id
                  WHERE x.date_approved is null
              ) b on a.purchase_order_id = b.purchase_order_id
              where date_approved is null
              group by a.purchase_order_id, b.first_approver_user_ids, b.first_approvers
          ) poa on po.purchase_order_id = poa.purchase_order_id
          where -- po.is_cancelled = 0 and 
              ('1' = ? or po.plant_uuid = uuid_to_bin(?,1) ) 
          AND pot.purchase_order_type = 'Raw Materials'
          AND noa.noa_uuid is null
          ${filter}

          UNION ALL

          SELECT
              bin_to_uuid(po.purchase_order_id,1) AS purchase_order_id,
              bin_to_uuid(noa.latest_noa_uuid,1) AS noa_uuid,
              'Raw Materials' AS purchase_order_type,
              po.purchase_order_no,
              date_format(noa.latest_purchase_order_date, '%a, %d-%b-%Y') as purchase_order_date,
              s.business_name as vendor,
              sm.method_name as shipping_method,
              u.full_name,
              date_format(po.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
              cu.currency_symbol,
              po.total,
              CASE WHEN st.status_name = 'For Archem Approval' THEN CONCAT('For Approval of ', coalesce(poa.first_approvers, '')) 
                    ELSE st.status_name END AS status_name,
              st.status_abbreviation as status_name_for_grouping,
              st.status_color,
              po.transaction_paid,
              po.transaction_served,
              po.remarks,
              coalesce(poa.total_pending_approval,0) as total_pending_approval,
              coalesce(poa.first_approver_user_ids, '') as first_approver_user_ids,
              coalesce(poa.first_approvers, '') as first_approvers, 
              ap.plant_name, 
              prd.description as product,
              po.quantity,
              lnd.unit_price,
              uom.uom_name AS uom,
              tax.tax_rate_name as vat_type_name,
                --  vattypes.vat_type_name AS vat_type_name,
              -- terms.shipping_payment_terms as credit_terms,
              scp.payment_name AS credit_terms,
              po.date_entered as date_entered_sort,
              st.status_abbreviation,
              st.badge_color,
              lnd.hauler,
              tdc.report_name as trade_position
          FROM purchasing.purchase_order po
          INNER JOIN purchasing.vw_latest_purchase_order_noa noa ON noa.purchase_order_id = po.purchase_order_id
          left join purchasing.vw_suppliers_raw_non_raw s on po.supplier_id = s.supplier_id  
          left join archem_system.users u on po.entered_by = u.user_id
          left join purchasing.master_purchase_order_status st on noa.latest_status_id = st.status_id
          left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
          LEFT JOIN purchasing.master_shipping_payment_terms terms ON noa.latest_payment_mode_id = terms.shipping_payment_terms_id 
          LEFT JOIN logistics.vw_products prd ON po.product_id = prd.product_id
          left JOIN purchasing.vw_master_uom uom ON po.uom_id = uom.uom_id
          LEFT JOIN purchasing.master_unit_price_vat_types vattypes ON po.unit_price_vat_type_id = vattypes.vat_types_id
          left join purchasing.master_sc_method sm on sm.method_id = noa.latest_shipping_method_id
          -- LEFT JOIN purchasing.master_shipping_method sm ON noa.latest_shipping_method_id = sm.shipping_method_id
          LEFT JOIN purchasing.vw_purchase_order_approval_details poa ON poa.purchase_order_id = po.purchase_order_id
          left join purchasing.master_purchase_order_type pot on po.purchase_order_type_id = pot.purchase_order_type_id
          left join logistics.purchase_order lpo on lpo.purchasing_purchase_order_id = po.purchase_order_id
          left join cte_latest_noa_details lnd on lnd.purchase_order_id = po.purchase_order_id
          left join purchasing.master_sc_tax_rates tax on tax.tax_rate_id = lnd.tax_rate_id
          left join archem_system.master_currency cu on lnd.currency_id = cu.currency_id 
          left JOIN purchasing.master_sc_payment scp ON noa.latest_payment_mode_id = scp.payment_id
          left join trade_summary.trading_dashboard_categories tdc on tdc.report_category_id = po.trade_position_id
          WHERE -- po.is_cancelled = 0 and 
            ('1' = ? or po.plant_uuid = uuid_to_bin(?,1) )
          ${filter} 
          order by date_entered_sort desc; 
      `;

      const uuid = require('uuid');
      const _tempuuid = (plant_uuid === '1' ? uuid.v4() : plant_uuid)
      const res = await db.query(qry, [plant_uuid, _tempuuid, plant_uuid, _tempuuid]);

      const util = require('../../../../utils/utils'); // . /utils/utils
      const groupByStatus = util.groupBy(['status_name_for_grouping']);

      let stats = {};
      for (let [groupName, values] of Object.entries(groupByStatus(res[1]))) {
        stats[groupName] = values.length;
      }
      return response.json({ table: res[1], stats });
    } catch (err) {
      next(err);
    }
  },
}