// const { P } = require('pino');
const db = require('../../../database');
const { NullIfEmpty, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { escapeSpecialChars, RemoveObjectKeys, Uuid_To_Bin } = require('../../../utils/utils');

module.exports = {
  PrintAdvanceShippingNotice: async ({ response, customer_delivery_id }) => {
    const res = await db.query('CALL logistics.sp_customer_delivery_print_advance_shipping(?)', [customer_delivery_id]);
    const Excel = require('exceljs');
    let workbook = new Excel.Workbook();
    const details = res[0][0];
    const filename = `${details.atw_no}.pdf`;

    // const templateFileName = !isEmptyNullOrUndefined(res[0][0].ticket_no) ? 'atw.xlsx' : 'atw_draft.xlsx';
    const templateFileName = 'advance_shipping_notice.xlsx'; // IsTrue(res[0][0].is_for_verification) && !IsTrue(res[0][0].is_for_trade_approval_first) ? 'atw.xlsx' : 'atw_draft.xlsx';

    const file = __dirname + `/templates/${templateFileName}`;

    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet("Template");

    worksheet.getCell("B11").value = details.atw_no;
    worksheet.getCell("B12").value = details.customer;
    worksheet.getCell("D11").value = details.ship_date;
    worksheet.getCell("D12").value = details.valid_until;
    worksheet.getCell("B15").value = details.driver;
    worksheet.getCell("B17").value = details.plant;
    worksheet.getCell("B19").value = details.deliver_to_site;
    worksheet.getCell("B18").value = details.contact_person;
    worksheet.getCell("B22").value = details.hauler;
    worksheet.getCell("B23").value = details.type;
    worksheet.getCell("B24").value = details.capacity;
    worksheet.getCell("B25").value = details.tractor_plate_number;
    worksheet.getCell("B26").value = details.tailer_plate_number;
    worksheet.getCell("B27").value = details.container_van_no;
    worksheet.getCell("B30").value = details.purchase_order_reference;
    worksheet.getCell("B31").value = details.product;
    worksheet.getCell("B32").value = details.quantity;
    worksheet.getCell("B33").value = details.quality;
    // worksheet.getCell("B34").value = details.instructions;
    worksheet.getCell("B36").value = details.remarks;
    worksheet.getCell("D44").value = details.dateandtime;

    const config = require('config');
    const path = require('path');
    const { v4 } = require('uuid');
    const fileBaseName = v4();
    const xlsfile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.xlsx`);
    const pdffile = path.join(config.get('atw_temp_directory'), `${fileBaseName}.pdf`);
    await workbook.xlsx.writeFile(xlsfile);
    const util = require('../../../helpers/utils');
    await util.ConvertToPdf(xlsfile, pdffile);

    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader("Content-Disposition", `attachment; filename=${filename}`);

    const fs = require('fs');
    const pdf = fs.readFileSync(pdffile);
    response.send(pdf);
  },
  SendEmailToTraderApprover: async ({ customer_delivery_id }) => {
    const qryCred = `
        SELECT MAX(CASE WHEN settings_name = 'so_mail_send_from_email_address' THEN settings_value ELSE NULL END) AS user, 
            MAX(CASE WHEN settings_name = 'so_mail_send_from_email_address_password' THEN settings_value ELSE NULL END) AS pwd
        FROM purchasing.settings WHERE settings_name IN ('so_mail_send_from_email_address','so_mail_send_from_email_address_password');

        SELECT GROUP_CONCAT(u.full_name SEPARATOR ',') AS approvers_name, GROUP_CONCAT(u.email SEPARATOR ';') AS approvers_email
        FROM archem_system.users u
        inner JOIN archem_system.user_permissions up ON u.user_id = up.user_id
        WHERE up.module_permission_name = 'atw_trade_approver'
        `

      ;

    const resCred = await db.query(qryCred);

    const qry = ` 
            SELECT 
                cdm.contract_number, 
                cdm.customer, 
                cdm.product, 
                cdm.plus_minus_allowable_percent, 
                cdm.atw_no, 
                cdm.qty_delivered_within_plus_minus,
                cde.contract_number AS excess_contract_number, 
                cde.customer as excess_customer, 
                cde.product as excess_product, 
                cde.plus_minus_allowable_percent AS excess_plus_minus_allowable_percent, 
                cde.atw_no AS excess_atw_no, 
                cde.qty_delivered_within_plus_minus as excess_qty_delivered_within_plus_minus
            FROM logistics.vw_atw_details_for_trader_approval cdm
            left JOIN logistics.vw_atw_details_for_trader_approval cde ON cde.customer_delivery_id = cdm.excess_customer_delivery_id
            WHERE cdm.customer_delivery_id = ?;
            `;

    const res = await db.query(qry, [customer_delivery_id]);
    let details = res[0];
    details.approvers_name = resCred[1][0].approvers_name;
    details.approvers_email = resCred[1][0].approvers_email;

    const util = require('../../../helpers/utils'); // require('../.././../helpers/utils');
    const path = require('path');

    util.SendMailFromTemplate({
      partials: path.resolve(__dirname, '../email-templates/partials'),
      views: path.resolve(__dirname, '../email-templates/views'),
      emailContext: res[0],
      cc: '',
      from: `Sales Contract <${resCred[0][0].user}>`,
      to: resCred[1][0].approvers_email,
      emailCredetials: { user: resCred[0][0].user, password: resCred[0][0].pwd },
      template: 'trader-approval',
      subject: `TRADER APPROVAL | ${res[0].contract_number} `
    })
  },
  SetToNullEmptyFields: ({ details }) => {
    const paramsToNullIfEmpty = ['created_date', 'valid_until', 'customer_scale', 'customer_scale_uom_id', 'final_weight_id',
      'source_id', 'final_customer_scale', 'final_customer_scale_uom_id', 'archem_scale',
      'archem_scale_uom_id', 'quantity_volume', 'quantity_volume_uom_id', 'weight_difference', 'weight_difference_pct',
      'sg', 'excess_sg', 'is_pass', 'status_id', 'dost_line_id', 'flexibag_no',
      'terms_id', 'drain_qty', 'drain_qty_uom_id', 'site_location_id', 'ticket_no', 'gross', 'tare', 'net', 'gross_2', 'tare_2', 'net_2',
      'sellers_weight', 'sellers_weight_uom_id', 'excess_on_sales_order_id', 'total_balance_to_deduct',
      'balance_to_deduct', 'excess_balance_to_deduct', 'tractor_plate_number_id', 'trailer_plate_number_id', 'atw_total_reserve',
      'seal_no', 'dr_quantity', 'dr_quantity_uom_id', 'final_quantity_for_billing', 'final_quantity_for_billing_uom_id', 'customer_scale',
      'customer_scale_uom_id', 'dn_quantity', 'dn_quantity_uom_id', 'supplier_scale', 'supplier_scale_uom_id', 'surveyor_weight_scale',
      'surveyor_weight_scale_uom_id', 'dost_ullage', 'dost_ullage_uom_id', 'iso_tank_dipstick', 'iso_tank_dipstick_uom_id',
      'portex_weight_scale', 'portex_weight_scale_uom_id', 'backload_quantity', 'buyers_weight', 'buyers_weight_uom_id', 'buyers_weight_conversion',
      'scale_to_liters', 'scale_to_liters_uom_id', 'scale_to_liters_conversion', 'excess_contract_quantity', 'backload_billing_ref_qty',
      'backload_archem_scale', 'backload_billing_ref_qty_uom_id', 'backload_archem_scale_uom_id', 'backload_scale', 'backload_scale_uom_id',
      'backload_weight_diff', 'backload_quantity_accepted', 'backload_quantity_accepted_uom_id',
      'backload_qty_supposed_to_receive', 'backload_qty_received_backload', 'backload_weight_diff',
      'final_at_seller_shore_tank', 'final_at_seller_shore_tank_uom_id', 'hauler_rate'
    ];

    paramsToNullIfEmpty.forEach(p => {
      if (details.hasOwnProperty(p)) {
        details[p] = NullIfEmpty(details[p])
      }
    });

    details['weight_difference_pct'] = details['weight_difference_pct'] === 'NaN' ? null : details['weight_difference_pct'];

    // details.selected_fields_for_printing = escapeSpecialChars(JSON.stringify(details.selected_fields_for_printing || {}));
    // details.print_preview_details = escapeSpecialChars(JSON.stringify(details.print_preview_details || {}));
    // details.print_data = escapeSpecialChars(JSON.stringify(details.print_data || {}));

    details.customer_seal_nos = escapeSpecialChars(JSON.stringify(details.customer_seal_nos));
    details.main_sales_contract = escapeSpecialChars(JSON.stringify(details.main_sales_contract));
    details.excess_sales_contract = escapeSpecialChars(JSON.stringify(details.excess_sales_contract));
    return details;
  },
  RemoveExtraFields: ({ details }) => {
    return RemoveObjectKeys(details, ['type_of_receipt_name', 'excess_quantity_delivered', 'excess_new_total_balance', 'diff_gain_loss', 'diff_pct', 'total',
      'excess_on_sales_order_id', 'excess_on_customer_delivery_id', 'excess_from_customer_delivery_id',
      'main_sales_order_no', 'excess_sales_order_no', 'dost_scale_conversion', 'plus_minus_allowable_quantity',
      'contract_quantity_2', 'product_2', 'sales_order_id_2', 'sg_2', 'customer_2', 'basis_for_billing_id_2',
      'pickup_site_2', 'customer_scale_uom_id_2', 'plant_2', 'contact_person_2', 'sales_contract_uom_id', 'is_for_verification',
      'excess_customer_delivery_id', 'is_for_trade_approval_first', 'selected_fields_for_printing', 'quantity_volume',
      'uom_id', 'uom', 'portex_weight_scale_ticket_no_uom_id', 'ticket_details', 'date_entered', 'save_atw_type'
    ]);
  },
  GetPreviousExcessDetailsAndDelete: async ({ conn, main_customer_delivery_id }) => {
    const res = await conn.query(`select excess_on_customer_delivery_id from logistics.customer_delivery where customer_delivery_id = ?`, [main_customer_delivery_id]);

    if (res[0].length > 0 && res[0][0].excess_on_customer_delivery_id > 0) {
      await conn.query(`delete from logistics.customer_delivery where customer_delivery_id = ?`, [res[0][0].excess_on_customer_delivery_id])
    }
    return {
      excess_on_customer_delivery_id: res?.[0]?.[0]?.excess_on_customer_delivery_id || null
    }
  },
  SaveCustomerDeliveryBackload: async ({ conn, customerDeliveryId }) => {
    const columns = `sales_order_id,	customer,	product,	contract_quantity,	excess_sales_order_id,	excess_customer,	excess_product,	excess_contract_quantity,	main_on_customer_delivery_id,	excess_on_customer_delivery_id,	qty_delivered,	excess_qty_delivered,	excess_customer_scale_uom_id,	balance,	estimated_qty_to_load,	advance_shipping_notice,	created_date,	valid_until,	driver_id,	purchase_order_reference,	plant,	contact_person,	trailer_plate_number_id,	tractor_plate_number_id,	hauler_id,	hauler_type,	capacity,	no_of_compartments,	container_van_no,	vessel_voyage,	quality,	instructions,	remarks,	receipt_type_uuid,	dr_no,	delivery_note_no,	site_location_id,	withdrawal_date,	delivery_date,	arrival_date,	loading_date,	etd_cdo_port,	pms_no,	is_pass,	status_id,	delivery_mode_uuid, 	details_remarks,	backload_quantity,	backload_dr_cdi_no,	backload_loading_date,	backload_pms_no,	backload_ticket_no,	backload_billing_ref_qty,	backload_billing_ref_qty_uom_id,	backload_archem_scale,	backload_archem_scale_uom_id,	backload_scale,	backload_scale_uom_id,	backload_weight_diff,	source_id,	ticket_no,	gross,	tare,	net,	ticket_no_2,	gross_2,	tare_2,	net_2,	archem_scale,	archem_scale_uom_id,	buyers_weight,	buyers_weight_uom_id,	dn_quantity,	dn_quantity_uom_id,	customer_scale,	customer_scale_uom_id,	dost_line_id,	dost_ullage,	dost_ullage_uom_id,	dr_quantity,	dr_quantity_uom_id,	final_quantity_for_billing,	final_quantity_for_billing_uom_id,	iso_tank_dipstick,	iso_tank_dipstick_uom_id,	liters_to_scale_conversion,	liters_to_scale_conversion_uom_id,	portex_weight_scale,	portex_weight_scale_uom_id,	portex_weight_scale_ticket_no,	scale_to_liters,	scale_to_liters_uom_id,	supplier_scale,	supplier_scale_uom_id,	surveyor_weight_scale,	surveyor_weight_scale_uom_id,	weight_scale_ticket_no,	weight_difference,	weight_difference_pct,	seal_no,	customer_seal_nos,	seal_owner,	flexibag_no,	sg,	excess_sg,	basis_for_billing_id,	excess_basis_for_billing_id,	basis_for_billing_name,	main_sales_contract,	excess_sales_contract,	is_verified,	verified_by,	verified_date, 	is_for_trade_approval,	is_trade_approved,	trade_approved_by,	trade_approved_date,	date_closed,	closed_by,	entered_by,	date_entered,	is_cancelled,	cancelled_by,	cancelled_reason,	date_cancelled`
    const qry = `   
        INSERT INTO logistics.customer_delivery (atw_no, ${columns} )
        SELECT 
            concat(atw_no,'-B') as atw_no,  
            ${columns}
        FROM logistics.customer_delivery
        WHERE customer_delivery_id = ?;
        `;
    await conn.query(qry, [customerDeliveryId])
  },
  SaveCustomerDeliverySeals: async ({ conn, seals, customer_delivery_id }) => {
    await conn.query(`
        UPDATE logistics.seals a 
        inner JOIN logistics.seals_usage b on a.seal_id = b.seal_id
        set a.is_used = 0
        WHERE b.customer_delivery_id = ?;
        `, [customer_delivery_id])

    await conn.query('delete from logistics.seals_usage where customer_delivery_id = ?', [customer_delivery_id])
    let vals = [];
    for (let i = 0, t = (seals || []).length; i < t; i++) {
      vals.push(`(${customer_delivery_id}, ${seals[i]} )`);
    }

    ;
    if (vals.length > 0) {
      await conn.query(`insert into logistics.seals_usage (customer_delivery_id, seal_id) values ${vals.join(',')}`);
      await conn.query(`delete a.* from logistics.seals_usage a inner join logistics.seals b on a.seal_id = b.seal_id where b.seal_no = 'N/A'`)

      await conn.query(`
          UPDATE logistics.seals a 
          inner JOIN logistics.seals_usage b on a.seal_id = b.seal_id
          set a.is_used = 1
          WHERE b.customer_delivery_id = ?;
        `, [customer_delivery_id])

      await conn.query(`update logistics.seals set is_used = 0 where seal_no = 'N/A'`)
    }
  },
  SaveTicketDetails: async ({ conn, ticket_details, customer_delivery_id }) => {
    const sql = require('../../../sql-query-generator');
    await conn.query(`delete from logistics.customer_delivery_ticket_details where customer_delivery_id = ? `, [customer_delivery_id])
    for (let ticket of ticket_details) {
      ticket.ticket_details_id = '';
      ticket.customer_delivery_id = customer_delivery_id;
      ticket.gross = IsEmptyNullOrUndefined(ticket.gross) ? null : ticket.gross;
      ticket.tare = IsEmptyNullOrUndefined(ticket.tare) ? null : ticket.tare;
      ticket.net = IsEmptyNullOrUndefined(ticket.net) ? null : ticket.net;
      const qryTicket = sql.insertOnDuplicateUpdate('logistics.customer_delivery_ticket_details',
        ticket,
        {
          ticket_details_id: 'logistics.snowflake_id()'
        }
      )

      await conn.query(qryTicket.text, qryTicket.values)
    }

  },
  SaveCustomerDelivery: async ({ conn, details, saveType }) => {
    const sql = require('../../../sql-query-generator');

    const resDesignations = await conn.query(`SELECT 
    accounting_supervisor, logistics_supervisor, plant_manager, terminal_head
FROM archem_master.vw_job_designations;`)

    details.accounting_supervisor = resDesignations[0][0].accounting_supervisor
    details.logistics_supervisor = resDesignations[0][0].logistics_supervisor
    details.plant_manager = resDesignations[0][0].plant_manager
    details.terminal_head = resDesignations[0][0].terminal_head

    // get old values for timeline
    const resTimeLinePrevData = await conn.query(`select archem_scale, seal_no, status_id, is_for_verification 
                                                from logistics.customer_delivery 
                                                where customer_delivery_id = ?;`, [details.customer_delivery_id]);

    const prevData = {
      archem_scale: resTimeLinePrevData?.[0]?.[0]?.archem_scale,
      seal_no: resTimeLinePrevData?.[0]?.[0]?.seal_no,
      status_id: resTimeLinePrevData?.[0]?.[0]?.status_id,
      is_for_verification: resTimeLinePrevData?.[0]?.[0]?.is_for_verification
    }
    const qryAtw = sql.insertOnDuplicateUpdate('logistics.customer_delivery',
      details,
      {
        customer_delivery_id: details.customer_delivery_id === -1 ? null : details.customer_delivery_id,
        edited_date: 'now()',
        basis_for_billing_id: Uuid_To_Bin(details.basis_for_billing_id),
        delivery_mode_uuid: Uuid_To_Bin(details.delivery_mode_uuid),
        excess_basis_for_billing_id: Uuid_To_Bin(details.excess_basis_for_billing_id),
        receipt_type_uuid: Uuid_To_Bin(details.receipt_type_uuid)
      });


    const res = await conn.query(qryAtw.text, qryAtw.values);
    const _customerDeliveryId = res[0].insertId;
    const qryUpdateClose = ` 
        update logistics.customer_delivery set 
            date_closed = case when date_closed is not null then date_closed  
                               when status_id > 1 and date_closed is null then now()
                               else date_closed
                          end,
            closed_by   = case when closed_by is not null then closed_by  
                                when status_id > 1 and closed_by is null then entered_by
                                else closed_by
                           end
        where customer_delivery_id = ?;
        `;
    await conn.query(qryUpdateClose, [_customerDeliveryId])

    const customerDeliveryId = res[0].insertId;

    const util = require('./customerdelivery');
    await util.SaveATWTimeline({ conn, customerDeliveryId, prevData, by: details?.edited_by || details?.entered_by, saveType })

    return res[0].insertId;
  },
  SaveATWTimeline: async ({ conn, customerDeliveryId, prevData, by, saveType }) => {
    await conn.query('call logistics.sp_atw_timeline_save(?,?,?,?,?,?)', [customerDeliveryId, by, saveType === "Save & Print Draft", prevData.archem_scale, JSON.stringify(prevData.seal_no), prevData.is_for_verification])
  },
  GetNewAtwNoForMain: async ({ conn, customer_delivery_id, sales_order_id, atw_total_reserve, is_editing, atw_no }) => {
    if (!is_editing) {
      // // // insert zero as the first sequence of the month, ignore if there is already a record for the month 
      // // let qry = `INSERT IGNORE INTO logistics.customer_delivery_sequence_per_month (monthyear, sequence_id) VALUES (date_format(now(), '%m%y'), 0);`;
      // // await conn.query(qry);

      // // const qryAtwNo = `SET @@session.max_sp_recursion_depth = 10; 
      // //           CALL logistics.sp_customer_delivery_get_atw_no_sequence(?, ?, ?);`;

      // // const resAtlNo = await conn.query(qryAtwNo, [customer_delivery_id, sales_order_id, atw_total_reserve]);
      // // return resAtlNo[0][1][0].atw_no;

      let qryIns = `INSERT IGNORE INTO logistics.customer_delivery_sequence_per_year (year, sequence_no) VALUES (date_format(now(), '%Y'), 0);`;
      await conn.query(qryIns);

      const qryGetNewSequence = `
            SELECT @atw_no := null; 
            UPDATE logistics.customer_delivery_sequence_per_year SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE year = date_format(now(), '%Y');
            SELECT CONCAT('ATW-', date_format(now(), '%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 5, 0)) INTO @atw_no;
            SELECT @atw_no as atw_no;
            SELECT @atw_no := null;
            `;
      const resAtwNo = await conn.query(qryGetNewSequence);

      return resAtwNo[0][3][0].atw_no;
    }

    return atw_no;
  },
  GetNewDrNo: async ({ conn, details, receipt_type_uuid }) => {
    if (IsEmptyNullOrUndefined(receipt_type_uuid)) {
      return ''
    }

    const resType = await conn.query('select receipt_type_name from logistics.master_type_of_receipt where receipt_type_uuid = uuid_to_bin(?,1)', [receipt_type_uuid])
    const type_of_receipt_name = resType[0][0].receipt_type_name;

    if ((type_of_receipt_name || '').toLowerCase() === 'delivery receipt' && !IsEmptyNullOrUndefined(details.dr_no)) {
      return details.dr_no;
    } else if ((type_of_receipt_name || '').toLowerCase() !== 'delivery receipt') {
      return '';
    }

    const qry = `
        UPDATE logistics.sequence_table SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE sequence_name = 'customer_delivery_dr_no';
        SELECT LAST_INSERT_ID() + 1 as sequence_no;
        `;

    const res = await conn.query(qry);
    return res[0][1][0].sequence_no;
  },
  UpdateAtwNo: async ({ conn, atw_no, customer_delivery_id }) => {
    await conn.query(`update logistics.customer_delivery set atw_no = ? where customer_delivery_id = ?`,
      [atw_no, customer_delivery_id])
  },
  UpdateSalesOrderBalance: async ({ conn, sales_order_id }) => {
    await conn.query(`call logistics.sp_customer_delivery_update_balance(?)`, [sales_order_id]);
  },
  UpdateCustomerDeliveryIds: async ({ conn, main_customer_delivery_id, excess_customer_delivery_id }) => {
    const qry = `
        update logistics.customer_delivery set main_on_customer_delivery_id = ?, excess_on_customer_delivery_id = ? where customer_delivery_id = ?;
        `
    await conn.query(qry, [main_customer_delivery_id, excess_customer_delivery_id, main_customer_delivery_id]);
    await conn.query(qry, [main_customer_delivery_id, excess_customer_delivery_id, excess_customer_delivery_id]);
  }

}