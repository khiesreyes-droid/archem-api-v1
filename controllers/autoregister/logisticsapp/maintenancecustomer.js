const db = require('../../../database');
const { parseStringToMySqlDate } = require('../../../utils');

const NullIfEmpty = (val) => {
    if (val === undefined || val === null || val.toString().trim() === '') {
            return null;
    } else {
            return val;
    }
}

function strToNumber(val) {
    let v = val === undefined || val == null || val === '' ? 0 : val;
    v = v.toString().replace(",","");
    if (isNaN(Number(v))) {
            return 0;
    } else {
            return parseFloat(v);
    }
}

module.exports = {
    SaveCustomer: async(request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            
            const qry = `REPLACE INTO logistics.customers set customer_id = ?, name = ?, address =?, contact_person=?, office_no=?, mobile_no=?, business_name=?, tin_number=?, entered_by=?, date_entered=now(), 
                    balance_field = ?, weight_diff_minuend= ?, weight_diff_subtrahend=?, weight_diff_pct=?, hauling_rate=?, pumping_rate=?, barge_cost=?, use_quantity=?, 
                    basis_for_billing_id = ?, basis_for_billing_uom_id = ?, per_delivery_id =?, avg_truck_capacity = ?, avg_truck_capacity_uom_id = ?,
                    account_name=?, account_number=?, bank_branch=?, account_type_code=?, account_type_others=?, beneficiary_complete_name=?,
                    beneficiary_account_number=?, beneficiary_contact_number=?, beneficiary_complete_address=?, beneficiary_bank_name=?,
                    beneficiary_bank_address_branch=?, beneficiary_others=?, buyer_signatory=?, buyer_email=?, sales_contract_cc=?;`;
            const qryParams = [(params.customerid === -1 || params.customerid === null ? null : params.customerid), params.name, params.address, params.contact_person, params.office_no, params.mobile_no, params.business_name, 
                            params.tin_number, params.entered_by, params.balance_reduce_by, params.weight_diff_minuend, params.weight_diff_subtrahend, params.weight_diff_pct,
                            NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost), params.use_quantity, 
                            NullIfEmpty(params.basis_for_billing_id), NullIfEmpty(params.basis_for_billing_uom_id), NullIfEmpty(params.per_delivery_id),
                            NullIfEmpty(params.avg_truck_capacity), NullIfEmpty(params.avg_truck_capacity_uom_id),
                            NullIfEmpty(params.account_name), NullIfEmpty(params.account_number), NullIfEmpty(params.bank_branch), NullIfEmpty(params.account_type_code), 
                            NullIfEmpty(params.account_type_others), NullIfEmpty(params.beneficiary_complete_name), NullIfEmpty(params.beneficiary_account_number),
                            NullIfEmpty(params.beneficiary_contact_number), NullIfEmpty(params.beneficiary_complete_address), NullIfEmpty(params.beneficiary_bank_name),
                            NullIfEmpty(params.beneficiary_bank_address_branch), NullIfEmpty(params.beneficiary_others), params.buyer_signatory, params.buyer_email, NullIfEmpty(params.sales_contract_cc)
                            ];
  
            const res = await conn.query(qry, qryParams); 

            let customerid = params.customerid;
            if (params.customerid === -1|| params.customerid === null) {
                    customerid = res[0].insertId;
            }

            await conn.query(`delete A, B
                              FROM logistics.customer_site_location A
                              INNER JOIN logistics.customer_site_location_billing B ON A.site_location_uuid = B.site_location_uuid 
                              where A.customer_id = ?`, [customerid]);
            for (let location of params.sitelocations) {
                    let locid = -1; 
                    const _locid = strToNumber(location.site_location_id);
                    if (_locid > 0) {
                            locid = _locid;
                    }
                    const qryLoc = `replace into logistics.customer_site_location set site_location_id = ?, customer_id=?, site_location=?,
                    hauling_rate=?,pumping_rate=?, barge_cost=?, site_location_uuid = uuid_to_bin(?,1) ;`;
                    const qryLocParams = [locid === -1 ? null : locid, customerid, location.sitelocation, NullIfEmpty(location.hauling_rate), NullIfEmpty(location.pumping_rate),
                            NullIfEmpty(location.barge_cost), location.site_location_uuid ];
                    await conn.query(qryLoc, qryLocParams); 
            }
            
            // await conn.query('delete logistics.customer_site_location_billing a inner join logistics.customer_site_location b ON a.site_location_id = b.site_location_id where b.customer_id = ?', [customerid])
            for (let bill of params.sitelocationbilling) {
                const qryBill = `replace into logistics.customer_site_location_billing SET
                                   site_location_billing_id = uuid_to_bin(?,1),
                                   site_location_uuid = uuid_to_bin(?,1),
                                   effective_from = ?,
                                   hauling_rate = ?,
                                   pumping_rate = ?,
                                   barge_cost = ?; 
                `;
                
                const qryBillParams = [bill.site_location_billing_id, bill.site_location_uuid, parseStringToMySqlDate(bill.effective_from), NullIfEmpty(bill.hauling_rate), NullIfEmpty(bill.pumping_rate), 
                    NullIfEmpty(bill.barge_cost)]

                await conn.query(qryBill, qryBillParams);
            }
            
            
            await conn.commit();
            await conn.release(); 
            return response.json({customer: params.name }); 
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    GetCustomerDetails: async(request, response, next) => {
        try {
            const { customer_id } = request.query; 
                const qry = `  
                        select customer_id, name, address, contact_person, office_no, mobile_no, business_name, tin_number, entered_by, is_cancelled, 
                                balance_field, weight_diff_minuend, weight_diff_subtrahend, weight_diff_pct, avg_truck_capacity_uom_id, avg_truck_capacity,
                                basis_for_billing_id, basis_for_billing_uom_id, per_delivery_id,
                                account_name, account_number, bank_branch, account_type_code, account_type_others, beneficiary_complete_name,
                                beneficiary_account_number, beneficiary_contact_number, beneficiary_complete_address, beneficiary_bank_name,
                                beneficiary_bank_address_branch, beneficiary_others, buyer_email, buyer_signatory,sales_contract_cc
                        from logistics.customers where customer_id = ?; 

                        select site_location_id, customer_id, site_location as sitelocation, hauling_rate, pumping_rate, barge_cost, 
                                case when a.basis_for_billing_id <> 4 then concat(b.basis_for_billing_name, ' ', d.abbreviation) 
                                        else c.billing_per_delivery_name 
                                end as basis_for_billing, bin_to_uuid(a.site_location_uuid,1) as site_location_uuid,
                                a.basis_for_billing_id, a.basis_for_billing_uom_id, a.per_delivery_id 
                        from logistics.customer_site_location a
                        left join logistics.master_basis_for_billing b on a.basis_for_billing_id = b.basis_for_billing_id
                        left join logistics.master_basis_for_billing_per_delivery c on a.per_delivery_id = c.billing_per_delivery_id
                        left join logistics.uom d on a.basis_for_billing_uom_id = d.uom_id
                        where customer_id = ?;  
                        
                        select bin_to_uuid(a.site_location_billing_id,1) as site_location_billing_id, b.site_location_id, date_format(a.effective_from,'%d-%b-%Y') as effective_from, 
                            a.hauling_rate, a.pumping_rate, a.barge_cost, bin_to_uuid(b.site_location_uuid,1) as site_location_uuid
                        from logistics.customer_site_location_billing a
                        inner join logistics.customer_site_location b on a.site_location_uuid = b.site_location_uuid 
                        where b.customer_id = ?;

                        WITH cte_formula AS
                        (
                            SELECT x.*
                            FROM 
                            (
                                SELECT *, 1 as priority 
                                FROM logistics.vw_customer_formula cf 
                                WHERE cf.customer_id = -1
                                UNION ALL
                                SELECT -1 AS customer_id, -1 AS product_id, 'DEFAULT' AS product, NULL, null, null, null, null, null, null, NULL, NULL, NULL,NULL,NULL,NULL,NULL,NULL,NULL,2 AS priority
                            ) x
                            ORDER BY priority ASC
                            LIMIT 1
                        )
                        SELECT *, uuid() as rowuuid from cte_formula
                        UNION ALL
                        SELECT -1 AS customer_id, null AS product_id, null AS product, NULL, null, null, null, null, null, null, NULL, NULL, NULL,NULL,NULL,NULL,NULL,NULL,NULL,2 AS priority, uuid() as rowuuid;

                        
                        SELECT bin_to_uuid(a.site_location_uuid,1) AS site_location_uuid,
                            a.site_location,
                            bin_to_uuid(b.site_location_billing_id,1) AS site_location_billing_id,
                            JSON_ARRAYAGG(JSON_OBJECT('effective_from', logistics.fn_date_format(b.effective_from), 'hauling_rate', b.hauling_rate, 'pumping_rate', b.pumping_rate, 'barge_cost', b.barge_cost)) AS site_locations,
                            1 as sortorder
                        FROM logistics.customer_site_location a
                        LEFT JOIN logistics.customer_site_location_billing b ON a.site_location_uuid = b.site_location_uuid
                        WHERE a.customer_id = ?
                        GROUP BY a.site_location_id, a.site_location_id, b.site_location_billing_id
                        UNION ALL
                        SELECT UUID(), NULL, NULL, NULL, 2 AS sortorder
                        order by sortorder;
                        `;
                // db.SetDbName('logistics');
                const res = await db.query(qry, [customer_id, customer_id, customer_id, customer_id, customer_id, customer_id]);
            
            return response.json({ details: res[0][0], sitelocations: res[1], error: '', sitelocationbilling: res[2], formulas: res[3], site_locations: res[4] });
        } catch (err) {
            next(err);
        }
    },
    GetCustomerDeliveryFields: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `select customer_delivery_fields_id as value, field_label as label from logistics.customer_delivery_fields order by field_label;
                        select customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,61);
                        select basis_for_billing_id, basis_for_billing_name, show_uom from logistics.master_basis_for_billing where is_cancelled= false and show_in_customer = true;
                        select uom_id, uom_name, abbreviation from logistics.uom where is_cancelled = false;
                        select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
                `;
                 
                // db.SetDbName('logistics');
            const res = await db.query(qry);
            
            return response.json({fields: res[0], numericfields: res[1], basisforbilling: res[2], uom: res[3], perdeliverylist: res[4], error: ''});
        } catch (err) {
            next(err);
        }
    },
    GetCustomersList: async(request, response, next) => {
        try { 
            const qry = `select customer_id, name, address, telno, contact_person, office_no, mobile_no, business_name, tin_number from logistics.customers where is_cancelled = false order by business_name;`;
                // db.SetDbName('logistics');
            const res = await db.query(qry);

            return response.json(res);
             
        } catch (err) {
            next(err);
        }
    },
    GetDropDownSources: async(request, response, next) => {
        try {
            const params = request.query;
            const qry = `
                select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select account_type_code, account_type_name from logistics.master_account_type;
                select customer_delivery_fields_id as value, field_label as label from logistics.customer_delivery_fields order by field_label;
                select customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,62);
                select basis_for_billing_id, basis_for_billing_name, show_uom from logistics.master_basis_for_billing where is_cancelled= false and show_in_customer = true;
                select uom_id, uom_name, abbreviation from logistics.uom where is_cancelled = false;
                select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
                SELECT type_of_transport_code, description, concat(type_of_transport_code, ' - ', description) as transport_type FROM logistics.master_type_of_transport;
                select product_id, name, description, CONCAT(name, ' - ', description) AS product FROM logistics.products WHERE is_cancelled = FALSE order by name;
                select customer_delivery_fields_id, field_label, field_name FROM logistics.vw_customer_formula_balance_fields;
            `;

                // db.SetDbName('logistics');
            const res = await db.query(qry); 
            return response.json({ 
                    uom: res[0], 
                    accounttype: res[1],
                    fields: res[2], 
                    numericfields: res[3], 
                    basisforbilling: res[4], 
                    uom: res[5], 
                    perdeliverylist: res[6],
                    type_of_transport: res[7],
                    products: res[8],
                    formula_fields: res[9]
                 });
        } catch (err) {
            next(err);
        }
    },
}