const db = require('../../../database');

module.exports = {
  GetOpenInterTransferDetails: async (request, response, next) => {
    try {
      const { interplant_transfer_uuids } = request.query;

      const qry = `
            WITH cte_atl_interplants AS 
            (
                SELECT 
                    s.supplier_id, s.business_name AS supplier, 
                    DATE_FORMAT(it.date_entered, '%M') AS inter_month,
                    it.quantity, p.description AS product, u.abbreviation AS uom, atl.total_quantity_delivered,
                    it.quantity - IFNULL(atl.total_quantity_delivered, 0) AS balance,
                    it.interplant_transfer_uuid_text AS interplant_transfer_uuid,
                    it.interplant_no
                FROM interplant.interplant_transfer it
                inner JOIN interplant.interplant_types it1 ON it.interplant_type_uuid = it1.interplant_type_uuid
                INNER JOIN logistics.products p ON it.product_id = p.product_id
                inner JOIN logistics.uom u ON  u.uom_id = it.uom_id
                left JOIN (
                    SELECT
                            atl.interplant_transfer_uuid,
                            SUM(sm.quantity_delivered) AS total_quantity_delivered
                        FROM logistics.authority_to_load atl
                            INNER JOIN logistics.supplier_monitoring sm ON atl.authority_to_load_id = sm.authority_to_load_id
                        WHERE atl.is_cancelled = FALSE
                            AND sm.is_cancelled = FALSE  
                            AND atl.interplant_transfer_uuid is NOT NULL 
                        GROUP BY atl.interplant_transfer_uuid
                ) atl ON it.interplant_transfer_uuid = atl.interplant_transfer_uuid
                inner JOIN logistics.suppliers s ON s.supplier_id = it1.supplier_id
                WHERE it.interplant_transfer_uuid_text IN (${interplant_transfer_uuids.split(',').map(i => `'${i}'`).join(',')})
            )

            SELECT  
                a.interplant_no,
                a.product,
                a.uom,
                SUM(a.quantity) AS contract_quantity,
                SUM(a.total_quantity_delivered) AS total_quantity_delivered,
                SUM(a.quantity) - IFNULL(SUM(a.total_quantity_delivered),0) AS balance,
                '${interplant_transfer_uuids}' as interplant_transfer_uuids
            FROM cte_atl_interplants a 
            GROUP BY  
                a.interplant_no,
                a.product,
                a.uom
            HAVING SUM(a.quantity) - IFNULL(SUM(a.total_quantity_delivered),0) > 0
            `;


      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetOpenInterPlants: async (request, response, next) => {
    try {
      // const {} = request.query;
      // const qry = `
      // WITH cte_atl_interplants AS 
      // (
      //     SELECT 
      //         s.supplier_id, s.business_name AS supplier, 
      //         DATE_FORMAT(it.date_entered, '%M') AS inter_month,
      //         it.quantity, p.description AS product, u.abbreviation AS uom, atl.total_quantity_delivered,
      //         it.quantity - IFNULL(atl.total_quantity_delivered, 0) AS balance,
      //         it.interplant_transfer_uuid_text AS interplant_transfer_uuid
      //     FROM interplant.interplant_transfer it
      //     inner JOIN interplant.interplant_types it1 ON it.interplant_type_uuid = it1.interplant_type_uuid
      //     INNER JOIN logistics.products p ON it.product_id = p.product_id
      //     inner JOIN logistics.uom u ON  u.uom_id = it.uom_id
      //     left JOIN (
      //         SELECT
      //                 atl.interplant_transfer_uuid,
      //                 SUM(sm.quantity_delivered) AS total_quantity_delivered
      //             FROM logistics.authority_to_load atl
      //                 INNER JOIN logistics.supplier_monitoring sm ON atl.authority_to_load_id = sm.authority_to_load_id
      //             WHERE atl.is_cancelled = FALSE
      //                 AND sm.is_cancelled = FALSE  
      //                 AND atl.interplant_transfer_uuid is NOT NULL 
      //             GROUP BY atl.interplant_transfer_uuid
      //     ) atl ON it.interplant_transfer_uuid = atl.interplant_transfer_uuid
      //     inner JOIN logistics.suppliers s ON s.supplier_id = it1.supplier_id
      //     where it.is_cancelled = false
      // )

      // SELECT 
      //     a.supplier,
      //     a.inter_month,
      //     a.product,
      //     a.uom,
      //     SUM(a.quantity) AS contract_quantity,
      //     SUM(a.total_quantity_delivered) AS total_quantity_delivered,
      //     SUM(a.quantity) - IFNULL(SUM(a.total_quantity_delivered),0) AS balance,
      //     GROUP_CONCAT(a.interplant_transfer_uuid SEPARATOR ',') AS interplant_transfer_uuids
      // FROM cte_atl_interplants a 
      // GROUP BY a.supplier,
      //     a.inter_month,
      //     a.product,
      //     a.uom
      // HAVING SUM(a.quantity) - IFNULL(SUM(a.total_quantity_delivered),0) > 0

      // `
      const qry = `
            
WITH cte_atl_interplants AS 
(
    SELECT 
        fs.supplier_id,  
        CONCAT('Archemicals Corp ', itt.from_plant) as supplier,
        DATE_FORMAT(it.date_entered, '%M') AS inter_month,
        it.quantity, p.description AS product, u.abbreviation AS uom, 
        it.quantity - it.balance AS total_quantity_delivered,
        it.balance AS balance,
        it.interplant_transfer_uuid_text AS interplant_transfer_uuid
    FROM interplant.interplant_transfer it 
    INNER JOIN interplant.vw_interplant_types itt ON it.interplant_type_uuid = itt.interplant_type_uuid
    left JOIN logistics.suppliers fs ON fs.supplier_id = itt.from_supplier_id
    INNER JOIN logistics.products p ON it.product_id = p.product_id
    inner JOIN logistics.uom u ON  u.uom_id = it.uom_id 
    where it.is_cancelled = false
        AND it.status_code = 'A'
        and it.balance > 0
)

SELECT 
    a.supplier,
    a.inter_month,
    a.product,
    a.uom,
    SUM(a.quantity) AS contract_quantity,
    SUM(a.total_quantity_delivered) AS total_quantity_delivered,
    SUM(a.quantity) - IFNULL(SUM(a.total_quantity_delivered),0) AS balance,
    GROUP_CONCAT(a.interplant_transfer_uuid SEPARATOR ',') AS interplant_transfer_uuids
FROM cte_atl_interplants a 
GROUP BY a.supplier,
    a.inter_month,
    a.product,
    a.uom 
 `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetDeliveryReport: async (request, response, next) => {
    try {
      let { filter } = request.query;

      filter = filter.replace(/"/g, '');
      const qryOLD = `
            select 
                ifnull(cd.main_customer_delivery_id, cd.customer_delivery_id) AS customer_delivery_id, 
                so.contract, 
                prod.name AS product_code,
                prod.description AS product,
                so.quantity AS contract_quantity, 
                cd.quantity_delivered,
                sou.abbreviation AS sales_contract_uom,
                CASE WHEN cd.is_cancelled = 1 THEN 0 else new_total_balance end AS balance, 
                st.name AS status,
                logistics.fn_display_date(cd.delivery_date) as delivery_date,
                c.name AS customer, 
                CASE WHEN IFNULL(cd.dr_no, '') = '' THEN cd.delivery_note_no ELSE cd.dr_no end AS dr_cdi_no,
                cd.atw_no,
                cd.ticket_no,
                CASE WHEN so.uom_id = cd.archem_scale_uom_id THEN cd.archem_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.archem_scale_conversion) END AS archem_scale, 
                CASE WHEN so.uom_id = 1 THEN cd.supplier_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.supplier_scale_conversion) END AS supplier_scale,
                CASE WHEN so.uom_id = cd.customer_scale_uom_id THEN cd.customer_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.customer_scale_conversion) end AS customer_scale,
                (
                    CASE WHEN so.uom_id = cd.customer_scale_uom_id THEN cd.customer_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.customer_scale_conversion) END
                    -
                    CASE WHEN so.uom_id = cd.archem_scale_uom_id THEN cd.archem_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.archem_scale_conversion) END
                ) AS weight_diff,
                sources.source_name AS source 
            from logistics.customer_delivery cd 
            inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            inner join archem_master.customers c on so.customer_id = c.customer_id
            inner join logistics.products prod on so.product_id = prod.product_id
            inner join logistics.vw_open_sales_contract osc on osc.sales_order_id = so.sales_order_id
            left join logistics.status st ON st.status_id = cd.status_id
            LEFT JOIN logistics.master_source sources ON cd.source_id = sources.source_id 
            left JOIN logistics.uom sou ON so.uom_id = sou.uom_id
            left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
            left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
            left JOIN logistics.uom final_qty_uom ON final_qty_uom.uom_id = cd.final_quantity_for_billing_uom_id
            left join logistics.passfail pf on pf.passfail_id = cd.is_pass
            left join archem_system.users us1 on us1.user_id = cd.entered_by
            where 
                    so.is_cancelled = 0
                AND cd.is_cancelled = 0 
            `

      const qry = `
            select 
    ifnull(cd.main_on_customer_delivery_id, cd.customer_delivery_id) AS customer_delivery_id, 
    so.contract, 
    prod.name AS product_code,
    prod.description AS product,
    so.quantity AS contract_quantity, 
    cd.qty_delivered as quantity_delivered,
    sou.abbreviation AS sales_contract_uom,
    CASE WHEN cd.is_cancelled = 1 THEN 0 else cd.balance end AS balance, 
    st.name AS status,
    logistics.fn_display_date(cd.delivery_date) as delivery_date,
    c.name AS customer, 
    CASE WHEN IFNULL(cd.dr_no, '') = '' THEN cd.delivery_note_no ELSE cd.dr_no end AS dr_cdi_no,
    cd.atw_no,
    cd.ticket_no,
    cd.archem_scale, 
    UPPER(archem_uom.abbreviation) AS archem_scale_uom,
    cd.supplier_scale AS supplier_scale,
    UPPER(supplier_scale_uom.abbreviation) AS supplier_scale_uom,
    cd.customer_scale AS customer_scale,
    UPPER(customer_scale_uom.abbreviation) AS customer_scale_uom,
    cd.weight_difference AS weight_diff,
    sources.source_name AS source 
from logistics.customer_delivery cd 
inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
inner join archem_master.customers c on so.customer_id = c.customer_id
inner join logistics.products prod on so.product_id = prod.product_id
inner join logistics.vw_open_sales_contract osc on osc.sales_order_id = so.sales_order_id
left join logistics.status st ON st.status_id = cd.status_id
LEFT JOIN logistics.master_source sources ON cd.source_id = sources.source_id 
left JOIN logistics.uom sou ON so.uom_id = sou.uom_id
left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
left join logistics.uom supplier_scale_uom on cd.supplier_scale_uom_id = supplier_scale_uom.uom_id

left join logistics.uom customer_scale_uom on cd.customer_scale_uom_id = customer_scale_uom.uom_id

left JOIN logistics.uom final_qty_uom ON final_qty_uom.uom_id = cd.final_quantity_for_billing_uom_id
left join logistics.passfail pf on pf.passfail_id = cd.is_pass
left join archem_system.users us1 on us1.user_id = cd.entered_by
where 
        so.is_cancelled = 0
    AND cd.is_cancelled = 0 
    and so.balance > 0
            `
      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardSuppliersOpenPo: async (request, response, next) => {
    try {
      const qry = `call logistics.sp_Dashboard_SuppliersOpenPo();`

      const res = await db.query(qry);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardCustomersOpenSo: async (request, response, next) => {
    try {
      const qry = `call logistics.sp_Dashboard_CustomersOpenSo();`

      const res = await db.query(qry);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetOpenPoNoaDetails: async (request, response, next) => {
    try {
      const { purchase_order_ids } = request.query;

      const res = await db.query(qry);
      return response.json({});
    } catch (err) {
      next(err);
    }
  },
  GetOpenPoDetails: async (request, response, next) => {
    try {
      const { purchase_order_ids } = request.query;

      const qry = `select *, '${purchase_order_ids}' as purchase_order_ids from logistics.vw_dashboard_supplier_open_purchase_contract where purchase_order_id in (${purchase_order_ids})`
      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetOpenPoDetailsOLD: async (request, response, next) => {
    try {
      const { purchase_order_ids } = request.query;

      const qry = `
            SELECT
                ${purchase_order_ids} as purchase_order_ids,
                po.purchase_order_id, 
                po.po_number,
                u.uom_name,
                po.adjustments,
                po.quantity,
                IFNULL(po.adjustments,0) + SUM(CASE WHEN sm.is_pass = 2 OR sm.status_id = 3 THEN 0 else sm.quantity_delivered end) AS quantity_delivered,
                po.quantity - (IFNULL(po.adjustments,0) + SUM(CASE WHEN sm.is_pass = 2 OR sm.status_id = 3 THEN 0 else sm.quantity_delivered END)) AS balance
            FROM logistics.purchase_order po
                LEFT JOIN logistics.uom u 
                    ON u.uom_id = po.uom_id
                LEFT JOIN  logistics.authority_to_load atl
                    ON po.purchase_order_id = atl.purchase_order_id
                        AND atl.is_cancelled = FALSE
                LEFT JOIN  logistics.supplier_monitoring sm
                    ON atl.authority_to_load_id = sm.authority_to_load_id
                        AND sm.is_cancelled = FALSE 
                LEFT JOIN  logistics.vw_supplier_monitoring_quantity_delivered sm2
                    ON sm.supplier_monitoring_id = sm2.supplier_monitoring_id
            WHERE po.is_cancelled = FALSE                            
                AND po.purchase_order_id in (${purchase_order_ids})
            GROUP BY 
                po.purchase_order_id, 
                po.po_number,
                u.uom_name,
                po.adjustments,
                po.quantity
    `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetCustomerOpenSalesContractDetails: async (request, response, next) => {
    try {
      const { sales_order_ids } = request.query;
      const qry = ` 
            SELECT sd.contract ,
                sd.contract_quantity,
                sd.adjustments AS contract_adjustments,
                sd.total_quantity_delivered as old_total_quantity_delivered,
                sd.total_qty_delivered as total_quantity_delivered,
                sd.total_asn_quantity,
                sd.contract_balance,
                '${sales_order_ids}' as sales_order_ids ,
                CASE WHEN sc.for_notice_of_awards = 1 then true else FALSE END as is_noa
            FROM logistics.vw_sales_contract_quantity_details sd 
            left JOIN purchasing.sales_contract sc ON sd.purchasing_purchase_order_id = sc.sales_contract_id
            where sd.sales_order_id IN (${sales_order_ids})
            ;

         `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  // 
}