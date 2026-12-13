const db = require('../../database');
const Excel = require('exceljs');
const moment = require('moment');
const utils = require('../../utils');
const { SelectObjectKeys, isEmptyNullOrUndefined, Uuid_To_Bin } = require('../../utils/utils');
const { IsEmptyNullOrUndefined } = require('../../helpers/utils');

// db.SetDbName("Logistics");

const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

const NullIfDateIsEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

const SMGetAllPendingPO = async (request, response, next) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const { authoritytoloadid, quantity_to_deliver, quantity_to_deliver_on_next_po } = request.query;
    const rows = await db.query(`call logistics.sp_SupplierMonitoring_Open_PO(?,?,?)`, [authoritytoloadid, quantity_to_deliver || null, quantity_to_deliver_on_next_po || null]);
    return response.json(rows[0]);
    // if (rows.length > 1) {
    //         return response.json({ pending: rows[0] });
    // } else {
    //         return response.json({ pending: [] });
    // }
  } catch (error) {
    next(error)
  }
}

const SMGetAllDropDownSource = async (request, response) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const qry = `select driver_id, name, lorry_plate, default_hauler_id, tractor_plate_number, tailer_plate_number, tractor_plate_number_id, trailer_plate_number_id, capacity_of_lorry, no_of_compartments, hauler_type from logistics.drivers where is_cancelled = false order by name;
                select hauler_id, name from logistics.haulers where is_cancelled = false order by name;
                select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select passfail_id, name from logistics.passfail where is_cancelled = false;
                select status_id, name from logistics.status where is_cancelled = false;
                select final_weight_id, name from logistics.final_weight where is_cancelled = false;
                select max(case when settings_id = 9 then settings_value else null end) as ignstructions_comments, max(case when settings_id = 10 then settings_value else null end) as remarks  from logistics.settings where settings_id in (9, 10);
                select supplier_id, business_name from logistics.suppliers where is_cancelled = false order by business_name;
                select product_id, description from logistics.products where is_cancelled = false;
                select settings_name, settings_value from logistics.settings where settings_name = 'default_sg_conversion';
                select plate_number_id, plate_number, capacity, hauler_type from logistics.plate_numbers where is_cancelled = false order by plate_number;
                select supplier_monitoring_fields_id, field_label, field_name from logistics.supplier_monitoring_fields;
                SELECT mode_of_transport_code, CONCAT(mode_of_transport_code, ' - ', mode_of_transport_name) AS name  FROM logistics.master_mode_of_transport;
                select route_id, plant_name, supplier_or_buyer, address, distance_km, route_category, route_display_name from vw_routes where is_cancelled = 0;
                
                

                `;

    const rows = await db.query(qry);
    response.json({
      drivers: rows[0], haulers: rows[1], uom: rows[2], passfail: rows[3],
      status: rows[4], finalweight: rows[5], defaultsettings: rows[6][0],
      suppliers: rows[7], products: rows[8], defaultsgconversion: rows[9][0].settings_value,
      platenumbers: rows[10], formula_fields: rows[11], mode_of_transports: rows[12],
      routes: rows[13]
    });

  } catch (error) {
    if (error != null) response.status(400).send({ error: error.message });
  }
}
const SMSave = async (request, response, next) => {
  let conn = null;
  try {
    const params = request.body;
    let hauler_atl_no = params.hauler_atl_no;
    conn = await db.connection();
    await conn.beginTransaction();
    const sql = require('../../sql-query-generator');
    let authorityToLoadIds = [{
      atlid: params.authority_to_load_id,
      poid: params.purchase_order_id,
      smid: params.supplier_monitoring_id,
      new_total_balance: params.new_total_balance,
      quantity_delivered: utils.strToNumber(params.quantity_delivered) === 0 && IsEmptyNullOrUndefined(params.pms_no) ? params.quantity : params.quantity_delivered,
      main: true,
      with_excess: (params.excess_on_purchase_order_id || -1) > 0 ? true : false
    },
    {
      atlid: (params.excess_on_authority_to_load_id || -1),
      poid: (params.excess_on_purchase_order_id || -1) > 0 ? params.excess_on_purchase_order_id : -1,
      smid: (params.excess_on_supplier_monitoring_id || -1),
      new_total_balance: params.excess_new_total_balance,
      quantity_delivered: params.excess_quantity_delivered,
      main: false,
      with_excess: (params.excess_on_purchase_order_id || -1) > 0 ? true : false
    }];

    let prevAtlNo = '', mainAtlId = null, mainSmId = null;
    for (let i = 0; i < 2; i++) {
      const _atlid = authorityToLoadIds[i].atlid;
      const _poid = authorityToLoadIds[i].poid;
      const _new_total_balance = authorityToLoadIds[i].new_total_balance;
      const _smid = authorityToLoadIds[i].smid;
      const _quantity_delivered = authorityToLoadIds[i].quantity_delivered;
      const _with_excess = authorityToLoadIds[i].with_excess;

      if (_atlid === -1 && _poid === -1) continue;

      const atl = SelectObjectKeys(params, ['authority_to_load_id', 'hauler_atl_no', 'purchase_order_id', 'supplier', 'product', 'contract_quantity',
        'balance', 'new_total_balance', 'created_date', 'valid_until', 'driver_id', 'purchase_order_reference',
        'plant', 'pickup_site', 'contact_person', 'quantity', 'uom_id', 'quality', 'hauler_id', 'type',
        'capacity', 'no_of_compartments', 'tractor_plate_number_id', 'trailer_plate_number_id', 'hauler_so_no',
        'instructions', 'remarks', 'entered_by', 'interplant_transfer_uuid']);

      const qryAtl = sql.replaceInto('logistics.authority_to_load',
        atl,
        {
          authority_to_load_id: _atlid === -1 ? null : _atlid,
          date_entered: 'now()',
          purchase_order_id: _poid,
          new_total_balance: Math.abs(_new_total_balance),
          interplant_transfer_uuid: Uuid_To_Bin(params.interplant_transfer_uuid)
        });
      const res = await conn.query(qryAtl.text, qryAtl.values);

      const _authorityToLoadId = res[0].insertId;
      mainAtlId = authorityToLoadIds[i].main ? _authorityToLoadId : mainAtlId;

      if (_atlid === -1 && authorityToLoadIds[i].main) {
        // insert zero as the first sequence of the month, ignore if there is already a record for the month 
        let qry = `INSERT IGNORE INTO logistics.atl_monthly_sequence (monthyear, sequence_id) VALUES (date_format(now(), '%m%y'), 0);`;
        await conn.query(qry);

        qry = `UPDATE logistics.atl_monthly_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE monthyear = date_format(now(), '%m%y');            
                SELECT concat(settings_value, '-', date_format(now(), '%m%d%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @hauler_atl_no FROM logistics.settings WHERE settings_name = 'atl_prefix';
                UPDATE logistics.authority_to_load SET hauler_atl_no = @hauler_atl_no WHERE authority_to_load_id = ?;
                SELECT @hauler_atl_no as hauler_atl_no;
                SELECT @hauler_atl_no := null;`;
        const resAtlNo = await conn.query(qry, [_authorityToLoadId]);
        hauler_atl_no = resAtlNo[0][3][0].hauler_atl_no
      } else if (!authorityToLoadIds[i].main) {
        await conn.query(`update logistics.authority_to_load set hauler_atl_no = ? where authority_to_load_id = ?`, [prevAtlNo, _authorityToLoadId])
      }

      const details = SelectObjectKeys(params, ['supplier_monitoring_id', 'authority_to_load_id', 'final_weight_id', 'pick_up_date', 'arrival_date',
        'quantity_archem', 'quantity_archem_uom_id', 'quantity_archem_conversion', 'sellers_weight',
        'sellers_weight_uom_id', 'sellers_weight_conversion', 'diff_gain_loss', 'diff_gain_loss_conversion',
        'diff_pct', 'drain_qty', 'drain_qty_uom_id', 'drain_qty_conversion', 'is_pass', 'status_id',
        'ticket_no', 'gross', 'tare', 'net', 'mirr', 'rate', 'total', 'moisture', 'discount_reject',
        'customer_dr_no', 'atu', 'iso_tank_no', 'details_remarks', 'entered_by', 'pms_no',
        'quantity_delivered', 'quantity_delivered_uom_id', 'basis_for_billing_id', 'route_uuid', 'mode_of_transport_code',
        'tagoloan_scale', 'tagoloan_scale_uom_id', 'tablon_scale', 'tablon_scale_uom_id', 'weight_diff', 'weight_diff_uom_id',
        'tagoloan_weight_scale_ticket_no', 'tablon_weight_scale_ticket_no', 'delivery_date', 'withdrawal_date', 'loading_date'
      ]);

      const qryDetails = sql.replaceInto('logistics.supplier_monitoring', details,
        {
          date_entered: 'now()',
          authority_to_load_id: _authorityToLoadId,
          supplier_monitoring_id: _smid === -1 ? null : _smid,//params.supplier_monitoring_id === -1 ? null : params.supplier_monitoring_id,
          quantity_archem: NullIfEmpty(params.quantity_archem),
          quantity_archem_uom_id: NullIfEmpty(params.quantity_archem_uom_id),

          tagoloan_scale: NullIfEmpty(params.tagoloan_scale),
          tagoloan_scale_uom_id: NullIfEmpty(params.tagoloan_scale_uom_id),
          tablon_scale: NullIfEmpty(params.tablon_scale),
          tablon_scale_uom_id: NullIfEmpty(params.tablon_scale_uom_id),

          weight_diff: NullIfEmpty(params.weight_diff),
          weight_diff_uom_id: NullIfEmpty(params.weight_diff_uom_id),

          sellers_weight: NullIfEmpty(params.sellers_weight),
          sellers_weight_uom_id: NullIfEmpty(params.sellers_weight_uom_id),
          diff_gain_loss: NullIfEmpty(params.diff_gain_loss),
          diff_pct: NullIfEmpty(params.diff_pct),
          drain_qty: NullIfEmpty(params.drain_qty),
          drain_qty_uom_id: NullIfEmpty(params.drain_qty_uom_id),
          is_pass: NullIfEmpty(params.is_pass),
          status_id: NullIfEmpty(params.status_id),
          gross: NullIfEmpty(params.gross),
          tare: NullIfEmpty(params.tare), net: NullIfEmpty(params.net),
          rate: NullIfEmpty(params.rate), total: NullIfEmpty(params.total),
          atu: NullIfEmpty(params.atu),
          quantity_delivered: _quantity_delivered,
          route_uuid: IsEmptyNullOrUndefined(params.route_uuid) ? null : `uuid_to_bin('${params.route_uuid}',1)`
        });

      const resSm = await conn.query(qryDetails.text, qryDetails.values);
      const _supplierMonitoringId = resSm[0].insertId;

      if (IsEmptyNullOrUndefined(params.interplant_transfer_uuid)) {
        await conn.query(`call logistics.sp_supplier_monitoring_update_balance(?)`, [_poid]);
      } else {
        await conn.query(`call logistics.sp_supplier_monitoring_interplant_update_balance(?)`, [params.interplant_transfer_uuid]);
      }


      const resPrevAtl = await conn.query('select hauler_atl_no from logistics.authority_to_load where authority_to_load_id = ?', [_authorityToLoadId]);
      prevAtlNo = resPrevAtl[0][0].hauler_atl_no;

      if (authorityToLoadIds[i].main && _with_excess) {
        await conn.query(`update logistics.supplier_monitoring set excess_on_purchase_order_id = ? where supplier_monitoring_id = ?`, [params.excess_on_purchase_order_id, _supplierMonitoringId]);
        mainSmId = _supplierMonitoringId;
      } else if (!authorityToLoadIds[i].main > 0 && _with_excess) {
        await conn.query(`update logistics.supplier_monitoring set excess_from_authority_to_load_id = ? where supplier_monitoring_id = ?`, [mainAtlId, _supplierMonitoringId]);
        await conn.query(`update logistics.supplier_monitoring set excess_on_authority_to_load_id = ? where supplier_monitoring_id = ?`, [_authorityToLoadId, mainSmId]);
      }
    }

    await conn.commit();
    await conn.release();
    response.json({ hauler_atl_no });
  } catch (err) {
    if (conn) {
      await conn.rollback();
      await conn.release();
    }
    next(err);
  }
}

