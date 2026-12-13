// const { P } = require('pino');
const db = require('../../../database');
const { NullIfEmpty, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { GenerateUniqueId } = require('../../../utils/generateUniqueId');
const { QrCodeGenerator } = require('../../../utils/qrcodegenerator');
const { escapeSpecialChars, RemoveObjectKeys, Uuid_To_Bin } = require('../../../utils/utils');

module.exports = {

  DowloadATL: async ({ atl_id, response }) => {
    // db.SetDbName('Logistics');
    // const printatwonly = request.query.printatwonly;
    const res = await db.query('call logistics.sp_ATL_Details_For_Download(?)', [atl_id]);
    const Excel = require('exceljs');
    let workbook = new Excel.Workbook();
    const filename = `${res[0][0].atl_no}.pdf`;
    const file = __dirname + `/templates/atl.xlsx`;
    const details = res[0][0];

    workbook = await workbook.xlsx.readFile(file)
    // .then(async function () {
    let worksheet = workbook.getWorksheet("Template");
    worksheet.getCell("B9").value = details.atl_no;
    worksheet.getCell("B10").value = details.main_supplier;
    worksheet.getCell("D9").value = details.created_date;
    worksheet.getCell("D10").value = details.valid_until;
    worksheet.getCell("B13").value = details.driver_name;
    worksheet.getCell("B15").value = details.plant;
    worksheet.getCell("B16").value = details.pickup_site;
    worksheet.getCell("B17").value = details.contact_person;
    worksheet.getCell("B19").value = details.hauler;
    worksheet.getCell("B20").value = details.hauler_type;
    worksheet.getCell("B21").value = details.capacity;
    worksheet.getCell("B22").value = details.tractor_plate_no;
    worksheet.getCell("B23").value = details.trailer_plate_no;
    worksheet.getCell("B25").value = `${details.po_number}${IsEmptyNullOrUndefined(details.excess_po_number) ? '' : `/${details.excess_po_number}`}`;
    worksheet.getCell("B26").value = details.main_product;
    worksheet.getCell("B27").value = details.estimated_qty_to_load;
    worksheet.getCell("B28").value = details.quality;
    worksheet.getCell("B30").value = details.instructions;
    worksheet.getCell("B31").value = details.remarks;
    worksheet.getCell("D40").value = details.dateandtime;

    worksheet.getCell("B40").value = details.logistics_supervisor;
    worksheet.getCell("B44").value = details.terminal_head;
    worksheet.getCell("B47").value = details.plant_manager;
    worksheet.getCell("D44").value = details.accounting_supervisor;

    const url = process.env.NODE_ENV === 'prod' ? 'https://archemicalscorp.com/' : 'http://localhost:4000/'
    const qrCode = await QrCodeGenerator({ val: `${url}/${details.tiny_url}` });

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
    const util = require('../../../helpers/utils')
    await util.ConvertToPdf(xlsfile, pdffile);

    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader("Content-Disposition", `attachment; filename=${filename}`);

    const fs = require('fs');
    const pdf = fs.readFileSync(pdffile);
    response.send(pdf);


    // }).then(function () {
    // response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    // response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    // response.setHeader("Content-Disposition", "attachment; filename=" + filename);
    // return workbook.xlsx.write(response).then(function () { });
    // });

  },
  MasterTables: async (atl_id) => {
    const qry = `
        select driver_id, name, lorry_plate, default_hauler_id, tractor_plate_number, tailer_plate_number, tractor_plate_number_id, trailer_plate_number_id, capacity_of_lorry, no_of_compartments, hauler_type from logistics.drivers where is_cancelled = false order by name;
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

        select route_id, plant_name, supplier_or_buyer, address, distance_km, route_category, route_display_name from logistics.vw_routes where is_cancelled = 0;

        select plate_number_id, plate_number from logistics.plate_numbers where is_cancelled = false and is_tractor_plate_number = true order by plate_number;
        select plate_number_id, plate_number, hauler_id, capacity, hauler_type, vessel_voyage, container_van_no, no_of_compartments from logistics.plate_numbers where is_cancelled = false and is_tractor_plate_number = false order by plate_number;
        select transaction_type_id, transaction_type_name from logistics.master_atl_transaction_types;
        select deliver_to_id, deliver_to from logistics.master_atl_deliver_to;

        select ht.hauler_type_id, ht.hauler_type_name 
        FROM logistics.hauler_types ht 
        WHERE ht.is_cancelled = 0 
        UNION 
        SELECT coalesce(a.hauler_type_id, logistics.snowflake_id()) as hauler_type_id , hauler_type 
        FROM logistics.atl a 
        WHERE a.authority_to_load_id=${atl_id}
        order BY hauler_type_name;
        `;

    const rows = await db.query(qry);

    return {
      drivers: rows[0], haulers: rows[1], uom: rows[2], passfail: rows[3],
      status: rows[4], finalweight: rows[5], defaultsettings: rows[6][0],
      suppliers: rows[7], products: rows[8], defaultsgconversion: rows[9][0].settings_value,
      platenumbers: rows[10], formula_fields: rows[11], mode_of_transports: rows[12],
      routes: rows[13], tractor_plate_numbers: rows[14], trailer_plate_numbers: rows[15],
      transaction_types: rows[16], deliver_to: rows[17], hauler_types: rows[18]
    }
  },
  GetATLS: async ({ conn, filter }) => {
    const qry = `
    DROP TEMPORARY TABLE IF EXISTS temp_atl_list;

    create temporary table temp_atl_list as 
    SELECT 
      CASE WHEN ifnull(a.excess_on_authority_to_load_id,-1) > 0 AND ifnull(a.main_authority_to_load_id,-1) > 0 THEN a.main_authority_to_load_id 
          ELSE authority_to_load_id
      END AS authority_to_load_id,
      a.atl_no,
      a.main_supplier,
      a.main_product,
      po.po_number, 
      p.name AS product_code,
      a.estimated_qty_to_load,
      upper(poq.abbreviation) AS estimated_qty_to_load_uom,
      a.created_date,
      a.valid_until,
      ifnull(dr.name,a.driver_name) as driver_name,
      a.contact_person ,
      a.plant,
      a.pickup_site,
      pn.plate_number as trailer_plate_no,
      ifnull(tpn.plate_number, a.tractor_plate_no) as tractor_plate_no,
      h.name as hauler,
      a.hauler_type,
      a.capacity,
      a.no_of_compartments,
      att.transaction_type_name as receiving_transaction_type,
      a.supplier_dr_no,
      a.withdrawal_date,
      a.loading_date,
      a.arrival_date,
      a.pms_no,
      r.route_display_name AS route,
      a.archem_scale,
      upper(asu.abbreviation) AS archem_scale_uom,
      a.supplier_weight AS supplier_weight,
      a.archem_scale_to_liters,
      upper(arl.abbreviation) AS archem_scale_to_liters_uom,
      upper(ssu.abbreviation) AS supplier_weight_uom, 
      a.liters_to_scale_conversion,
      upper(lscu.abbreviation) AS liters_to_scale_conversion_uom,
      a.dr_quantity,
      upper(drqu.abbreviation) AS dr_quantity_uom,
      a.customer_dr_no, 
      a.final_qty_for_billing,
      upper(fqu.abbreviation) AS final_qty_for_billing_uom,
      a.supplier_bl_quantity,
      upper(sbu.abbreviation) AS supplier_bl_quantity_uom,
      a.weight_difference,
      a.weight_difference_pct,
      a.balance,
      upper(poq.abbreviation) AS balance_uom,

      a.qty_delivered, 
      a.qty_delivered_on_allowable_for_main,
      upper(poq.abbreviation) AS qty_delivered_on_allowable_for_main_uom,
      pf.name as passfail, 
      s.name as status, 
      a.delivery_mode,
      a.details_remarks,
      a.backload_date,
      a.backload_quantity_accepted,
      upper(blu.abbreviation) AS backload_quantity_accepted_uom,
      a.backload_quantity_to_supplier,
      a.backload_remarks,
      dto.deliver_to,
      a.weighing_info_ticket_no,
      a.weighing_info_gross,
      a.weighing_info_tare,
      a.weighing_info_net,
      a.weighing_info_mirr, 
      a.weighing_info_rate,
      a.weighing_info_total,
      a.weighing_info_moisture,
      a.weighing_info_discount_reject,
      a.weighing_info_atu,
      upper(poq.abbreviation) AS contract_uom,
      CASE WHEN a.authority_to_load_id = a.main_authority_to_load_id AND ifnull(a.excess_on_authority_to_load_id,-1) > 0 then 'M'
           WHEN a.authority_to_load_id = a.excess_on_authority_to_load_id AND ifnull(a.excess_on_authority_to_load_id,-1) > 0 then 'E'
           ELSE NULL
      END AS excess_main_status,
      CASE WHEN a.authority_to_load_id = a.main_authority_to_load_id AND ifnull(a.excess_on_authority_to_load_id,-1) > 0 then a.qty_delivered
           WHEN a.authority_to_load_id = a.excess_on_authority_to_load_id AND ifnull(a.excess_on_authority_to_load_id,-1) > 0 then a.qty_delivered
           ELSE NULL
      END AS split_contract_quantity ,
      CASE
          WHEN a.is_for_trade_approval = 1 and a.is_trade_approved = 0 then 'For Trader Approval'
          WHEN a.is_for_verification = 1 AND a.is_verified = 0 then 'For Verification'
          WHEN a.status_id = 1 THEN 'Pending'
          WHEN a.is_pass = 2 THEN 'Failed'
          WHEN a.status_id = 3 THEN 'Backload' 
          WHEN a.status_id = 4 then 'In Transit'
      END AS status_for_grouping,
      case when a.status_id = 5 then 1 else 0 end as is_cancelled,
      upper(poq.abbreviation) AS split_contract_quantity_uom,
      upper(poq.abbreviation) AS qty_delivered_uom,
      case WHEN a.is_for_verification = 1 AND a.is_verified = 0 then 1 else 0 end as pending_for_verification,
      case WHEN a.is_for_trade_approval = 1 and a.is_trade_approved = 0 then 1 else 0 end as pending_trade_approval,
      is_verified,
      concat(u.full_name, ' on ', logistics.fn_display_date(verified_date)) as verified_by
  from logistics.atl a
  inner join logistics.purchase_order po on a.main_purchase_order_id = po.purchase_order_id
  inner join logistics.vw_products_raw_materials p ON po.product_id = p.product_id
  left join logistics.status s ON a.status_id = s.status_id
  LEFT JOIN logistics.uom drqu on a.dr_quantity_uom_id = drqu.uom_id
  left join logistics.uom asu ON a.archem_scale_uom_id = asu.uom_id
  left JOIN logistics.uom ssu on a.supplier_weight_uom_id = ssu.uom_id
  left JOIN logistics.uom lscu on a.liters_to_scale_conversion_uom_id = lscu.uom_id
  left JOIN logistics.uom fqu on a.final_qty_for_billing_uom_id = fqu.uom_id
  left JOIN logistics.uom sbu on a.supplier_bl_quantity_uom_id = sbu.uom_id
  left JOIN logistics.uom blu on a.backload_quantity_accepted_uom_id = blu.uom_id
  left join logistics.uom poq on poq.uom_id = po.uom_id
  left join logistics.uom arl on arl.uom_id = a.archem_scale_to_liters_uom_id
  left join logistics.haulers h on a.hauler_id = h.hauler_id
  left join logistics.plate_numbers pn on a.trailer_plate_no_id = pn.plate_number_id
  left join logistics.plate_numbers tpn on cast(a.tractor_plate_no AS char) = cast(tpn.plate_number_id as char)
  left JOIN logistics.passfail pf ON a.is_pass = pf.passfail_id
  left join logistics.master_atl_transaction_types att on att.transaction_type_id = a.receiving_transaction_type_id
  left JOIN logistics.vw_routes r on r.route_id = a.route_id
  left join logistics.master_atl_deliver_to dto on dto.deliver_to_id = a.deliver_to
  left join logistics.drivers dr on dr.driver_id = a.driver_name
  left join archem_system.users u on u.user_id = a.verified_by 
   ${filter ? `WHERE ${filter}` : ''}
   ;

  

  SELECT
    authority_to_load_id,
    atl_no,
    main_supplier,
    main_product,
    po_number,
    product_code,
    case when excess_main_status = 'E' then null else estimated_qty_to_load end as estimated_qty_to_load,
    case when excess_main_status = 'E' then null else estimated_qty_to_load_uom end as estimated_qty_to_load_uom,
    case when excess_main_status = 'E' then null else created_date end as created_date,
    case when excess_main_status = 'E' then null else valid_until end as valid_until,
    case when excess_main_status = 'E' then null else driver_name end as driver_name,
    case when excess_main_status = 'E' then null else contact_person end as contact_person,
    case when excess_main_status = 'E' then null else plant end as plant,
    case when excess_main_status = 'E' then null else pickup_site end as pickup_site,
    case when excess_main_status = 'E' then null else trailer_plate_no end as trailer_plate_no,
    case when excess_main_status = 'E' then null else tractor_plate_no end as tractor_plate_no,
    case when excess_main_status = 'E' then null else hauler end as hauler,
    case when excess_main_status = 'E' then null else hauler_type end as hauler_type,
    case when excess_main_status = 'E' then null else capacity end as capacity,
    case when excess_main_status = 'E' then null else no_of_compartments end as no_of_compartments,
    case when excess_main_status = 'E' then null else receiving_transaction_type end as receiving_transaction_type,
    case when excess_main_status = 'E' then null else supplier_dr_no end as supplier_dr_no,
    case when excess_main_status = 'E' then null else withdrawal_date end as withdrawal_date,
    case when excess_main_status = 'E' then null else loading_date end as loading_date,
    case when excess_main_status = 'E' then null else arrival_date end as arrival_date,
    case when excess_main_status = 'E' then null else pms_no end as pms_no,
    case when excess_main_status = 'E' then null else route end as route,
    case when excess_main_status = 'E' then null else archem_scale end as archem_scale,
    case when excess_main_status = 'E' then null else archem_scale_uom end as archem_scale_uom,
    case when excess_main_status = 'E' then null else supplier_weight end as supplier_weight,
    case when excess_main_status = 'E' then null else archem_scale_to_liters end as archem_scale_to_liters,
    case when excess_main_status = 'E' then null else archem_scale_to_liters_uom end as archem_scale_to_liters_uom,
    case when excess_main_status = 'E' then null else supplier_weight_uom end as supplier_weight_uom,
    case when excess_main_status = 'E' then null else liters_to_scale_conversion end as liters_to_scale_conversion,
    case when excess_main_status = 'E' then null else liters_to_scale_conversion_uom end as liters_to_scale_conversion_uom,
    case when excess_main_status = 'E' then null else dr_quantity end as dr_quantity,
    case when excess_main_status = 'E' then null else dr_quantity_uom end as dr_quantity_uom,
    
    case when excess_main_status = 'E' then null else final_qty_for_billing end as final_qty_for_billing,
    case when excess_main_status = 'E' then null else final_qty_for_billing_uom end as final_qty_for_billing_uom,
    case when excess_main_status = 'E' then null else supplier_bl_quantity end as supplier_bl_quantity,
    case when excess_main_status = 'E' then null else supplier_bl_quantity_uom end as supplier_bl_quantity_uom,
    case when excess_main_status = 'E' then null else weight_difference end as weight_difference,
    case when excess_main_status = 'E' then null else weight_difference_pct end as weight_difference_pct,
    case when excess_main_status = 'E' then null else balance end as balance,
    case when excess_main_status = 'E' then null else balance_uom end as balance_uom,
    qty_delivered,
    case when excess_main_status = 'E' then null else qty_delivered_on_allowable_for_main end as qty_delivered_on_allowable_for_main,
    case when excess_main_status = 'E' then null else qty_delivered_on_allowable_for_main_uom end as qty_delivered_on_allowable_for_main_uom,
    case when excess_main_status = 'E' then null else passfail end as passfail,
    case when excess_main_status = 'E' then null else status end as status,
    case when excess_main_status = 'E' then null else delivery_mode end as delivery_mode,
    case when excess_main_status = 'E' then null else details_remarks end as details_remarks,
    case when excess_main_status = 'E' then null else backload_date end as backload_date,
    case when excess_main_status = 'E' then null else backload_quantity_accepted end as backload_quantity_accepted,
    case when excess_main_status = 'E' then null else backload_quantity_accepted_uom end as backload_quantity_accepted_uom,
    case when excess_main_status = 'E' then null else backload_quantity_to_supplier end as backload_quantity_to_supplier,
    case when excess_main_status = 'E' then null else backload_remarks end as backload_remarks,
    case when excess_main_status = 'E' then null else deliver_to end as deliver_to,
    case when excess_main_status = 'E' then null else weighing_info_ticket_no end as weighing_info_ticket_no,
    case when excess_main_status = 'E' then null else customer_dr_no end as customer_dr_no, 
    case when excess_main_status = 'E' then null else weighing_info_gross end as weighing_info_gross,
    case when excess_main_status = 'E' then null else weighing_info_tare end as weighing_info_tare,
    case when excess_main_status = 'E' then null else weighing_info_net end as weighing_info_net,
    case when excess_main_status = 'E' then null else weighing_info_mirr end as weighing_info_mirr,
    case when excess_main_status = 'E' then null else weighing_info_rate end as weighing_info_rate,
    case when excess_main_status = 'E' then null else weighing_info_total end as weighing_info_total,
    case when excess_main_status = 'E' then null else weighing_info_moisture end as weighing_info_moisture,
    case when excess_main_status = 'E' then null else weighing_info_discount_reject end as weighing_info_discount_reject,
    case when excess_main_status = 'E' then null else weighing_info_atu end as weighing_info_atu,
    case when excess_main_status = 'E' then null else contract_uom end as contract_uom,
    excess_main_status,
    is_cancelled,
    split_contract_quantity,
    split_contract_quantity_uom,
    qty_delivered_uom,
    status_for_grouping,
    is_verified,
    pending_trade_approval,
    pending_for_verification,
    verified_by
  FROM temp_atl_list;



  DROP TEMPORARY TABLE IF EXISTS temp_atl_list;
    `

    const res = await conn.query(qry)

    const util = require('../../../utils/utils');
    const groupByStatus = util.groupBy(['status_for_grouping']);

    let stats = {};
    for (let [groupName, values] of Object.entries(groupByStatus(res[2]))) {
      stats[groupName] = values.length;
    }

    return { table: res[2], stats }
  },
  RemoveExtraFields: ({ details }) => {
    return RemoveObjectKeys(details, ['contract_uom', 'contract_uom_id', 'is_for_verification', 'date_entered']);
  },
  SetToNullEmptyFields: ({ details }) => {
    const paramsToNullIfEmpty = ['excess_on_purchase_order_id', 'trailer_plate_no_id', 'hauler_id',
      'receiving_transaction_type_id', 'withdrawal_date', 'loading_date', 'arrival_date', 'route_uuid',
      'is_pass', 'status_id', 'backload_date', 'backload_quantity_accepted', 'backload_quantity_accepted_uom_id',
      'backload_quantity_to_supplier', 'deliver_to', 'weighing_info_gross', 'weighing_info_tare', 'weighing_info_net',
      'weighing_info_rate', 'weighing_info_total', 'archem_scale', 'archem_scale_uom_id', 'archem_scale_to_liters',
      'archem_scale_to_liters_uom_id', 'customer_dr_no', 'customer_dr_no_uom_id', 'dr_quantity', 'dr_quantity_uom_id',
      'final_qty_for_billing', 'final_qty_for_billing_uom_id', 'liters_to_scale_conversion', 'liters_to_scale_conversion_uom_id',
      'supplier_bl_quantity', 'supplier_bl_quantity_uom_id', 'supplier_weight', 'supplier_weight_uom_id', 'weight_difference',
      'weight_difference_pct', 'qty_delivered', 'excess_qty_delivered', 'excess_on_authority_to_load_id', 'main_authority_to_load_id',
      'qty_delivered_on_allowable_for_main', 'qty_delivered_on_allowable_for_excess', 'is_for_verification',
      'final_at_surveyors', 'final_at_surveyors_uom_id', 'final_at_seller_shore_tank', 'final_at_seller_shore_tank_uom_id',
      'hauler_rate'

    ];

    paramsToNullIfEmpty.forEach(p => {
      if (details.hasOwnProperty(p)) {
        details[p] = NullIfEmpty(details[p])
      }
    });
    details.main_purchase_contract = escapeSpecialChars(JSON.stringify(details.main_purchase_contract));
    details.excess_on_purchase_contract = escapeSpecialChars(JSON.stringify(details.excess_on_purchase_contract));
    return details;
  },
  GetNewATLNoForMain: async ({ conn, is_editing, atl_no }) => {
    if (!is_editing) {
      let qryIns = `INSERT IGNORE INTO logistics.atl_sequence_per_year (year, sequence_no) VALUES (date_format(now(), '%Y'), 0);`;
      await conn.query(qryIns);

      const qryGetNewSequence = `
            SELECT @atl_no := null; 
            UPDATE logistics.atl_sequence_per_year SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE year = date_format(now(), '%Y');
            SELECT CONCAT('ATL-', date_format(now(), '%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 5, 0)) INTO @atl_no;
            SELECT @atl_no as atl_no;
            SELECT @atl_no := null;
            `;
      const resAtwNo = await conn.query(qryGetNewSequence);

      return resAtwNo[0][3][0].atl_no;
    }

    return atl_no;
  },
  SaveATL: async ({ conn, details }) => {
    const sql = require('../../../sql-query-generator');

    const resDesignations = await conn.query(`
      SELECT accounting_supervisor, logistics_supervisor, plant_manager, terminal_head
      FROM archem_master.vw_job_designations;`)

    details.accounting_supervisor = resDesignations[0][0].accounting_supervisor
    details.logistics_supervisor = resDesignations[0][0].logistics_supervisor
    details.plant_manager = resDesignations[0][0].plant_manager
    details.terminal_head = resDesignations[0][0].terminal_head

    details.excess_on_sg = NullIfEmpty(details.excess_on_sg)

    const resPrevData = await conn.query(`
      SELECT archem_scale, is_for_verification 
      from logistics.atl 
      WHERE authority_to_load_id = ?;`, [details.authority_to_load_id])

    const prevData = {
      archem_scale: resPrevData?.[0]?.[0]?.archem_scale,
      is_for_verification: resPrevData?.[0]?.[0]?.is_for_verification
    }

    const qryAtl = sql.insertOnDuplicateUpdate('logistics.atl',
      details,
      {
        authority_to_load_id: details.authority_to_load_id === -1 || IsEmptyNullOrUndefined(details.authority_to_load_id) ? null : details.authority_to_load_id,
        edited_date: 'now()',
        route_uuid: Uuid_To_Bin(details.route_uuid)
      });
    const res = await conn.query(qryAtl.text, qryAtl.values);
    const _atlId = res[0].insertId;

    if (details.authority_to_load_id === -1 || IsEmptyNullOrUndefined(details.authority_to_load_id)) {
      // const generator = require('../../../utils/generateUniqueId')
      const urlId = await GenerateUniqueId({ type: 'ATL' });
      const qry = 'update logistics.atl set tiny_url = ? where authority_to_load_id = ?';
      await conn.query(qry, [urlId, _atlId])
    }

    const qryUpdateClose = ` 
        update logistics.atl set 
            date_closed = case when date_closed is not null then date_closed  
                               when status_id in (2,3,5) and date_closed is null then now()
                               else date_closed
                          end,
            closed_by   = case when closed_by is not null then closed_by  
                                when status_id in (2,3,5) and closed_by is null then entered_by
                                else closed_by
                           end
        where authority_to_load_id = ?;
        `;
    await conn.query(qryUpdateClose, [_atlId])

    await conn.query(`call logistics.sp_atl_timeline_save(?,?,?,?)`, [_atlId, (details?.edited_by || details?.entered_by), prevData.archem_scale, prevData.is_for_verification])

    return _atlId;
  },
  UpdatePurchaseOrderBalance: async ({ conn, purchase_order_id }) => {
    await conn.query(`call logistics.sp_atl_update_po_balance(?)`, [purchase_order_id]);
  },
  CancelATL: async ({ conn, authority_to_load_id, cancelled_by }) => {
    await conn.query(`call logistics.sp_ATL_Cancel(?,?)`, [authority_to_load_id, cancelled_by]);
  },
  UpdateMainAndExcessAtlIds: async ({ conn, main_authority_to_load_id, excess_on_authority_to_load_id }) => {
    const qry = `
        update logistics.atl set main_authority_to_load_id = ?, excess_on_authority_to_load_id = ? where authority_to_load_id = ?;
        `
    await conn.query(qry, [main_authority_to_load_id, excess_on_authority_to_load_id, main_authority_to_load_id]);
    await conn.query(qry, [main_authority_to_load_id, excess_on_authority_to_load_id, excess_on_authority_to_load_id]);
  }
}