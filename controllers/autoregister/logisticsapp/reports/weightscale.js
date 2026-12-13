const multer = require("multer");
const { IsEmptyOrNullOrUndefined, JsonArrayToBatchInsertQuery } = require("../../../../utils");
const db = require('../../../../database');
const maxSize = 2 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const config = require('config');
    const fs = require('fs');

    const _dir = config.get('weight_scale_temp_directory');
    fs.mkdirSync(_dir, { recursive: true });
    cb(null, _dir);
  },
  filename: (req, file, cb) => {
    const ext = (file.originalname.substring(file.originalname.length - 4) === '.xls' ? '.xls' : '.xlsx')
    cb(null, Date.now() + '-' + ext);
  },
});
const uploadWeightScale = multer({ storage: storage, })

module.exports = {
  GetAllPlants: async (request, response, next) => {
    try {
      const qry = `select ap.plant_id, plant_name FROM archem_system.archem_plants ap;`

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetWeightScaleReport: async (request, response, next) => {
    try {
      const { filter, plant_id } = request.query;
      const qry = `
          WITH cte_weight_scale AS
          (
              SELECT 
                a.weight_scale_id, a.receipt_no * 1 as receipt_no,
                a.time_in, a.time_out, a.plate_no, a.client, a.commodity, a.dr_no, a.gross, a.tare, a.net, a.driver, a.weigher_out
              FROM logistics.weight_scale_monitoring a
              where plant_id = ${plant_id}
              ${filter && `and ${filter}`}
          ), cte_atw AS 
          (
            SELECT a.*,  cd.final_quantity_for_billing, cd.atw_no AS source_atw_atl_ito, cd.pms_no, cd.entered_by, b.net as ticket_net
              FROM cte_weight_scale a
              inner join logistics.customer_delivery_ticket_details b on b.ticket_no_is_numeric = 1 and a.receipt_no = (b.ticket_no * 1) 
              INNER join logistics.customer_delivery cd on b.customer_delivery_id = cd.customer_delivery_id AND cd.is_cancelled = 0
              WHERE cd.date_entered >= '2024-01-01'
          ), cte_atl AS
          (
              SELECT a.*, null as final_quantity_for_billing, atl.atl_no AS source_atw_atl_ito, atl.pms_no, atl.entered_by, atl.weighing_info_net as ticket_net
              FROM cte_weight_scale a 
              inner join logistics.atl atl ON atl.weighing_info_ticket_no = a.receipt_no --  sm.ticket_no_is_numeric = 1 AND a.receipt_no = sm.ticket_no * 1 
              WHERE atl.created_date >= '2024-01-01'
          ), cte_atw_atl AS
          (
              select * from cte_atw 
              union ALL 
              select * FROM cte_atl
          ), cte_duplicate_receipt_nos AS 
          (
              SELECT a.receipt_no, count(*) AS total_count
              from cte_atw_atl a 
              group by a.receipt_no
              having count(*)> 1
          )

          SELECT a.receipt_no, a.time_in, a.time_out, a.plate_no, a.client, a.commodity, a.gross, a.tare, a.net, 
              b.ticket_net AS qty, 
              ifnull(b.ticket_net, 0) - a.net AS weight_diff,
              b.source_atw_atl_ito,
              b.pms_no,
              CASE WHEN c.receipt_no is null then 0 ELSE 1 end AS is_with_duplicate,
              u.full_name as weigher_out,
              a.remarks,
              a.weight_scale_id,
              u2.full_name as remarks_edited_by,
              a.remarks_edited_datetime
          from logistics.weight_scale_monitoring a 
          left JOIN cte_atw_atl b ON a.weight_scale_id = b.weight_scale_id
          left JOIN cte_duplicate_receipt_nos c on a.receipt_no = c.receipt_no
          left join archem_system.users u on u.user_id = b.entered_by
          left join archem_system.users u2 on u2.user_id = a.remarks_edited_by
          where plant_id = ${plant_id}
          ${filter && `and ${filter}`}
          order BY a.receipt_no
          `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveWeightReportRemarks: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records, entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const qry = `
      update logistics.weight_scale_monitoring set
        remarks = ?,
        remarks_edited_by = ?,
        remarks_edited_datetime = now()
      where weight_scale_id = ?; 
      `
      for (const change of changed_records) {
        const params = [change.remarks, entered_by, change.weight_scale_id];
        await conn.query(qry, params);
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
  SaveUploadedWeighReport: async (req, response, next) => {
    let conn = null;
    try {
      const { details, plant } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      let i, j, detail, chunk = 100;
      for (i = 0, j = details.length; i < j; i += chunk) {
        detail = details.slice(i, i + chunk);
        const qry = JsonArrayToBatchInsertQuery({ tableName: 'logistics.weight_scale_monitoring', jsonData: detail, functions: { weight_scale_id: `logistics.snowflake_id()` }, deleteOldWhereColumn: 'receipt_no' })
        await conn.query(qry.delete)
        await conn.query(qry.sql)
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
  UploadWeightScale: [uploadWeightScale.any(), async (request, response, next) => {
    const { files } = request;
    const Excel = require('exceljs');
    let workbook = new Excel.Workbook();
    workbook = await workbook.xlsx.readFile(files[0].path);
    // let worksheetTemplateFound = false;
    // workbook.eachSheet((ws, sheetId) => {
    //   if (ws.name.toLowerCase() === 'sheet1') {
    //     worksheetTemplateFound = true;
    //   }
    // });
    let worksheet = workbook.getWorksheet('Sheet1');
    let rows = []

    let ctr = 15, eof = false;
    do {
      ctr++;
      let receipt = worksheet.getCell(`A${ctr}`).value;
      let total = worksheet.getCell(`M${ctr}`).value;
      eof = total === 'TOTAL:';
      if (IsEmptyOrNullOrUndefined(receipt)) continue;

      let time_in = worksheet.getCell(`C${ctr}`).value;
      let time_out = worksheet.getCell(`F${ctr}`).value;
      let plate_no = worksheet.getCell(`H${ctr}`).value;
      let client = worksheet.getCell(`J${ctr}`).value;
      let commodity = worksheet.getCell(`L${ctr}`).value;
      let dr_no = worksheet.getCell(`O${ctr}`).value;
      let gross = worksheet.getCell(`Q${ctr}`).value;
      let tare = worksheet.getCell(`R${ctr}`).value;
      let net = worksheet.getCell(`T${ctr}`).value;
      let driver = worksheet.getCell(`V${ctr}`).value;
      let weigher_out = worksheet.getCell(`Y${ctr}`).value;

      rows.push({ time_in, time_out, plate_no, client, commodity, dr_no, gross, tare, net, driver, weigher_out })

    } while (!eof && ctr < 10000);
    return response.send(rows)
  }]
}

