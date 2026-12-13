const db = require('../db');
const ExportToExcel = require('./exporttoexcel');
const Excel = require('exceljs');
const uuid = require('uuid');
const { strToNumber } = require('../utils');

function toColumnName(num) {
  for (var ret = '', a = 1, b = 26; (num -= a) >= 0; a = b, b *= 26) {
    ret = String.fromCharCode(parseInt((num % b) / a) + 65) + ret;
  }
  return ret;
}

const ExportReport = async (request, response) => {
  db.SetDbName('archem');
  const params = request.query;
  let filter = params.filter;
  // filter = JSON.parse(filter);
  // // filter = filter.replace(/'/g, "''").replace(/"/g, '');
  // // const qry = `call sp_Report_Daily('${filter}')`;
  const qry = `call sp_Reports_TankSounding(?,?,?)`; // `call sp_Reports('${filter}')`; // const qry = `call sp_Report_Daily('${filter}')`;
  const tanks = Array.isArray(params.report_tank_ids) ? params.report_tank_ids.join(',') : params.report_tank_ids;

  try {
    const res = await db.query(qry, [params.report_start_date, params.report_end_date, tanks]);
    let workbook = new Excel.Workbook();
    let ws = workbook.addWorksheet('Sounding Summary')

    ws.columns = [
      { header: 'Tank No', key: 'tank_no' },
      { header: 'Tank Code', key: 'tank_code' },
      { header: 'Product', key: 'content' },
      { header: 'Capacity (L)', key: 'capacity' },
      { header: 'Opening Stocks', key: 'opening_stock' },
      { header: 'Delivery', key: 'delivery' },
      { header: 'Transfer From Production', key: 'transfer_from_production' },
      { header: 'Inter Tank In', key: 'inter_tank_in' },
      { header: 'Transfer to Production', key: 'transfer_to_production' },
      { header: 'Inter Tank Out', key: 'inter_tank_out' },
      { header: 'Sales', key: 'sale' },
      { header: 'Book Stocks', key: 'book_stocks' },
      { header: 'Ending Stocks', key: 'ending_stock_from_yesterday' },
      { header: 'Variance (kg)', key: 'variance_kg' },
      { header: 'Variance (%)', key: 'variance_percent' },
      { header: 'Cummulative Variance (kg)', key: 'cumulative_variance_kg' },
      { header: 'Cumulative Variance (%)', key: 'cumulative_variance_percent' }
      // { header: 'Tank Output', key: 'tank_output'},
      // { header: 'Remarks', key: ''}
    ];

    const rows = res[0];
    rows.forEach((e, index) => {
      ws.addRow({
        ...e
      }).commit();
    });

    for (let i = 4; i < 18; i++) {
      if (i === 15 || i === 17) {
        ws.getColumn(i).numFmt = "0.00%";
      } else {
        ws.getColumn(i).numFmt = '#,##0;[Red](#,##0);"-";@';
      }
    }

    if (params.key !== 'summaryonly') {
      // GET REPORT LEDGER FOR ALL TANKS
      const ledgerFilter = `entry_date = '${params.report_end_date}'`;
      const resTanks = await db.query('select tank_id, tank_no, content from tanks where deleted = 0 order by tank_no');
      for (const tank of resTanks) {
        let summary = {
          opening_stock: 0,
          delivery: 0,
          transfer_from_production: 0,
          inter_tank_in: 0,
          tank_output: 0,
          transfer_to_production: 0,
          inter_tank_out: 0,
          sale: 0,
          book_value_ending_inventory: 0,
          ending_stock: 0,
          variance_kg: 0,
          cumulative_variance_kg: 0
        }

        const resLedger = await db.query(`call archem.sp_Reports_Ledger(?,?)`, [ledgerFilter, tank.tank_id]);
        const worksheetName = tank.tank_no + '.' + tank.content;
        let wsTank = workbook.addWorksheet(worksheetName);

        wsTank.columns = [
          { header: 'Date', key: 'report_date' },
          { header: 'Tank No', key: 'tank_no' },
          { header: 'Tank Code', key: 'tank_code' },
          { key: "content", header: "Product" },
          { key: "capacity", header: "Capacity (L)" },

          { key: "opening_stock", header: "Opening Stock" },
          { key: "delivery", header: "Delivery" },
          { key: "transfer_from_production", header: "Transfer from Production" },
          { key: "inter_tank_in", header: "Inter Tank In" },
          { key: "tank_output", header: "Tank Output" },
          { key: "transfer_to_production", header: "Transfer to Production" },
          { key: "inter_tank_out", header: "Inter Tank Out" },
          { key: "sale", header: "Sales" },

          { key: "book_value_ending_inventory", header: "Book Value Ending Inventory" },
          { key: "ending_stock", header: "Ending Stocks" },
          { key: "variance_kg", header: "Variance (kg)" },
          { key: "variance_percent", header: "Variance (%)" },
          { key: "cumulative_variance_kg", header: "Cumulative Variance" },
          { key: "cumulative_variance_percent", header: "Cumulative Variance (%)" },
        ];

        const rows = resLedger[0];
        rows.forEach((e) => {
          wsTank.addRow({
            ...e
          }).commit();

          for (const key in summary) {
            summary[key] += strToNumber(e[key]);
          }
        });

        summary.report_date = 'Total';
        summary.tank_no = '';
        summary.tank_code = '';
        summary.content = '';
        summary.capacity = '';
        summary.variance_percent = '';
        summary.cumulative_variance_percent = '';
        wsTank.addRow({
          ...summary
        }).commit();

        wsTank.getColumn(5).numFmt = "_-* #,##0_-;-* #,##0_-;_-* " - "??_-;_-@_-";
        for (let i = 6; i <= 19; i++) {
          if (i === 17 || i === 19) {
            wsTank.getColumn(i).numFmt = "0.0\\%";
          } else {
            wsTank.getColumn(i).numFmt = '#,##0;[Red](#,##0);"-";@';
          }
        }
      }
    }


    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader("Content-Disposition", "attachment; filename=report.xlsx");


    return workbook.xlsx.write(response).then(function () { response.end(); })
  } catch (error) {
    response.status(500).send({ error: error.message });
  }
}

