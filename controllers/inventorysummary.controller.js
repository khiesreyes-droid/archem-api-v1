const db = require('../db');

const Excel = require('exceljs');
const uuid = require('uuid'); 
const moment = require('moment');

function toColumnName(num) {
        for (var ret = '', a = 1, b = 26; (num -= a) >= 0; a = b, b *= 26) {
          ret = String.fromCharCode(parseInt((num % b) / a) + 65) + ret;
        }
        return ret;
}

const ExportInventorySummaryReport = async(request, response) => {
        try {
                db.SetDbName('archem');
                const params = request.query;
                const qrySP = `call sp_Report_Inventory_Summary(?)`;
                const res = await db.query(qrySP, [params.filter]);

                let workbook = new Excel.Workbook();
                let ws = workbook.addWorksheet('Report')
                
                const guidForClient = uuid.v1();
                const pathNameWithGuid = `${guidForClient}_result.xlsx`;

                const rows = res[0];
                const firstRow = rows[0];
                let sheetColumns = [];
                let prevMonth = '';
                let monthYear = '';
                
                ws.getCell("A1").value = "Tank No";
                ws.getCell("B1").value = "Tank Code";
                ws.getCell("C1").value = "Product";
                ws.getCell("D1").value = "Beginning";
                ws.getColumn(4).numFmt = '0.00;(0.00);"-"'; // '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-';
                let col = 5;
                let monthColumnStart = col;
                let monthColumnEnd = col;
                let cell = '';
                let cellTo = '';
                for (let key in firstRow) {
                        if (key === 'tank_id') { continue; }

                        if (['tank_no','tank_code','content','tank_id', 'Beginning'].indexOf(key) === -1) {
                                const column = key.split('|');
                                monthYear = column[0] + ' ' + column[1];
                                // if (prevMonth === '') { prevMonth = monthYear; }
                                cell = toColumnName(col) + "2"; 
                                ws.getCell(cell).value = column[2];
                                ws.getColumn(col).numFmt = '0.00;(0.00);"-"'; //'_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-';
                                if (monthYear !== prevMonth && prevMonth !== '') {  
                                        monthColumnEnd = col - 1;
                                        cell = toColumnName(monthColumnStart) + "1";
                                        cellTo = toColumnName(monthColumnEnd) + "1";
                                        ws.mergeCells(cell, cellTo);
                                        ws.getCell(cell).value = prevMonth;
                                        prevMonth = monthYear;
                                        monthColumnStart = col;

                                        ws.getCell(cell).alignment = { vertical: 'middle', horizontal: 'center' };
                                } else if (prevMonth === '') {
                                        prevMonth = monthYear;
                                }
                                col++;
                        } 

                        sheetColumns.push({ key: key});  
                }

                if (sheetColumns.length > 0) {
                        monthColumnEnd = col - 1;
                        cell = toColumnName(monthColumnStart) + "1";
                        cellTo = toColumnName(monthColumnEnd) + "1";
                        ws.mergeCells(cell, cellTo);
                        ws.getCell(cell).value = prevMonth;
                        ws.getCell(cell).alignment = { vertical: 'middle', horizontal: 'center' };
                }

                ws.columns = sheetColumns;
                
                rows.forEach((e, index) => {  
                        ws.addRow({
                        ...e 
                        }).commit();
                });

                for (let i=4; i< col; i++) {
                        ws.getColumn(i).numFmt = '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-';
                }

                ws.mergeCells("A1","A2"); 
                ws.mergeCells("B1","B2"); 
                ws.mergeCells("C1","C2"); 
                ws.mergeCells("D1","D2"); 

                ws.getCell("A1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("B1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("C1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("D1").alignment = { vertical: 'middle', horizontal: 'center' }; 

                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=inventorysummaryreport.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })

                // return response.json({success: true});
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const GetInventorySummaryReport = async(request, response) => {
        try {
                db.SetDbName('archem');
                const params = request.query;
                // const tankid = params.tankid;
                // const opentemp = params.opentemp; 
                // const closetemp = params.closetemp; 

                const qry = `                
                create temporary table if not exists inventory_summary_report 
                (
                    month_first_day date,
                    report_month varchar(200),
                    tank_id int,
                    movement_type_name varchar(100),
                    final_weight double
                );
                
                truncate table inventory_summary_report;
                
                insert into inventory_summary_report
                select date_add(date(a.movement_date),interval -DAY(DATE(a.movement_date))+1 DAY) as month_first_day, concat_ws('|', date_format(a.movement_date, '%M'), date_format(a.movement_date, '%Y')) as report_month, a.tank_id, b.movement_type_name, 
                    sum(coalesce(final_weight,0)) as final_weight            
                from movements a
                inner join movement_type b on a.movement_type_id = b.movement_type_id
                where a.movement_date >= '2021-01-01'
                group by month_first_day, report_month, a.tank_id, movement_type_name;
                 
                SET SESSION group_concat_max_len = 1048576;
                create temporary table if not exists report_months
                (
                    month_first_day date,
                    report_month varchar(200),
                    movement_type_name varchar(100)
                );
                
                truncate table report_months;
                insert into report_months
                select distinct month_first_day, report_month, m.movement_type_name
                from inventory_summary_report
                cross join movement_type m
                where report_month is not null and tank_id is not null
                order by month_first_day; 
                
                SET @sql = NULL;
                SELECT
                  GROUP_CONCAT(
                    CONCAT(
                      'coalesce(format(sum(case when concat_ws(''|'', report_month, movement_type_name) = ''',
                      concat_ws('|', report_month, movement_type_name),
                      ''' then final_weight end), 2), ''-'') as ''',
                      concat_ws('|', report_month, movement_type_name),
                      ''''
                    )
                  ) INTO @sql
                FROM report_months;
                
                
                set @sql2 = concat('SELECT case when report.is_header = 1 then report.tank_report_name else cast(t.tank_no as char) end as tank_no, t.tank_code, t.content, x.*
                    FROM tanks_report_order report 
                    left join
                    (
                        SELECT t.tank_id, ', @sql, ' from tanks t 
                                       left join inventory_summary_report i on t.tank_id = i.tank_id
                                       group by t.tank_id
                   ) x on report.tank_id = x.tank_id
                   left join tanks t on report.tank_id = t.tank_id
                    order by report.order_shown;'); 
                
                PREPARE stmt FROM @sql2;
                EXECUTE stmt;
                DEALLOCATE PREPARE stmt;
                `;

                const qrySP = `call sp_Report_Inventory_Summary(?)`;
                const res = await db.query(qrySP, [params.filter]);
                response.json({ success: true, report: res[0] });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const SaveAdjustmentEntry = async(request, response) => {
        try {
                db.SetDbName('archem');
                const params = request.body.data;

                const qryCheck = `select 1 from adjustment_entries where deleted = false and extract(YEAR_MONTH from month_year) = extract(YEAR_MONTH from '${params.adjustmentmonth}') and tank_id = ${params.tankid} and adjustment_entry_id <> ${params.adjustmententryid}`;
                const res = await db.query(qryCheck);
                if (res.length > 0) { 
                        return response.json({success: false, error: `Adjustment entry for the month of ${moment(params.adjustmentmonth).format("MMMM YYYY")} already exists.`})
                }

                const qry = `REPLACE INTO adjustment_entries SET adjustment_entry_id = ?, month_year = ?, tank_id = ?, adjustment = ?, entered_by = ?;`;

                const qryParams = [(params.adjustmententryid === - 1 ? null : params.adjustmententryid), params.adjustmentmonth, params.tankid, params.adjustment, params.enteredby];
                await db.query(qry, qryParams);
                return response.json({ success: true, error: '', monthyear: params.adjustmentmonth });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message, monthyear: '' });
        }
}

const GetAdjustmentEntryDetails = async(request, response) => {
        try {
                db.SetDbName('archem');
                const params = request.query;
                const qry = `select adjustment_entry_id, date_format(month_year, '%Y-%m-%d') as month_year, tank_id, adjustment from adjustment_entries where adjustment_entry_id = ?`;
                const res = await db.query(qry, [params.adjustmentid]);
                return response.json({success: true, error: '', details: res[0] })
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message, details: null });
        }
}

const GetAllTanks = async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry = `
                select -100 as tank_id, 'Tank No' as tank_no, null as tank_num, 'Content' as content, 'Tank Code' as tank_code, 'Item Group' as item_group
                UNION ALL
                select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group from tanks where deleted = 0 order by tank_num;`;
                const res = await db.query(qry);
                response.json({ success: true, tanks: res });
        }catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const Reports = {
        GetInventorySummaryReport,
        ExportInventorySummaryReport,
        GetAllTanks,
        SaveAdjustmentEntry,
        GetAdjustmentEntryDetails
}

module.exports = Reports;