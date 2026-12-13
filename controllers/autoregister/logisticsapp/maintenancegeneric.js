const db = require('../../../database');
const { parseStringToMySqlDate } = require('../../../utils');
const NullIfEmpty = (val) => {
    if (val === undefined || val === null || val.toString().trim() === '') {
            return null;
    } else {
            return val;
    }
}

module.exports = {
    CancelPlateNumber: async(req, response, next) => {
        try {
            const params = req.body;
             
                const qry = `update logistics.plate_numbers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where plate_number_id = ?`;
                const qryParams = [params.cancelled_by, params.reason, params.plate_number_id];

                // db.SetDbName('logistics');
                await db.query(qry, qryParams);
                 
                response.json({ cancelledplateno: params.plate_number });
              
        } catch (err) {
            next(err);
        }
    },
    SavePlateNumber: async(req, response, next) => {
        try {
            const params = req.body;
              
            const qry = `replace into logistics.plate_numbers set plate_number_id = ?, plate_number =?, hauler_type = ?, capacity = ?, entered_by =?, date_entered = now();`
            const qryParams = [params.plate_number_id === -1 ? null : params.plate_number_id, params.plate_number, params.hauler_type, params.capacity, params.entered_by];
            const res = await db.query(qry, qryParams);
            response.json({ plate_number: params.plate_number });
              
             
        } catch (err) {
            next(err);
        }
    },
    SaveSupplierInactive: async(request, response, next) => {
        try {
            const params = request.body;
            const qry = `update logistics.suppliers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where supplier_id = ?`;
            const qryParams = [params.cancelled_by, params.reason, params.supplierid];
            await db.query(qry, qryParams);
            
            return response.json({ cancelledsupplier: params.cancelledsupplier });
        } catch (err) {
            next(err);
        }
    },
    SaveSupplier: async(request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            
            conn = await db.connection();
            await conn.beginTransaction(); 
            const qry = `replace into logistics.suppliers set supplier_id = ?, display_name =?, business_name =?, address=?, tin_number=?, representative=?, 
                    contact_no =?, entered_by =?, hauling_rate = ?, pumping_rate = ?,barge_cost = ?, use_quantity = ?, basis_for_billing_id =?, basis_for_billing_uom_id = ?, per_delivery_id =?, date_entered = now(),
                    avg_truck_capacity=?, avg_truck_capacity_uom_id=?, balance_field=?, weight_diff_minuend=?, weight_diff_subtrahend=?, weight_diff_pct=?,
                    account_name=?, account_number=?, bank_branch=?, account_type_code=?, account_type_others=?, beneficiary_complete_name=?,
                    beneficiary_account_number=?, beneficiary_contact_number=?, beneficiary_complete_address=?, beneficiary_bank_name=?,
                    beneficiary_bank_address_branch=?, beneficiary_others=?, purchase_order_cc=?;`
            const qryParams = [params.supplierid === -1 || params.supplierid === '-1' ? null : params.supplierid, params.display_name, params.business_name, params.address, params.tin_number, params.representative, params.contact_no, params.entered_by,
                    NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost), params.use_quantity, params.basis_for_billing_id, params.basis_for_billing_uom_id, params.per_delivery_id,
                    NullIfEmpty(params.avg_truck_capacity), NullIfEmpty(params.avg_truck_capacity_uom_id), 
                    NullIfEmpty(params.balance_reduce_by), NullIfEmpty(params.weight_diff_minuend), NullIfEmpty(params.weight_diff_subtrahend), NullIfEmpty(params.weight_diff_pct),
                    NullIfEmpty(params.account_name), NullIfEmpty(params.account_number), NullIfEmpty(params.bank_branch), NullIfEmpty(params.account_type_code), 
                    NullIfEmpty(params.account_type_others), NullIfEmpty(params.beneficiary_complete_name), NullIfEmpty(params.beneficiary_account_number),
                    NullIfEmpty(params.beneficiary_contact_number), NullIfEmpty(params.beneficiary_complete_address), NullIfEmpty(params.beneficiary_bank_name),
                    NullIfEmpty(params.beneficiary_bank_address_branch), NullIfEmpty(params.beneficiary_others), NullIfEmpty(params.purchase_order_cc)
                            ];
            const resSupplier = await conn.query(qry, qryParams);
            let supplier_id = params.supplierid;
            if (supplier_id == -1) {
                supplier_id = resSupplier[0].insertId;
            }

            await conn.query('delete from logistics.supplier_billing_rates where supplier_id = ?', [supplier_id]);
            for (let bill of params.billingrates) {
                const qryBill = `
                insert into logistics.supplier_billing_rates (supplier_billing_rate_uuid, supplier_id, effective_from, hauling_rate, pumping_rate, barge_cost)
                values (uuid_to_bin(?,1), ?,?,?,?,?);
                `;

                const qryBillParams = [bill.supplier_billing_rate_uuid, supplier_id, parseStringToMySqlDate(bill.effective_from), NullIfEmpty(bill.hauling_rate), NullIfEmpty(bill.pumping_rate), NullIfEmpty(bill.barge_cost) ];
                await conn.query(qryBill, qryBillParams);
            }
            
            await conn.commit();
            await conn.release(); 
            return response.json({supplier: params.display_name});
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    GetMasterDropDowns: async(request, response, next) => {
        try {
            const qry = `
            select basis_for_billing_id, basis_for_billing_name from logistics.master_basis_for_billing where is_cancelled = false and show_in_supplier = true;
            select uom_id, uom_name from logistics.uom where is_cancelled = false;
            select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
            select supplier_monitoring_fields_id, field_label, field_name from logistics.supplier_monitoring_fields;
            select account_type_code, account_type_name from logistics.master_account_type;
            `;
            
            const res = await db.query(qry);
            return response.json({ basisforbilling: res[0], uomlist: res[1], perdeliverylist: res[2], formulafields: res[3], accounttype: res[4] });
        } catch (err) {
            next(err);
        }
    }, 
    GetSupplierDetails: async(request, response, next) => {
        try {
            const {supplier_id} = request.query;
            const qry = `select display_name, business_name, address, tin_number, representative, contact_no,hauling_rate, 
                                        pumping_rate,barge_cost, use_quantity, basis_for_billing_id, basis_for_billing_uom_id, 
                                        per_delivery_id, avg_truck_capacity, 
                                        avg_truck_capacity_uom_id, balance_field, weight_diff_minuend, weight_diff_subtrahend, weight_diff_pct,
                                        account_name, account_number, bank_branch, account_type_code, account_type_others, beneficiary_complete_name,
                                        beneficiary_account_number, beneficiary_contact_number, beneficiary_complete_address, beneficiary_bank_name,
                                        beneficiary_bank_address_branch, beneficiary_others, purchase_order_cc
                                from logistics.suppliers 
                                where supplier_id = ?;`;

                // db.SetDbName('logistics');
            const res = await db.query(qry, [supplier_id]);
            
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetSupplierBillingRates: async(request, response, next) => {
        try {
            const params = request.query;
            const {supplier_id} = request.query;
            const qry =`
            select
                bin_to_uuid(supplier_billing_rate_uuid,1) as  supplier_billing_rate_uuid,
                date_format(effective_from,'%d-%b-%Y') as effective_from,
                hauling_rate,
                pumping_rate,
                barge_cost,
                1 as sortorder
            from logistics.supplier_billing_rates
            where supplier_id = ?
            union all
            select uuid(), null, null, null, null, 2
            order by sortorder, effective_from;
            `
            const res = await db.query(qry, [supplier_id]);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetAllSuppliers: async(request, response, next) => {
        try {
            const qry = `select supplier_id, display_name, business_name, address, tin_number, representative, contact_no, hauling_rate, pumping_rate,barge_cost, use_quantity from logistics.suppliers where is_cancelled = false;`;

                // db.SetDbName('logistics');
                const res = await db.query(qry);
            
            
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
}