const GetAllTanks = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group from tanks where deleted = 0 order by tank_num;`;
    const res = await db.query(qry);
    response.json({ success: true, tanks: res });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetDropDownOptions = async (request, response, next) => {
  try {
    const user = request.user.username;
    const qry = `
                select -100 as tank_id, 'Tank No' as tank_no, null as tank_num, 'Content' as content, 'Tank Code' as tank_code, 'Item Group' as item_group
                UNION ALL
                select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group 
                from archem.tanks 
                where deleted = 0 
                  and (
                        not exists (
                            select 1 
                            from archem_system.user_allowed_tanks uat 
                            where uat.user_id = '${user}'
                        )
                        or 
                        tank_id in (
                            select uat.tank_id 
                            from archem_system.user_allowed_tanks uat 
                            where uat.user_id = '${user}'
                        )
                    )
                order by tank_num;
                select tank_id, concat(cast(tank_no as char), ' - ', content) as tank_name, tank_no, content 
                from archem.tanks 
                where deleted = 0
                  and (
                        not exists (
                            select 1 
                            from archem_system.user_allowed_tanks uat 
                            where uat.user_id = '${user}'
                        )
                        or 
                        tank_id in (
                            select uat.tank_id 
                            from archem_system.user_allowed_tanks uat 
                            where uat.user_id = '${user}'
                        )
                    )
                order by tank_no;
                `;
    const res = await db.query(qry);
    response.json({ tanks: res[0], tank_list: res[1] });
  } catch (error) {
    next(error);
  }
}

const SaveAdjustmentEntry = async (request, response, next) => {
  try {
    const params = request.body;
    let _adjustment_id = params.adjustment_id === -1 ? null : params.adjustment_id;
    if (params.tankid && params.adjustment_id === -1) {
      const qryExist = 'select adjustment_id, adjustment from archem.day_entry_adjustments where tank_id = ? and entry_date = ? and is_cancelled = false';
      const resExist = await db.query(qryExist, [params.tankid, params.adjustmentdate]);
      if (resExist.length > 0 && params.forcechange === false) {
        const err = `An adjustment entry for this tank of ${resExist[0].adjustment} was found. Would you like to change the entry from ${resExist[0].adjustmentdate} to ${params.adjustment}?`;
        response.json({ found: true, error: err });
        return;
      } else if (resExist.length > 0) {
        _adjustment_id = resExist[0].adjustment_id;
      }
    }

    // const qry = 'insert into archem.day_entry_adjustments (entry_date, tank_id, adjustment, date_entered, entered_by) values (?,?,?,now(),?);';
    const qry = `replace into archem.day_entry_adjustments set adjustment_id = ?, entry_date = ?, tank_id =?, adjustment =?, date_entered = now(), entered_by = ?, remarks =?`;
    await db.query(qry, [_adjustment_id, params.adjustmentdate, params.tankid, params.adjustment, params.entered_by, params.remarks]);
    response.json(true);
  } catch (err) {
    next(err);
  }
}

const GetReportLedger = async (request, response, next) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    let filter = params.filter;
    filter = filter.replace(/'/g, "''").replace(/"/g, '');
    const qry = `call archem.sp_Reports_Ledger(?,?)`; // const qry = `call sp_Report_Daily('${filter}')`;

    const res = await db.query(qry, [params.filter, params.tank_id]);
    return response.json(res[0]);
  } catch (error) {
    next(error);
  }
}

const GetTankSoundingReport = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const user = request.user.username;
    // let filter = params.filter;
    // filter = filter.replace(/'/g, "''").replace(/"/g, '');
    const qry = `call sp_Reports_TankSounding(?,?,?)`; // `call sp_Reports('${filter}')`; // const qry = `call sp_Report_Daily('${filter}')`;

    const tanks = Array.isArray(params.report_tank_ids) ? params.report_tank_ids.join(',') : '';
    const res = await db.query(qry, [params.report_start_date, params.report_end_date, params.report_tank_ids.join(',')]);
    response.json({ success: true, report: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}


const GetTankSoundingReport_BAK = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    let filter = params.filter;
    filter = filter.replace(/'/g, "''").replace(/"/g, '');
    const qry = `
                set @report_date = null;
                set @min_date = null;
                set @max_date = null;
                
                set @sql = '
                select min(entry_date), max(entry_date) into @min_date, @max_date from 
                (select adddate(''1970-01-01'',t4.i*10000 + t3.i*1000 + t2.i*100 + t1.i*10 + t0.i) entry_date from
                 (select 0 i union select 1 union select 2 union select 3 union select 4 union select 5 union select 6 union select 7 union select 8 union select 9) t0,
                 (select 0 i union select 1 union select 2 union select 3 union select 4 union select 5 union select 6 union select 7 union select 8 union select 9) t1,
                 (select 0 i union select 1 union select 2 union select 3 union select 4 union select 5 union select 6 union select 7 union select 8 union select 9) t2,
                 (select 0 i union select 1 union select 2 union select 3 union select 4 union select 5 union select 6 union select 7 union select 8 union select 9) t3,
                 (select 0 i union select 1 union select 2 union select 3 union select 4 union select 5 union select 6 union select 7 union select 8 union select 9) t4) v
                where ${filter}';
                
                PREPARE stmt from @sql;
                execute stmt;
                deallocate prepare stmt; 

                set @report_date = cast(@max_date as date); 
                set @first_day := date_add(@min_date,interval - DAY(@min_date)+1 DAY);
                
                create temporary table if not exists temp_sounding_report_summary
                (
                    tank_id bigint,
                    tank_no varchar(100),
                    tank_code varchar(30),
                    content varchar(100),
                    tank_id1 int,
                    entry_date date,
                    opening_stock double,
                    delivery double,
                    inter_tank_in  double,
                    transfer_from_production double,
                    ending_stock double,
                    tank_output double,
                    transfer_to_production double,
                    inter_tank_out double,
                    sale double,
                    variance_kg double,
                    variance_percent double,
                    cumulative_variance_kg double,
                    cumulative_withdrawal_invoice double,
                    cumulative_variance_percent double
                );
                 
                truncate table temp_sounding_report_summary;
                
                insert into temp_sounding_report_summary
                with temp_sounding_report as 
                (
                    SELECT
                        row_number() over(partition by x.tank_id order by x.entry_date) as row_num,
                        x.tank_id,
                        x.entry_date,
                        x.opening_stock,
                        x.delivery,
                        x.inter_tank_in,
                        x.transfer_from_production,
                        x.ending_stock,
                        x.tank_output,
                        x.transfer_to_production,
                        x.inter_tank_out,
                        x.sale,
                        (x.transfer_to_production + x.inter_tank_out + x.sale) - x.tank_output as variance_kg,
                        (((x.transfer_to_production + x.inter_tank_out + x.sale) - x.tank_output) / nullif(x.tank_output,0))  as variance_percent
                    FROM
                    (
                        select a.tank_id, 
                            a.entry_date,
                            ROUND(coalesce(a.beginning, 0), 0) as opening_stock,
                            ROUND(coalesce(b.delivery, 0), 0) as delivery,
                            ABS(ROUND(coalesce(b.inter_tank_in, 0), 0)) as inter_tank_in,
                            ROUND(coalesce(b.from_prod, 0), 0) as transfer_from_production,
                            ROUND(coalesce(a.ending, 0), 0) as ending_stock,
                            ROUND(((coalesce(a.beginning, 0) + coalesce(b.delivery, 0) + coalesce(abs(b.inter_tank_in), 0) + coalesce(b.from_prod, 0)) - coalesce(a.ending, 0)), 0) as tank_output,
                            ROUND(coalesce(b.to_prod, 0), 0) as transfer_to_production,
                            ROUND(coalesce(b.inter_tank_out, 0), 0) as inter_tank_out,
                            ROUND(coalesce(b.sale, 0), 0) as sale
                        from day_entry a
                        left join
                        (
                            select date(a.movement_date) as movement_date, a.tank_id,
                                sum(IF(a.movement_type_id = 1, close_kilogram, 0)) as delivery,
                                sum(IF(a.movement_type_id = 2, close_kilogram, 0)) as from_prod,
                                sum(IF(a.movement_type_id = 3, close_kilogram, 0)) as to_prod,
                                sum(IF(a.movement_type_id = 4, close_kilogram, 0)) as inter_tank_in,
                                sum(IF(a.movement_type_id = 5, close_kilogram, 0)) as inter_tank_out,
                                sum(IF(a.movement_type_id = 6, close_kilogram, 0)) as sale
                            from pws_movements a 
                            where a.deleted = 0
                            group by date(a.movement_date), a.tank_id, a.movement_type_id  
                        ) b on a.entry_date = b.movement_date and a.tank_id = b.tank_id 
                        where entry_date >= @min_date and entry_date <= @max_date
                            and a.deleted = 0
                    ) x
                ), cte_sound_report as
                (
                    select   
                        a.tank_id, a.entry_date, a.opening_stock, a.delivery, a.inter_tank_in, a.transfer_from_production, a.ending_stock, a.tank_output, a.transfer_to_production, a.inter_tank_out, a.sale, 
                        a.variance_kg, 
                        (a.variance_percent * 100) as variance_percent, 
                        sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date) as cumulative_variance_kg,
                        sum(coalesce(a.transfer_to_production,0) + coalesce(a.inter_tank_out,0) + coalesce(a.sale,0)) over(partition by a.tank_id order by a.entry_date) as cumulative_withdrawal_invoice,
                        (sum(coalesce(a.tank_output,0)) over(partition by a.tank_id order by a.entry_date) / nullif(sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date),0) ) * 100 as cumulative_variance_percent
                    from  temp_sounding_report a   
                    group by a.tank_id, a.entry_date, a.opening_stock, a.delivery, a.inter_tank_in, a.transfer_from_production, a.ending_stock, a.tank_output, a.transfer_to_production, a.inter_tank_out, a.sale, 
                        a.variance_kg, 
                        (a.variance_percent * 100)
                )
                
                select t.tank_id, t.tank_no, t.tank_code, t.content, r.*
                from tanks t  
                left join cte_sound_report r on t.tank_id = r.tank_id;
                
                select 
                    rep.tank_id,
                    coalesce(t.tank_no, rep.tank_report_name) as tank_no,
                    t.tank_code,
                    t.content, 
                    t.capacity,
                    sum(opening_stock) as opening_stock,
                    sum(delivery) as delivery,
                    sum(inter_tank_in) as inter_tank_in,
                    sum(transfer_from_production) as transfer_from_production,
                    sum(ending_stock) as ending_stock,
                    sum(tank_output) as tank_output,
                    sum(transfer_to_production) as transfer_to_production,
                    sum(inter_tank_out) as inter_tank_out,
                    sum(sale) as sale,
                    sum(variance_kg) as variance_kg,
                    coalesce(Round(((sum(variance_kg) / sum(tank_output)) * 100),1),0) as variance_percent,
                    sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date) as cumulative_variance_kg,
                    round((sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date) / sum(tank_output)) * 100, 1) as cumulative_variance_percent
                from tanks_report_order rep
                left join tanks t on rep.tank_id = t.tank_id
                left join temp_sounding_report_summary a on rep.tank_id = a.tank_id and ((@min_date <> @max_date) or a.entry_date = @max_date)
                group by
                    rep.tank_id,
                    coalesce(t.tank_no, rep.tank_report_name),
                    t.tank_code,
                    t.content
                order by rep.order_shown; 
                select @min_date, @max_date;
                
                drop temporary table if exists temp_sounding_report_summary;
                `;

    const res = await db.query(qry);
    response.json({ success: true, report: res[12] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetTankSoundingReportOLD = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const tankid = params.tankid;
    const reportdate = params.reportdate;

    const qry = `
                set @report_date = cast('${reportdate}' as date);

                set @first_day := date_add(@report_date,interval - DAY(@report_date)+1 DAY);
                
                with temp_sounding_report as 
                (
                SELECT
                        row_number() over(partition by x.tank_id order by x.entry_date) as row_num,
                        x.tank_id,
                        x.entry_date,
                        x.opening_stock,
                        x.delivery,
                        x.inter_tank_in,
                        x.transfer_from_production,
                        x.ending_stock,
                        x.tank_output,
                        x.transfer_to_production,
                        x.inter_tank_out,
                        x.sale,
                        (x.transfer_to_production + x.inter_tank_out + x.sale) - x.tank_output as variance_kg,
                        (((x.transfer_to_production + x.inter_tank_out + x.sale) - x.tank_output)/x.tank_output)  as variance_percent
                FROM
                (
                        select a.tank_id, 
                        a.entry_date,
                        ROUND(coalesce(a.beginning, 0), 0) as opening_stock,
                        ROUND(coalesce(b.delivery, 0), 0) as delivery,
                        ABS(ROUND(coalesce(b.inter_tank_in, 0), 0)) as inter_tank_in,
                        ROUND(coalesce(b.from_prod, 0), 0) as transfer_from_production,
                        ROUND(coalesce(a.ending, 0), 0) as ending_stock,
                        ROUND(((coalesce(a.beginning, 0) + coalesce(b.delivery, 0) + coalesce(abs(b.inter_tank_in), 0) + coalesce(b.from_prod, 0)) - coalesce(a.ending, 0)), 0) as tank_output,
                        ROUND(coalesce(b.to_prod, 0), 0) as transfer_to_production,
                        ROUND(coalesce(b.inter_tank_out, 0), 0) as inter_tank_out,
                        ROUND(coalesce(b.sale, 0), 0) as sale
                        from day_entry a
                        left join
                        (
                        select date(a.movement_date) as movement_date, a.tank_id,
                                sum(IF(a.movement_type_id = 1, final_weight, 0)) as delivery,
                                sum(IF(a.movement_type_id = 2, final_weight, 0)) as from_prod,
                                sum(IF(a.movement_type_id = 3, final_weight, 0)) as to_prod,
                                sum(IF(a.movement_type_id = 4, final_weight, 0)) as inter_tank_in,
                                sum(IF(a.movement_type_id = 5, final_weight, 0)) as inter_tank_out,
                                sum(IF(a.movement_type_id = 6, final_weight, 0)) as sale
                        from movements a 
                        where a.deleted = 0
                        group by date(a.movement_date), a.tank_id, a.movement_type_id  
                        ) b on a.entry_date = b.movement_date and a.tank_id = b.tank_id 
                        where entry_date >= @first_day
                        and a.deleted = 0
                ) x
                ), cte_sound_report as
                (
                select   
                        a.tank_id, a.entry_date, a.opening_stock, a.delivery, a.inter_tank_in, a.transfer_from_production, a.ending_stock, a.tank_output, a.transfer_to_production, a.inter_tank_out, a.sale, 
                        a.variance_kg, 
                        (a.variance_percent * 100) as variance_percent, 
                        sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date) as cumulative_variance_kg,
                        sum(coalesce(a.transfer_to_production,0) + coalesce(a.inter_tank_out,0) + coalesce(a.sale,0)) over(partition by a.tank_id order by a.entry_date) as cumulative_withdrawal_invoice,
                        (sum(coalesce(a.tank_output,0)) over(partition by a.tank_id order by a.entry_date) / sum(coalesce(a.variance_kg,0)) over(partition by a.tank_id order by a.entry_date)) * 100 as cumulative_variance_percent
                from  temp_sounding_report a   
                group by a.tank_id, a.entry_date, a.opening_stock, a.delivery, a.inter_tank_in, a.transfer_from_production, a.ending_stock, a.tank_output, a.transfer_to_production, a.inter_tank_out, a.sale, 
                        a.variance_kg, 
                        (a.variance_percent * 100)
                )
                
                select t.tank_id, coalesce(t.tank_no, a.tank_report_name) as tank_no, t.tank_code, t.content, r.*
                from tanks_report_order a
                left join tanks t on a.tank_id = t.tank_id
                left join cte_sound_report r on a.tank_id = r.tank_id and r.entry_date = @report_date;
                `;

    const res = await db.query(qry);
    response.json({ success: true, report: res[2] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const Reports = {
  GetTankSoundingReport,
  GetAllTanks,
  ExportReport,
  GetDropDownOptions,
  SaveAdjustmentEntry,
  GetReportLedger
}

module.exports = Reports;