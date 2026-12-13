// const db = require('../../db');
const db = require('../../database');
const Excel = require('exceljs');
const moment = require('moment');
// const { isEmpty } = require('lodash');
const { convert } = require('html-to-text');
const utils = require('../../utils');
const nodemailer = require('nodemailer');
const { SelectObjectKeys, RemoveObjectKeys, isEmptyNullOrUndefined, escapeSpecialChars } = require('../../utils/utils');
const { IsTrue, IsEmptyNullOrUndefined } = require('../../helpers/utils');
const { QrCodeGenerator } = require('../../utils/qrcodegenerator');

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

    //select a.seal_id, seal_no from logistics.seals a left join logistics.vw_used_seals b on a.seal_id = b.seal_id and b.customer_delivery_id <> ${customerdeliveryid} where b.seal_id is null;
    const qry = `
                select driver_id, name, lorry_plate, tractor_plate_number_id, trailer_plate_number_id, default_hauler_id, capacity_of_lorry, no_of_compartments, hauler_type, container_van_no, vessel_voyage from logistics.drivers where is_cancelled = false order by name;
                select hauler_id, name from logistics.haulers where is_cancelled = false order by name;
                select uom_id, abbreviation as uom_name from logistics.uom where is_cancelled = false;
                select passfail_id, name from logistics.passfail where is_cancelled = false;
                select status_id, name from logistics.status where is_cancelled = false order by name;
                select final_weight_id, name from logistics.final_weight where is_cancelled = false order by name;
            
                select a.seal_id, seal_no 
                from logistics.seals a 
                where a.is_used = 0 and a.is_cancelled = 0
                union all
                select a.seal_id, seal_no 
                from logistics.seals a
                inner join logistics.seals_usage b on a.seal_id = b.seal_id
                where b.customer_delivery_id = ${customerdeliveryid};

                select source_id, source_name from logistics.master_source where is_cancelled = false order by source_name;
                select field_group_id, field_group_name from logistics.customer_delivery_fields_groups where is_cancelled = false order by field_group_name;
                select customer_delivery_fields_id, field_label, print_label, print_label_concat_with_field, field_name, field_group_id, is_dropdown, is_numeric, dropdown_field_to_print, concatenate_field, concatenate_field_object_label, decimal_scale, is_dropdown_list, concat_dropdown_list_values, b.data_type_name, date_format, a.add_empty_row_after, a.dropdown_master_table_source, a.dropdown_field_id from logistics.customer_delivery_fields a inner join logistics.data_types b on a.data_type_id = b.data_type_id order by field_label;
                select settings_value from logistics.settings where settings_name = 'default_customer_delivery_to_print';
                select dost_line_id, dost_line from logistics.master_dost_line;
                select hauler_type_id, hauler_type_name from logistics.master_hauler_types where is_cancelled = false order by hauler_type_name;
                select a.flexibag_id, flexibag_no from logistics.flexibags a left join logistics.flexibags_usage b on a.flexibag_id = b.flexibag_id and b.customer_delivery_id <> ${customerdeliveryid} where b.flexibag_id is null;
                select terms_id, terms_description from logistics.terms where is_cancelled = false order by terms_description;
                select product_id, name, description from logistics.vw_products_and_finished_products where is_cancelled = false order by description;
                select name, customer_id, business_name from archem_master.customers where is_cancelled = false order by business_name;
                select dost_line_id, dost_line from logistics.master_dost_line;
                select plate_number_id, plate_number, capacity, hauler_type from logistics.plate_numbers where is_cancelled = false order by plate_number;
                select customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,62);
                SELECT mode_of_transport_code, CONCAT(mode_of_transport_code, ' - ', mode_of_transport_name) AS name  FROM logistics.master_mode_of_transport;
                select receipt_type_uuid_text as receipt_type_uuid, receipt_type_name from logistics.master_type_of_receipt order by receipt_type_name;
                select delivery_note_no as delivery_note_uuid, delivery_note_no from logistics.delivery_notes order by delivery_note_no;
                select fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name from purchasing.master_sales_contract_fields_in_atw;
                select transaction_type_uuid_text as transaction_type_uuid, transaction_type_name FROM purchasing.master_sales_conract_transaction_type; 
                select plate_number_id, plate_number from logistics.plate_numbers where is_cancelled = false and is_tractor_plate_number = true order by plate_number;
                select plate_number_id, plate_number, hauler_id, capacity, hauler_type, vessel_voyage, container_van_no, no_of_compartments from logistics.plate_numbers where is_cancelled = false and is_tractor_plate_number = false order by plate_number;
                select sales_tansaction_type_id, name from logistics.master_sales_transaction_type where is_cancelled = 0 order by name;
                select ht.hauler_type_id, ht.hauler_type_name 
                FROM logistics.hauler_types ht 
                WHERE ht.is_cancelled = 0 
                UNION 
                SELECT coalesce(cd.hauler_type_id, logistics.snowflake_id()) as hauler_type_id , hauler_type 
                FROM logistics.customer_delivery cd 
                WHERE cd.customer_delivery_id=${customerdeliveryid}
                order BY hauler_type_name;
                select route_id, plant_name, supplier_or_buyer, address, distance_km, route_category, route_display_name from logistics.vw_routes where is_cancelled = 0;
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
      receipt_types: rows[21], delivery_notes: rows[22], delivery_modes: rows[24],
      tractor_plate_numbers: rows[25],
      trailer_plate_numbers: rows[26],
      sales_transaction_type: rows[27],
      hauler_types: rows[28],
      routes: rows[29]
    });

  } catch (error) {
    next(error)
    // if (error != null) response.status(400).send({ error: error.message }); 
  }
}

const CDGetPendingSO = async (request, response, next) => {
  // db.SetDbName('logistics');
  try {
    const { customer_delivery_id, sales_order_id, quantity_to_deliver_on_next_so, is_for_excess, exclude_sales_order_id } = request.query;

    // const qryParams = [customer_delivery_id === 'null' || IsEmptyNullOrUndefined(customer_delivery_id) ? -1 : customer_delivery_id, (quantity_to_deliver_on_next_so || null), (sales_order_id || exclude_sales_order_id || null), IsTrue(is_for_excess)];

    let rows = null;
    if (exclude_sales_order_id === undefined || exclude_sales_order_id === null || exclude_sales_order_id === -1) {
      const qryParams = [customer_delivery_id === 'null' || IsEmptyNullOrUndefined(customer_delivery_id) ? -1 : customer_delivery_id]
      rows = await db.query(`call logistics.sp_CustomerDelivery_Pending_SO(?)`, qryParams);
    } else {
      const qryParams = [customer_delivery_id === 'null' || IsEmptyNullOrUndefined(customer_delivery_id) ? -1 : customer_delivery_id, exclude_sales_order_id]
      rows = await db.query(`call logistics.sp_CustomerDelivery_Pending_SO_ForExcess(?,?)`, qryParams);
    }

    let rowsToReturn = rows[0];
    if (!IsEmptyNullOrUndefined(exclude_sales_order_id)) {
      rowsToReturn = rows[0].filter(r => utils.strToNumber(r.sales_order_id) !== utils.strToNumber(exclude_sales_order_id));
    }
    return response.json(rowsToReturn);

  } catch (err) {
    next(err);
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

const CDCancel = async (request, response, next) => {
  // db.SetDbName('logistics');
  try {
    const p = request.body;
    const qry = `call logistics.sp_CustomerDelivery_Cancel(?,?,?);`;
    await db.query(qry, [p.customerdeliveryid, p.cancelby, p.cancelreason]);

    response.json({ cancelledatwno: p.atwno });
  } catch (error) {
    next(error)
    // if (error != null) response.status(400).send({ error: error.message });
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
    const { filter } = request.query;

    let qry = `
        DROP TEMPORARY TABLE IF EXISTS temp_customer_delivery;
        DROP TEMPORARY TABLE IF EXISTS temp_sales_order;
        DROP TEMPORARY TABLE IF EXISTS temp_billing_qty_update;
        `
    await db.query(qry);
    qry = `
        create temporary table temp_customer_delivery as 
        select 
            case WHEN ifnull(cd.main_on_customer_delivery_id,0) > 0 THEN cd.main_on_customer_delivery_id ELSE cd.customer_delivery_id end AS customer_delivery_id, 
            so.contract, 
            prod.name AS product_code,
            prod.description AS product,
            so.quantity AS contract_quantity, 
            cd.qty_delivered as quantity_delivered,
            sou.abbreviation AS sales_contract_uom,
            cd.balance, 
            st.name AS status,
            logistics.fn_display_date(cd.delivery_date) as delivery_date,
            c.name AS customer, 
            CASE 
                -- WHEN cd.status_id = 3 THEN cd.backload_dr_cdi_no
                WHEN IFNULL(cd.dr_no, '') = '' THEN cd.delivery_note_no ELSE cd.dr_no 
            END AS dr_cdi_no, 
            CASE WHEN tr.receipt_type_name LIKE 'Delivery%' 
                    THEN CONCAT(format(cd.dr_quantity,0), ' ', dr_uom.abbreviation) 
                    ELSE CONCAT(format(cd.dn_quantity,0), ' ', cdi_uom.abbreviation) 
            END AS dn_cdi_quantity,
            CASE WHEN cd.is_verified = 1 THEN 
                CONCAT(format(
                    cd.dr_quantity - CASE WHEN cd.dr_quantity_uom_id = cd.final_quantity_for_billing_uom_id 
                                        THEN cd.final_quantity_for_billing 
                                        WHEN cd.dr_quantity_uom_id <> cd.final_quantity_for_billing_uom_id AND cd.final_quantity_for_billing_uom_id = 1
                                        THEN cd.final_quantity_for_billing * cd.sg
                                        WHEN cd.dr_quantity_uom_id <> cd.final_quantity_for_billing_uom_id AND cd.final_quantity_for_billing_uom_id = 2 AND IFNULL(cd.final_quantity_for_billing,0) = 0
                                        THEN 0 
                                        WHEN cd.dr_quantity_uom_id <> cd.final_quantity_for_billing_uom_id AND cd.final_quantity_for_billing_uom_id = 2 AND IFNULL(cd.final_quantity_for_billing,0) <> 0
                                        THEN ROUND(cd.final_quantity_for_billing / cd.sg, 0)
                                    END
                    ,0), ' ', dr_uom.abbreviation)
                ELSE NULL 
            END AS sap_qb_adjustment,
            cd.atw_no,
            stypes.sales_type_name,
            msctt.transaction_type_name AS delivery_mode,
            tk.ticket_nos as ticket_no,
            cd.archem_scale AS archem_scale, 
            UPPER(archem_uom.abbreviation) AS archem_scale_uom, 
            cd.customer_scale,
            UPPER(customer_scale_uom.abbreviation) AS customer_scale_uom, 
            case WHEN cd.weight_difference is not null THEN cd.weight_difference 
                ELSE 
                (
                    CASE WHEN cd.customer_scale_uom_id = 2 THEN cd.customer_scale ELSE ROUND(cd.customer_scale * cd.sg,0) END
                    -
                    CASE WHEN cd.archem_scale_uom_id = 2 THEN cd.archem_scale ELSE ROUND(cd.archem_scale * cd.sg,0) END
                )
            END AS weight_diff,
            'KG' AS weight_diff_uom,
            sources.source_name AS source,
            cd.liters_to_scale_conversion,
            UPPER(liters_to_scale_uom.abbreviation) AS liters_to_scale_uom, 
            cd.dost_ullage,
            UPPER(dost_uom.abbreviation) AS dost_uom, 
            cd.iso_tank_dipstick,
            UPPER(iso_tank_uom.abbreviation) AS iso_tank_uom, 
            cd.surveyor_weight_scale,
            UPPER(surveyor_weight_scale_uom.abbreviation) AS surveyor_weight_scale_uom, 
        
            cd.portex_weight_scale_ticket_no,
            cd.portex_weight_scale,
            UPPER(portex_weight_scale_uom.abbreviation) AS portex_weight_scale_uom, 
            cd.scale_to_liters,
            UPPER(scale_to_liters_uom.abbreviation) AS scale_to_liters_uom, 
            
            cd.pms_no,
            so.sales_order_no,
            h.name AS hauler,
            ifnull(cast(pn.plate_number as char), cast(cd.tractor_plate_number_id as char))  AS tractor_plate_number,
            tn.plate_number as trailer_plate_number,

            ifnull(d.name, cd.driver_id) AS driver,
            pf.name AS pass_fail,
            users.full_name AS entered_by,
            logistics.fn_display_date(cd.date_entered) AS date_entered,
            CASE
                WHEN cd.is_for_trade_approval = 1 and cd.is_trade_approved = 0 then 'For Trader Approval'
                WHEN cd.is_for_verification = 1 AND cd.is_verified = 0 then 'For Verification'
                WHEN cd.status_id = 1 THEN 'Pending'
                WHEN cd.is_pass = 2 THEN 'Failed'
                WHEN cd.status_id = 3 THEN 'Backload' 
                WHEN cd.status_id = 4 then 'In Transit'
            END AS status_for_grouping,
            cd.is_verified,
            cd.verified_by,
            cd.is_for_verification AS is_for_verification,
            cd.excess_on_customer_delivery_id as excess_customer_delivery_id,
            case when cd.excess_on_customer_delivery_id is not null and ifnull(cd.main_on_customer_delivery_id, 0) = cd.customer_delivery_id then 'M'
                when cd.excess_on_customer_delivery_id is not null and ifnull(cd.excess_on_customer_delivery_id, 0) = cd.customer_delivery_id then 'E'
                else ''
            end as badge_main_excess,
            CASE WHEN cd.is_for_trade_approval = 1 AND cd.is_trade_approved = 0 THEN 1 
                WHEN cd.is_for_trade_approval = 1 AND cd.is_trade_approved = 1 THEN 0
                ELSE 0
            END AS is_for_trade_approval_first,
            CASE  
                when ifnull(cd.excess_on_customer_delivery_id, 0) = cd.customer_delivery_id then NULL 
                ELSE cd.final_quantity_for_billing
            END AS final_quantity_for_billing,
            final_qty_uom.abbreviation AS final_quantity_for_billing_uom,
            logistics.fn_display_date(cd.loading_date) AS loading_date,
            pf.name AS passfail,
            cd.sales_order_id,
            cd.balance AS running_balance,
            cd.date_entered as date_entered_unformatted,
            cast(cd.customer_delivery_id as char(36)) as cdid_adjustments_uuid,
            ifnull(cd.final_quantity_for_billing, cd.qty_delivered) as qty_running_total,
            CASE WHEN cd.is_cancelled = 1 or cd.status_id = 5 then 1 else 0 end AS atw_is_cancelled,
            so.customer_id,
            cd.advance_shipping_notice as is_advance_shipping_notice,
            case when cd.excess_on_customer_delivery_id is not null and ifnull(cd.main_on_customer_delivery_id, 0) = cd.customer_delivery_id then cd.qty_delivered
                when cd.excess_on_customer_delivery_id is not null and ifnull(cd.excess_on_customer_delivery_id, 0) = cd.customer_delivery_id then cd.qty_delivered
                else ''
            end as split_contract_quantity,
            logistics.fn_display_date(cd.backload_date) as backload_date,
            cd.backload_quantity_accepted,
            UPPER(buom.abbreviation) as backload_quantity_accepted_uom,
            cd.backload_dr_cdi_no,
            cd.backload_qty_supposed_to_receive,
            'KG' as backload_qty_supposed_to_receive_uom,
            
            cd.backload_qty_received_backload,
            'KG' as backload_qty_received_backload_uom,

            cd.backload_weight_diff,
            'KG' AS backload_weight_diff_uom,
            cd.backload_ticket_no,
            cd.backload_pms_no, 
            cd.backload_remarks,
            cast(null as decimal(12,2)) sc_plus_minus,
            cast(null as unsigned) as trade_approval_id,
            CASE WHEN sc.for_notice_of_awards = 1 then true else FALSE END as is_noa,
            mstt.name as sales_transaction_type_name,
            round(cd.hauler_rate * coalesce(cd.qty_delivered, 0), 4) as total_hauler_rate
        from logistics.customer_delivery cd 
        inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
        inner join archem_master.customers c on so.customer_id = c.customer_id
        inner join logistics.vw_products_and_finished_products prod on so.product_id = prod.product_id
        left join logistics.status st ON st.status_id = cd.status_id
        LEFT JOIN logistics.master_source sources ON cd.source_id = sources.source_id 
        left JOIN logistics.uom sou ON so.uom_id = sou.uom_id
        left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
        left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
        left join logistics.uom customer_scale_uom on cd.customer_scale_uom_id = customer_scale_uom.uom_id
        left join logistics.uom liters_to_scale_uom on cd.liters_to_scale_conversion_uom_id = liters_to_scale_uom.uom_id
        LEFT JOIN logistics.uom dost_uom ON dost_uom.uom_id = cd.dost_ullage_uom_id
        LEFT JOIN logistics.uom iso_tank_uom ON iso_tank_uom.uom_id = cd.iso_tank_dipstick_uom_id
        
        LEFT JOIN logistics.uom surveyor_weight_scale_uom ON surveyor_weight_scale_uom.uom_id = cd.surveyor_weight_scale_uom_id
        LEFT JOIN logistics.uom portex_weight_scale_uom ON portex_weight_scale_uom.uom_id = cd.portex_weight_scale_uom_id
        LEFT JOIN logistics.uom scale_to_liters_uom ON scale_to_liters_uom.uom_id = cd.scale_to_liters_uom_id
        
        LEFT JOIN logistics.uom dr_uom ON dr_uom.uom_id = cd.dr_quantity_uom_id
        left JOIN logistics.uom cdi_uom ON cdi_uom.uom_id = cd.dn_quantity_uom_id
        left join logistics.uom buom on buom.uom_id = cd.backload_quantity_accepted_uom_id 
        left JOIN logistics.uom final_qty_uom ON final_qty_uom.uom_id = cd.final_quantity_for_billing_uom_id  
        left join logistics.passfail pf on pf.passfail_id = cd.is_pass
        left join archem_system.users us1 on us1.user_id = cd.entered_by
        LEFT JOIN logistics.master_type_of_receipt tr ON tr.receipt_type_uuid = cd.receipt_type_uuid
        
        LEFT JOIN purchasing.sales_contract sc ON so.purchasing_purchase_order_id = sc.sales_contract_id
        LEFT JOIN purchasing.master_sales_types stypes ON stypes.sales_type_uuid = sc.sales_type_uuid
        LEFT JOIN purchasing.master_sales_conract_transaction_type msctt ON msctt.transaction_type_uuid = sc.transaction_type_uuid
        LEFT JOIN logistics.haulers h ON h.hauler_id = cd.hauler_id
        left JOIN logistics.plate_numbers pn ON cast(cd.tractor_plate_number_id as char)  = cast(pn.plate_number_id as char)
        left JOIN logistics.plate_numbers tn ON cd.trailer_plate_number_id  = tn.plate_number_id
        left JOIN logistics.drivers d ON d.driver_id = cd.driver_id 
        left JOIN archem_system.users users ON users.user_id = cd.entered_by 
        left join (
          select customer_delivery_id, GROUP_CONCAT(ticket_no SEPARATOR ', ') as ticket_nos FROM logistics.customer_delivery_ticket_details where ticket_no <> '' group BY customer_delivery_id
        ) tk on tk.customer_delivery_id = cd.customer_delivery_id
        left join logistics.master_sales_transaction_type  mstt on mstt.sales_tansaction_type_id = cd.sales_tansaction_type_id
        where  so.is_cancelled = 0 
              AND (${filter})
         
        `;
    await db.query(qry)

    qry = `
        CREATE TEMPORARY TABLE temp_sales_order AS
        SELECT distinct tcd.sales_order_id
        FROM temp_customer_delivery tcd;
        `;
    await db.query(qry);

    qry = `
        INSERT INTO  temp_customer_delivery
        (
            contract, product_code, product, sales_contract_uom, quantity_delivered,  
            status, customer, dr_cdi_no, atw_no,date_entered, 
            final_quantity_for_billing, final_quantity_for_billing_uom, cdid_adjustments_uuid,
            date_entered_unformatted, contract_quantity, qty_running_total
        )    
        SELECT 
            so.contract,
            p.name,
            p.description,
            u.abbreviation,
            ma.adjustment_qty,
            'CLOSED' as status, 
            c.name as customer,
            ma.scqa_no,
            ma.scqa_no,
            logistics.fn_display_date(ma.date_entered) as date_entered, 
            ma.adjustment_qty ,
            u.abbreviation,
            bin_to_uuid(ma.adjustments_uuid,1) as cdid_adjustments_uuid,
            ma.date_entered,
            so.quantity,
            ma.adjustment_qty * -1
        FROM logistics.manual_adjustments ma
        INNER JOIN (
            SELECT ma1.sales_order_id, MAX(date_entered) AS max_date_entered
            FROM logistics.manual_adjustments ma1
            INNER JOIN temp_sales_order cteso ON cteso.sales_order_id = ma1.sales_order_id
            GROUP BY ma1.sales_order_id
        ) ma2 ON ma.sales_order_id = ma2.sales_order_id AND ma.date_entered = ma2.max_date_entered 
        INNER JOIN logistics.sales_order so ON ma.sales_order_id = so.sales_order_id
        INNER JOIN logistics.vw_products_and_finished_products p ON so.product_id = p.product_id
        INNER JOIN logistics.uom u ON so.uom_id = u.uom_id
        inner join archem_master.customers c on so.customer_id = c.customer_id 
        `;
    await db.query(qry);

    // TRADE APPROVALS
    qry = `
        INSERT INTO  temp_customer_delivery
        (
            contract, product_code, product, sales_contract_uom, quantity_delivered,  
            status, customer, dr_cdi_no, atw_no,date_entered, 
            final_quantity_for_billing, final_quantity_for_billing_uom, cdid_adjustments_uuid,
            date_entered_unformatted, contract_quantity, qty_running_total,
            sc_plus_minus, trade_approval_id, is_noa
        )    
        SELECT 
          so.contract,
          p.name,
          p.description,
          u.abbreviation,
          ma.quantity,
          '' as status, 
          c.name as customer,
          '' AS dr_cdi_no,
          concat('Trade Approval #', LPAD(ma.trade_approval_id, 4, '0')) AS atw_no,    
          logistics.fn_display_date(ma.date_approved) as date_entered, 
          ma.quantity AS final_quantity_for_billing,
          u.abbreviation,
          null as cdid_adjustments_uuid,
          ma.date_approved,
          so.quantity,
          ma.quantity * -1,
          ma.quantity, 
          ma.trade_approval_id,
          CASE WHEN sc.for_notice_of_awards = 1 then true else FALSE END as is_noa
      FROM logistics.customer_delivery_trade_approval ma 
      INNER JOIN logistics.sales_order so ON ma.sales_order_id = so.sales_order_id
      INNER JOIN logistics.vw_products_and_finished_products p ON so.product_id = p.product_id
      INNER JOIN logistics.uom u ON so.uom_id = u.uom_id
      inner join archem_master.customers c on so.customer_id = c.customer_id 
      inner join logistics.customer_delivery cd on ma.customer_delivery_id = cd.customer_delivery_id
      left JOIN purchasing.sales_contract sc ON so.purchasing_purchase_order_id = sc.sales_contract_id
      where ${filter}
        `;
    await db.query(qry);

    // update billing_qty
    qry = `
        CREATE TEMPORARY TABLE temp_billing_qty_update AS 
        SELECT tcd.cdid_adjustments_uuid, tcd.customer_delivery_id, contract, 
            tcd.date_entered, tcd.contract_quantity, tcd.quantity_delivered,
             (tcd.final_quantity_for_billing) as final_quantity_for_billing, tcd.date_entered_unformatted,
            (SUM(coalesce(tcd.final_quantity_for_billing,0)) OVER (PARTITION BY contract ORDER BY tcd.date_entered_unformatted)) AS running_total,
            tcd.contract_quantity - (SUM(coalesce(tcd.qty_running_total ,0)) OVER (PARTITION BY contract ORDER BY tcd.date_entered_unformatted)) as running_balance
        from temp_customer_delivery tcd;

        UPDATE temp_customer_delivery t
        INNER JOIN temp_billing_qty_update u ON t.cdid_adjustments_uuid = u.cdid_adjustments_uuid
        set t.running_balance = u.running_balance;
        `;
    // await db.query(qry);


    qry = `
        SELECT
            cd.customer_delivery_id, 
            cd.contract, 
            cd.product_code, 
            cd.product, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.contract_quantity else '' END AS contract_quantity, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.quantity_delivered else '' END AS quantity_delivered, 
            cd.sales_contract_uom, 
            cd.balance, 
            cd.running_balance, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.status else '' END AS status, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.delivery_date else null END AS delivery_date, 
            cd.customer, 
            CASE WHEN cd.status = 'BACKLOAD' then '0' WHEN cd.badge_main_excess <> 'E' THEN cd.dr_cdi_no else '' END AS dr_cdi_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.dn_cdi_quantity else '' END AS dn_cdi_quantity, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.sap_qb_adjustment else '' END AS sap_qb_adjustment, 
            cd.atw_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.sales_type_name else '' END AS sales_type_name, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.delivery_mode else '' END AS delivery_mode, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.ticket_no else '' END AS ticket_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.archem_scale else '' END AS archem_scale, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.archem_scale_uom else '' END AS archem_scale_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.customer_scale else '' END AS customer_scale, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.customer_scale_uom else '' END AS customer_scale_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.weight_diff else '' END AS weight_diff, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.weight_diff_uom else '' END AS weight_diff_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.source else '' END AS source, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.liters_to_scale_conversion else '' END AS liters_to_scale_conversion, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.liters_to_scale_uom else '' END AS liters_to_scale_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.dost_ullage else '' END AS dost_ullage, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.dost_uom else '' END AS dost_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.iso_tank_dipstick else '' END AS iso_tank_dipstick, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.iso_tank_uom else '' END AS iso_tank_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.surveyor_weight_scale else '' END AS surveyor_weight_scale, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.surveyor_weight_scale_uom else '' END AS surveyor_weight_scale_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.portex_weight_scale_ticket_no else '' END AS portex_weight_scale_ticket_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.portex_weight_scale else '' END AS portex_weight_scale, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.portex_weight_scale_uom else '' END AS portex_weight_scale_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.scale_to_liters else '' END AS scale_to_liters, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.scale_to_liters_uom else '' END AS scale_to_liters_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.pms_no else '' END AS pms_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN  cd.sales_order_no else '' END AS sales_order_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.hauler else '' END AS hauler, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.tractor_plate_number else '' END AS tractor_plate_number,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.trailer_plate_number else '' END AS trailer_plate_number ,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.driver else '' END AS driver, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.pass_fail else '' END AS pass_fail, 

            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_date else '' END as backload_date,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_quantity_accepted else '' END as backload_quantity_accepted,
            CASE WHEN cd.badge_main_excess <> 'E' THEN backload_quantity_accepted_uom else '' END as backload_quantity_accepted_uom,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_dr_cdi_no else '' END as backload_dr_cdi_no,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_qty_supposed_to_receive else '' END as backload_qty_supposed_to_receive,
            CASE WHEN cd.badge_main_excess <> 'E' THEN backload_qty_supposed_to_receive_uom else '' END as backload_qty_supposed_to_receive_uom,
            
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_qty_received_backload else '' END as backload_qty_received_backload,
            CASE WHEN cd.badge_main_excess <> 'E' THEN backload_qty_received_backload_uom else '' END as backload_qty_received_backload_uom,
            
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_weight_diff else '' END as backload_weight_diff,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_weight_diff_uom else '' END as backload_weight_diff_uom,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_ticket_no else '' END as backload_ticket_no,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_pms_no else '' END as backload_pms_no, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.backload_remarks else '' END as backload_remarks,

            cd.entered_by, 
            cd.date_entered, 
            cd.status_for_grouping, 
            cd.is_verified, 
            cd.verified_by, 
            cd.is_for_verification, 
            cd.excess_customer_delivery_id, 
            cd.badge_main_excess, 
            cd.is_for_trade_approval_first, 
            case when cd.trade_approval_id is null then cd.final_quantity_for_billing else 0 end as final_quantity_for_billing, 
            cd.final_quantity_for_billing_uom, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.loading_date else '' END AS loading_date, 
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.passfail else '' END AS passfail,
            cd.quantity_delivered as split_contract_qty,
            cd.atw_is_cancelled,
            cd.sales_order_id,
            cd.customer_id,
            cd.is_advance_shipping_notice,
            cd.split_contract_quantity,
            cd.sc_plus_minus,
            cd.trade_approval_id,
            cd.is_noa,
            CASE WHEN cd.badge_main_excess <> 'E' THEN cd.sales_transaction_type_name else '' END as sales_transaction_type_name,
            total_hauler_rate
        FROM temp_customer_delivery cd
        ORDER BY customer, contract, date_entered_unformatted;
        `;



    // const qry = GenerateQueryForList(request, false);

    const res = await db.execute(qry);

    qry = `
        DROP TEMPORARY TABLE IF EXISTS temp_customer_delivery;
    DROP TEMPORARY TABLE IF EXISTS temp_sales_order;
        `;
    await db.query(qry);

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
    select 
        ifnull(cd.main_customer_delivery_id, cd.customer_delivery_id) as customer_delivery_id, 
        cd.atw_no,
        concat(
            cd.atw_no, 
            case when ifnull(cd.main_customer_delivery_id, 0) = cd.customer_delivery_id then ' - M'
                when ifnull(cd.excess_customer_delivery_id, 0) = cd.customer_delivery_id then ' - E'
                else ''
            end 
        ) as atw_no_new,
        case when ifnull(cd.main_customer_delivery_id, 0) = cd.customer_delivery_id then 'M'
                when ifnull(cd.excess_customer_delivery_id, 0) = cd.customer_delivery_id then 'E'
                else ''
            end as badge_main_excess,
        concat(cd.atw_no, 
                case when ifnull(cd.excess_on_customer_delivery_id, 0) > 0 then ' - (1)'
                    when ifnull(cd.excess_from_customer_delivery_id, 0) > 0 then ' - (2)'
                    else ''
                end
        ) as atw_no_old, 
        so.sales_order_no, so.contract, c.name as customer, prod.description as product,
        so.quantity AS contract_quantity, 
        CASE WHEN so.uom_id = cd.archem_scale_uom_id THEN cd.archem_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.archem_scale_conversion) END AS archem_scale,
        CASE WHEN so.uom_id = cd.customer_scale_uom_id THEN cd.customer_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.customer_scale_conversion) end AS customer_scale,
        (
            CASE WHEN so.uom_id = cd.customer_scale_uom_id THEN cd.customer_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.customer_scale_conversion) END
            -
            CASE WHEN so.uom_id = cd.archem_scale_uom_id THEN cd.archem_scale ELSE logistics.fn_kg_liters_conversion_quantity(cd.archem_scale_conversion) END
        ) AS weight_diff,
        sou.abbreviation AS sales_contract_uom,
        CONCAT(FORMAT( cd.final_quantity_for_billing, 0), ' ', final_qty_uom.abbreviation) AS final_qty_of_billing,


        concat(case when cd.buyers_weight_uom_id = 2 then cd.buyers_weight else cd.buyers_weight_conversion_quantity end, upper(uom.abbreviation)) as buyer_weight, 
        uom.abbreviation as buyer_weight_uom, 
        (CASE WHEN (cd.customer_scale_uom_id = 1) THEN round((cd.customer_scale * coalesce(cd.sg, sg.default_sg_conversion)), 2) 
                WHEN (cd.customer_scale_uom_id = 2) THEN (CASE WHEN (coalesce(cd.sg, sg.default_sg_conversion) = 0) THEN 0 
                ELSE round((cd.customer_scale / coalesce(cd.sg, sg.default_sg_conversion)), 2) END) END) AS buyer_weight_conversion, 
        CASE WHEN cd.is_cancelled = 1 THEN 0 else new_total_balance end as balance, 
        new_total_balance, cd.archem_scale, archem_uom.abbreviation as archem_scale_uom, cd.final_customer_scale, final_uom.abbreviation as final_customer_scale_uom,
        fw.name as final_weight, date_format(cd.withdrawal_date, '%Y-%m-%d') as withdrawal_date,
        case when ifnull(cd.dr_no,'') = '' then cd.delivery_note_no else cd.dr_no end as dr_no , 
        date_format(cd.delivery_date, '%Y-%m-%d') as delivery_date, date_format(cd.arrival_date, '%Y-%m-%d') as arrival_date,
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
        CASE WHEN IFNULL(cd.dr_no, '') = '' and cd.delivery_note_no is null THEN 'Pending'
            WHEN cd.is_pass = 2 THEN 'Failed'
            WHEN cd.status_id = 3 THEN 'Backload'
        END AS status_for_grouping,
        cd.is_cancelled,
        case when ifnull(cd.dr_no,'') = '' then 1 else 0 end as is_delivery_note
    from logistics.customer_delivery cd 
    inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
    inner join archem_master.customers c on so.customer_id = c.customer_id
    inner join logistics.vw_products_and_finished_products prod on so.product_id = prod.product_id
    INNER JOIN (SELECT
                CAST(settings.settings_value AS double) AS default_sg_conversion
        FROM logistics.settings
        WHERE (settings.settings_id = 6)) sg
    left join logistics.final_weight fw on cd.final_weight_id = fw.final_weight_id
    left JOIN logistics.uom sou ON so.uom_id = sou.uom_id
    left join logistics.uom on cd.customer_scale_uom_id = uom.uom_id
    left join logistics.uom archem_uom on cd.archem_scale_uom_id = archem_uom.uom_id
    left join logistics.uom final_uom on cd.final_customer_scale_uom_id = final_uom.uom_id
    left join logistics.uom dost_uom on cd.dost_uom_id = dost_uom.uom_id
    left JOIN logistics.uom final_qty_uom ON final_qty_uom.uom_id = cd.final_quantity_for_billing_uom_id
    left join logistics.passfail pf on pf.passfail_id = cd.is_pass
    left join logistics.drivers dr on cd.driver_id = dr.driver_id
    left join archem_system.users us1 on us1.user_id = cd.entered_by
    left join archem_system.users us2 on us2.user_id = cd.edited_by  
         ${filter}`;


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
                inner join logistics.vw_products_and_finished_products prod on so.product_id = prod.product_id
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
    const details = res[0][0];
    // details.seal_no
    let seal = [];

    for (let i = 0, t = details.seal_no?.length; i < t; i++) {
      seal.push(utils.strToNumber(details.seal_no[i]))
    }
    details.seal_no = seal;
    details.ticket_details = res[1];
    return response.json(details);
    // response.json(res[0][0]);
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

