const db = require('../../../database');
const { strToNumber } = require('../../../utils');
const { GenerateUuidFromDB, GenerateUUUID, isEmptyNullOrUndefined } = require('../../../utils/utils');

module.exports = {
  PrintInterplant: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;
      const qry = `
        SELECT 
          a.transaction_no,
          logistics.fn_display_date(a.created_date) AS created_date,
          logistics.fn_display_date(a.valid_until) AS valid_until,
          CONCAT('Archemicals Corp ', itt.from_plant) as supplier,
          d.name as driver,
          h.name as hauler,
          a.hauler_type,
          a.capacity,
          pn.plate_number AS tractor_plate_number,
          tp.tractor_plate_no as trailer_plate_number,
          it.interplant_no,
          p.description as product,
          format(a.qty_delivered, 0) AS qty_delivered,
          a.quality,
          a.instructions,
          date_format(date_add(now(), INTERVAL 8 HOUR), '%b. %d/%h%i%p') as dateandtime,
          itt.from_plant,
          itt.to_plant,
          a.accounting_supervisor,
          a.logistics_supervisor,
          a.plant_manager,
          a.terminal_head
      from interplant.interplant_transfer_transactions a
      inner join interplant.interplant_transfer it on a.main_interplant_transfer_uuid = it.interplant_transfer_uuid
      INNER JOIN interplant.vw_interplant_types itt ON it.interplant_type_uuid = itt.interplant_type_uuid
      left JOIN logistics.drivers d on a.driver_id = d.driver_id
      LEFT JOIN logistics.haulers h on a.hauler_id = h.hauler_id
      left JOIN logistics.plate_numbers pn ON a.tractor_plate_no = pn.plate_number_id
      left JOIN logistics.plate_numbers tp ON a.trailer_plate_no = pn.plate_number_id
      left JOIN logistics.products p ON it.product_id = p.product_id
      where a.interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
      `
      const res = await db.query(qry, [interplant_transfer_transaction_uuid]);
      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();
      const filename = `${res[0].transaction_no}.xlsx`;
      const file = __dirname + `/templates/interplantatl.xlsx`;
      const details = res[0];

      workbook = await workbook.xlsx.readFile(file);
      // .then(function () {
      let worksheet = workbook.getWorksheet("Template");
      worksheet.getCell("B9").value = details.transaction_no;
      worksheet.getCell("B10").value = details.supplier;
      worksheet.getCell("D9").value = details.created_date;
      worksheet.getCell("D10").value = details.valid_until;
      worksheet.getCell("B13").value = details.driver;
      worksheet.getCell("B15").value = "";// details.plant;
      worksheet.getCell("B16").value = details.from_plant; //details.pickup_site;
      worksheet.getCell("B17").value = details.to_plant; //details.contact_person;
      worksheet.getCell("B19").value = details.hauler;
      worksheet.getCell("B20").value = details.hauler_type;
      worksheet.getCell("B21").value = details.capacity;
      worksheet.getCell("B22").value = details.tractor_plate_number;
      worksheet.getCell("B23").value = details.trailer_plate_number;
      worksheet.getCell("B25").value = details.interplant_no;
      worksheet.getCell("B26").value = details.product;
      worksheet.getCell("B27").value = details.qty_delivered;
      worksheet.getCell("B28").value = details.quality;
      worksheet.getCell("B30").value = ""; //details.instructions;
      worksheet.getCell("B31").value = details.remarks;
      worksheet.getCell("D40").value = details.dateandtime;

      worksheet.getCell("B40").value = details.logistics_supervisor;
      worksheet.getCell("B44").value = details.terminal_head;
      worksheet.getCell("B47").value = details.plant_manager;
      worksheet.getCell("D44").value = details.accounting_supervisor;
      // }).then(function () {
      response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
      response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      response.setHeader("Content-Disposition", "attachment; filename=" + filename);

      const pdfFilename = `${res[0].transaction_no}.pdf`;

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
      response.setHeader("Content-Disposition", `attachment; filename=${pdfFilename}`);

      const fs = require('fs');
      const pdf = fs.readFileSync(pdffile);
      response.send(pdf);


      // return workbook.xlsx.write(response).then(function () { });
      // });
    } catch (err) {
      next(err);
    }
  },
  downloadItpn: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;
      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();

      const qry = `  
      SELECT
        itn.itpn_no,
        logistics.fn_display_date(itt.delivery_date) AS delivery_date,
        vit.to_plant as deliver_to,
        itto.address ,
        p.description as product,
        UPPER(u.abbreviation) AS uom,
        itt.qty_delivered as quantity,
        d.name as driver,
        pn.plate_number AS plate_no,
        GROUP_CONCAT(s.seal_no SEPARATOR ', ') AS seal_nos,
        itn.instructions
    FROM interplant.interplant_transfer_transactions itt
    inner JOIN interplant.itpn_nos itn ON itt.itpn_no = itn.itpn_no 
    inner JOIN interplant.interplant_transfer it on itt.main_interplant_transfer_uuid = it.interplant_transfer_uuid
    inner join interplant.vw_interplant_types vit ON it.interplant_type_uuid = vit.interplant_type_uuid
    left join logistics.suppliers itf ON itf.supplier_id = vit.from_supplier_id
    left join logistics.suppliers itto ON itto.supplier_id = vit.to_supplier_id
    inner JOIN logistics.products p on it.product_id = p.product_id
    inner join logistics.uom u ON it.uom_id = u.uom_id
    left JOIN logistics.drivers d ON itt.driver_id = d.driver_id
    LEFT JOIN logistics.plate_numbers pn ON itt.trailer_plate_no = pn.plate_number_id
    left JOIN interplant.interplant_seal_usage isu ON itt.interplant_transfer_transaction_uuid = isu.interplant_transfer_transaction_uuid
    left join logistics.seals s ON isu.seal_id = s.seal_id
          WHERE itt.interplant_transfer_transaction_uuid = uuid_to_bin(?,1);

              `;

      const res = await db.query(qry, [interplant_transfer_transaction_uuid]);
      const details = res[0];

      const file = __dirname + `/templates/interplant.xlsx`;

      workbook = await workbook.xlsx.readFile(file);
      const workSheets = ["Hauler", "Supplier", "Customer"];

      let worksheet;
      for (let i = 0, t = workSheets.length; i < t; i++) {
        worksheet = workbook.getWorksheet(workSheets[i]);
        worksheet.getCell("B11").value = details.deliver_to;
        worksheet.getCell("B12").value = details.address;
        worksheet.getCell("G11").value = details.itpn_no;
        worksheet.getCell("G14").value = details.delivery_date || '';

        worksheet.getCell("A17").value = details.seal_nos || '';
        worksheet.getCell("F17").value = details.plate_no || '';
        worksheet.getCell("A24").value = details.product;
        worksheet.getCell("F24").value = details.uom;
        worksheet.getCell("G24").value = details.quantity;

        worksheet.getCell("A42").value = details.driver;
        worksheet.getCell("A33").value = details.instructions;
      }

      const filename = `${details.itpn_no}.pdf`;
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

    } catch (err) {
      next(err);
    }
  },
  GetTransactionDetails: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;

      const qry = `call interplant.sp_get_transaction_details(?)`;
      const res = await db.query(qry, [interplant_transfer_transaction_uuid]);
      // let details = res[0][0];

      // let seal = [];

      // for (let i = 0, t = details.seal?.length; i < t; i++) {
      //   seal.push(strToNumber(details.seal[i]))
      // }
      // details.seal = seal;
      return response.json(res[0][0]);
    } catch (err) {
      next(err);
    }
  },
  GetAllInterplantTransactions: async (request, response, next) => {
    try {
      const { filter } = request.query;
      const qry = `
      SELECT  
        a.interplant_transfer_transaction_uuid_text AS interplant_transfer_transaction_uuid,
        b.interplant_no,
        a.transaction_no,
        a.main_supplier,
        a.main_product as product,
        a.balance,
        o.plant_name as origin,
        d.plant_name as destination,
        a.qty_delivered, 
        upper(u.abbreviation) as uom,
        logistics.fn_date_format(a.created_date) AS created_date,
        logistics.fn_date_format(a.valid_until) AS valid_until,
        u.full_name as entered_by,
        date_format(a.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
        h.name as hauler,
        tr.plate_number  AS trailer_plate_no,
        tp.plate_number  AS tractor_plate_no,
        dr.name as driver,
        a.hauler_type,
        a.capacity,
        a.itpn_no,
        logistics.fn_date_format(a.withdrawal_date) AS withdrawal_date,
        logistics.fn_date_format(a.delivery_date) AS delivery_date,
        logistics.fn_date_format(a.arrival_date) AS arrival_date,
        logistics.fn_date_format(a.loading_date) AS loading_date,
        a.pms_number,
        a.tagoloan_scale,
        a.tablon_scale,
        a.weight_diff,
        pf.name AS pass_fail,
        s.name as status,
        a.remarks,
        a.tagoloan_ticket_no,
        a.tablon_ticket_no,
        a.is_for_verification,
        a.is_verified,
        CASE 
            WHEN a.is_for_verification = 1 AND a.is_verified = 0 then 'For Verification'
            WHEN a.status_id = 1 THEN 'Pending'
            WHEN a.is_pass = 2 THEN 'Failed'
            WHEN a.status_id = 3 THEN 'Backload' 
        END AS status_for_grouping
    FROM interplant.interplant_transfer_transactions a
    inner join interplant.interplant_transfer b on a.main_interplant_transfer_uuid = b.interplant_transfer_uuid
    inner join logistics.uom u ON b.uom_id = u.uom_id
    inner JOIN archem_system.archem_plants o ON a.point_of_origin_id = o.map_to_supplier_id
    inner JOIN archem_system.archem_plants d ON a.point_of_destination_id = d.map_to_supplier_id
    inner join archem_system.users u on a.entered_by = u.user_id
    left JOIN logistics.haulers h ON a.hauler_id = h.hauler_id
    left JOIN logistics.plate_numbers tr ON a.trailer_plate_no = tr.plate_number_id
    left JOIN logistics.plate_numbers tp ON a.tractor_plate_no = tp.plate_number_id
    left join logistics.drivers dr ON a.driver_id = dr.driver_id
    left JOIN logistics.passfail pf ON a.is_pass = pf.passfail_id
    left JOIN logistics.status s ON a.status_id = s.status_id
    ${filter && `where ${filter}`}
    order by a.transaction_no
        `;

      const res = await db.query(qry);

      const util = require('../../../utils/utils'); // require('../../../utils/utils');
      const groupByStatus = util.groupBy(['status_for_grouping']);

      let stats = {};
      for (let [groupName, values] of Object.entries(groupByStatus(res))) {
        stats[groupName] = values.length;
      }


      return response.json({ table: res, stats });
    } catch (err) {
      next(err);
    }
  },
  GetAllPending: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;

      const qry = `CALL interplant.sp_get_all_pending(?);`
      const param = interplant_transfer_transaction_uuid === undefined ? await GenerateUUUID() : interplant_transfer_transaction_uuid
      const res = await db.query(qry, [param]);
      const rows = res[0]
      return response.json(rows);
    } catch (err) {
      next(err);
    }
  },
  GetListFilterMasterTables: async (request, response, next) => {
    try {
      const qry = `
            select plate_number_id, plate_number from logistics.plate_numbers where is_tractor_plate_number = 1 and is_cancelled = 0 order by plate_number;
            select map_to_supplier_id, plant_name FROM archem_system.archem_plants order by plant_name; 
            SELECT status_id, name FROM logistics.status;
            select p.passfail_id, name FROM logistics.passfail p;

            select plate_number_id, plate_number, hauler_type, capacity, no_of_compartments from logistics.plate_numbers where is_tractor_plate_number = 0 and is_cancelled = 0 order by plate_number;
            select hauler_id, name FROM logistics.haulers WHERE is_cancelled = 0 order by name;
            select driver_id, name from logistics.drivers where is_cancelled = 0 order by name;
            SELECT description from logistics.products where is_cancelled = 0 order by description;
            
            `

      const res = await db.query(qry);
      return response.json({
        tractors: res[0],
        plants: res[1],
        status: res[2],
        passfail: res[3],
        trailers: res[4],
        haulers: res[5],
        drivers: res[6],
        products: res[7]
      });
    } catch (err) {
      next(err);
    }
  },

  GetMasterTables: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;

      // select a.seal_id, seal_no 
      //       from logistics.seals a 
      //       left join logistics.vw_used_seals b on a.seal_id = b.seal_id 
      //       left JOIN interplant.interplant_seal_usage isu 
      //         ON a.seal_id = isu.seal_id 
      //           and isu.interplant_transfer_transaction_uuid <> uuid_to_bin('${interplant_transfer_transaction_uuid || GenerateUUUID()}',1) 
      //       where b.seal_id is null
      //         and isu.seal_id is null;

      const qry = `
            select plate_number_id, plate_number from logistics.plate_numbers where is_tractor_plate_number = 1 and is_cancelled = 0 order by plate_number;
            
            SELECT s.supplier_id as customer_id, ap.plant_name, s.business_name, s.address 
            FROM archem_system.archem_plants ap
            INNER JOIN logistics.suppliers s ON ap.map_to_supplier_id = s.supplier_id;

            select a.seal_id, a.seal_no 
            from logistics.seals a 
            where (a.is_used = 0 and a.is_cancelled = 0)            
            union all 
            select a.seal_id, a.seal_no
            from logistics.seals a
            inner join interplant.interplant_seal_usage isu ON a.seal_id = isu.seal_id  
            where isu.interplant_transfer_transaction_uuid = uuid_to_bin('${interplant_transfer_transaction_uuid || GenerateUUUID()}',1)
            ;

            SELECT status_id, name FROM logistics.status;
            select p.passfail_id, name FROM logistics.passfail p;
            select plate_number_id, plate_number, hauler_type, capacity, no_of_compartments, hauler_id from logistics.plate_numbers where is_tractor_plate_number = 0 and is_cancelled = 0 order by plate_number;
            select hauler_id, name FROM logistics.haulers WHERE is_cancelled = 0 order by name;

            select driver_id, name from logistics.drivers where is_cancelled = 0 order by name;

            select ht.hauler_type_id, ht.hauler_type_name 
            FROM logistics.hauler_types ht 
            WHERE ht.is_cancelled = 0 
            UNION 
            SELECT coalesce(a.hauler_type_id, logistics.snowflake_id()) as hauler_type_id , hauler_type 
            FROM interplant.interplant_transfer_transactions a 
            WHERE a.interplant_transfer_transaction_uuid=uuid_to_bin('${interplant_transfer_transaction_uuid || GenerateUUUID()}',1)
            order BY hauler_type_name;

            select route_id, plant_name, supplier_or_buyer, address, distance_km, route_category, route_display_name from logistics.vw_routes where is_cancelled = 0;
            `

      const res = await db.query(qry);
      return response.json({
        tractors: res[0],
        plants: res[1],
        seals: res[2],
        status: res[3],
        passfail: res[4],
        trailers: res[5],
        haulers: res[6],
        drivers: res[7],
        hauler_types: res[8],
        routes: res[9]
      });
    } catch (err) {
      next(err);
    }
  },
  GetOpenITN: async (request, response, next) => {
    try {
      const { interplant_transfer_transaction_uuid } = request.query;
      const qry = `
          SELECT a.itpn_no
          FROM interplant.itpn_nos a 
          left join interplant.interplant_transfer_transactions itt on a.itpn_no = itt.itpn_no and itt.interplant_transfer_transaction_uuid <> uuid_to_bin(?,1)
          WHERE itt.interplant_transfer_transaction_uuid is null 
                `;

      const uuid = interplant_transfer_transaction_uuid || await GenerateUUUID();
      const res = await db.query(qry, [uuid]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveNewITPN: async (req, response, next) => {
    let conn = null;
    try {
      let params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      const qryUpdate = `
                UPDATE logistics.sequence_table SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE sequence_name = 'itpn';
                SELECT CONCAT('ITPN-', LPAD((LAST_INSERT_ID() + 1), 5, 0)) as itpn_no; 
                `;

      const res = await conn.query(qryUpdate);
      params.itpn_no = res[0][1][0].itpn_no;

      const qry = sql.replaceInto('interplant.itpn_nos', params);

      await db.query(qry.text, qry.values);

      await conn.commit();
      await conn.release();
      return response.json({ itpn_no: params.itpn_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveVerifiedTransaction: async (req, response, next) => {

    try {
      const { interplant_transfer_transaction_uuid, verified_by } = req.body;

      const qry = `update interplant.interplant_transfer_transactions set is_verified = true, verified_by = ?, verified_date = now() where interplant_transfer_transaction_uuid = uuid_to_bin(?,1)`;

      await db.query(qry, [verified_by, interplant_transfer_transaction_uuid])
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveCancelledInterplantTransaction: async (req, response, next) => {
    let conn = null;
    try {
      const { interplant_transfer_transaction_uuid, transaction_no, cancelled_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/logistics/interplanttransfer');
      const qry = `
      update interplant.interplant_transfer_transactions set is_cancelled = true, cancelled_by = ?, date_cancelled = now(), status_id = 5 
      where interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
      select main_interplant_transfer_uuid_text from interplant.interplant_transfer_transactions where interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
      `
      const res = await conn.query(qry, [cancelled_by, interplant_transfer_transaction_uuid, interplant_transfer_transaction_uuid])
      const mainUuid = res[0][1][0].main_interplant_transfer_uuid_text;

      await util.UpdateInterplantBalance({ conn, main_interplant_transfer_uuid: mainUuid });

      await conn.commit();
      await conn.release();
      return response.json({ transaction_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveInterplantTransferTransaction: async (request, response, next) => {
    let conn = null;
    try {
      const params = request.body;
      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/logistics/interplanttransfer');

      let _details = JSON.parse(JSON.stringify(params));

      _details = util.SetToNullEmptyFields({ details: _details });
      let _cleanCD = util.RemoveExtraFields({ details: _details });

      // SAVE MAIN CD
      _cleanCD.seal = JSON.stringify(params.seal);

      // set is_cancelled = true if status = cancelled
      if (_cleanCD.status_id === 5 || _cleanCD.status_id === '5') {
        _cleanCD.is_cancelled = 1;
      }

      const __interplant_transfer_transaction_uuid = params.interplant_transfer_transaction_uuid === -1 || params.interplant_transfer_transaction_uuid === null ? await GenerateUuidFromDB({ conn }) : params.interplant_transfer_transaction_uuid;
      const __excess_interplant_transfer_transaction_uuid = (!isEmptyNullOrUndefined(params.excess_interplant_transfer_uuid) && params.excess_qty_delivered > 0) ? params.excess_on_interplant_transfer_transaction_uuid || await GenerateUuidFromDB({ conn }) : params.excess_on_interplant_transfer_transaction_uuid;

      _cleanCD.interplant_transfer_transaction_uuid = __interplant_transfer_transaction_uuid;
      const __transaction_no = _details.transaction_no === '' ? await util.GetNewTransactionNo({ conn, inter_plant_transfer_uuid: _details.inter_plant_transfer_uuid, main_interplant_transfer_uuid: _details.main_interplant_transfer_uuid }) : _details.transaction_no;

      _cleanCD.transaction_no = __transaction_no;
      _cleanCD.main_interplant_no = JSON.stringify(_cleanCD.main_interplant_no);
      _cleanCD.excess_interplant_no = JSON.stringify(_cleanCD.excess_interplant_no);
      _cleanCD.main_on_interplant_transfer_transaction_uuid = __interplant_transfer_transaction_uuid;
      _cleanCD.excess_on_interplant_transfer_transaction_uuid = __excess_interplant_transfer_transaction_uuid;
      // get previous excess record

      await util.DeletePreviousExcessDetails({ conn, interplant_transfer_transaction_uuid: __interplant_transfer_transaction_uuid });
      await util.SaveInterplantTransfer({ conn, details: _cleanCD });

      await util.SaveInterplantSeals({ conn, interplant_transfer_transaction_uuid: __interplant_transfer_transaction_uuid, seals: params.seal })
      await util.UpdateInterplantBalance({ conn, main_interplant_transfer_uuid: _cleanCD.main_interplant_transfer_uuid });

      if (!isEmptyNullOrUndefined(params.excess_interplant_transfer_uuid) && params.excess_qty_delivered > 0) {
        // SAVE EXCESS CD
        _cleanCD.interplant_transfer_transaction_uuid = __excess_interplant_transfer_transaction_uuid;
        const change_main_interplant_transfer_uuid = _cleanCD.main_interplant_transfer_uuid;
        const change_excess_interplant_transfer_uuid = _cleanCD.excess_interplant_transfer_uuid;

        _cleanCD.main_interplant_transfer_uuid = change_excess_interplant_transfer_uuid;
        _cleanCD.excess_interplant_transfer_uuid = change_main_interplant_transfer_uuid;

        const change_main_interplant_no = _cleanCD.main_interplant_no;
        const change_excess_interplant_no = _cleanCD.excess_interplant_no;
        _cleanCD.main_interplant_no = change_excess_interplant_no;
        _cleanCD.excess_interplant_no = change_main_interplant_no;

        // values should be the excess / additional sales contract
        _cleanCD.qty_delivered = params.excess_qty_delivered;

        await util.SaveInterplantTransfer({ conn, details: _cleanCD });
        await util.UpdateInterplantBalance({ conn, main_interplant_transfer_uuid: params.excess_interplant_transfer_uuid });

      }

      // if (previousExcess.excess_sales_order_id && previousExcess.excess_sales_order_id !== params.sales_order_id_2) {
      //   await utilCD.UpdateSalesOrderBalance({ conn, sales_order_id: previousExcess.excess_sales_order_id });
      // }

      // backload
      // if (strToNumber(_cleanCD.status_id) === 3) {
      //   await utilCD.SaveCustomerDeliveryBackload({ conn, customerDeliveryId: mainCustomerDeliveryId });
      // }

      await conn.commit();
      await conn.release();


      response.json({ transaction_no: __transaction_no });
    } catch (error) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(error);
    }
  },

}