const db = require('../../database');
const NullIfEmpty = (val) => {
    if (val === undefined || val === null || val.toString().trim() === '') {
        return null;
    } else {
        return val;
    }
}

const PlateNumberSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.plate_numbers set plate_number_id = ?, plate_number =?, hauler_type = ?, capacity = ?, entered_by =?, date_entered = now();`
        const qryParams = [params.plate_number_id === -1 ? null : params.plate_number_id, params.plate_number, params.hauler_type, params.capacity, params.entered_by];
        const res = await db.query(qry, qryParams);
        response.json({ plate_number: params.plate_number });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakePlateNumberInactive = async (request, response) => {
    try {
        const params = request.body.data;
        const qry = `update logistics.plate_numbers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where plate_number_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.plate_number_id];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledplateno: params.plate_number });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const GetAllPlateNumbers = async (request, response) => {
    try {
        const qry = `select plate_number_id, plate_number, hauler_type, capacity from logistics.plate_numbers where is_cancelled = false order by plate_number;`;
        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ rows: res });
    } catch (error) {
        // if (error != null) response.json({ rows: [], error: error.message });
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const PlateNumberGetDetails = async (request, response) => {
    try {
        const params = request.query;
        const qry = `select plate_number_id, plate_number, hauler_type, capacity from logistics.plate_numbers where plate_number_id = ?;`
        const qryParams = [params.platenumberid];
        const res = await db.query(qry, qryParams);
        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const GetAllCustomers = async (request, response) => {
    try {
        const qry = `select customer_id, name, address, telno, contact_person, office_no, mobile_no, business_name, tin_number from logistics.customers where is_cancelled = false;`;
        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ rows: res });
    } catch (error) {
        // if (error != null) response.json({ rows: [], error: error.message });
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SaveCustomerDelivery = async (request, response) => {
    try {
        const params = request.body;
        let qry = `
                        replace into logistics.customer_deliveries set 
                `;

        let fields = [];
        let qryParams = [];
        for (const key in params) {
            fields.push(`${key} = ?`);
            qryParams.push(NullIfEmpty(params[key]));
        }
        qry += fields.join(', ');
        // db.SetDbName('logistics');
        const res = await db.query(qry, qryParams);

        response.json({ success: true, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message });
    }
}

const MakeCustomerInactive = async (request, response) => {
    try {
        const p = request.body;
        const qry = `update logistics.customers set is_cancelled = true, cancelled_by =?, cancelled_reason =?, date_cancelled=now() where customer_id = ?;`;

        await db.query(qry, [p.enteredby, p.reason, p.customerid]);
        response.json({ cancelledcustomer: p.customer });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SaveCustomer = async (request, response) => {
    let conn = null;
    try {
        const params = request.body.data;
        const qry = `REPLACE INTO logistics.customers set customer_id = ?, name = ?, address =?, contact_person=?, office_no=?, mobile_no=?, business_name=?, tin_number=?, entered_by=?, date_entered=now(), 
                        balance_field = ?, weight_diff_minuend= ?, weight_diff_subtrahend=?, weight_diff_pct=?, hauling_rate=?, pumping_rate=?, barge_cost=?, use_quantity=?, 
                        basis_for_billing_id = ?, basis_for_billing_uom_id = ?, per_delivery_id =?, avg_truck_capacity = ?, avg_truck_capacity_uom_id = ?,
                        account_name=?, account_number=?, bank_branch=?, account_type_code=?, account_type_others=?, beneficiary_complete_name=?,
                        beneficiary_account_number=?, beneficiary_contact_number=?, beneficiary_complete_address=?, beneficiary_bank_name=?,
                        beneficiary_bank_address_branch=?, beneficiary_others=?;`;
        const qryParams = [(params.customerid === -1 || params.customerid === null ? null : params.customerid), params.name, params.address, params.contact_person, params.office_no, params.mobile_no, params.business_name,
        params.tin_number, params.entered_by, params.balance_reduce_by, params.weight_diff_minuend, params.weight_diff_subtrahend, params.weight_diff_pct,
        NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost), params.use_quantity,
        NullIfEmpty(params.basis_for_billing_id), NullIfEmpty(params.basis_for_billing_uom_id), NullIfEmpty(params.per_delivery_id),
        NullIfEmpty(params.avg_truck_capacity), NullIfEmpty(params.avg_truck_capacity_uom_id),
        NullIfEmpty(params.account_name), NullIfEmpty(params.account_number), NullIfEmpty(params.bank_branch), NullIfEmpty(params.account_type_code),
        NullIfEmpty(params.account_type_others), NullIfEmpty(params.beneficiary_complete_name), NullIfEmpty(params.beneficiary_account_number),
        NullIfEmpty(params.beneficiary_contact_number), NullIfEmpty(params.beneficiary_complete_address), NullIfEmpty(params.beneficiary_bank_name),
        NullIfEmpty(params.beneficiary_bank_address_branch), NullIfEmpty(params.beneficiary_others)
        ];

        // db.SetDbName('logistics');

        conn = await db.connection(); // .GetConnectionForTransaction();
        await conn.beginTransaction();
        // await db.startTransaction(); 
        const res = await conn.query(qry, qryParams);

        let customerid = params.customerid;
        if (params.customerid === -1 || params.customerid === null) {
            customerid = res[0].insertId;
        }

        await conn.query('delete from logistics.customer_site_location where customer_id = ?', [customerid]);
        for (let location of params.sitelocations) {
            let locid = -1;
            const _locid = strToNumber(location.site_location_id);
            if (_locid > 0) {
                locid = _locid;
            }
            const qryLoc = `replace into logistics.customer_site_location set site_location_id = ?, customer_id=?, site_location=?,
                        hauling_rate=?,pumping_rate=?, barge_cost=?, basis_for_billing_id=?, basis_for_billing_uom_id=?, per_delivery_id=?;`;
            const qryLocParams = [locid === -1 ? null : locid, customerid, location.sitelocation, NullIfEmpty(location.hauling_rate), NullIfEmpty(location.pumping_rate),
            NullIfEmpty(location.barge_cost), NullIfEmpty(location.basis_for_billing_id), NullIfEmpty(location.basis_for_billing_uom_id), NullIfEmpty(location.per_delivery_id)];
            await conn.query(qryLoc, qryLocParams);
        }

        await conn.commit();
        // await db.commitTransaction();

        // let qryFields = `delete from customer_delivery_available_fields where customer_id = ${params.customerid}; 
        // `;

        // let arrFields = [];
        // for (let i of params.selectedfields) {
        //         arrFields.push(`(${customerid}, ${i})`);
        // }

        // if (arrFields.length > 0) {
        //         qryFields += `insert into customer_delivery_available_fields (customer_id, customer_delivery_fields_id) values `;
        //         qryFields += arrFields.join(',') + ';';
        // }

        // await db.query(qryFields);
        await conn.release();
        // await db.ReleaseConnectionForTransaction();
        response.json({ customer: params.name });
    } catch (error) {
        if (conn) {
            await conn.rollback();
            await conn.release();

        }
        // await db.ReleaseConnectionForTransaction();
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const GetCustomerDetails = async (request, response) => {
    try {
        const params = request.query;
        const qry = `select customer_id, name, address, contact_person, office_no, mobile_no, business_name, tin_number, entered_by, is_cancelled, 
                                balance_field, weight_diff_minuend, weight_diff_subtrahend, weight_diff_pct, avg_truck_capacity_uom_id, avg_truck_capacity,
                                basis_for_billing_id, basis_for_billing_uom_id, per_delivery_id,
                                account_name, account_number, bank_branch, account_type_code, account_type_others, beneficiary_complete_name,
                                beneficiary_account_number, beneficiary_contact_number, beneficiary_complete_address, beneficiary_bank_name,
                                beneficiary_bank_address_branch, beneficiary_others
                        from logistics.customers where customer_id = ?; 

                                select site_location_id, customer_id, site_location as sitelocation, hauling_rate, pumping_rate, barge_cost, 
                                        case when a.basis_for_billing_id <> 4 then concat(b.basis_for_billing_name, ' ', d.abbreviation) 
                                                else c.billing_per_delivery_name 
                                        end as basis_for_billing,
                                a.basis_for_billing_id, a.basis_for_billing_uom_id, a.per_delivery_id 
                                from logistics.customer_site_location a
                                left join logistics.master_basis_for_billing b on a.basis_for_billing_id = b.basis_for_billing_id
                                left join logistics.master_basis_for_billing_per_delivery c on a.per_delivery_id = c.billing_per_delivery_id
                                left join logistics.uom d on a.basis_for_billing_uom_id = d.uom_id
                                where customer_id = ?;

                                select bin_to_uuid(a.site_location_billing_id,1) as site_location_billing_id,
                                        a.site_location_id,
                                        a.effective_from,
                                        a.hauling_rate,
                                        a.pumping_rate,
                                        a.barge_cost
                                from customer_site_location_billing a 
                                inner join customer_site_location b on a.site_location_id = b.site_location_id
                                where b.customer_id = ?;
                        `;
        // db.SetDbName('logistics');
        const res = await db.query(qry, [params.customerid, params.customerid, params.customerid]);
        // let fields = [];
        // if (res[1].length > 0) {
        //         for (let row of res[1]) {
        //                 fields.push(row.customer_delivery_fields_id)
        //         }
        //         // fields = res[1][0].selectedfields.split(',');
        // }
        response.json({ success: true, details: res[0][0], sitelocations: res[1], error: '', sitelocationbilling: res[2] });
    } catch (error) {
        if (error != null) response.json({ success: false, details: null, error: error.message });
    }
}

const GetAllCustomerDeliveryFields = async (request, response) => {
    try {
        // const params = request.query;  data_type_id in (2,6);
        const qry = `select customer_delivery_fields_id as value, field_label as label from logistics.customer_delivery_fields order by field_label;
                        select cast(customer_delivery_fields_id as char) as customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,61);
                        select basis_for_billing_id, basis_for_billing_name, show_uom from logistics.master_basis_for_billing where is_cancelled= false and show_in_customer = true;
                        select uom_id, uom_name, abbreviation from logistics.uom where is_cancelled = false;
                        select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
                `;

        // db.SetDbName('logistics');
        const res = await db.query(qry);
        response.json({ success: true, fields: res[0], numericfields: res[1], basisforbilling: res[2], uom: res[3], perdeliverylist: res[4], error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, details: null, error: error.message });
    }
}

const CustDeliveryGetAvailableFields = async (request, response) => {
    try {
        const qry = `select b.field_name
                from logistics.customer_delivery_available_fields a
                inner join logistics.customer_delivery_fields b on a.customer_delivery_fields_id = b.customer_delivery_fields_id
                where customer_id = ?`;

        // db.SetDbName('logistics');
        const res = await db.query(qry, [request.query.customerid]);
        let fields = [];
        for (let row of res) {
            fields.push(row.field_name);
        }
        response.json({ success: true, fields, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, fields: [], error: error.message });
    }
}

const GetCustomerDeliveryDropDownSource = async (request, response) => {
    try {
        const qry = `select -100 as customer_id, 'Name' as name, 'Business Name' as business_name, '' as order_name union all select customer_id, name, business_name, name as order_name from logistics.customers where is_cancelled = 0 order by order_name;
                        select -100 as driver_id, 'Name' as name, 'Lorry/Plate No' as lorry_plate, 'Hauler' as hauler, '' as order_name, -1 as hauler_id union all select driver_id, a.name, lorry_plate, b.name as hauler, a.name as order_name, a.default_hauler_id as hauler_id from logistics.drivers a left join logistics.haulers b on a.default_hauler_id = b.hauler_id where a.is_cancelled = false order by order_name;
                        select hauler_id, name from logistics.haulers where is_cancelled = false;
                        select product_id, name from logistics.products where is_cancelled = false;
                        select status_id, name from logistics.status where is_cancelled = false;
                        select source_id, name from logistics.sources where is_cancelled = false;
                        select final_weight_id, name from logistics.final_weight where is_cancelled = false;
                        select trucker_id, name from logistics.trucker where is_cancelled = false;
                        select passfail_id, name from logistics.passfail where is_cancelled = false;
                            `;
        // db.SetDbName('logistics');
        const res = await db.query(qry);
        response.json({ success: true, error: '', customers: res[0], drivers: res[1], haulers: res[2], products: res[3], status: res[4], sources: res[5], finalweight: res[6], trucker: res[7], passfail: res[8] });
    } catch (error) {
        if (error != null) response.json({ success: false, fields: [], error: error.message });
    }
}

const MaintenanceHaulersGetAll = async (request, response) => {
    try {
        const qry = `select hauler_id, name, representative, contact_no,hauling_rate,pumping_rate,barge_cost from logistics.haulers where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const SaveHauler = async (request, response) => {
    try {
        const params = request.body;
        // const qry = `replace into haulers set hauler_id = ?, name = ?, entered_by =?, representative=?, contact_no=?, hauling_rate=?,pumping_rate=?,barge_cost=?, date_entered = now();`;
        // const qryParams = [params.haulerid === -1 ? null : params.haulerid, params.hauler, params.entered_by, params.representative, params.contact_no, NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost) ];
        const qry = `call logistics.sp_Maintenance_Haulers_Save(?,?,?,?,?,?,?,?);`;
        const qryParams = [params.haulerid, params.hauler, params.representative, params.contact_no, NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost), params.entered_by];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ success: true, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message });
    }
}

const GetHaulerDetails = async (request, response) => {
    try {
        const qry = `select name, representative, contact_no, hauling_rate, pumping_rate, barge_cost from logistics.haulers where hauler_id = ?;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry, [request.query.haulerid]);

        response.json({ success: true, details: res[0], error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const MakeHaulerInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.haulers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where hauler_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.haulerid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledhauler: params.cancelledhauler });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}


const DriversGetAllHaulers = async (request, response) => {
    try {
        const qry = `select hauler_id, name from logistics.haulers where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const DriversGetAll = async (request, response) => {
    try {
        const qry = `select driver_id, a.name, a.lorry_plate, 
                p.plate_number as tailer_plate_number, p2.plate_number as tractor_plate_number, 
                b.name as hauler, a.capacity_of_lorry, a.no_of_compartments, a.hauler_type
            from logistics.drivers a 
            left join logistics.haulers b on a.default_hauler_id = b.hauler_id 
            left join logistics.plate_numbers p on a.tractor_plate_number_id = p.plate_number_id
            left join logistics.plate_numbers p2 on a.trailer_plate_number_id = p2.plate_number_id
            where a.is_cancelled = false
            order by a.name;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const SaveDriver = async (request, response) => {
    try {
        const params = request.body;
        const qry = `replace into logistics.drivers set driver_id = ?, name = ?, lorry_plate = ?, default_hauler_id = ?, entered_by =?, tractor_plate_number_id = ?, trailer_plate_number_id = ?, capacity_of_lorry=?, no_of_compartments=?,hauler_type=?, date_entered = now();`;
        const qryParams = [params.driverid === -1 ? null : params.driverid, params.driver, params.lorry_plate, params.default_hauler_id, params.entered_by, params.tractor_plate_number_id, params.trailer_plate_number_id, params.capacity_of_lorry, params.no_of_compartments, params.hauler_type];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ success: true, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message });
    }
}

const MakeDriverInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.drivers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where driver_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.driverid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelleddriver: params.cancelleddriver });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const GetDriverDetails = async (request, response) => {
    try {
        const qry = `select name, lorry_plate, default_hauler_id, tractor_plate_number_id, trailer_plate_number_id, capacity_of_lorry, no_of_compartments, hauler_type from logistics.drivers where driver_id = ?;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry, [request.query.driverid]);

        response.json({ success: true, details: res[0], error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}


const ProductsGetAll = async (request, response) => {
    try {
        const qry = `select product_id, name, description, sg_conversion from logistics.products where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const GetProductDetails = async (request, response) => {
    try {
        const qry = `select name, description from logistics.products where product_id = ?;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry, [request.query.productid]);

        response.json({ success: true, details: res[0], error: '' });
    } catch (error) {
        if (error != null) response.json({ success: false, list: [], error: error.message });
    }
}

const SaveProduct = async (request, response) => {
    try {
        const params = request.body;
        // const qry = `replace into logistics.products set product_id = ?, name = ?, entered_by =?, description = ?, date_entered = now();`;
        const qry = `insert into logistics.products (product_id, name, description, entered_by, sg_conversion, date_entered)
                             values (?,?,?,?,?,now())
                             ON DUPLICATE KEY UPDATE name = ?, description =?, entered_by =?, sg_conversion=?, date_entered = now();
                `;
        const qryParams = [(params.productid === -1 ? null : params.productid), params.product, params.description, params.entered_by, NullIfEmpty(params.sg_conversion),
        params.product, params.description, params.entered_by, (NullIfEmpty(params.sg_conversion))
        ];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ savedproduct: params.product });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakeProductInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.products set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where product_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.productid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledproduct: params.cancelledproduct });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const GetDefaultSettings = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const qry = `
                SET SESSION group_concat_max_len = 1048576;
                SET @sql = NULL;
                SELECT
                  GROUP_CONCAT(DISTINCT
                    CONCAT(
                      'max(case when settings_name = ''',
                      settings_name,
                      ''' then settings_value end) ',
                      settings_name
                    )
                  ) INTO @sql
                FROM
                        logistics.settings;
                
                SET @sql = CONCAT('SELECT  ', @sql, ' 
                                  FROM logistics.settings '); 
                
                PREPARE stmt FROM @sql;
                EXECUTE stmt;
                DEALLOCATE PREPARE stmt;
                 `;

        const rows = await db.query(qry);
        response.json({ settings: rows[5][0] });
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message });
    }
}

const SourcesGetAll = async (request, response) => {
    try {
        const qry = `select source_id, source_name from logistics.master_source where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SourcesSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.master_source set source_id = ?, source_name =?, entered_by =?, date_entered = now();`
        const qryParams = [params.sourceid === -1 ? null : params.sourceid, params.source, params.entered_by];
        const res = await db.query(qry, qryParams);
        response.json({ sourcename: params.source });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakeSourceInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.master_source set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where source_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.sourceid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledsource: params.cancelledsource });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SourcesGetDetails = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.query;
        const qry = `select source_id, source_name from logistics.master_source where source_id = ?;`
        const qryParams = [params.sourceid];
        const res = await db.query(qry, qryParams);
        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const TermsGetAll = async (request, response) => {
    try {
        const qry = `select terms_id, terms_description from logistics.terms where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}


const TermsSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.terms set terms_id = ?, terms_description =?, entered_by =?, date_entered = now();`
        const qryParams = [params.termsid === -1 ? null : params.termsid, params.terms_description, params.entered_by];
        const res = await db.query(qry, qryParams);
        response.json({ termsname: params.terms_description });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakeTermsInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.terms set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where terms_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.termsid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledterms: params.cancelledterms });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const TermsGetDetails = async (request, response) => {
    try {
        const params = request.query;
        const qry = `select terms_id, terms_description from logistics.terms where terms_id = ?;`
        const qryParams = [params.termsid];
        const res = await db.query(qry, qryParams);
        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}




const PackagingGetAll = async (request, response) => {
    try {
        const qry = `select packaging_id, packaging_name from logistics.packaging where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const PackagingSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.packaging set packaging_id = ?, packaging_name =?, entered_by =?, date_entered = now();`
        const qryParams = [params.packagingid === -1 ? null : params.packagingid, params.packaging_name, params.entered_by];
        const res = await db.query(qry, qryParams);
        response.json({ packagingname: params.packaging_name });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakePackagingInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.packaging set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where packaging_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.packagingid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledpackaging: params.cancelledpackaging });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const PackagingGetDetails = async (request, response) => {
    try {
        const params = request.query;
        const qry = `select packaging_id, packaging_name from logistics.packaging where packaging_id = ?;`
        const qryParams = [params.packagingid];
        const res = await db.query(qry, qryParams);
        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}


const TenderOfDeliveryGetAll = async (request, response) => {
    try {
        const qry = `select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const TenderOfDeliverySave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.tender_of_delivery set tender_of_delivery_id = ?, tender_of_delivery_name =?, entered_by =?, date_entered = now();`
        const qryParams = [params.tenderofdeliveryid === -1 ? null : params.tenderofdeliveryid, params.tender_of_delivery_name, params.entered_by];
        const res = await db.query(qry, qryParams);
        response.json({ tenderofdeliveryname: params.tender_of_delivery_name });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const TenderOfDeliveryGetDetails = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.query;
        const qry = `select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where tender_of_delivery_id = ?;`
        const qryParams = [params.tenderofdeliveryid];
        const res = await db.query(qry, qryParams);
        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakeTenderOfDeliveryInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.tender_of_delivery set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where tender_of_delivery_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.tenderofdeliveryid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledtod: params.cancelledtod });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SupplierGetDropDowns = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.query;
        const qry = `select basis_for_billing_id, basis_for_billing_name from logistics.master_basis_for_billing where is_cancelled = false and show_in_supplier = true;
                select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
                select supplier_monitoring_fields_id, field_label, field_name from logistics.supplier_monitoring_fields;
                select account_type_code, account_type_name from logistics.master_account_type;
                `;

        const qryParams = [params.tenderofdeliveryid];
        const res = await db.query(qry, qryParams);
        response.json({ basisforbilling: res[0], uomlist: res[1], perdeliverylist: res[2], formulafields: res[3], accounttype: res[4] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}


const SuppliersGetAll = async (request, response) => {
    try {
        const qry = `select supplier_id, display_name, business_name, address, tin_number, representative, contact_no, hauling_rate, pumping_rate,barge_cost, use_quantity from logistics.suppliers where is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ success: true, list: res, error: '' });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SuppliersSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body.data;
        const qry = `replace into logistics.suppliers set supplier_id = ?, display_name =?, business_name =?, address=?, tin_number=?, representative=?, 
                        contact_no =?, entered_by =?, hauling_rate = ?, pumping_rate = ?,barge_cost = ?, use_quantity = ?, basis_for_billing_id =?, basis_for_billing_uom_id = ?, per_delivery_id =?, date_entered = now(),
                        avg_truck_capacity=?, avg_truck_capacity_uom_id=?, balance_field=?, weight_diff_minuend=?, weight_diff_subtrahend=?, weight_diff_pct=?,
                        account_name=?, account_number=?, bank_branch=?, account_type_code=?, account_type_others=?, beneficiary_complete_name=?,
                        beneficiary_account_number=?, beneficiary_contact_number=?, beneficiary_complete_address=?, beneficiary_bank_name=?,
                        beneficiary_bank_address_branch=?, beneficiary_others=?, purchase_order_cc=?;`
        const qryParams = [params.supplierid === -1 ? null : params.supplierid, params.display_name, params.business_name, params.address, params.tin_number, params.representative, params.contact_no, params.entered_by,
        NullIfEmpty(params.hauling_rate), NullIfEmpty(params.pumping_rate), NullIfEmpty(params.barge_cost), params.use_quantity, params.basis_for_billing_id, params.basis_for_billing_uom_id, params.per_delivery_id,
        NullIfEmpty(params.avg_truck_capacity), NullIfEmpty(params.avg_truck_capacity_uom_id),
        NullIfEmpty(params.balance_reduce_by), NullIfEmpty(params.weight_diff_minuend), NullIfEmpty(params.weight_diff_subtrahend), NullIfEmpty(params.weight_diff_pct),
        NullIfEmpty(params.account_name), NullIfEmpty(params.account_number), NullIfEmpty(params.bank_branch), NullIfEmpty(params.account_type_code),
        NullIfEmpty(params.account_type_others), NullIfEmpty(params.beneficiary_complete_name), NullIfEmpty(params.beneficiary_account_number),
        NullIfEmpty(params.beneficiary_contact_number), NullIfEmpty(params.beneficiary_complete_address), NullIfEmpty(params.beneficiary_bank_name),
        NullIfEmpty(params.beneficiary_bank_address_branch), NullIfEmpty(params.beneficiary_others), NullIfEmpty(params.purchase_order_cc)
        ];
        await db.query(qry, qryParams);
        response.json({ businessname: params.business_name });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const MakeSupplierInactive = async (request, response) => {
    try {
        const params = request.body;
        const qry = `update logistics.suppliers set is_cancelled = true, cancelled_by =?, date_cancelled= now(), cancelled_reason=? where supplier_id = ?`;
        const qryParams = [params.cancelled_by, params.reason, params.supplierid];

        // db.SetDbName('logistics');
        await db.query(qry, qryParams);

        response.json({ cancelledsupplier: params.cancelledsupplier });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SuppliersGetDetails = async (request, response) => {
    try {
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
        const res = await db.query(qry, [request.query.supplierid]);

        response.json({ details: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SealGetAll = async (request, response) => {
    try {
        const qry = `select s.seal_id, s.seal_no
                from logistics.seals s
                left join logistics.seals_usage su on s.seal_id = su.seal_id
                left join logistics.customer_delivery cd on su.customer_delivery_id = cd.customer_delivery_id and cd.is_cancelled = false
                where s.is_cancelled = false;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({ list: res });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

function strToNumber(val) {
    let v = val === undefined || val == null || val === '' ? 0 : val;
    v = v.toString().replace(",", "");
    if (isNaN(Number(v))) {
        return 0;
    } else {
        return parseFloat(v);
    }
}

const SealSave = async (request, response) => {
    try {
        const params = request.body;
        let sealid = -1;
        const _param_seal_id = strToNumber(params.seal_id);
        if (_param_seal_id > 0) {
            sealid = _param_seal_id;
        }

        const qry = `replace into logistics.seals set seal_id = ?, seal_no = ?, entered_by = ?, date_entered = now()`;

        // db.SetDbName('logistics');
        const res = await db.query(qry, [sealid === -1 ? null : sealid, params.seal_no, params.entered_by]);
        if (sealid === -1) {
            sealid = res.insertId;
        }
        response.json({ oldsealid: params.seal_id, sealid, sealno: params.seal_no });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SealRangeSave = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        const params = request.body;
        const totalLength = params.rangestart.toString().length;
        const blnWithLeadingZero = strToNumber(params.rangestart.substring(0, 1)) === 0 && totalLength > 1;

        if (params.iscancel === false) {
            for (let i = strToNumber(params.rangestart); i <= strToNumber(params.rangeend); i++) {
                let sealNo = i;
                if (blnWithLeadingZero) {
                    sealNo = i.toString().padStart(totalLength, '0');
                }
                const query = `insert into logistics.seals (seal_no, entered_by, date_entered) values (?,?, now())`;
                await db.query(query, [sealNo, params.enteredby]);
            }
        } else {
            for (let i = params.rangestart; i <= params.rangeend; i++) {
                const query = `update logistics.seals set is_cancelled = 1, date_cancelled = now(), cancelled_by = ? where seal_no = ?`;
                await db.query(query, [params.enteredby, i]);
            }
        }
        response.json({ rangesaved: (params.rangestart + ' to ' + params.rangeend), iscancelled: params.iscancel });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const SealCancel = async (request, response) => {
    try {
        const params = request.body;

        const qry = `update logistics.seals set is_cancelled = 1, cancelled_by = ?, cancelled_reason = ?, date_cancelled = now() where seal_id = ?`;

        // db.SetDbName('logistics');
        await db.query(qry, [params.username, params.reason, params.seal_id]);
        response.json({ cancelled_sealno: params.seal_no, oldsealid: params.seal_id });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const DefaultSettingsUpdate = async (request, response) => {
    try {
        const params = request.body;

        let qry = '', qryParams = [], settings = params.type;

        if (params.type.toLowerCase() === 'flexibags') {
            qry = `insert into logistics.flexi_bags_history (no_of_flexi_bags_added, entered_by, date_entered) values (?, ?, now())`;
            qryParams.push(params.updates[0].value, params.enteredby);
            await db.query(qry, qryParams);

            qryParams = [];
            qry = `update logistics.settings set settings_value =  cast(settings_value as unsigned) + ? where settings_id = ?`;
            qryParams.push(params.updates[0].value);
            qryParams.push(params.updates[0].id);
        } else {
            for (let update of params.updates) {
                qry += `update logistics.settings set settings_value = ? where settings_id = ?;`;
                qryParams.push(update.value);
                qryParams.push(update.id);
            }
        }
        // db.SetDbName('logistics');
        await db.query(qry, qryParams);
        response.json({ settings });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CustomersGetDropDownSource = async (request, response) => {
    try {
        // const params = request.body; 

        const qry = `select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select account_type_code, account_type_name from logistics.master_account_type;`;

        // db.SetDbName('logistics');
        const res = await db.query(qry);
        response.json({ uom: res[0], accounttype: res[1] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const LogisticsMaintenance = {
    PlateNumberSave,
    MakePlateNumberInactive,
    PlateNumberGetDetails,
    GetAllPlateNumbers,
    TermsGetAll,
    TermsSave,
    MakeTermsInactive,
    TermsGetDetails,
    CustomersGetDropDownSource,
    DefaultSettingsUpdate,
    SupplierGetDropDowns,
    SealCancel,
    SealSave,
    SuppliersGetAll,
    SuppliersSave,
    SuppliersGetDetails,
    TenderOfDeliveryGetAll,
    TenderOfDeliverySave,
    TenderOfDeliveryGetDetails,
    PackagingGetAll,
    PackagingSave,
    PackagingGetDetails,
    SourcesGetDetails,
    SourcesSave,
    GetAllCustomers,
    SaveCustomer,
    GetCustomerDetails,
    GetAllCustomerDeliveryFields,
    CustDeliveryGetAvailableFields,
    GetCustomerDeliveryDropDownSource,
    MaintenanceHaulersGetAll,
    SaveHauler,
    GetHaulerDetails,
    DriversGetAllHaulers,
    DriversGetAll,
    SaveDriver,
    GetDriverDetails,
    ProductsGetAll,
    GetProductDetails,
    SaveProduct,
    SaveCustomerDelivery,
    GetDefaultSettings,
    SourcesGetAll,
    SealGetAll,
    MakeCustomerInactive,
    SealRangeSave,
    MakeDriverInactive,
    MakeHaulerInactive,
    MakeProductInactive,
    MakeSourceInactive,
    MakeTenderOfDeliveryInactive,
    MakePackagingInactive,
    MakeSupplierInactive
}

module.exports = LogisticsMaintenance;