const { NullIfEmpty } = require('../../../helpers/utils');
const { strToNumber } = require('../../../utils');
const { QrCodeGenerator } = require('../../../utils/qrcodegenerator');
const { GenerateUniqueId } = require('../../../utils/generateUniqueId')
const { isEmptyNullOrUndefined, escapeSpecialChars, RemoveObjectKeys, Uuid_To_Bin } = require('../../../utils/utils');
const db = require('../.././../database');

module.exports = {
  GenerateQrCode: async (request, response, next) => {
    try {
      await QrCodeGenerator({ val: 'http://localhost:4000/Aqga1l' });

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveGenerateTinyUrlForAll: async (request, response, next) => {
    const res = await db.query('select customer_delivery_id from logistics.customer_delivery where is_cancelled = false and tiny_url is null');
    for (const cd of res) {
      const urlId = await GenerateUniqueId({ type: 'ATW' });
      const qry = 'update logistics.customer_delivery set tiny_url = ? where customer_delivery_id = ?';
      await db.query(qry, [urlId, cd.customer_delivery_id])
    }

    const resATL = await db.query('select authority_to_load_id from logistics.atl where is_cancelled = 0 and tiny_url is null');
    for (const atl of resATL) {
      const urlId = await GenerateUniqueId({ type: 'ATL' });
      const qry = 'update logistics.atl set tiny_url = ? where authority_to_load_id = ?';
      await db.query(qry, [urlId, atl.authority_to_load_id])
    }

  },
  PrintAdvanceShippingNotice: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const util = require('../../_functions/logistics/customerdelivery');
      await util.PrintAdvanceShippingNotice({ customer_delivery_id, response });
      return response.end;
    } catch (err) {
      next(err);
    }
  },
  SendEmailToTradeApprovver: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const util = require('../../_functions/logistics/customerdelivery');
      await util.SendEmailToTraderApprover({ customer_delivery_id });
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveApprovedATW: async (req, response, next) => {
    let conn = null;
    try {
      const { customer_delivery_id, approved_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      let qry = `
            select null into @excess_customer_delivery_id;
            SELECT excess_on_customer_delivery_id INTO @excess_customer_delivery_id from logistics.customer_delivery WHERE customer_delivery_id = ?;
            update logistics.customer_delivery set is_trade_approved = 1, trade_approved_by = ?, trade_approved_date = now() 
            where customer_delivery_id in (?, @excess_customer_delivery_id); 
          `;

      await conn.query(qry, [customer_delivery_id, approved_by, customer_delivery_id]);

      qry = `  
            SELECT 
              cd.main_sales_contract->>'$.sales_order_id' as main_sales_order_id,
              cd.main_sales_contract->>'$.quantity_delivered_on_allowable' AS main_qty_on_allowable,
              cd.excess_sales_contract->>'$.sales_order_id' as excess_sales_order_id,
              cd.excess_sales_contract->>'$.quantity_delivered_on_allowable' AS excess_qty_on_allowable 
            FROM logistics.customer_delivery cd 
            where cd.customer_delivery_id = ?;
          `;
      const resQty = await conn.query(qry, [customer_delivery_id])

      if (strToNumber(resQty[0][0].main_sales_order_id) > 0 && strToNumber(resQty[0][0].main_qty_on_allowable) > 0) {
        qry = `
              insert into logistics.customer_delivery_trade_approval 
                (customer_delivery_id, sales_order_id, quantity, approved_by, date_approved)
              Values (?, ?, ?, ?, now())
            `;

        await conn.query(qry, [customer_delivery_id, resQty[0][0].main_sales_order_id, resQty[0][0].main_qty_on_allowable, approved_by]);
      }

      if (strToNumber(resQty[0][0].excess_sales_order_id) > 0 && strToNumber(resQty[0][0].excess_qty_on_allowable) > 0) {
        qry = `
              insert into logistics.customer_delivery_trade_approval 
                (customer_delivery_id, sales_order_id, quantity, approved_by, date_approved)
              Values (?, ?, ?, ?, now())
            `;

        await conn.query(qry, [customer_delivery_id, resQty[0][0].excess_sales_order_id, resQty[0][0].excess_qty_on_allowable, approved_by]);
      }


      await conn.commit();
      await conn.release();
      return response.json(true);
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveApprovedATWOLD: async (req, response, next) => {
    try {
      const { customer_delivery_id, approved_by } = req.body;

      const qry = `
            select null into @excess_customer_delivery_id;
            SELECT excess_on_customer_delivery_id INTO @excess_customer_delivery_id from logistics.customer_delivery WHERE customer_delivery_id = ?;
            update logistics.customer_delivery set is_trade_approved = 1, trade_approved_by = ?, trade_approved_date = now() 
            where customer_delivery_id in (?, @excess_customer_delivery_id); 

            SELECT null, null, null, null INTO @main_sales_order_id, @main_qty_on_allowable, @excess_sales_order_id, @excess_qty_on_allowable;

            SELECT 
              cd.main_sales_contract->>'$.sales_order_id' as main_sales_order_id,
              cd.main_sales_contract->>'$.quantity_delivered_on_allowable' AS main_qty_on_allowable,
              cd.excess_sales_contract->>'$.sales_order_id' as excess_sales_order_id,
              cd.excess_sales_contract->>'$.quantity_delivered_on_allowable' AS excess_qty_on_allowable
            INTO @main_sales_order_id, @main_qty_on_allowable, @excess_sales_order_id, @excess_qty_on_allowable
            FROM logistics.customer_delivery cd 
            where cd.customer_delivery_id = ?;

            if cast(@main_sales_order_id as unsigned) > 0 and cast(@main_qty_on_allowable as unsigned) > 0 then
              insert into logistics.customer_delivery_trade_approval 
                (customer_delivery_id, sales_order_id, quantity, approved_by, date_approved)
              select customer_delivery_id, @main_sales_order_id as unsigned, @main_qty_on_allowable, ?, now()
              from logistics.customer_delivery cd 
              where customer_delivery_id = ?;
            end if;
            
            if cast(@excess_sales_order_id as unsigned) > 0 and cast(@excess_qty_on_allowable as unsigned) > 0 then
              insert into logistics.customer_delivery_trade_approval 
                (customer_delivery_id, sales_order_id, quantity, approved_by, date_approved)
              select customer_delivery_id, @excess_sales_order_id as unsigned, @excess_qty_on_allowable, ?, now()
              from logistics.customer_delivery cd 
              where customer_delivery_id = ?;
            end if;
            `;

      await db.query(qry, [customer_delivery_id, approved_by, customer_delivery_id, customer_delivery_id, approved_by, customer_delivery_id, approved_by, customer_delivery_id]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveVerifiedATW: async (req, response, next) => {
    try {
      const { customer_delivery_id, verified_by } = req.body;

      const qry = `
            update logistics.customer_delivery set is_verified = 1, verified_by = ?, verified_date = now() where customer_delivery_id = ?;

            set @task5_id = null;
            SELECT atw_status_id INTO @task5_id FROM logistics.master_atw_status WHERE status_order = 5;
            insert INTO logistics.customer_delivery_timeline (customer_delivery_id, atw_status_id, end_date, end_by)
            VALUES (?, @task5_id, now(), ?)
            ON DUPLICATE KEY UPDATE
                end_date = now(),
                end_by = ?; 
            `;

      const res = await db.query(qry, [verified_by, customer_delivery_id, customer_delivery_id, verified_by, verified_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveATWTimelineTask: async (req, response, next) => {
    try {
      const { customer_delivery_id, atw_status_id, by, is_start } = req.body;

      const sql = require('../../../sql-query-generator');

      const fields = {
        customer_delivery_id,
        atw_status_id,
        [is_start ? 'start_by' : 'end_by']: by,
        [is_start ? 'start_date' : 'end_date']: ''
      }
      const qry = sql.insertOnDuplicateUpdate('logistics.customer_delivery_status_timeline', fields, {
        [is_start ? 'start_date' : 'end_date']: 'now()'
      })

      await db.query(qry.text, qry.values);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveATWTimelineRemarks: async (req, response, next) => {
    try {
      const { customer_delivery_id, atw_status_id, remarks, by } = req.body;
      const qry = `
      insert into logistics.customer_delivery_timeline_remarks (customer_delivery_id, atw_status_id, remarks, entered_by)
      values (?, ?, ?, ?)
      `;

      await db.query(qry, [customer_delivery_id, atw_status_id, remarks, by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetATWTimeline: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const qry = `CALL logistics.sp_atw_timeline(?)`

      const res = await db.query(qry, [customer_delivery_id]);

      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetDeliveryNoteMasterTables: async (request, response, next) => {
    try {
      const qry = `
            SELECT bin_to_uuid(business_uuid,1) AS business_uuid, business_name FROM logistics.business_names;
            `
      const res = await db.query(qry);
      return response.json({ business: res });
    } catch (err) {
      next(err);
    }
  },
  downloadDeliveryNote: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();

      const qry = ` 
            SELECT 
                cd.delivery_note_no, 
                so.contract AS sales_order_no, 
                logistics.fn_display_date(cd.delivery_date) AS delivery_date,
                cd.customer as deliver_to,
                sl.site_location as address, 
                p.description AS product,
                UPPER(u.abbreviation) AS uom,
                FORMAT(IFNULL(cd.dn_quantity, cd.dr_quantity), 0) AS quantity,
                bn.business_name,
                dn.delivery_note_no,
                GROUP_CONCAT(s.seal_no SEPARATOR ', ') AS seal_nos,
                ifnull(d.name,cd.driver_id) as driver,
                IFNULL(pn.plate_number, cd.tractor_plate_number_id) AS plate_no,
                cd.cdi_remarks as remarks
            FROM logistics.customer_delivery cd
            INNER JOIN logistics.delivery_notes dn ON cd.delivery_note_no = dn.delivery_note_no
            inner JOIN logistics.business_names bn ON bn.business_uuid = dn.business_uuid
            inner JOIN logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            inner JOIN logistics.vw_products_and_finished_products p ON so.product_id = p.product_id
            inner JOIN logistics.uom u ON so.uom_id = u.uom_id
            LEFT JOIN archem_master.customer_site_locations sl ON sl.site_location_uuid_text = cd.site_location_id
            left join logistics.seals_usage su on su.customer_delivery_id = cd.customer_delivery_id
            left join logistics.seals s on s.seal_id = su.seal_id
--             LEFT JOIN logistics.seals s ON JSON_SEARCH(cd.seal_no, 'one', CAST(s.seal_id AS json), '$')
            left JOIN logistics.drivers d ON cd.driver_id = d.driver_id
            LEFT JOIN logistics.plate_numbers pn ON cd.tractor_plate_number_id = pn.plate_number_id
            
            WHERE cd.customer_delivery_id = ?;
            `;

      const res = await db.query(qry, [customer_delivery_id]);
      const details = res[0];

      const file = __dirname + `/templates/delivery_note_${details?.business_name === 'KAZEL TRADING' ? 'kazel' : 'archem'}.xlsx`;

      workbook = await workbook.xlsx.readFile(file);
      let worksheet = workbook.getWorksheet('Template');
      worksheet.getCell("B11").value = details.deliver_to;
      worksheet.getCell("B12").value = details.address;
      worksheet.getCell("G11").value = details.delivery_note_no;
      worksheet.getCell("G14").value = details.delivery_date || '';

      worksheet.getCell("A17").value = details.seal_nos || '';
      worksheet.getCell("F17").value = details.plate_no || '';
      worksheet.getCell("A24").value = details.product;
      worksheet.getCell("F24").value = details.uom;
      worksheet.getCell("G24").value = details.quantity;
      worksheet.getCell("A33").value = details.remarks;

      worksheet.getCell("A42").value = details.driver;

      // // response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
      // // response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      // // response.setHeader("Content-Disposition", `attachment; filename=${details.delivery_note_no}.xlsx`);
      // // workbook.xlsx.write(response).then(function () { response.end(); });
      const filename = `${details.delivery_note_no}.pdf`;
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
  getSalesOrderSalesContractFieldsToShow: async (request, response, next) => {
    try {
      const { sales_order_id } = request.query;
      const qry = ` 
            SELECT atwf.atw_field_name, atwf.same_value_with_atw_field_name, atwf.atw_field_uom_id, atwf.same_value_with_atw_field_uom_id, UPPER(u.abbreviation) as uom_name
            FROM logistics.sales_order so
            INNER JOIN purchasing.sales_contract sc on so.purchasing_purchase_order_id = sc.sales_contract_id 
            INNER JOIN purchasing.sales_contract_atw_fields atwf ON sc.sales_contract_id = atwf.sales_contract_id
            LEFT JOIN logistics.uom u on atwf.atw_field_uom_id = u.uom_id
            WHERE so.sales_order_id = ?
            `;

      const res = await db.query(qry, [sales_order_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveNewDeliveryNote: async (req, response, next) => {
    let conn = null;
    try {
      let params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      const qryUpdate = `
            UPDATE logistics.sequence_table SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE sequence_name = 'delivery_note';
            SELECT CONCAT('CDI-', LPAD((LAST_INSERT_ID() + 1), 4, 0)) as delivery_note_no; 
            `;

      const res = await conn.query(qryUpdate);
      params.delivery_note_no = res[0][1][0].delivery_note_no;

      const qry = sql.replaceInto('logistics.delivery_notes', params, {
        business_uuid: Uuid_To_Bin(params.business_uuid)
      });

      await db.query(qry.text, qry.values);

      await conn.commit();
      await conn.release();
      return response.json({ delivery_note_no: params.delivery_note_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveNewDeliveryNoteOld: async (req, response, next) => {
    try {
      const params = req.body; //{ delivery_note_no, delivery_to, address, attention_to, remarks, delivered_by, entered_by }

      const sql = require('../../../sql-query-generator');
      const qry = sql.replaceInto('logistics.delivery_notes', params);


      await db.query(qry.text, qry.values);

      return response.json({ delivery_note_no: params.delivery_note_no });
    } catch (err) {
      next(err);
    }
  },
  GetOpenPMSNo: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const qry = `
            select pws_id, control_no from archem.pws where movement_type_id = 6 and is_cancelled = 0 and customer_delivery_id is null or customer_delivery_id = ? 
            `;

      const res = await db.query(qry, [customer_delivery_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveNewPmsNo: async (req, response, next) => {
    let conn = null;
    try {
      const { entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const qry = `
            SELECT NULL, NULL INTO @pws_id, @control_no;
            INSERT INTO archem.pws (movement_type_id, pws_id, entered_by, movement_date, date_entered)
            VALUES (6, null, ?, CURRENT_DATE(), now());
            
            SELECT LAST_INSERT_ID() INTO @pws_id;

            INSERT INTO pws_control_no (pws_id) VALUES (@pws_id);
            SELECT LAST_INSERT_ID() INTO @control_no;

            UPDATE archem.pws set control_no = @control_no where pws_id = @pws_id;
            SELECT @control_no as control_no;
            `;

      const res = await conn.query(qry, [entered_by])
      await conn.commit();
      await conn.release();
      return response.json({ control_no: res[0][6][0].control_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  getOpenDeliveryNotes: async (request, response, next) => {
    try {
      const { customer_delivery_id } = request.query;
      const qry = `
            SELECT dn.delivery_note_no, dn.remarks as cdi_remarks
            FROM logistics.delivery_notes dn 
            LEFT JOIN logistics.customer_delivery cd ON dn.delivery_note_no = cd.delivery_note_no and cd.customer_delivery_id <> ?
            WHERE cd.customer_delivery_id is null 
            `
      const res = await db.query(qry, [customer_delivery_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveCustomerDelivery: async (request, response, next) => {
    let conn = null;
    try {
      const params = request.body;
      conn = await db.connection();
      await conn.beginTransaction();
      const utilCD = require('../../_functions/logistics/customerdelivery');

      let _details = JSON.parse(JSON.stringify(params));

      _details = utilCD.SetToNullEmptyFields({ details: _details });
      let _cleanCD = utilCD.RemoveExtraFields({ details: _details });

      // SAVE MAIN CD
      _cleanCD.seal_no = JSON.stringify(params.seal_no);// JSON.stringify((params.seal_no || '').split(','));
      _cleanCD.customer_delivery_id = params.customer_delivery_id;
      _cleanCD.sales_order_id = params.sales_order_id;
      // _cleanCD.main_sales_order_id = params.sales_order_id;
      // _cleanCD.excess_sales_order_id = params.sales_order_id_2;
      // _cleanCD.quantity_delivered = (params.main_sales_contract.quantity_delivered + strToNumber(params.main_sales_contract.quantity_delivered_on_allowable));
      // _cleanCD.new_total_balance = Math.abs(params.main_sales_contract.new_balance);
      _cleanCD.dr_no = await utilCD.GetNewDrNo({ conn, details: _details, receipt_type_uuid: _details.receipt_type_uuid })

      // set is_cancelled = true if status = cancelled
      if (_cleanCD.status_id === 5 || _cleanCD.status_id === '5') {
        _cleanCD.is_cancelled = 1;
      }

      // get previous excess record
      const previousExcess = await utilCD.GetPreviousExcessDetailsAndDelete({ conn, main_customer_delivery_id: params.customer_delivery_id });
      const mainCustomerDeliveryId = await utilCD.SaveCustomerDelivery({ conn, details: _cleanCD, saveType: _details.save_atw_type });

      await utilCD.SaveTicketDetails({ conn, customer_delivery_id: mainCustomerDeliveryId, ticket_details: _details.ticket_details })
      await utilCD.SaveCustomerDeliverySeals({ conn, customer_delivery_id: mainCustomerDeliveryId, seals: params.seal_no })

      const mainAtwNo = await utilCD.GetNewAtwNoForMain({ conn, customer_delivery_id: mainCustomerDeliveryId, sales_order_id: params.sales_order_id, atw_total_reserve: params.atw_total_reserve, is_editing: params.customer_delivery_id !== -1, atw_no: params.atw_no });
      await utilCD.UpdateAtwNo({ conn, atw_no: mainAtwNo, customer_delivery_id: mainCustomerDeliveryId });
      await utilCD.UpdateSalesOrderBalance({ conn, sales_order_id: params.sales_order_id });

      if ((!isEmptyNullOrUndefined(params.excess_sales_order_id) && params.excess_sales_order_id !== '-1' && params.excess_sales_order_id !== -1 && strToNumber(params.excess_sales_contract.quantity_delivered) > 0)) {
        // SAVE EXCESS CD
        _cleanCD.customer_delivery_id = params.excess_on_customer_delivery_id;
        _cleanCD.qty_delivered = params.excess_sales_contract.quantity_delivered;

        // retain main sales order id and excess sales order id
        _cleanCD.sales_order_id = params.excess_sales_order_id;
        _cleanCD.excess_sales_order_id = params.excess_sales_order_id;

        // values should be the excess / additional sales contract
        // _cleanCD.sales_order_id = params.sales_order_id_2;
        // _cleanCD.quantity_delivered = params.excess_sales_contract.quantity_delivered;
        // _cleanCD.new_total_balance = Math.abs(params.excess_sales_contract.new_balance);

        const excessCustomerDeliveryId = await utilCD.SaveCustomerDelivery({ conn, details: _cleanCD });
        await utilCD.UpdateAtwNo({ conn, atw_no: mainAtwNo, customer_delivery_id: excessCustomerDeliveryId });
        await utilCD.UpdateCustomerDeliveryIds({ conn, main_customer_delivery_id: mainCustomerDeliveryId, excess_customer_delivery_id: excessCustomerDeliveryId });
        await utilCD.UpdateSalesOrderBalance({ conn, sales_order_id: params.excess_sales_order_id });
      }

      if (previousExcess.excess_sales_order_id && previousExcess.excess_sales_order_id !== params.excess_sales_order_id) {
        await utilCD.UpdateSalesOrderBalance({ conn, sales_order_id: previousExcess.excess_sales_order_id });
      }

      // backload
      // if (strToNumber(_cleanCD.status_id) === 3) {
      //     await utilCD.SaveCustomerDeliveryBackload({ conn, customerDeliveryId: mainCustomerDeliveryId });
      // }
      if (_cleanCD.customer_delivery_id === -1) {
        const urlId = await GenerateUniqueId({ type: 'ATW' });
        const qry = 'update logistics.customer_delivery set tiny_url = ? where customer_delivery_id = ?';
        await conn.query(qry, [urlId, mainCustomerDeliveryId])
      }
      await conn.commit();
      await conn.release();

      if (
        (!isEmptyNullOrUndefined(params.main_sales_contract?.quantity_delivered_on_allowable) && strToNumber(params.main_sales_contract?.quantity_delivered_on_allowable) > 0)
        ||
        (!isEmptyNullOrUndefined(params.excess_sales_contract?.quantity_delivered_on_allowable) && strToNumber(params.excess_sales_contract?.quantity_delivered_on_allowable) > 0)
      ) {
        utilCD.SendEmailToTraderApprover({ customer_delivery_id: mainCustomerDeliveryId });
      }
      response.json({ atw_no: mainAtwNo, customer_delivery_id: mainCustomerDeliveryId });

      // response.write(JSON.stringify({ atw_no: mainAtwNo }));
      // response.write(JSON.stringify({ atw_no: 'mainAtwNo' }));
      // response.end();
    } catch (error) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(error);
    }
  },
}