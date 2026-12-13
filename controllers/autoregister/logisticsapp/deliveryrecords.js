const db = require('../../../database');

module.exports = {
  GetDeliveryRecords: async (request, response, next) => {
    try {
      const { filter } = request.query;
      const qry = `
            select 
                ifnull(cd.main_on_customer_delivery_id, cd.customer_delivery_id) AS customer_delivery_id, 
                st.name AS status,
                logistics.fn_display_date(cd.delivery_date) AS delivery_date,
                cd.atw_no,
                so.contract, 
                stypes.sales_type_name,
                c.name AS customer, 
                prod.description AS product,
                prod.name AS product_code,
                msctt.transaction_type_name AS delivery_mode,
                CASE WHEN IFNULL(cd.dr_no, '') = '' THEN cd.delivery_note_no ELSE cd.dr_no end AS dr_cdi_no, 
                cd.final_quantity_for_billing,
                final_qty_uom.abbreviation AS final_quantity_for_billing_uom,
                case WHEN cd.weight_difference is not null THEN cd.weight_difference 
                    ELSE 
                    (
                        CASE WHEN cd.customer_scale_uom_id = 2 THEN cd.customer_scale ELSE ROUND(cd.customer_scale * cd.sg,0) END
                        -
                        CASE WHEN cd.archem_scale_uom_id = 2 THEN cd.archem_scale ELSE ROUND(cd.archem_scale * cd.sg,0) END
                    )
                END AS weight_diff,
                'KG' AS weight_diff_uom,
                cd.date_closed,
                CASE WHEN cd.status_id = 1 THEN 'Pending'
                    WHEN cd.status_id > 1 AND DATEDIFF(CAST(cd.date_closed AS date), CURRENT_DATE()) = 0 THEN 'Today'
                    ELSE 'Yesterday'
                END AS closed_type
            from logistics.customer_delivery cd 
            inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            inner join archem_master.customers c on so.customer_id = c.customer_id
            inner join logistics.products prod on so.product_id = prod.product_id
            left JOIN logistics.uom final_qty_uom ON final_qty_uom.uom_id = cd.final_quantity_for_billing_uom_id
            left join archem_system.users us1 on us1.user_id = cd.entered_by
            LEFT JOIN purchasing.sales_contract sc ON so.purchasing_purchase_order_id = sc.sales_contract_id
            LEFT JOIN purchasing.master_sales_types stypes ON stypes.sales_type_uuid = sc.sales_type_uuid
            LEFT JOIN purchasing.master_sales_conract_transaction_type msctt ON msctt.transaction_type_uuid = sc.transaction_type_uuid
            LEFT JOIN logistics.haulers h ON h.hauler_id = cd.hauler_id
            left JOIN archem_system.users users ON users.user_id = cd.entered_by
            LEFT JOIN logistics.status st ON cd.status_id = st.status_id
            where  so.is_cancelled = 0  
                AND (cd.status_id = 1 
                OR ( 
                    cd.status_id > 1 
                    AND cd.date_closed is not null
                    AND cd.date_closed >= DATE_ADD(CURRENT_DATE(), INTERVAL -1 DAY)
                    )
                )
            order by closed_type
            ;
            `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}