const PrintATWExcelJs = async (customerdeliveryid, response) => {
  try {
    // db.SetDbName('Logistics');
    // const printatwonly = request.query.printatwonly;
    const res = await db.query('call logistics.sp_CustomerDelivery_ATW_GetDetails(?)', [customerdeliveryid]);

    const XLSX = require('xlsx');
    // let workbook = new Excel.Workbook();
    const filename = `atw_no_${res[0][0].atw_no}.xlsx`;
    const file = __dirname + `/templates/atw_draft.ods`;
    const details = res[0][0];

    let workbook = XLSX.readFile(file); // await workbook. .xlsx.readFile(file);
    var ws_name = workbook.SheetNames[0];
    let worksheet = workbook.Sheets[ws_name]; // workbook.getWorksheet("Draft");
    //  await workbook.xlsx.readFile(file)
    //     .then(function () {
    // let worksheet = workbook.getWorksheet("Template");
    // let worksheet = workbook.getWorksheet("Draft");
    worksheet["B11"] = { t: 's', v: details.atw_no };
    worksheet["B12"] = { t: 's', v: details.customer }; //.v = details.customer;
    worksheet["D11"] = { t: 's', v: details.created_date }; //.v = details.created_date;
    worksheet["D12"] = { t: 's', v: details.valid_until }; //.v = details.valid_until;
    worksheet["B15"] = { t: 's', v: details.driver }; //.v = details.driver;
    worksheet["B17"] = { t: 's', v: details.plant }; //.v = details.plant;
    worksheet["B18"] = { t: 's', v: details.pickup_site }; //.v = details.pickup_site;
    worksheet["B19"] = { t: 's', v: details.contact_person }; //.v = details.contact_person;
    worksheet["B21"] = { t: 's', v: details.hauler }; //.v = details.hauler;
    worksheet["B22"] = { t: 's', v: details.type }; //.v = details.type;
    worksheet["B23"] = { t: 's', v: details.capacity }; //.v = details.capacity;
    worksheet["B24"] = { t: 's', v: details.tractor_plate_number }; //.v = details.tractor_plate_number;
    worksheet["B25"] = { t: 's', v: details.tailer_plate_number }; //.v = details.tailer_plate_number;
    worksheet["B26"] = { t: 's', v: details.container_van_no }; //.v = details.container_van_no;
    worksheet["B27"] = { t: 's', v: details.sales_order_no + ' \\ ' + details.contract }; //.v = details.sales_order_no + ' \\ ' + details.contract;
    worksheet["B28"] = { t: 's', v: details.product }; //.v = details.product;
    worksheet["B29"] = { t: 's', v: details.quantity }; //.v = details.quantity;
    worksheet["B30"] = { t: 's', v: details.quality }; //.v = details.quality;
    worksheet["B32"] = { t: 's', v: details.instructions }; //.v = details.instructions;
    worksheet["B33"] = { t: 's', v: details.remarks }; //.v = details.remarks;
    worksheet["D41"] = { t: 's', v: details.dateandtime }; //.v = details.dateandtime;

    const config = require('config');
    const path = require('path');
    const { v4 } = require('uuid');
    const fileBaseName = v4();
    const xlsfile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.ods`);
    const pdffile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.pdf`);


    XLSX.writeFile(workbook, xlsfile, {});
    // await workbook.xlsx.writeFile(xlsfile);
    const util = require('../../helpers/utils');
    await util.ConvertToPdf(xlsfile, pdffile);

    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader("Content-Disposition", `attachment; filename=${pdffile}`);

    const fs = require('fs');
    const pdf = fs.readFileSync(pdffile);
    response.send(pdf);
    // }).then(function () {
    //     response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    //     response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    //     response.setHeader("Content-Disposition", "attachment; filename=" + filename);
    //     return workbook.xlsx.write(response).then(function () { });
    // });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, details: null });
  }
}

