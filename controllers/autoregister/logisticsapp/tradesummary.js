const db = require('../../../database');
const { IsEmptyNullOrUndefined, NullIfEmpty } = require('../../../helpers/utils');
const { strToNumber } = require('../../../utils');
const { GenerateSnowFlakeFromDB } = require('../../../utils/utils');

module.exports = {
  SaveTradePositionCompute: async (req, response, next) => {
    try {
      const { report_date } = req.body;

      const qry = `call trade_summary.sp_trading_dashboard_generate_report(?)`

      const res = await db.query(qry, [report_date]);

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetTradingDashboardReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const qryCategory = `SELECT report_category_id, report_name from trade_summary.trading_dashboard_categories tdc order by report_category_id;`

      const resCategory = await db.query(qryCategory)

      const qry = `CALL trade_summary.sp_trading_dashboard_report(?);
          `

      const resReports = await db.query(qry, [report_date])

      const sales = resReports[0];
      const purchase = resReports[1];
      const position = resReports[2];

      return response.json({
        categories: resCategory,
        sales,
        purchase,
        position
      });
    } catch (err) {
      next(err);
    }
  },
  GetTradingPositionManufacturingBiodisel: async (request, response, next) => {
    try {
      const { report_date } = request.query;


      const res = await db.query(`CALL trade_summary.sp_trade_report_sales(?)`, [report_date]);
      const resP = await db.query(`CALL trade_summary.sp_trade_report_purchases(?)`, [report_date]);

      const biodiesel = strToNumber(resP[0]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[0]?.find(r => r.show_order === 0)?.quantity);
      const distilled = strToNumber(resP[1]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[1]?.find(r => r.show_order === 0)?.quantity);
      const methanol = strToNumber(resP[2]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[2]?.find(r => r.show_order === 0)?.quantity);
      const ona = strToNumber(resP[3]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[3]?.find(r => r.show_order === 0)?.quantity);
      const glycerin = strToNumber(resP[4]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[4]?.find(r => r.show_order === 0)?.quantity);
      const acidoil = strToNumber(resP[5]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[5]?.find(r => r.show_order === 0)?.quantity);
      const cfad = strToNumber(resP[6]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[6]?.find(r => r.show_order === 0)?.quantity);
      const palmstrein = strToNumber(resP[7]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[7]?.find(r => r.show_order === 0)?.quantity);
      const cochin = strToNumber(resP[8]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[8]?.find(r => r.show_order === 0)?.quantity);
      const rbdcno = strToNumber(resP[9]?.find(r => r.show_order === 0)?.quantity) - strToNumber(res[9]?.find(r => r.show_order === 0)?.quantity);

      const glyExpected = (((strToNumber(res[0]?.find(r => r.show_order === 0)?.quantity) + strToNumber(res[1]?.find(r => r.show_order === 0)?.quantity)) * 0.135)).toFixed(0);
      const glycerinRows = [...resP[4], { supplier: 'Expected Production', quantity: glyExpected }]

      return response.json({
        sales: {
          biodiesel: res[0],
          distilled: res[1],
          methanol: res[2],
          ona: res[3],
          glycerin: res[4],
          acidoil: res[5],
          cfad: res[6],
          palmstrein: res[7],
          cochin: res[8],
          rbdcno: res[9]
        },
        purchases: {
          biodiesel: resP[0],
          distilled: resP[1],
          methanol: resP[2],
          ona: resP[3],
          glycerin: glycerinRows, // resP[4],
          acidoil: resP[5],
          cfad: resP[6],
          palmstrein: resP[7],
          cochin: resP[8],
          rbdcno: resP[9]
        },
        position: {
          biodiesel: {
            val: Math.abs(biodiesel),
            desc: strToNumber(biodiesel) > 0 ? "LONG" : strToNumber(biodiesel) < 0 ? "SHORT" : ""
          },
          distilled: {
            val: Math.abs(distilled),
            desc: strToNumber(distilled) > 0 ? "LONG" : strToNumber(distilled) < 0 ? "SHORT" : ""
          },
          methanol: {
            val: Math.abs(methanol),
            desc: strToNumber(methanol) > 0 ? "LONG" : strToNumber(methanol) < 0 ? "SHORT" : ""
          },
          ona: {
            val: Math.abs(ona),
            desc: strToNumber(ona) > 0 ? "LONG" : strToNumber(ona) < 0 ? "SHORT" : ""
          },
          glycerin: {
            val: Math.abs(glycerin),
            desc: strToNumber(glycerin) > 0 ? "LONG" : strToNumber(glycerin) < 0 ? "SHORT" : ""
          },
          acidoil: {
            val: Math.abs(acidoil),
            desc: strToNumber(acidoil) > 0 ? "LONG" : strToNumber(acidoil) < 0 ? "SHORT" : ""
          },
          cfad: {
            val: Math.abs(cfad),
            desc: strToNumber(cfad) > 0 ? "LONG" : strToNumber(cfad) < 0 ? "SHORT" : ""
          },
          palmstrein: {
            val: Math.abs(palmstrein),
            desc: strToNumber(palmstrein) > 0 ? "LONG" : strToNumber(palmstrein) < 0 ? "SHORT" : ""
          },
          cochin: {
            val: Math.abs(cochin),
            desc: strToNumber(cochin) > 0 ? "LONG" : strToNumber(cochin) < 0 ? "SHORT" : ""
          },
          rbdcno: {
            val: Math.abs(rbdcno),
            desc: strToNumber(rbdcno) > 0 ? "LONG" : strToNumber(rbdcno) < 0 ? "SHORT" : ""
          },
        }
      });
    } catch (err) {
      next(err);
    }
  },
  SaveTradePositionDistilledReportConfig: async (req, response, next) => {
    let conn = null;
    try {
      const { changes } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      for (const change of changes) {
        const { report_category_id } = change;
        await conn.query('delete from trade_summary.report_trade_position_category_products where report_category_id = ? and is_sales = 1', [report_category_id]);
        for (const fp of change.finished_product_ids) {
          await conn.query(`
                insert into trade_summary.report_trade_position_category_products
                  (is_sales, report_category_id,product_id)
                values (1,?,?)
                `, [report_category_id, fp])
        }

        await conn.query('delete from trade_summary.report_trade_position_category_products where report_category_id = ? and is_sales = 0', [report_category_id]);
        for (const fp of change.raw_material_product_ids) {
          await conn.query(`
                insert into trade_summary.report_trade_position_category_products
                  (is_sales, report_category_id,product_id)
                values (0,?,?)
                `, [report_category_id, fp])
        }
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
  TradePositionMasterTablesDistilled: async (request, response, next) => {
    try {
      const qry = `
          SELECT 
    finished_product_id, finished_product_code,  concat(finished_product_code, ' - ', finished_product_name) as finished_product_name
from archem_master.finished_products 
WHERE is_cancelled = 0
order by finished_product_code;

select raw_material_id, raw_material_name as raw_material_code, concat(raw_material_name, ' - ', raw_material_code) as raw_material_name FROM archem_master.raw_materials where is_cancelled = 0 order by raw_material_code;

select a.*, x.finished_product_codes, y.raw_material_product_codes
FROM trade_summary.report_trade_position_categories a
left JOIN 
( 
    select 
        a.report_category_id,
        GROUP_CONCAT(fp.finished_product_code SEPARATOR '\n') AS finished_product_codes
    FROM trade_summary.report_trade_position_category_products  a
    inner JOIN archem_master.finished_products fp on a.product_id = fp.finished_product_id
    where is_sales = 1
    group BY a.report_category_id
) x on a.report_category_id = x.report_category_id
left JOIN 
(

    select 
        a.report_category_id,
        GROUP_CONCAT(rm.raw_material_name SEPARATOR '\n') AS raw_material_product_codes
    FROM trade_summary.report_trade_position_category_products  a
    inner JOIN archem_master.raw_materials rm on a.product_id = rm.raw_material_id
    where is_sales = 0
    group BY a.report_category_id
) y ON a.report_category_id = y.report_category_id;
          `

      const res = await db.query(qry);
      return response.json({
        finished_products: res[0],
        raw_materials: res[1],
        report_config: res[2]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveReportConfig: async (req, response, next) => {
    let conn = null;
    try {
      const { changes, deleted } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator') //require('../../../sql-query-generator');

      await conn.query(`update archem_master.product_group_reorder_point set is_cancelled = 1`);
      for (const change of changes) {
        let product_group_id = change.product_group_id;
        if ((product_group_id || '').toString().indexOf('-') > -1) {
          product_group_id = await GenerateSnowFlakeFromDB({ conn })
        }

        const qry = sql.insertOnDuplicateUpdate("archem_master.product_group_reorder_point", { product_group_name: change.product_group_name, product_group_id, is_cancelled: 0 })

        await conn.query(qry.text, qry.values);

        await conn.query('delete from archem_master.product_group_reorder_point_finished_products where product_group_id = ?', [product_group_id]);
        for (const fp of change.finished_product_ids) {
          await conn.query(`
                insert into archem_master.product_group_reorder_point_finished_products
                  (product_group_fp_id,product_group_id, finished_product_id)
                values (logistics.snowflake_id(),?,?)
                `, [product_group_id, fp])
        }

        await conn.query('delete from archem_master.product_group_reorder_point_raw_mats where product_group_id = ?', [product_group_id]);
        for (const rm of change.raw_material_product_ids) {
          await conn.query(`
                insert into archem_master.product_group_reorder_point_raw_mats 
                  (product_group_raw_mats_id,product_group_id, raw_material_id)
                values (logistics.snowflake_id(),?,?)
                `, [product_group_id, rm])
        }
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
  ReorderingPoint: async (request, response, next) => {
    try {
      const qry = `call logistics.sp_trade_summary_reordering_point();`

      const res = await db.query(qry);
      return response.json(res[1]);
    } catch (err) {
      next(err);
    }
  },
  SaveReorderPointDaysUsage: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      await conn.query('delete from logistics.reorder_point');
      for (const param of params) {
        const qry = `
        INSERT INTO logistics.reorder_point
        (
          product_group_id ,reordering_days ,percent_usage
        )
          values (?, ?, ?)
        `
        const qryParams = [param.product_group_id, NullIfEmpty(param.reordering_days), NullIfEmpty(param.percent_usage)]
        await conn.query(qry, qryParams);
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
  SaveReorderPointTargetDays: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      await conn.query('delete from logistics.reorder_point_target_production');
      for (const param of params) {
        const target_production_id = (param.target_production_id || '').toString().indexOf('-') > -1 ? await GenerateSnowFlakeFromDB({ conn }) : param.target_production_id;
        const qry = `
        INSERT INTO logistics.reorder_point_target_production
        (
          target_production_id ,product_code ,product_code_id ,product_code_item_details ,target_quantity
        )
        values (?, ?, ?, ?, ?)
        `

        const qryParams = [target_production_id, param.product_code, NullIfEmpty(param.product_code_id), JSON.stringify(param.product_code_item_details), NullIfEmpty(param.target_quantity)]
        await conn.query(qry, qryParams)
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
  MasterTableReorderPoint: async (request, response, next) => {
    try {
      const qry = `  
          SELECT rm.raw_material_id, concat(rm.raw_material_name, ' - ', rm.raw_material_code) AS raw_material_code, rm.raw_material_name, rm.raw_material_code AS orig_raw_material_code, 'Raw Materials' AS category
          from archem_master.raw_materials rm
          WHERE rm.is_cancelled = 0
          union all
          SELECT 
            finished_product_id, finished_product_code,  concat(finished_product_code, ' - ', finished_product_name) as finished_product_name, finished_product_code as orig_finished_product_code, 'Finished Products' AS category
        from archem_master.finished_products 
        WHERE is_cancelled = 0
          order by raw_material_code;

          SELECT pg.product_group_id, pg.product_group_name, rp.reordering_days, rp.percent_usage
          FROM archem_master.product_group_reorder_point pg 
          left JOIN logistics.reorder_point rp ON pg.product_group_id = rp.product_group_id
          WHERE pg.is_cancelled = 0
          order by pg.product_group_name;

          SELECT 
              a.target_production_id, a.product_code, a.product_code_id, a.product_code_item_details, a.target_quantity
          from logistics.reorder_point_target_production a
          order by a.product_code;

SELECT 
    pg.product_group_id, 
    pg.product_group_name, 
    f.finished_product_codes,
    r.raw_material_product_codes 
FROM archem_master.product_group_reorder_point  pg
left JOIN 
(
    SELECT fpg.product_group_id, GROUP_CONCAT(fp.finished_product_code SEPARATOR '\n') AS finished_product_codes
    FROM archem_master.product_group_reorder_point_finished_products fpg -- on pg.product_group_id = fpg.product_group_id
    left JOIN archem_master.finished_products fp on fp.finished_product_id = fpg.finished_product_id
    group BY fpg.product_group_id
) f ON f.product_group_id = pg.product_group_id
left join 
(
    SELECT rmg.product_group_id, GROUP_CONCAT(rm.raw_material_name SEPARATOR '\n') AS raw_material_product_codes
    FROM archem_master.product_group_reorder_point_raw_mats rmg -- on pg.product_group_id = rmg.product_group_id
    left join archem_master.raw_materials rm ON rm.raw_material_id = rmg.raw_material_id
    group BY rmg.product_group_id
) r ON r.product_group_id = pg.product_group_id 
where pg.is_cancelled = 0
order by product_group_name;

SELECT 
    finished_product_id, finished_product_code,  concat(finished_product_code, ' - ', finished_product_name) as finished_product_name
from archem_master.finished_products 
WHERE is_cancelled = 0
order by finished_product_code;

select raw_material_id, raw_material_name as raw_material_code, concat(raw_material_name, ' - ', raw_material_code) as raw_material_name FROM archem_master.raw_materials where is_cancelled = 0 order by raw_material_code;
          `

      const res = await db.query(qry);
      return response.json({
        products: res[0],
        reordering: res[1],
        targets: res[2],
        product_groups: res[3],
        finished_products: res[4],
        raw_materials: res[5]
      });
    } catch (err) {
      next(err);
    }
  },
  EndingInventoryReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const res = await db.query('call archem.sp_trade_summary_ending_inventory(?)', [report_date])
      return response.json({
        raw_materials: res[0],
        wip: res[1],
        finished_products: res[2]
      });
    } catch (err) {
      next(err);
    }
  },
  DailyProductionReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const res = await db.query('call archem.sp_trade_summary_daily_production_report(?)', [report_date])
      return response.json(res[2]);
    } catch (err) {
      next(err);
    }
  },
  SaveReportProductMapping: async (req, response, next) => {
    let conn = null;
    try {
      const { changes } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      for (const change of changes) {
        const products = change.product.split(' / ');
        await conn.query('delete from logistics.master_trade_summary_report_products where report_id = ?', [change.report_id])
        for (const product of products) {
          await conn.query(`
            insert into logistics.master_trade_summary_report_products (report_id, product_id)
            select ${change.report_id}, product_id
            from logistics.vw_raw_mats_finished_products 
            WHERE description = ? and is_cancelled = 0;
            `, [product])
        }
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
  ReportProductMapping: async (request, response, next) => {
    try {
      const qry = `
        select product_id, description, product_category from logistics.vw_raw_mats_finished_products where is_cancelled = 0  order by description;
        `
      const res = await db.query(qry);
      return response.json({
        products: res
      });
    } catch (err) {
      next(err);
    }
  },
  ReportProductMappingList: async (request, response, next) => {
    try {
      const qry = `
        SELECT a.report_id, a.report_name, GROUP_CONCAT(p.description SEPARATOR ' / ') AS product
        FROM logistics.master_trade_summary_reports a
        left join logistics.master_trade_summary_report_products b on a.report_id = b.report_id
        left join logistics.vw_products p ON b.product_id = p.product_id
        group BY a.report_id, a.report_name
        `
      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  OpenQuantityReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetOpenQuantityReport({ report_date })
      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  OpenQuantityReportExport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetOpenQuantityReport({ report_date })

      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();
      let ws = workbook.addWorksheet('Report')

      // SALES
      ws.getCell("A2").value = "Open Quantity Sales";
      ws.getCell("A3").value = "Product";
      ws.getCell("B3").value = "Customer";
      ws.getCell("C3").value = "Contract Balance";

      let rowCtr = 4;
      details.sales.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.customer;
        ws.getCell(`C${rowCtr}`).value = row.contract_balance;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "Total per Product";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "Contract Balance";

      details.sales_summary.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.contract_balance;
        rowCtr++;
      });


      // PURCHASE
      ws.getCell("F2").value = "Open Quantity Purchases";
      ws.getCell("F3").value = "Product";
      ws.getCell("G3").value = "Supplier";
      ws.getCell("H3").value = "Contract Balance";

      rowCtr = 4;
      details.purchase.forEach(row => {
        ws.getCell(`F${rowCtr}`).value = row.product;
        ws.getCell(`G${rowCtr}`).value = row.supplier;
        ws.getCell(`H${rowCtr}`).value = row.contract_balance;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`F${rowCtr}`).value = "Total per Product";

      rowCtr++;
      ws.getCell(`F${rowCtr}`).value = "Product";
      ws.getCell(`G${rowCtr}`).value = "Contract Balance";

      details.purchase_summary.forEach(row => {
        ws.getCell(`F${rowCtr}`).value = row.product;
        ws.getCell(`G${rowCtr}`).value = row.contract_balance;
        rowCtr++;
      });


      response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
      response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      response.setHeader("Content-Disposition", "attachment; filename=OpenQuantity.xlsx");
      return workbook.xlsx.write(response).then(function () { response.end(); })
    } catch (err) {
      next(err);
    }
  },
  DailySalesReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetDailySalesReport({ report_date })
      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  DailySalesReportExport: async (request, response, next) => {
    try {
      const { report_date } = request.query;
      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetDailySalesReport({ report_date })

      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();
      let ws = workbook.addWorksheet('Report')

      ws.getCell("A2").value = "1. New Sales";
      ws.getCell("A3").value = "Product";
      ws.getCell("B3").value = "Customer";
      ws.getCell("C3").value = "UOM";
      ws.getCell("D3").value = "Quantity";
      ws.getCell("E3").value = "Price";

      let rowCtr = 4;
      details.new_sales.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.customer;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        ws.getCell(`E${rowCtr}`).value = row.formatted_unit_price;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "2. Sales for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "Customer";
      ws.getCell(`C${rowCtr}`).value = "UOM";
      ws.getCell(`D${rowCtr}`).value = "Quantity";
      ws.getCell(`E${rowCtr}`).value = "Price";

      rowCtr++;
      details.sales_for_the_month.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.customer;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        ws.getCell(`E${rowCtr}`).value = row.formatted_unit_price;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "3. Quantity Sales Delivered for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "Customer";
      ws.getCell(`C${rowCtr}`).value = "UOM";
      ws.getCell(`D${rowCtr}`).value = "Month to Date";

      rowCtr++;
      details.delivery_sales_for_the_month.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.customer;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "4. Delivery Sales Report for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "UOM";
      ws.getCell(`C${rowCtr}`).value = "Quantity";

      rowCtr++;
      details.delivery_report.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.uom;
        ws.getCell(`C${rowCtr}`).value = row.quantity;
        rowCtr++;
      });

      response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
      response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      response.setHeader("Content-Disposition", "attachment; filename=DailSalesReport.xlsx");
      return workbook.xlsx.write(response).then(function () { response.end(); })

    } catch (err) {
      next(err);
    }
  },
  DailyPurchaseReportExport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetDailyPurchasesReport({ report_date })

      const Excel = require('exceljs');
      let workbook = new Excel.Workbook();
      let ws = workbook.addWorksheet('Report')

      ws.getCell("A2").value = "1. New Purchases";
      ws.getCell("A3").value = "Product";
      ws.getCell("B3").value = "Supplier";
      ws.getCell("C3").value = "UOM";
      ws.getCell("D3").value = "Quantity";
      ws.getCell("E3").value = "Price";

      let rowCtr = 4;
      details.new_purchases.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.supplier;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        ws.getCell(`E${rowCtr}`).value = row.formatted_unit_price;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "2. Purchases for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "Supplier";
      ws.getCell(`C${rowCtr}`).value = "UOM";
      ws.getCell(`D${rowCtr}`).value = "Quantity";
      ws.getCell(`E${rowCtr}`).value = "Price";

      rowCtr++;
      details.purchases_for_the_month.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.supplier;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        ws.getCell(`E${rowCtr}`).value = row.formatted_unit_price;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "3. Deliveries and Pick up from Supplier for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "Supplier";
      ws.getCell(`C${rowCtr}`).value = "UOM";
      ws.getCell(`D${rowCtr}`).value = "Month to Date";

      rowCtr++;
      details.deliveries_pickup.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.supplier;
        ws.getCell(`C${rowCtr}`).value = row.uom;
        ws.getCell(`D${rowCtr}`).value = row.quantity;
        rowCtr++;
      });

      rowCtr += 2
      ws.getCell(`A${rowCtr}`).value = "4. Delivery Purchase Report for the month";

      rowCtr++;
      ws.getCell(`A${rowCtr}`).value = "Product";
      ws.getCell(`B${rowCtr}`).value = "UOM";
      ws.getCell(`C${rowCtr}`).value = "Quantity";

      rowCtr++;
      details.delivery_report.forEach(row => {
        ws.getCell(`A${rowCtr}`).value = row.product;
        ws.getCell(`B${rowCtr}`).value = row.uom;
        ws.getCell(`C${rowCtr}`).value = row.quantity;
        rowCtr++;
      });

      response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
      response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      response.setHeader("Content-Disposition", "attachment; filename=DailyPurchasesReport.xlsx");
      return workbook.xlsx.write(response).then(function () { response.end(); })

    } catch (err) {
      next(err);
    }
  },
  DailyPurchaseReport: async (request, response, next) => {
    try {
      const { report_date } = request.query;

      const fn = require('../../_functions/logistics/tradesummary');
      const details = await fn.GetDailyPurchasesReport({ report_date })
      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardPurchasePerProduct: async (request, response, next) => {
    try {
      const qry = `call logistics.sp_trade_summary_dashboard_purchase()`

      const res = await db.query(qry);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardPurchasePerProductDetails: async (request, response, next) => {
    try {
      const { product_id } = request.query;
      const qry = `call logistics.sp_trade_summary_dashboard_purchase_details(?)`

      const res = await db.query(qry, [product_id]);
      const details = res[0].length > 0 ? res[0] : [{ customer: 'No Records to Show' }]
      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardSalesPerProductDetails: async (request, response, next) => {
    try {
      const { product_id } = request.query;
      const qry = `call logistics.sp_trade_summary_dashboard_sales_details(?)`

      const res = await db.query(qry, [product_id]);
      const details = res[0].length > 0 ? res[0] : [{ customer: 'No Records to Show' }]
      return response.json(details);
    } catch (err) {
      next(err);
    }
  },
  GetDashboardSalesPerProduct: async (request, response, next) => {
    try {
      const qry = `call logistics.sp_trade_summary_dashboard_sales()`

      const res = await db.query(qry);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  PreviewSalesContractPdf: async (request, response, next) => {
    try {
      const { uuid, noa_uuid } = request.query;

      const util = require('../../_functions/SalesContract');
      // const defDirectory = util.GetDefaultAttachmentsDirectory(uuid);

      // const path = require('path')
      // const _signedPdfMainFolder = path.join(defDirectory.scfiles, '/external/', `${uuid}.pdf`);

      let pdfFile = '';
      if (IsEmptyNullOrUndefined(noa_uuid)) {
        pdfFile = await util.GetMergedSignedPdf({ sales_contract_id: uuid });
      } else {
        pdfFile = await util.GetNoaSignedPdf({ noa_uuid: noa_uuid });
      }

      return response.sendFile(pdfFile);
    } catch (err) {
      next(err);
    }
  },
  PreviewPurchaseOrderPdf: async (request, response, next) => {
    try {
      // // const { uuid } = request.query;

      // // const util = require('../../_functions/PurchaseOrder');
      // // const defDirectory = await util.GetDefaultAttachmentsDirectory(uuid);
      // // const path = require('path');
      // // const _signedPdfMainFolder = path.join(defDirectory.pofiles, '/external/', `${uuid}.pdf`);

      // // return response.sendFile(_signedPdfMainFolder);
      const { uuid } = request.query;

      const util = require('../../_functions/PurchaseOrder');
      // const defDirectory = util.GetDefaultAttachmentsDirectory(uuid);

      // const path = require('path')
      // const _signedPdfMainFolder = path.join(defDirectory.scfiles, '/external/', `${uuid}.pdf`);

      let pdfFile = '';
      // if (IsEmptyNullOrUndefined(noa_uuid)) {
      pdfFile = await util.GetMergedSignedPdf({ purchase_order_id: uuid });
      // } else {
      //     pdfFile = await util.GetNoaSignedPdf({ noa_uuid: noa_uuid });
      // }

      if (pdfFile) {
        return response.sendFile(pdfFile);
      }

    } catch (err) {
      next(err);
    }
  },
  GetSalesContractFilter: async (request, response, next) => {
    try {
      const { $filter, $skip, $top } = request.query;
      let where = '';

      if ($filter) {
        let filter = $filter.replace(`startswith(tolower(sales_contract_no),`, '').replace(/\)/g, '').replace(/'/g, '');
        filter = filter.replace("\\", "%");
        where = ` where lower(sales_contract_no) like '${filter}%'`;
      }

      const qry = `
            select sales_contract_no
            from 
            (
                SELECT so.contract as sales_contract_no
                from logistics.sales_order so
                where so.is_cancelled = FALSE

                union 

                SELECT sc.contract_number as sales_contract_no
                FROM purchasing.sales_contract sc
                WHERE sc.is_cancelled = FALSE
            ) x
                ${where}
            ORDER BY sales_contract_no
            limit ${(($top - $skip) + 1)}
            offset ${$skip}
            `

      const res = await db.query(qry);
      return response.json({ Items: res });
    } catch (err) {
      next(err);
    }
  },
  GetFilterMasterTables: async (request, response, next) => {
    // select 2 as orderby, product_id, name as description from logistics.products where is_cancelled = false 
    // select 2 as orderby, product_id, name as description from logistics.vw_products where is_cancelled = false  
    //         union all
    //         select 1 as orderby, -1 as product_id, 'Show all products' as description
    //         order by orderby, description;
    try {
      const qry = ` 
            select distinct 2 as orderby, name as product_id, name as description from logistics.vw_products where is_cancelled = false  
            union all
            select 1 as orderby, '-1' as product_id, 'Show all products' as description
            order by orderby, description;
            select 2 as orderby, customer_id, business_name from archem_master.customers where is_cancelled = false 
            union all 
            select 1 as orderby, -1 as customer_id, 'Show all customers' as business_name
            order by orderby, business_name;

            select 1 as orderby, -1 as customer_id, 'Show all suppliers' AS business_name
            UNION ALL
            SELECT 2 AS orderby, supplier_id as customer_id, display_name AS business_name FROM logistics.suppliers where is_cancelled = FALSE
            ORDER BY orderby, business_name;

            
            `;

      const res = await db.query(qry);
      return response.json({
        products: res[0],
        customers: res[1],
        suppliers: res[2]
      });
    } catch (err) {
      next(err);
    }
  },
  GetSalesToday: async (request, response, next) => {
    try {
      const { date_from, date_to, customer_id, product_name, contract_no } = request.query;
      // const moment = require('moment');
      // const _date = moment().format("YYYY-MM-DD");
      const qry = `call logistics.sp_trade_summary_sales(1,?,?,?,?,?);`

      const res = await db.query(qry, [IsEmptyNullOrUndefined(date_from) ? null : date_from, IsEmptyNullOrUndefined(date_to) ? null : date_to, IsEmptyNullOrUndefined(customer_id) ? -1 : customer_id, IsEmptyNullOrUndefined(product_name) || product_name === '-1' ? '' : product_name, contract_no]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetPurchaseToday: async (request, response, next) => {
    try {
      // const moment = require('moment');
      const { date_from, date_to, supplier_id, product_name, contract_no } = request.query;
      // const _date = moment().format("YYYY-MM-DD");
      const qry = `call logistics.sp_trade_summary_purchase(1,?,?,?,?,?);`

      const res = await db.query(qry, [IsEmptyNullOrUndefined(date_from) ? null : date_from, IsEmptyNullOrUndefined(date_to) ? null : date_to, IsEmptyNullOrUndefined(supplier_id) ? -1 : supplier_id, IsEmptyNullOrUndefined(product_name) || product_name === '-1' ? '' : product_name, contract_no]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetSalesSummary: async (request, response, next) => {
    try {
      const { customer_id, product_name, contract_no } = request.query;
      // const moment = require('moment');
      // const _date = moment().format("YYYY-MM-DD");
      const qry = `call logistics.sp_trade_summary_sales(0,?,?,?,?,?);`

      // const res = await db.query(qry, [null, null, customer_id, product_id, contract_no ]);
      const res = await db.query(qry, [null, null, IsEmptyNullOrUndefined(customer_id) ? -1 : customer_id, IsEmptyNullOrUndefined(product_name) || product_name === '-1' ? '' : product_name, contract_no]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetPurchaseSummary: async (request, response, next) => {
    try {
      const { supplier_id, product_name, contract_no } = request.query;
      const qry = `call logistics.sp_trade_summary_purchase(0,?,?,?,?,?);`

      // const res = await db.query(qry, [null, null, supplier_id, product_id, contract_no]);
      const qryParams = [null, null, IsEmptyNullOrUndefined(supplier_id) ? -1 : supplier_id, IsEmptyNullOrUndefined(product_name) || product_name === '-1' ? '' : product_name, contract_no];
      const res = await db.query(qry, qryParams);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderNoaDetails: async (request, response, next) => {
    try {
      const { purchase_order_id } = request.query;
      const qry = `
                
            SELECT 
                SUM(sm.quantity_delivered) + ifnull(po.adjustments, 0)
            INTO @total_quantity_delivered
            FROM logistics.purchase_order po
            LEFT JOIN logistics.authority_to_load atl
                ON po.purchase_order_id = atl.purchase_order_id
                AND atl.is_cancelled = FALSE
            LEFT JOIN logistics.supplier_monitoring sm
                ON atl.authority_to_load_id = sm.authority_to_load_id
                    AND sm.is_cancelled = FALSE
                    AND sm.status_id <> 3
                    AND sm.is_pass = 1 
            WHERE po.is_cancelled = FALSE    
            AND po.purchase_order_id = uuid_to_bin(?,1)                        
            GROUP BY po.purchase_order_id,
                po.product_id,
                po.uom_id;

            WITH cte_noa AS 
            ( 
                SELECT
                    bin_to_uuid(po.purchase_order_id,1) AS purchase_order_id,
                    bin_to_uuid(noa.noa_uuid,1) AS noa_uuid,
                    CONCAT(po.purchase_order_no, '-', noa.sub_order_no) AS purchase_order_no,
                    noa.quantity,
                    UPPER(u.abbreviation) AS uom,
                    CONCAT(mc.currency_symbol, ' ', FORMAT(noa.unit_price, 4)) AS price,
                    noa.sub_order_no,  
                    @total_qty_delivered AS total_qty_delivered
                FROM purchasing.purchase_order po 
                inner JOIN purchasing.purchase_order_noa noa on po.purchase_order_id = noa.purchase_order_id
                INNER JOIN logistics.uom u ON noa.uom_id = u.uom_id 
                LEFT JOIN archem_system.master_currency mc ON noa.currency_id = mc.currency_id
                WHERE po.purchase_order_id = uuid_to_bin(?,1)
                    and noa.sub_order_no > 0
            )
            , cte_noa_running_balance AS 
            (
            SELECT 
            *,
                a.total_qty_delivered - SUM(quantity) OVER (ORDER BY a.sub_order_no ROWS UNBOUNDED PRECEDING) AS balance
            FROM cte_noa a
            )

            SELECT 
                *, 
                CASE WHEN a.balance > 0 THEN 0 
                    WHEN a.balance < 0 AND a.quantity > ABS(a.balance) THEN ABS(a.balance)  
                    ELSE a.quantity
                end as running_balance
            FROM cte_noa_running_balance a;
            `

      const res = await db.query(qry, [purchase_order_id, purchase_order_id]);
      return response.json(res[1]);
    } catch (err) {
      next(err);
    }
  },
  GetSalesContractNoaDetails: async (request, response, next) => {
    try {
      const { sales_contract_id } = request.query;

      const qryOld = `
            SELECT 
                SUM(COALESCE(CASE When cd.status_id = 3 or cd.is_pass = 2 then 0 else cd.quantity_delivered end, 0)) + (coalesce(so.adjustments, 0)) 
            INTO @total_qty_delivered 
            FROM logistics.sales_order so
            LEFT JOIN logistics.customer_delivery cd
                ON so.sales_order_id = cd.sales_order_id
                    AND cd.is_cancelled = FALSE
                    -- AND (cd.status_id <> 3 -- backload
                    -- AND cd.is_pass = 1  -- pass only
            WHERE so.purchasing_purchase_order_id = uuid_to_bin(?,1);
             
            WITH cte_noa AS 
            (
                SELECT 
                    bin_to_uuid(sc.sales_contract_id,1) as sales_contract_id,
                    bin_to_uuid(noa.noa_uuid,1) as noa_uuid,
                    CONCAT(sc.contract_number, '-', noa.sub_order_no) AS contract_number,
                    noa.quantity,
                    upper(u.abbreviation) as uom,
                    CONCAT(mc.currency_symbol, ' ', FORMAT(noa.price, 2)) AS price,
                    noa.sub_order_no,  
                    @total_qty_delivered AS total_qty_delivered
                FROM purchasing.sales_contract sc
                INNER JOIN purchasing.sales_contract_noa noa ON sc.sales_contract_id = noa.sales_contract_id
                INNER JOIN purchasing.vw_master_uom vmu ON noa.quantity_uom_id = vmu.uom_id
                LEFT JOIN purchasing.master_additional_uom mau ON vmu.uom_id = mau.uom_id
                LEFT JOIN logistics.uom u ON u.uom_id = IFNULL(mau.convert_to_uom_id, noa.quantity_uom_id)
                left JOIN archem_system.master_currency mc ON noa.currency_id = mc.currency_id
                WHERE sc.sales_contract_id = uuid_to_bin(?,1) 
                    and noa.sub_order_no > 0
            )
            , cte_noa_running_balance AS 
            (
                SELECT 
                *,
                    a.total_qty_delivered - SUM(quantity) OVER (ORDER BY a.sub_order_no ROWS UNBOUNDED PRECEDING) AS balance
                FROM cte_noa a
            )

            SELECT 
                *, 
                CASE WHEN a.balance > 0 THEN 0 
                    WHEN a.balance < 0 AND a.quantity > ABS(a.balance) THEN ABS(a.balance)  
                    ELSE a.quantity
                end as running_balance
            FROM cte_noa_running_balance a;

            `

      const qry = `call logistics.sp_trade_summary_sales_noa_details(?) `
      const res = await db.query(qry, [sales_contract_id]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },

}