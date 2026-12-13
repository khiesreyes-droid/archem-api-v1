// const db = require('../../db');
const db = require('../../database');
const Excel = require('exceljs');
const moment = require('moment');
// const { isEmpty } = require('lodash');
const { convert } = require('html-to-text');
const utils = require('../../utils');
const nodemailer = require('nodemailer');
const { SelectObjectKeys, RemoveObjectKeys, isEmptyNullOrUndefined, escapeSpecialChars } = require('../../utils/utils');
const { IsEmptyNullOrUndefined } = require('../../helpers/utils');

async function wrappedSendMail(mailOptions) {
    return new Promise((resolve, reject) => {
        let transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: 'archem.user@gmail.com',
                pass: 'dpcleinbhmfjnbud'
            },
            secure: false,
        });

        transporter.sendMail(mailOptions, function (error, info) {
            if (error) {
                console.log("error is " + error);
                resolve(false); // or use rejcet(false) but then you will have to handle errors
            }
            else {
                console.log('Email sent: ' + info.response);
                resolve(true);
            }
        });
    })
}

// db.SetDbName("Logistics");

function toColumnName(num) {
    for (var ret = '', a = 1, b = 26; (num -= a) >= 0; a = b, b *= 26) {
        ret = String.fromCharCode(parseInt((num % b) / a) + 65) + ret;
    }
    return ret;
}
const NullIfEmpty = (val) => {
    if (val === undefined || val === null || val.toString().trim() === '') {
        return null;
    } else {
        return val;
    }
}