const PrintATW = async (customerdeliveryid, response) => {
  // try {
  // db.SetDbName('Logistics');
  // const printatwonly = request.query.printatwonly;
  const res = await db.query('call logistics.sp_CustomerDelivery_PrintATW(?)', [customerdeliveryid]);

  let workbook = new Excel.Workbook();
  const filename = `${res[0][0].atw_no}.pdf`;

  // const templateFileName = !isEmptyNullOrUndefined(res[0][0].ticket_no) ? 'atw.xlsx' : 'atw_draft.xlsx';
  const templateFileName = (IsTrue(res[0][0].is_for_verification) && !IsTrue(res[0][0].is_for_trade_approval_first)) || IsTrue(res[0][0].is_verified) ? 'atw.xlsx' : 'atw_draft.xlsx';

  const file = __dirname + `/templates/${templateFileName}`;
  const details = res[0][0];

  workbook = await workbook.xlsx.readFile(file);
  let worksheet = workbook.getWorksheet("Template");
  //  await workbook.xlsx.readFile(file)
  //     .then(function () {
  // let worksheet = workbook.getWorksheet("Template");
  // let worksheet = workbook.getWorksheet("Draft");
  worksheet.getCell("B11").value = details.atw_no;
  worksheet.getCell("B12").value = details.customer;
  worksheet.getCell("D11").value = details.created_date;
  worksheet.getCell("D12").value = details.valid_until;
  worksheet.getCell("B15").value = details.driver;
  worksheet.getCell("B17").value = details.plant;
  worksheet.getCell("B19").value = details.pickup_site;
  worksheet.getCell("B18").value = details.contact_person;
  worksheet.getCell("B22").value = details.hauler;
  worksheet.getCell("B23").value = details.type;
  worksheet.getCell("B24").value = details.capacity;
  worksheet.getCell("B25").value = details.tractor_plate_number;
  worksheet.getCell("B26").value = details.tailer_plate_number;
  worksheet.getCell("B27").value = details.container_van_no;
  worksheet.getCell("B28").value = details.contract;
  worksheet.getCell("B29").value = details.product;
  worksheet.getCell("B30").value = details.quantity;
  // worksheet.getCell("B31").value = details.quality;
  // worksheet.getCell("B33").value = details.instructions;
  worksheet.getCell("B34").value = [details.remarks, details.details_remarks].join(' ');
  worksheet.getCell("D42").value = details.dateandtime;

  worksheet.getCell("B42").value = details.logistics_supervisor;
  worksheet.getCell("B46").value = details.terminal_head;
  worksheet.getCell("B49").value = details.plant_manager;
  worksheet.getCell("D46").value = details.accounting_supervisor;

  const url = process.env.NODE_ENV === 'prod' ? 'https://archemicalscorp.com/' : 'http://localhost:4000/'
  const qrCode = await QrCodeGenerator({ val: `${url}${details.tiny_url}` });

  const qrCodeImageId = workbook.addImage({
    base64: qrCode,
    extension: 'png'
  })

  worksheet.addImage(qrCodeImageId, {
    tl: { col: 4, row: 0.5 },
    ext: { width: 140, height: 140 },
    editAs: 'absolute'
  })

  const config = require('config');
  const path = require('path');
  const { v4 } = require('uuid');
  const fileBaseName = v4();
  const xlsfile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.xlsx`);
  const pdffile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.pdf`);
  await workbook.xlsx.writeFile(xlsfile);
  const util = require('../../helpers/utils');
  await util.ConvertToPdf(xlsfile, pdffile);

  response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader("Content-Disposition", `attachment; filename=${filename}`);

  const fs = require('fs');
  const pdf = fs.readFileSync(pdffile);
  response.send(pdf);
  // }).then(function () {
  //     response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
  //     response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  //     response.setHeader("Content-Disposition", "attachment; filename=" + filename);
  //     return workbook.xlsx.write(response).then(function () { });
  // });
  // } catch (error) {
  //     if (error != null) response.json({ success: false, error: error.message, details: null });
  // }
}

const CDPrintATW = async (request, response, next) => {
  try {
    // db.SetDbName('logistics');
    await PrintATW(request.query.customerdeliveryid, response);
    response.end();
  } catch (error) {
    next(error)
    // if (error != null) response.json({ success: false, error: error.message, details: null });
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