const SMSaveOld = async (request, response, next) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const p = request.body;
    const qry = `call logistics.sp_ATL_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

    const qryParams = [p.authority_to_load_id === -1 ? null : p.authority_to_load_id,
    p.hauler_atl_no, p.purchase_order_id, p.supplier, p.product, p.contract_quantity, p.balance,
    p.new_total_balance, p.created_date, p.valid_until, p.driver_id, p.plant, p.pickup_site, p.contact_person,
    p.quantity, p.uom_id, p.quality, p.hauler_id, p.type, p.capacity, p.tractor_plate_no_id, p.trailer_plate_no_id,
    p.instructions, p.remarks, NullIfEmpty(p.supplier_monitoring_id), NullIfEmpty(p.final_weight_id), NullIfEmpty(p.pick_up_date),
    NullIfEmpty(p.arrival_date), NullIfEmpty(p.quantity_archem), NullIfEmpty(p.diff_gain_loss), NullIfEmpty(p.diff_pct),
    NullIfEmpty(p.is_pass), NullIfEmpty(p.status_id),
    NullIfEmpty(p.mirr), NullIfEmpty(p.rate), NullIfEmpty(p.total), NullIfEmpty(p.moisture), NullIfEmpty(p.discount_reject),
    NullIfEmpty(p.customer_dr_no),
    NullIfEmpty(p.atu), NullIfEmpty(p.quantity_supplier), NullIfEmpty(p.iso_tank_no), NullIfEmpty(p.monitor_remarks),
    NullIfEmpty(p.entered_by), NullIfEmpty(p.ticket_no), NullIfEmpty(p.gross), NullIfEmpty(p.tare), NullIfEmpty(p.net),
    NullIfEmpty(p.quantity_archem_uom_id), NullIfEmpty(p.quantity_archem_conversion), NullIfEmpty(p.diff_gain_loss_conversion), NullIfEmpty(p.drain_qty),
    NullIfEmpty(p.drain_qty_uom_id), NullIfEmpty(p.drain_qty_conversion), NullIfEmpty(p.details_remarks), NullIfEmpty(p.pickup_quantity_conversion),
    NullIfEmpty(p.lorry_plate_iso_tank_no), NullIfEmpty(p.sno_no_wb_no), p.purchase_order_reference,
    NullIfEmpty(p.sellers_weight), NullIfEmpty(p.sellers_weight_uom_id), NullIfEmpty(p.sellers_weight_conversion),
    NullIfEmpty(p.excess_on_purchase_order_id), NullIfEmpty(p.excess_on_authority_to_load_id), NullIfEmpty(p.total_balance_to_deduct),
    NullIfEmpty(p.balance_to_deduct), NullIfEmpty(p.excess_balance_to_deduct), NullIfEmpty(p.tractor_plate_number_id), NullIfEmpty(p.trailer_plate_number_id),
    p.no_of_compartments, NullIfEmpty(p.pms_no)
    ];

    const res = await db.query(qry, qryParams);
    response.json({ atlno: res[0][0].hauler_atl_no, atlid: res[0][0].atlid });
  } catch (error) {
    next(error)
    // if (error != null) response.status(400).send({ error: error.message }); 
  }
}

const SMCancel = async (request, response, next) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const p = request.body;
    const qry = `call logistics.sp_ATL_Cancel(?,?,?)`;

    const qryParams = [p.atlid, p.cancelby, p.cancelreason];
    await db.query(qry, qryParams);
    response.json({ atlno: p.atlno });
  } catch (error) {
    next(error);
    // if (error != null) response.status(400).send({ error: error.message }); 
  }
}

const SMGetList = async (request, response, next) => {
  try {
    // db.SetDbName(request.headers.modulename);
    let filter = '';
    if (request.query.filter) {
      filter = ' where ' + request.query.filter;
      filter = filter.replace(/"/g, '');
    }

    // filter='';
    const qry = `
                select 
                    authority_to_load_id, 
                    concat(hauler_atl_no, 
                                case when ifnull(a.excess_on_authority_to_load_id, 0) > 0 and ifnull(a.excess_from_authority_to_load_id, 0)  = 0 then ' - (1)'
                                     when ifnull(a.excess_from_authority_to_load_id, 0) > 0 then ' - (2)'
                                     else ''
                                end
                          ) as hauler_atl_no, 
                    date_format(created_date, '%a, %d-%b-%Y') as created_date,
                    supplier,
                    po_number, booking_note, product, contract_quantity, pick_up_quantity, 
                    date_format(pick_up_date, '%a, %d-%b-%Y') as pick_up_date, 
                    date_format(arrival_date, '%a, %d-%b-%Y') as arrival_date,
                    balance, passfail, status, instructions, remarks, quantity_archem, uom,
                    driver, coalesce(edited_by, entered_by) as entered_by, date_format(coalesce(date_edited, date_entered), '%a, %d-%b-%Y %H:%i') as date_entered, with_details,
                    no_of_compartments,
                    case when coalesce(excess_on_authority_to_load_id,0) = 0  or excess_on_authority_to_load_id = -1 then 0
                        when coalesce(excess_on_authority_to_load_id, 0) < authority_to_load_id then 1
                        else 0 end as second_tag,
                    case when with_details = 'No' then '#e53935' else '#2E7D32' end as atl_color,
                    a.quantity_delivered,
                    a.status_for_grouping
                from logistics.vw_supplier_monitoring_table a
                 ${filter}`;
    const rows = await db.query(qry);

    const util = require('../../utils/utils'); // require('../../../utils/utils');
    const groupByStatus = util.groupBy(['status_for_grouping']);

    let stats = {};
    for (let [groupName, values] of Object.entries(groupByStatus(rows))) {
      stats[groupName] = values.length;
    }
    response.json({ table: rows, stats });
  } catch (error) {
    next(error) // if (error != null) response.status(400).send({ error: error.message }); 
  }
}

const SMGetDetails = async (request, response, next) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const qry = `call logistics.sp_SupplierMonitoring_GetDetails(?);`;
    const rows = await db.query(qry, [request.query.authoritytoloadid]);
    response.json({ details: { atl: rows[0][0], details: rows[1][0] } });
  } catch (error) {
    next(error)
    // if (error != null) response.status(400).send({ error: error.message }); 
  }
}

const SMExportList = async (request, response) => {

  const params = request.query;
  try {
    // db.SetDbName(request.headers.modulename);
    let filter = '';
    if (request.query.filter) {
      filter = ' where ' + request.query.filter;
      filter = filter.replace(/"/g, '');
    }

    const qry = ` 
                select 
                        hauler_atl_no AS 'ATL No', 
                        supplier as 'Supplier',
                        booking_note as 'Booking Note No.',
                        po_number as 'PO No.',
                        product as 'Product',
                        contract_quantity as 'Contract Quantity',
                        final_weight as 'Final Weight',
                        date_format(pick_up_date, '%W, %d %M %Y') as 'Pick Up Date', 
                        driver as Driver,
                        plate_number as 'Plate #',
                        hauler as Hauler,
                        hauler_so_no as 'SO/WB#',
                        pick_up_quantity as 'Pick Up Quantity', 
                        uom as Units,
                        balance as Balance,  
                        date_format(arrival_date, '%W, %d %M %Y') as 'Arrival Date',
                        atu as ATU,
                        quantity_archem as 'Quantity Archem',
                        diff_gain_loss as 'Difference Gain (Loss)',
                        diff_pct as '% Difference',
                        passfail as 'PASS / FAIL', status as 'Status', details_remarks as Remarks
                from logistics.vw_supplier_monitoring_list
                 ${filter}`;

    const res = await db.query(qry);
    let workbook = utils.ExportRowsToExcel(res);

    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader("Content-Disposition", "attachment; filename=supplier_monitoring.xlsx");
    return workbook.xlsx.write(response).then(function () { response.end(); })
    // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

    // response.setHeader("Content-disposition", `attachment;`); 
    // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    // streamFile.pipe(response);
  } catch (error) {
    response.status(500).send({ error: error.message });
  }
}

const SMGetReportDetails = async (request, response) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const qry = `
                with cte_total as
                (
                    select purchase_order_id, sum(pick_up_quantity) as total_pick_up_quantity, sum(quantity_archem) as total_quantity_archem, sum(diff_gain_loss) as total_diff_gain_loss,
                        sum(diff_pct) as total_diff_pct, avg(diff_pct) as avg_diff_pct
                    from logistics.supplier_monitoring
                    group by purchase_order_id
                ), cte_details as
                (
                    select po.purchase_order_id, po_number, po.quantity as contract_quantity, tot.total_pick_up_quantity, quantity - coalesce(tot.total_pick_up_quantity,0) as balance, 
                        tot.total_quantity_archem, tot.total_diff_gain_loss, tot.total_diff_pct, tot.avg_diff_pct
                    from logistics.purchase_order po  
                    left join logistics.cte_total tot on tot.purchase_order_id = po.purchase_order_id
                    where po.purchase_order_id = ?
                ) 
                
                select * from cte_details
                
                union all
                
                select -2, 'Grand Total', sum(contract_quantity), sum(total_pick_up_quantity), sum(balance), sum(total_quantity_archem), sum(total_diff_gain_loss), sum(total_diff_pct), avg(avg_diff_pct)
                from cte_details;`;
    const rows = await db.query(qry, [request.query.purchaseorderid]);
    response.json({ details: rows });
  } catch (error) {
    if (error != null) response.status(400).send({ error: error.message });
  }
}

const SMGetMonitoringReport = async (request, response) => {
  try {
    // db.SetDbName(request.headers.modulename);
    const qry = `select po.purchase_order_id, s.business_name as supplier, po.po_number, p.description as product, group_concat(distinct sm.final_weight separator ', ') as final_weight
                from logistics.purchase_order po
                inner join logistics.suppliers s on po.supplier_id = s.supplier_id 
                inner join logistics.products p on po.product_id = p.product_id 
                left join logistics.vw_supplier_monitoring_list sm on po.purchase_order_id = sm.purchase_order_id
                group by po.purchase_order_id, s.business_name, po.po_number, p.description
                `;
    const rows = await db.query(qry);
    response.json({ list: rows });
  } catch (error) {
    if (error != null) response.status(400).send({ error: error.message });
  }
}

const SMGetReceivingReport = async (request, response) => {
  try {
    // db.SetDbName(request.headers.modulename);
    let filter = '';
    if (request.query.filter) {
      filter = request.query.filter;
      filter = ' where ' + filter.replace(/"/g, '');

    }
    const rows = await db.query(`call logistics.sp_Receiving_Report(?,'')`, [filter]);
    const dropdowns = {
      products: rows[1],
      suppliers: rows[2],
      passfail: rows[3]
    }

    response.json({ report: rows[0], dropdowns });
  } catch (error) {
    if (error != null) response.status(400).send({ error: error.message });
  }
}

const SMExportReceivingReportToExcel = async (request, response, next) => {
  try {
    let { filter, sorted_columns } = request.query;
    if (request.query.filter) {
      filter = request.query.filter;
      filter = ' where ' + filter.replace(/"/g, '');
    }

    sorted_columns = IsEmptyNullOrUndefined(sorted_columns) ? '' : ` ORDER BY ${sorted_columns}`;
    const qry = `call logistics.sp_Receiving_Report(?,?)`;

    const res = await db.query(qry, [filter, sorted_columns]);
    let workbook = new Excel.Workbook();
    const filename = `receiving_report_${moment().format('MMDDYYYY')}.xlsx`;
    const file = __dirname + `/templates/receivingreport.xlsx`;

    // const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true});

    let rowCtr = 5, rowStart = 6;
    workbook.xlsx.readFile(file)
      .then(function () {
        let worksheet = workbook.getWorksheet("report");
        worksheet.getCell(`B3`).value = moment().format('dddd, D MMMM YYYY');
        // worksheet.getCell(`U4`).value = res[1][0].beginning_seal;
        for (let report of res[0]) {
          rowCtr++;
          worksheet.getCell(`B${rowCtr}`).value = report.delivery_date;
          worksheet.getCell(`C${rowCtr}`).value = report.supplier;
          worksheet.getCell(`D${rowCtr}`).value = report.hauler_atl_no;
          worksheet.getCell(`E${rowCtr}`).value = report.po_number;
          worksheet.getCell(`F${rowCtr}`).value = report.ticket_no;
          worksheet.getCell(`G${rowCtr}`).value = report.pms_no;
          worksheet.getCell(`H${rowCtr}`).value = report.customer_dr_no;
          worksheet.getCell(`I${rowCtr}`).value = report.truck_plate_number;
          worksheet.getCell(`J${rowCtr}`).value = report.product;
          worksheet.getCell(`K${rowCtr}`).value = report.haulers_name;
          worksheet.getCell(`L${rowCtr}`).value = utils.tryParseStringToNumber(report.archem_weight_kg);
          worksheet.getCell(`M${rowCtr}`).value = utils.tryParseStringToNumber(report.archem_weight_liters);
          worksheet.getCell(`N${rowCtr}`).value = utils.tryParseStringToNumber(report.suppliers_weight_kg);
          worksheet.getCell(`O${rowCtr}`).value = utils.tryParseStringToNumber(report.suppliers_weight_liters);
          worksheet.getCell(`P${rowCtr}`).value = utils.tryParseStringToNumber(report.drain_qty_in_kgs);
          worksheet.getCell(`Q${rowCtr}`).value = utils.tryParseStringToNumber(report.drain_qty_in_liters);
          worksheet.getCell(`R${rowCtr}`).value = utils.tryParseStringToNumber(report.weight_difference);

          worksheet.getCell(`S${rowCtr}`).value = utils.tryParseStringToNumber(report.basis_for_billing_in_kg);
          worksheet.getCell(`T${rowCtr}`).value = report.final_at;
          worksheet.getCell(`U${rowCtr}`).value = report.status;
          worksheet.getCell(`V${rowCtr}`).value = report.remarks;

          const colNums = ['L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S'] //['I','J','K','L','M','N','O'];
          colNums.forEach(col => {
            worksheet.getCell(`${col}${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          });
        }

        rowCtr += 2;

        const colSum = ['L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S']//['I','J','K','L','M','N','O'];
        worksheet.getCell(`B${rowCtr}`).value = 'TOTAL';
        worksheet.getCell(`B${rowCtr}`).font = { bold: true };

        colSum.forEach(col => {
          worksheet.getCell(`${col}${rowCtr}`).value = { formula: `SUM(${col}${rowStart}:${col}${rowCtr - 1})` };
          worksheet.getCell(`${col}${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          // worksheet.getCell(`${col}${rowCtr}`).font = { bold: true };
        })



        for (let rowNumber = rowStart; rowNumber <= rowCtr; rowNumber++) {
          for (let i = 2; i <= 22; i++) {
            worksheet.getCell(`${utils.toColumnName(i)}${rowNumber}`).border = {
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

const PrintATL = async (atlid, response) => {
  try {
    // db.SetDbName('Logistics');
    // const printatwonly = request.query.printatwonly;
    const res = await db.query('call logistics.sp_SupplierMonitoring_ATL_GetDetails(?)', [atlid]);

    let workbook = new Excel.Workbook();
    const filename = `atl_no_${res[0][0].hauler_atl_no}.xlsx`;
    const file = __dirname + `/templates/atl.xlsx`;
    const details = res[0][0];

    await workbook.xlsx.readFile(file)
      .then(function () {
        let worksheet = workbook.getWorksheet("Template");
        worksheet.getCell("B9").value = details.hauler_atl_no;
        worksheet.getCell("B10").value = details.supplier;
        worksheet.getCell("D9").value = details.created_date;
        worksheet.getCell("D10").value = details.valid_until;
        worksheet.getCell("B13").value = details.driver;
        worksheet.getCell("B15").value = details.plant;
        worksheet.getCell("B16").value = details.pickup_site;
        worksheet.getCell("B17").value = details.contact_person;
        worksheet.getCell("B19").value = details.hauler;
        worksheet.getCell("B20").value = details.type;
        worksheet.getCell("B21").value = details.capacity;
        worksheet.getCell("B22").value = details.tractor_plate_number;
        worksheet.getCell("B23").value = details.tailer_plate_number;
        worksheet.getCell("B25").value = details.booking_note + ' \\ ' + details.po_number;
        worksheet.getCell("B26").value = details.product;
        worksheet.getCell("B27").value = details.quantity;
        worksheet.getCell("B28").value = details.quality;
        worksheet.getCell("B30").value = details.instructions;
        worksheet.getCell("B31").value = details.remarks;
        worksheet.getCell("D40").value = details.dateandtime;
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

const SMPrintATL = async (request, response) => {
  try {
    await PrintATL(request.query.atlid, response);
    response.end();
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, details: null });
  }
}

const SM = {
  SMGetAllPendingPO,
  SMGetAllDropDownSource,
  SMSave,
  SMGetList,
  SMGetDetails,
  SMGetReportDetails,
  SMGetMonitoringReport,
  SMGetReceivingReport,
  SMPrintATL,
  SMExportList,
  SMExportReceivingReportToExcel,
  SMCancel
};

module.exports = SM;