const CDGetSiteLocation = async (request, response) => {
    // db.SetDbName('logistics');
    try {
        // const qry = `select site_location_id, site_location from customer_site_location where customer_id = ?`;

        const qry = `call logistics.sp_CustomerDelivery_GetSiteLocations(?)`;
        const res = await db.query(qry, [request.query.customerid]);
        return response.json({ locations: res[0] });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDGetAllDropDownSource = async (request, response, next) => {
    // db.SetDbName('logistics');
    try {
        let customerdeliveryid = request.query.customerdeliveryid;
        if (customerdeliveryid === undefined) { customerdeliveryid = -1 };
        const qry = `select driver_id, name, lorry_plate, tractor_plate_number_id, trailer_plate_number_id, default_hauler_id, capacity_of_lorry, no_of_compartments, hauler_type from logistics.drivers where is_cancelled = false order by name;
                select hauler_id, name from logistics.haulers where is_cancelled = false order by name;
                select uom_id, abbreviation as uom_name from logistics.uom where is_cancelled = false;
                select passfail_id, name from logistics.passfail where is_cancelled = false;
                select status_id, name from logistics.status where is_cancelled = false order by name;
                select final_weight_id, name from logistics.final_weight where is_cancelled = false order by name;
                select a.seal_id, seal_no from logistics.seals a left join logistics.vw_used_seals b on a.seal_id = b.seal_id and b.customer_delivery_id <> ${customerdeliveryid} where b.seal_id is null;
                select source_id, source_name from logistics.master_source where is_cancelled = false order by source_name;
                select field_group_id, field_group_name from logistics.customer_delivery_fields_groups where is_cancelled = false order by field_group_name;
                select customer_delivery_fields_id, field_label, print_label, print_label_concat_with_field, field_name, field_group_id, is_dropdown, is_numeric, dropdown_field_to_print, concatenate_field, concatenate_field_object_label, decimal_scale, is_dropdown_list, concat_dropdown_list_values, b.data_type_name, date_format, a.add_empty_row_after, a.dropdown_master_table_source, a.dropdown_field_id from logistics.customer_delivery_fields a inner join logistics.data_types b on a.data_type_id = b.data_type_id order by field_label;
                select settings_value from logistics.settings where settings_name = 'default_customer_delivery_to_print';
                select dost_line_id, dost_line from logistics.master_dost_line;
                select hauler_type_id, hauler_type_name from logistics.master_hauler_types where is_cancelled = false order by hauler_type_name;
                select a.flexibag_id, flexibag_no from logistics.flexibags a left join logistics.flexibags_usage b on a.flexibag_id = b.flexibag_id and b.customer_delivery_id <> ${customerdeliveryid} where b.flexibag_id is null;
                select terms_id, terms_description from logistics.terms where is_cancelled = false order by terms_description;
                select product_id, name, description from logistics.products where is_cancelled = false order by description;
                select name, customer_id, business_name from archem_master.customers where is_cancelled = false order by business_name;
                select dost_line_id, dost_line from logistics.master_dost_line;
                select plate_number_id, plate_number, capacity, hauler_type from logistics.plate_numbers where is_cancelled = false order by plate_number;
                select customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,62);
                SELECT mode_of_transport_code, CONCAT(mode_of_transport_code, ' - ', mode_of_transport_name) AS name  FROM logistics.master_mode_of_transport;
                select receipt_type_uuid_text as receipt_type_uuid, receipt_type_name from logistics.master_type_of_receipt order by receipt_type_name;
                select delivery_note_no as delivery_note_uuid, delivery_note_no from logistics.delivery_notes order by delivery_note_no;
                select fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name from purchasing.master_sales_contract_fields_in_atw;
                 `;

        const rows = await db.query(qry);

        let fields = [];
        for (let row of rows[8]) {
            let group = { label: row.field_group_name, options: [] };
            for (let field of rows[9]) {
                if (field.field_group_id === row.field_group_id) {
                    group.options.push({ value: field.customer_delivery_fields_id, label: field.field_label });
                }
            }
            fields.push(group);
        }

        response.json({
            drivers: rows[0], haulers: rows[1], uom: rows[2], passfail: rows[3], status: rows[4], finalweight: rows[5],
            sealnos: rows[6], source: rows[7], fields, fieldslist: rows[9],
            defaultfieldstoprint: rows[10][0].settings_value, dost: rows[11],
            haulertypes: rows[12], flexibags: rows[13], terms: rows[14], products: rows[15], customers: rows[16], dostline: rows[17],
            platenumbers: rows[18], basis_for_billing: rows[23], mode_of_transports: rows[20],
            receipt_types: rows[21], delivery_notes: rows[22]
        });

    } catch (error) {
        next(error)
        // if (error != null) response.status(400).send({ error: error.message }); 
    }
}

const CDGetPendingSO = async (request, response, error) => {
    // db.SetDbName('logistics');
    try {
        const { customer_delivery_id, sales_order_id, quantity_to_deliver_on_next_so, is_for_excess, exclude_sales_order_id } = request.query;
        const rows = await db.query(`call logistics.sp_CustomerDelivery_Pending_SO(?,?,?,?)`, [customer_delivery_id, (quantity_to_deliver_on_next_so || null), (sales_order_id || null), (is_for_excess || null)]);
        let rowsToReturn = rows[0];
        if (!IsEmptyNullOrUndefined(exclude_sales_order_id)) {
            rowsToReturn = rows[0].filter(r => utils.strToNumber(r.sales_order_id) !== utils.strToNumber(exclude_sales_order_id));
        }
        return response.json(rowsToReturn);

    } catch (error) {
        next(error);
        // if (error != null) response.status(400).send({ error: error.message }); 
    }
}

const CDGetDefaults = async (request, response) => {
    // db.SetDbName('logistics');
    try {
        const rows = await db.query(`select settings_name, settings_value from logistics.settings where settings_name = 'default_sg_conversion';`);
        return response.json({ defaultsgconversion: rows[0].settings_value });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDSave = async (request, response, next) => {
    let conn = null;
    try {
        const params = request.body;
        conn = await db.connection();
        await conn.beginTransaction();
        const sql = require('../../sql-query-generator');

        let _customerDeliveries = [
            {
                customer_delivery_id: params.customer_delivery_id,
                sales_order_id: params.sales_order_id,
                new_total_balance: params.new_total_balance,
                quantity_delivered: params.quantity_delivered,
                main: true,
                with_excess: (params.excess_on_sales_order_id || -1) > 0 ? true : false
            },
            {
                customer_delivery_id: params.excess_on_customer_delivery_id,
                sales_order_id: params.excess_on_sales_order_id,
                new_total_balance: params.excess_new_total_balance,
                quantity_delivered: params.excess_quantity_delivered,
                main: false,
                with_excess: (params.excess_on_sales_order_id || -1) > 0 ? true : false
            }
        ];

        let _mainAtwNo = params.atw_no, _mainCustomerDeliveryId = null;
        for (let i = 0, t = _customerDeliveries.length; i < t; i++) {
            const _cdid = _customerDeliveries[i].customer_delivery_id;
            const _soid = _customerDeliveries[i].sales_order_id;
            const _newTotalBalance = _customerDeliveries[i].new_total_balance;
            const _mainAtw = _customerDeliveries[i].main;
            const _withExcess = _customerDeliveries[i].with_excess;
            const _quantity_delivered = _customerDeliveries[i].quantity_delivered;

            if (!_mainAtw && _cdid === -1 && _soid === -1) continue;

            let _params = JSON.parse(JSON.stringify(params));

            //     if (_params.hasOwnProperty('dost_scale_conversion')) {
            //         _params.dost_conversion = _params.dost_scale_conversion;
            //     }
            const paramsToNullIfEmpty = ['created_date', 'valid_until', 'customer_scale', 'customer_scale_uom_id', 'final_weight_id',
                'source_id', 'final_customer_scale', 'final_customer_scale_uom_id', 'archem_scale',
                'archem_scale_uom_id', 'quantity_volume', 'quantity_volume_uom_id', 'weight_difference', 'weight_difference_pct',
                'density_at', 'flushing', 'flow_meter_opening', 'flow_meter_closing', 'flow_meter_diff', 'ts_fm_variance',
                'sg', 'moisture', 'is_pass', 'status_id', 'dost', 'dost_uom_id', 'dost_conversion', 'dost_line_id', 'flexibag_no',
                'terms_id', 'drain_qty', 'drain_qty_uom_id', 'site_location_id', 'ticket_no', 'gross', 'tare', 'net',
                'sellers_weight', 'sellers_weight_uom_id', 'excess_on_sales_order_id', 'total_balance_to_deduct',
                'balance_to_deduct', 'excess_balance_to_deduct', 'tractor_plate_number_id', 'trailer_plate_number_id', 'atw_total_reserve'
            ];

            paramsToNullIfEmpty.forEach(p => _params[p] = NullIfEmpty(_params[p]));
            _params.print_preview_details = escapeSpecialChars(JSON.stringify(_params.print_preview_details));
            const cd = RemoveObjectKeys(_params, ['excess_quantity_delivered', 'excess_new_total_balance', 'diff_gain_loss', 'diff_pct', 'total',
                'excess_on_sales_order_id', 'excess_on_customer_delivery_id', 'excess_from_customer_delivery_id',
                'main_sales_order_no', 'excess_sales_order_no', 'dost_scale_conversion', 'plus_minus_allowable_quantity'
            ]);
            const qryAtw = sql.replaceInto('logistics.customer_delivery',
                cd,
                {
                    customer_delivery_id: _cdid === -1 ? null : _cdid,
                    date_entered: 'now()',
                    sales_order_id: _soid,
                    new_total_balance: Math.abs(_newTotalBalance),

                    seal_no: isEmptyNullOrUndefined(_params.seal_no) ? null : `'[${_params.seal_no}]'`,
                    selected_fields_for_printing: `'${escapeSpecialChars(JSON.stringify(params.selected_fields_for_printing))}'`,
                    // previewdetails: JSON.stringify(params.previewdetails),
                    print_data: `'${escapeSpecialChars(JSON.stringify(_params.print_data))}'`,
                    customer_seal_nos: `'${escapeSpecialChars(JSON.stringify(_params.customer_seal_nos))}'`,
                    quantity_delivered: _quantity_delivered
                });
            const res = await conn.query(qryAtw.text, qryAtw.values);
            const _customerDeliveryId = res[0].insertId;

            _mainCustomerDeliveryId = _customerDeliveries[i].main ? _customerDeliveryId : _mainCustomerDeliveryId;

            if (+_cdid === -1 && _customerDeliveries[i].main) {
                // insert zero as the first sequence of the month, ignore if there is already a record for the month 
                let qry = `INSERT IGNORE INTO logistics.customer_delivery_sequence_per_month (monthyear, sequence_id) VALUES (date_format(now(), '%m%y'), 0);`;
                await conn.query(qry);

                // qry = `
                // UPDATE logistics.customer_delivery_sequence_per_month SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE monthyear = date_format(now(), '%m%y');
                // SELECT concat(settings_value, '-', date_format(now(), '%m%d%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @atw_no FROM logistics.settings WHERE settings_name = 'atw_prefix';
                // UPDATE logistics.customer_delivery SET atw_no = @atw_no WHERE customer_delivery_id = ?;
                // SELECT @atw_no as atw_no;
                // SELECT @atw_no := null;`;
                // const resAtlNo = await conn.query(qry, [_customerDeliveryId]);
                // _mainAtwNo = resAtlNo[0][3][0].atw_no 

                const qryAtwNo = `SET @@session.max_sp_recursion_depth = 10; 
                                  CALL logistics.sp_customer_delivery_get_atw_no_sequence(?, ?, ?);`;

                const resAtlNo = await conn.query(qryAtwNo, [_customerDeliveryId, _soid, _params.atw_total_reserve]);
                _mainAtwNo = resAtlNo[0][1][0].atw_no;
            } // else if (!_customerDeliveries[i].main) {

            await conn.query(`update logistics.customer_delivery set atw_no = ? where customer_delivery_id = ?`, [_mainAtwNo, _customerDeliveryId])
            //}

            await conn.query(`call logistics.sp_customer_delivery_update_balance(?)`, [_soid]);
            if (_customerDeliveries[i].main && _withExcess) {
                await conn.query(`update logistics.customer_delivery set excess_on_sales_order_id = ? where customer_delivery_id = ?`, [params.excess_on_sales_order_id, _customerDeliveryId]);
            } else if (!_customerDeliveries[i].main > 0 && _withExcess) {
                await conn.query(`update logistics.customer_delivery set excess_from_customer_delivery_id = ? where customer_delivery_id = ?;
                                  update logistics.customer_delivery set excess_on_customer_delivery_id = ? where customer_delivery_id = ?
                                `, [_mainCustomerDeliveryId, _customerDeliveryId, _customerDeliveryId, _mainCustomerDeliveryId]);
            }
        }

        await conn.commit();
        await conn.release();
        response.json({ atw_no: _mainAtwNo });
    } catch (error) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        next(error);
    }
}

const CDSaveOld = async (request, response) => {
    // db.SetDbName('logistics');
    try {
        const params = request.body;

        // const qryCheck = `call logistics.sp_CustomerDelivery_Save_CheckAllowedQtyToServe(?,?,?)`;
        // const resCheck = await db.query(qryCheck, [params.atw.sales_order_id, params.customerdeliveryid, params.ats_quantity_to_deliver]);
        // if (resCheck[0][0].atscount > 0 && resCheck[0][0].atsqtyremaining < 0) {
        //         throw new Error(`The quantity you have entered exceeds the remaining authorized quantity to serve (${resCheck[0][0].ats_quantity_remaining}). Please request to increase the authorized quantity to serve for this customer.`);
        // }

        const qry = `call logistics.sp_CustomerDelivery_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

        const atw = params.atw;
        const details = params.details;
        const fieldstoprint = params.fieldstoprint;
        const previewdetails = params.previewdetails;
        const printdata = params.printdata;
        const balance = params.balance;

        const qryParams = [params.customerdeliveryid,
        atw.atw_no,
        atw.sales_order_id,
        atw.customer,
        atw.product,
        NullIfEmpty(atw.contract_quantity),
        NullIfEmpty(balance.balance),
        NullIfEmpty(balance.newtotalbalance),
        NullIfEmpty(atw.created_date),
        NullIfEmpty(atw.valid_until),
        atw.driver_id,
        atw.lorry_plate_iso_tank_no,
        atw.plant,
        atw.pickup_site,
        atw.contact_person,
        NullIfEmpty(atw.customer_scale),
        NullIfEmpty(atw.customer_scale_uom_id),
        atw.hauler_id,
        atw.hauler_type,
        atw.capacity,
        atw.tractor_plate_number,
        atw.tailer_plate_number,
        atw.hauler_so_no,
        atw.container_van_no,
        atw.vessel_voyage,
        atw.quality,
        atw.instructions,
        atw.remarks,
        NullIfEmpty(details.final_weight_id),
        details.withdrawal_date,
        details.delivery_date,
        details.arrival_date,
        details.loading_date,
        details.etd_cdo_port,
        NullIfEmpty(details.source_id),
        details.dr_no,
        NullIfEmpty(details.final_customer_scale),
        NullIfEmpty(details.final_customer_scale_uom_id),
        details.final_customer_scale_conversion,
        NullIfEmpty(details.archem_scale),
        NullIfEmpty(details.archem_scale_uom_id),
        details.archem_scale_conversion,
        NullIfEmpty(details.quantity_volume),
        NullIfEmpty(details.quantity_volume_uom_id),
        details.quantity_volume_conversion,
        NullIfEmpty(details.weight_difference),
        NullIfEmpty(details.weight_difference_pct),
        details.weight_difference_conversion,
        NullIfEmpty(details.density_at),
        NullIfEmpty(details.flushing),
        NullIfEmpty(details.flow_meter_opening),
        NullIfEmpty(details.flow_meter_closing),
        NullIfEmpty(details.flow_meter_diff),
        NullIfEmpty(details.ts_fm_variance),
        JSON.stringify(details.seal_no),
        // details.seal_owner,
        details.waybill,
        NullIfEmpty(details.sg),
        NullIfEmpty(details.moisture),
        NullIfEmpty(details.is_pass),
        details.coa,
        NullIfEmpty(details.status_id),
        details.details_remarks,
        JSON.stringify(fieldstoprint),
        JSON.stringify(previewdetails),
        JSON.stringify(printdata),
        params.enteredby,
        NullIfEmpty(details.dost),
        NullIfEmpty(details.dost_uom_id),
        NullIfEmpty(details.dost_conversion),
        NullIfEmpty(details.dost_line_id),
        NullIfEmpty(details.flexibag_no),
        NullIfEmpty(details.terms_id),
        JSON.stringify(params.customerseal),
        NullIfEmpty(details.drain_qty),
        NullIfEmpty(details.drain_qty_uom_id),
        details.drain_qty_conversion,
        NullIfEmpty(details.site_location_id),
        NullIfEmpty(details.ticket_no),
        NullIfEmpty(details.gross),
        NullIfEmpty(details.tare),
        NullIfEmpty(details.net),
        details.buyers_pickup,
        atw.purchase_order_reference,
        NullIfEmpty(details.sellers_weight),
        NullIfEmpty(details.sellers_weight_uom_id),
        details.sellers_weight_conversion,
        atw.atw_total_reserve,
        NullIfEmpty(params.excess_on_sales_order_id),
        NullIfEmpty(params.total_balance_to_deduct),
        NullIfEmpty(params.balance_to_deduct),
        NullIfEmpty(params.excess_balance_to_deduct),
        NullIfEmpty(atw.tractor_plate_number_id),
        NullIfEmpty(atw.trailer_plate_number_id),
        atw.no_of_compartments,
        details.pms_no,
        params.sgConversion
        ];

        const res = await db.query(qry, qryParams);
        // if (params.customerdeliveryid === -1) {
        //         CDPrintATW(request, response);
        // }

        const mailOptions = {
            from: 'Gate Pass for Approval <archem-noreply@gmail.com>', // sender address
            to: res[0][0].approvers_email, //'customercare@archemicalscorp.com', // list of receivers
            // cc:  'reyes.michael.s@icloud.com;reyes.michael.s@outlook.com', //'charlesceajr@yahoo.com;ael.archem@gmail.com;vijay_1925@yahoo.com',
            // bcc: 'reyes_michael_s@yahoo.com',
            subject: `Gate Pass for Approval | ${res[0][0].atw_no}`, // Subject line
            html: `
                        <table>
                        <tbody>
                                <tr> <td>ATW</td><td>${res[0][0].atw_no}</td>  </tr>
                                <tr> <td>Company Name</td><td>${res[0][0].customer}</td>  </tr>
                                <tr> <td>Driver</td><td>${res[0][0].driver}</td>  </tr>
                                <tr> <td>Plate #</td><td>${res[0][0].platenumber}</td>  </tr>
                                <tr> <td>Quantity</td><td>${res[0][0].quantity}</td>  </tr>
                        </tbody>
                        </table>
                        `// plain text body
        };

        if (res[0][0].approvers_email && res[0][0].approvers_email.length > 0) {
            // // await wrappedSendMail(mailOptions);
        }
        response.json({ atwno: res[0][0].atw_no, customerdeliveryid: res[0][0].customer_delivery_id });

    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDCancel = async (request, response) => {
    // db.SetDbName('logistics');
    try {
        const p = request.body;
        const qry = `call logistics.sp_CustomerDelivery_Cancel(?,?,?);`;
        await db.query(qry, [p.customerdeliveryid, p.cancelby, p.cancelreason]);

        response.json({ cancelledatwno: p.atwno });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDApproveForGatePass = async (request, response) => {
    // db.SetDbName('logistics');
    try {
        const p = request.body;
        const qry = `update logistics.customer_delivery set approve_for_gatepass = true, approve_by = ?, approve_date = now() where customer_delivery_id = ?;`;
        await db.query(qry, [p.approveby, p.customerdeliveryid]);

        response.json({ approvedatwno: p.atwno });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDGetAll = async (request, response, next) => {
    try {
        // let filter = request.query.filter;
        // if (filter) {
        //         filter = ` and ${filter}`;
        // }
        // filter = filter.replace(/"/g, '');
        // const qry = `
        // select cd.customer_delivery_id, cd.atw_no, so.sales_order_no, so.contract, c.name as customer, prod.description as product,
        //         so.quantity as contract_quantity, cd.customer_scale as buyer_weight, uom.abbreviation as buyer_weight_uom, 
        //         (CASE WHEN (cd.customer_scale_uom_id = 1) THEN round((cd.customer_scale * coalesce(cd.sg, sg.default_sg_conversion)), 2) 
        //               WHEN (cd.customer_scale_uom_id = 2) THEN (CASE WHEN (coalesce(cd.sg, sg.default_sg_conversion) = 0) THEN 0 
        //               ELSE round((cd.customer_scale / coalesce(cd.sg, sg.default_sg_conversion)), 2) END) END) AS buyer_weight_conversion, 
        //         balance, new_total_balance, cd.archem_scale, archem_uom.abbreviation as archem_scale_uom, cd.final_customer_scale, final_uom.abbreviation as final_customer_scale_uom,
        //         fw.name as final_weight, date_format(cd.withdrawal_date, '%Y-%m-%d') as withdrawal_date,
        //         cd.dr_no, date_format(cd.delivery_date, '%Y-%m-%d') as delivery_date, date_format(cd.arrival_date, '%Y-%m-%d') as arrival_date,
        //         cd.approve_for_gatepass, case cd.approve_for_gatepass when 1 then 'Approved' else 'For Approval' end as gate_pass_status,
        //         pf.name as passfail, cd.partial_locked, dr.name as driver, 
        //         case when coalesce(cd.excess_on_customer_delivery_id,0) = 0 then 0
        //              when coalesce(cd.excess_on_customer_delivery_id, 0) < cd.customer_delivery_id then 1
        //              else 0 end as second_tag
        // from customer_delivery cd 
        // inner join sales_order so on cd.sales_order_id = so.sales_order_id
        // inner join customers c on so.customer_id = c.customer_id
        // inner join products prod on so.product_id = prod.product_id
        // INNER JOIN (SELECT
        //             CAST(settings.settings_value AS double) AS default_sg_conversion
        //         FROM settings
        //         WHERE (settings.settings_id = 6)) sg
        // left join final_weight fw on cd.final_weight_id = fw.final_weight_id
        // left join uom on cd.customer_scale_uom_id = uom.uom_id
        // left join uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
        // left join uom final_uom on cd.final_customer_scale_uom_id = final_uom.uom_id
        // left join passfail pf on pf.passfail_id = cd.is_pass
        // left join drivers dr on cd.driver_id = dr.driver_id
        // where cd.is_cancelled = false  ${filter}`;

        const qry = GenerateQueryForList(request, false);
        // db.SetDbName('logistics');
        const res = await db.query(qry);
        // response.json({rows: res});

        const util = require('../../utils/utils'); // require('../../../utils/utils');
        const groupByStatus = util.groupBy(['status_for_grouping']);

        let stats = {};
        for (let [groupName, values] of Object.entries(groupByStatus(res))) {
            stats[groupName] = values.length;
        }
        return response.json({ table: res, stats });
    } catch (error) {
        next(error);
        // if (error != null) response.status(400).send({ error: error.message }); 
    }
}

const GenerateQueryForList = (request, forexport) => {
    let filter = request.query.filter;
    if (filter) {
        filter = ` where ${filter}`;
    }
    filter = filter.replace(/"/g, '');
    let qry = `
        select cd.customer_delivery_id, 
                concat(cd.atw_no, 
                        case when ifnull(cd.excess_on_customer_delivery_id, 0) > 0 then ' - (1)'
                             when ifnull(cd.excess_from_customer_delivery_id, 0) > 0 then ' - (2)'
                             else ''
                        end
                  ) as atw_no, 
                so.sales_order_no, so.contract, c.name as customer, prod.description as product,
                so.quantity as contract_quantity, cd.customer_scale as buyer_weight, uom.abbreviation as buyer_weight_uom, 
                (CASE WHEN (cd.customer_scale_uom_id = 1) THEN round((cd.customer_scale * coalesce(cd.sg, sg.default_sg_conversion)), 2) 
                        WHEN (cd.customer_scale_uom_id = 2) THEN (CASE WHEN (coalesce(cd.sg, sg.default_sg_conversion) = 0) THEN 0 
                        ELSE round((cd.customer_scale / coalesce(cd.sg, sg.default_sg_conversion)), 2) END) END) AS buyer_weight_conversion, 
                CASE WHEN cd.is_cancelled = 1 THEN 0 else new_total_balance end as balance, 
                new_total_balance, cd.archem_scale, archem_uom.abbreviation as archem_scale_uom, cd.final_customer_scale, final_uom.abbreviation as final_customer_scale_uom,
                fw.name as final_weight, date_format(cd.withdrawal_date, '%Y-%m-%d') as withdrawal_date,
                cd.dr_no, date_format(cd.delivery_date, '%Y-%m-%d') as delivery_date, date_format(cd.arrival_date, '%Y-%m-%d') as arrival_date,
                cd.approve_for_gatepass, case cd.approve_for_gatepass when 1 then 'Approved' else 'For Approval' end as gate_pass_status,
                pf.name as passfail, cd.partial_locked, dr.name as driver, 
                case when coalesce(cd.excess_on_customer_delivery_id,0) = 0 then 0
                        when coalesce(cd.excess_on_customer_delivery_id, 0) < cd.customer_delivery_id then 1
                        else 0 end as second_tag,
                case when coalesce(cd.dr_no,'') = '' then 'No' else 'Yes' end as with_details,
                coalesce(us2.full_name, us1.full_name) as entered_by, date_format(coalesce(cd.date_edited, cd.date_entered), '%a, %d-%b-%Y %H:%i') as date_entered,
                cd.dost, dost_uom.abbreviation as dost_uom,
                case when coalesce(cd.dr_no,'') = '' then '#e53935' else '#2E7D32' end as atw_color,
                cd.quantity_delivered,
                CASE WHEN IFNULL(cd.dr_no, '') = '' THEN 'Pending'
                     WHEN cd.is_pass = 2 THEN 'Failed'
                     WHEN cd.status_id = 3 THEN 'Backload'
                END AS status_for_grouping,
                cd.is_cancelled
        from logistics.customer_delivery cd 
        inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
        inner join archem_master.customers c on so.customer_id = c.customer_id
        inner join logistics.products prod on so.product_id = prod.product_id
        INNER JOIN (SELECT
                        CAST(settings.settings_value AS double) AS default_sg_conversion
                FROM logistics.settings
                WHERE (settings.settings_id = 6)) sg
        left join logistics.final_weight fw on cd.final_weight_id = fw.final_weight_id
        left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
        left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
        left join logistics.uom final_uom on cd.final_customer_scale_uom_id = final_uom.uom_id
        left join logistics.uom dost_uom on cd.dost_uom_id = dost_uom.uom_id
        left join logistics.passfail pf on pf.passfail_id = cd.is_pass
        left join logistics.drivers dr on cd.driver_id = dr.driver_id
        left join archem_system.users us1 on us1.user_id = cd.entered_by
        left join archem_system.users us2 on us2.user_id = cd.edited_by 
         ${filter}`;

    if (forexport) {
        qry = `
        select cd.atw_no as 'ATW No', so.sales_order_no as 'Sales Order No', so.contract as 'Contract', c.name as Customer, prod.description as Product,
                so.quantity as 'Contract Quantity', cd.customer_scale  as 'Buyers Weight', uom.abbreviation as 'Buyers Weight Unit', 
                
                cd.final_customer_scale as 'Final Customer Scale', final_uom.abbreviation as 'Final Customer Scale Unit',
                
                cd.dr_no as 'DR No', date_format(cd.delivery_date, '%Y-%m-%d') as 'Delivery Date',  
                
                case cd.approve_for_gatepass when 1 then 'Approved' else 'For Approval' end as 'Gate Pass Status',
                pf.name as 'Pass/Fail', dr.name as 'Driver'  
        from logistics.customer_delivery cd 
        inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
        inner join archem_master.customers c on so.customer_id = c.customer_id
        inner join logistics.products prod on so.product_id = prod.product_id
        INNER JOIN (SELECT
                        CAST(settings.settings_value AS double) AS default_sg_conversion
                FROM logistics.settings
                WHERE (settings.settings_id = 6)) sg
        left join logistics.final_weight fw on cd.final_weight_id = fw.final_weight_id
        left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
        left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
        left join logistics.uom final_uom on cd.final_customer_scale_uom_id = final_uom.uom_id
        left join logistics.passfail pf on pf.passfail_id = cd.is_pass
        left join logistics.drivers dr on cd.driver_id = dr.driver_id
         ${filter}`;
    }
    return qry;
}

const CDExportList = async (request, response) => {

    try {
        const qry = GenerateQueryForList(request, true);
        // db.SetDbName('logistics');

        const res = await db.query(qry);

        let workbook = utils.ExportRowsToExcel(res);

        response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.setHeader("Content-Disposition", "attachment; filename=customer_delivery.xlsx");
        return workbook.xlsx.write(response).then(function () { response.end(); })
        // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

        // response.setHeader("Content-disposition", `attachment;`); 
        // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        // streamFile.pipe(response);
    } catch (error) {
        response.status(500).send({ error: error.message });
    }
}

const CDGenerateGatePass = async (request, response) => {

    try {
        db.SetDbName(request.headers.modulename);

        const qry = `
                select cd.atw_no as 'ATW No', so.sales_order_no as 'Sales Order No', so.contract as Contract, c.name as Customer, prod.description as Product,
                        so.quantity as 'Contract Quantity', cd.customer_scale as 'Buyer''s Weight', uom.abbreviation as 'Buyer''s Weight Unit',   
                         cd.archem_scale as 'Archem Scale', archem_uom.abbreviation as 'Archem Scale Unit', 
                        cd.final_customer_scale as 'Final Customer Scale', final_uom.abbreviation as 'Final Customer Scale Unit', 
                        cd.dr_no as 'DR No', date_format(cd.delivery_date, '%Y-%m-%d') as 'Delivery Date' 
                from logistics.customer_delivery cd 
                inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
                inner join archem_master.customers c on so.customer_id = c.customer_id
                inner join logistics.products prod on so.product_id = prod.product_id
                INNER JOIN (SELECT
                        CAST(settings.settings_value AS double) AS default_sg_conversion
                        FROM logistics.settings
                        WHERE (settings.settings_id = 6)) sg
                left join logistics.final_weight fw on cd.final_weight_id = fw.final_weight_id
                left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
                left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
                left join logistics.uom final_uom on cd.final_customer_scale_uom_id = final_uom.uom_id
                where cd.is_cancelled = false and cd.customer_delivery_id = ?`;

        const res = await db.query(qry, [request.query.customerdeliveryid]);

        let workbook = utils.ExportRowsToExcel(res);

        response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.setHeader("Content-Disposition", "attachment; filename=gate_pass.xlsx");
        return workbook.xlsx.write(response).then(function () { response.end(); })
        // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

        // response.setHeader("Content-disposition", `attachment;`); 
        // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        // streamFile.pipe(response);
    } catch (error) {
        response.status(500).send({ error: error.message });
    }
}

const CDGetDetails = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        // console.log('get');
        // const qry = `select * from vw_customer_delivery where customer_delivery_id = ?`;
        const qry = `call logistics.sp_CustomerDelivery_GetDetails(?)`;
        const res = await db.query(qry, [request.query.customerdeliveryid]);
        // console.log('set');
        response.json(res[0][0]);
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDPartialLock = async (request, response) => {
    try {
        // db.SetDbName('logistics');

        const qry = `update logistics.customer_delivery set partial_locked = ? where customer_delivery_id = ?`;
        await db.query(qry, [request.body.lockunlock, request.body.customerdeliveryid]);
        // console.log('set');
        response.json({ atwno: request.body.atwno });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDReport = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        let filter = request.query.filter;
        if (filter) {
            filter = `where ${filter}`;
        } else {
            filter = '';
        }
        filter = filter.replace(/"/g, '');
        const qry = `call logistics.sp_CustomerDelivery_Report(?, '')`;

        const res = await db.query(qry, [filter]);
        response.json({ report: res[0], begginingseal: res[1][0].beginning_seal, beginningflexibag: res[2][0].beginning_flexibags });
    } catch (error) {
        if (error != null) response.status(400).send({ error: error.message });
    }
}

const CDExportToExcel = async (request, response, next) => {
    try {
        let { filter, sorted_columns } = request.query;
        if (filter) {
            filter = `where ${filter}`;
        } else {
            filter = '';
        }

        filter = filter.replace(/"/g, '');

        const qry = `call logistics.sp_CustomerDelivery_Report(?,?)`;
        sorted_columns = IsEmptyNullOrUndefined(sorted_columns) ? '' : ` ORDER BY ${sorted_columns}`;

        const res = await db.query(qry, [filter, sorted_columns]);
        let workbook = new Excel.Workbook();
        const filename = `delivery_report_${moment().format('MMDDYYYY')}.xlsx`;
        const file = __dirname + `/templates/deliveryreport.xlsx`;



        // const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true});

        let rowCtr = 5, rowStart = 6;
        workbook.xlsx.readFile(file)
            .then(function () {
                let worksheet = workbook.getWorksheet("deliveryreport");
                worksheet.getCell(`B3`).value = moment().format('dddd, D MMMM YYYY');
                worksheet.getCell(`U4`).value = res[1][0].beginning_seal;
                for (let report of res[0]) {
                    rowCtr++;
                    worksheet.getCell(`B${rowCtr}`).value = report.sales_order_no;
                    worksheet.getCell(`C${rowCtr}`).value = report.contract;
                    worksheet.getCell(`D${rowCtr}`).value = report.customer;
                    worksheet.getCell(`E${rowCtr}`).value = report.atw_no;
                    worksheet.getCell(`F${rowCtr}`).value = utils.tryParseStringToNumber(report.dr_no);
                    worksheet.getCell(`G${rowCtr}`).value = report.ticket_no;
                    worksheet.getCell(`H${rowCtr}`).value = report.delivery_date;
                    worksheet.getCell(`I${rowCtr}`).value = report.product;
                    worksheet.getCell(`J${rowCtr}`).value = report.source;
                    worksheet.getCell(`K${rowCtr}`).value = report.haulers_name;
                    worksheet.getCell(`L${rowCtr}`).value = utils.tryParseStringToNumber(report.archems_weight_kg);
                    worksheet.getCell(`M${rowCtr}`).value = utils.tryParseStringToNumber(report.archems_weight_liters);
                    worksheet.getCell(`N${rowCtr}`).value = utils.tryParseStringToNumber(report.buyers_weight_kg);
                    worksheet.getCell(`O${rowCtr}`).value = utils.tryParseStringToNumber(report.buyers_weight_liters);
                    worksheet.getCell(`P${rowCtr}`).value = utils.tryParseStringToNumber(report.dost);
                    worksheet.getCell(`Q${rowCtr}`).value = report.dost_line_inc_exl;
                    worksheet.getCell(`R${rowCtr}`).value = utils.tryParseStringToNumber(report.weight_difference);
                    worksheet.getCell(`S${rowCtr}`).value = report.uom;
                    worksheet.getCell(`T${rowCtr}`).value = report.pms_no;
                    worksheet.getCell(`U${rowCtr}`).value = utils.tryParseStringToNumber(report.billing_reference_kg);
                    worksheet.getCell(`V${rowCtr}`).value = utils.tryParseStringToNumber(report.billing_reference_liters);

                    worksheet.getCell(`W${rowCtr}`).value = report.status;
                    worksheet.getCell(`X${rowCtr}`).value = report.plate_number;
                    worksheet.getCell(`Y${rowCtr}`).value = utils.tryParseStringToNumber(report.no_of_flexibag_used);
                    worksheet.getCell(`Z${rowCtr}`).value = utils.tryParseStringToNumber(report.no_of_seal_used);
                    worksheet.getCell(`AA${rowCtr}`).value = report.remarks;

                    worksheet.getCell(`L${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`M${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`N${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`O${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`R${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`U${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`V${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                }

                rowCtr += 2;
                worksheet.getCell(`B${rowCtr}`).value = 'TOTAL';
                worksheet.getCell(`B${rowCtr}`).font = { bold: true };

                const sumCols = ['L', 'M', 'N', 'O', 'P', 'Q', 'R', 'U', 'V', 'Y', 'Z'];

                sumCols.forEach(col => {
                    worksheet.getCell(`${col}${rowCtr}`).value = { formula: `SUM(${col}${rowStart}:${col}${rowCtr - 1})` };
                    worksheet.getCell(`${col}${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                    worksheet.getCell(`${col}${rowCtr}`).font = { bold: true };
                });


                for (let rowNumber = rowStart; rowNumber <= rowCtr; rowNumber++) {
                    for (let i = 2; i <= 26; i++) {
                        worksheet.getCell(`${toColumnName(i)}${rowNumber}`).border = {
                            top: { style: 'thin' },
                            left: { style: 'thin' },
                            bottom: { style: 'thin' },
                            right: { style: 'none' }
                        }
                    }
                }

            })
            .then(function () {
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                return workbook.xlsx.write(response).then(function () { response.end(); })
            });
    } catch (error) {
        next(error)
        // if (error != null) response.json({ success: false, error: error.message, details: null });
    }
}

const IsEmpty = (val) => {
    return (val === undefined || val === null || val.toString().trim() === '');
}
const PrintDeliveryReceipt = async (customerdeliveryid, response, next) => {
    try {
        // db.SetDbName('Logistics');
        const res = await db.query(`select atw_no, print_preview_details, print_data from logistics.customer_delivery where customer_delivery_id = ?`, [customerdeliveryid]);
        let workbook = new Excel.Workbook();
        const filename = `DR_${res[0].atw_no}.xlsx`;
        const file = __dirname + `/templates/dr.xlsx`;
        const details = res[0].print_preview_details;
        const data = res[0].print_data;

        await workbook.xlsx.readFile(file)
            .then(function () {
                let worksheet = workbook.getWorksheet("DR");
                const dt = moment(details?.date, "YYYY-MM-DD");
                let dtToPrint = '';
                if (dt.isValid) {
                    dtToPrint = dt.format("MM/DD/YYYY");
                }

                const qty = parseFloat(details.quantity);
                worksheet.getCell("B6").value = details.delivered_to;
                worksheet.getCell("J6").value = dtToPrint;
                worksheet.getCell("C8").value = details.delivery_address;
                worksheet.getCell("H8").value = "      " + details.tin;
                worksheet.getCell("J8").value = "      " + details.terms;
                worksheet.getCell("A11").value = qty;
                worksheet.getCell("C11").value = details.unit;
                worksheet.getCell("E11").value = details.description;

                worksheet.getCell("A11").numFmt = '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-';
                let rowNum = 15;
                for (let row of data) {
                    worksheet.getCell(`E${rowNum}`).value = row.label;
                    worksheet.getCell(`G${rowNum}`).value = row.value1;
                    if (!IsEmpty(row.value2)) {
                        worksheet.getCell(`H${rowNum}`).value = row.value2;
                    }
                    if (!IsEmpty(row.value3)) {
                        worksheet.getCell(`I${rowNum}`).value = row.value3;
                    }
                    if (!IsEmpty(row.value4)) {
                        worksheet.getCell(`J${rowNum}`).value = row.value4;
                    }
                    rowNum++;
                }

            }).then(function () {
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                return workbook.xlsx.write(response).then(function () { });
            });

    } catch (error) {
        next(error)
        // if (error != null) response.json({ success: false, error: error.message, details: null });
    }
}

const CDPrintDeliveryReceipt = async (request, response, next) => {
    try {
        // db.SetDbName('Logistics');
        await PrintDeliveryReceipt(request.query.customerdeliveryid, response, next);
        response.end();
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message, details: null });
    }
}

const PrintATW = async (customerdeliveryid, response) => {
    try {
        // db.SetDbName('Logistics');
        // const printatwonly = request.query.printatwonly;
        const res = await db.query('call logistics.sp_CustomerDelivery_ATW_GetDetails(?)', [customerdeliveryid]);

        let workbook = new Excel.Workbook();
        const filename = `atw_no_${res[0][0].atw_no}.xlsx`;
        const file = __dirname + `/templates/atw_draft.xlsx`;
        const details = res[0][0];

        await workbook.xlsx.readFile(file)
            .then(function () {
                // let worksheet = workbook.getWorksheet("Template");
                let worksheet = workbook.getWorksheet("Draft");
                worksheet.getCell("B11").value = details.atw_no;
                worksheet.getCell("B12").value = details.customer;
                worksheet.getCell("D11").value = details.created_date;
                worksheet.getCell("D12").value = details.valid_until;
                worksheet.getCell("B15").value = details.driver;
                worksheet.getCell("B17").value = details.plant;
                worksheet.getCell("B18").value = details.pickup_site;
                worksheet.getCell("B19").value = details.contact_person;
                worksheet.getCell("B21").value = details.hauler;
                worksheet.getCell("B22").value = details.type;
                worksheet.getCell("B23").value = details.capacity;
                worksheet.getCell("B24").value = details.tractor_plate_number;
                worksheet.getCell("B25").value = details.tailer_plate_number;
                worksheet.getCell("B26").value = details.container_van_no;
                worksheet.getCell("B27").value = details.sales_order_no + ' \\ ' + details.contract;
                worksheet.getCell("B28").value = details.product;
                worksheet.getCell("B29").value = details.quantity;
                worksheet.getCell("B30").value = details.quality;
                worksheet.getCell("B32").value = details.instructions;
                worksheet.getCell("B33").value = details.remarks;
                worksheet.getCell("D41").value = details.dateandtime;
            }).then(function () {
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                return workbook.xlsx.write(response).then(function () { });
            });
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message, details: null });
    }
}

const CDPrintATW = async (request, response) => {
    try {
        // db.SetDbName('logistics');
        await PrintATW(request.query.customerdeliveryid, response);
        response.end();
    } catch (error) {
        if (error != null) response.json({ success: false, error: error.message, details: null });
    }
}

const CD = {
    CDCancel,
    CDExportToExcel,
    CDGetAllDropDownSource,
    CDGetPendingSO,
    CDGetDefaults,
    CDSave,
    CDGetAll,
    CDGetDetails,
    CDReport,
    CDPrintATW,
    CDPrintDeliveryReceipt,
    CDGetSiteLocation,
    CDExportList,
    CDApproveForGatePass,
    CDGenerateGatePass,
    CDPartialLock
};

module.exports = CD;