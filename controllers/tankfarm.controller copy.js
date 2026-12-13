const db = require('../db');
const Excel = require('exceljs');
const uuid = require('uuid');  

const ExportTankFarm = async(request, response) => {   

        const params = request.query;

        try {
                const qry = DayEntriesGenerateSQL(params);
                const res = await db.query(qry);  
                
                let workbook = new Excel.Workbook();
                let ws = workbook.addWorksheet('Report')

                ws.getCell("A1").value = "Day";
                ws.getCell("B1").value = "Date";
                ws.getCell("C1").value = "Tank No";
                ws.getCell("D1").value = "Tank Code";
                ws.getCell("E1").value = "Tank Name";

                ws.mergeCells("F1", "H1");
                ws.getCell("F1").value = "BEGINNING";
                ws.mergeCells("I1", "K1");
                ws.getCell("I1").value = "ENDING";
                ws.getCell("L1").value = "Remarks";
                ws.getCell("F2").value ="Tank Level";
                ws.getCell("G2").value ="Temp, degC";
                ws.getCell("H2").value ="Kilogram";

                ws.getCell("I2").value ="Tank Level";
                ws.getCell("J2").value ="Temp, degC";
                ws.getCell("K2").value ="Kilogram";

                ws.mergeCells("A1","A2");
                ws.mergeCells("B1","B2");
                ws.mergeCells("C1","C2");
                ws.mergeCells("D1","D2");
                ws.mergeCells("E1","E2");
                ws.mergeCells("L1","L2");

                ws.columns = [
                        {key: "weekday"},
                        {key: "date_entry"},
                        {key: "tank_no"},
                        {key: "tank_code"},
                        {key: "tank_name"},
                        {key: "open_tank_meter"},
                        {key: "open_temp"},
                        {key: "beginning"},
                        {key: "close_tank_meter"},
                        {key: "close_temp"},
                        {key: "ending"},
                        {key: "remarks"}
                ];

                const rows = res[11];
                rows.forEach((e, index) => {  
                        ws.addRow({
                        ...e 
                        }).commit();
                });

 
                ws.getColumn(7).numFmt = '0.000';
                ws.getColumn(8).numFmt = '0.0';
                ws.getColumn(9).numFmt = '#,##0;[Red](#,##0);"-";@';

                ws.getColumn(10).numFmt = '0.000';
                ws.getColumn(11).numFmt = '0.0';
                ws.getColumn(12).numFmt = '#,##0;[Red](#,##0);"-";@';
        
                ws.getCell("A1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("B1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("C1").alignment = { vertical: 'middle', horizontal: 'center' };
                ws.getCell("D1").alignment = { vertical: 'middle', horizontal: 'center' }; 

                ws.getCell("E1").alignment = { vertical: 'middle', horizontal: 'center' }; 
                ws.getCell("F1").alignment = { vertical: 'middle', horizontal: 'center' }; 
                ws.getCell("I1").alignment = { vertical: 'middle', horizontal: 'center' }; 
                ws.getCell("L1").alignment = { vertical: 'middle', horizontal: 'center' }; 
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=inventorysummaryreport.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })
                // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);
                
                // response.setHeader("Content-disposition", `attachment;`); 
                // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                // streamFile.pipe(response);
        }  catch (error){
                response.status(500).send({ error: error.message });
        } 
}

const TankFarmGenerateSql = (params) => {
        const qry = `
                drop temporary table if exists temp_tank_farms;
                create temporary table if not exists temp_tank_farms as
                with cte_max_day as
                (
                    select de.tank_id, max(de.entry_date) as max_entry_date
                    from day_entry de 
                    where de.deleted = false and de.entry_date <= ${params.filter}
                        and ending is not null
                    group by de.tank_id 
                ),  cte_day_entries as 
                (
                    select de.tank_id, max(de.day_entry_id) as max_day_entry_id
                    from day_entry de
                    inner join cte_max_day cmax on de.tank_id = cmax.tank_id and de.entry_date = cmax.max_entry_date
                    where de.deleted = false and de.entry_date <= ${params.filter}
                        and ending is not null
                    group by de.tank_id 
                )
                
                select b.tank_id, coalesce(b.tank_no, a.tank_report_name) as tank_no, b.tank_code, b.content, (b.capacity/1000) as x_1m_liter, de.ending as x_1kg, ROUND((de.ending/b.capacity)*100, 0) as  pct, a.header_id
                from tanks_report_order a
                left join tanks b on a.tank_id = b.tank_id
                left join cte_day_entries cte on a.tank_id = cte.tank_id
                left join day_entry de on cte.tank_id = de.tank_id and de.day_entry_id = cte.max_day_entry_id 
                order by a.order_shown;
                
                select * from temp_tank_farms; 

                drop temporary table if exists temp_tank_farms;
                `;
}

const GetAllTanksinFarm = async(request, response) => {
        try {
                const params = request.query;
                let qry = `
                drop temporary table if exists temp_tank_farms;
                create temporary table if not exists temp_tank_farms as
                with cte_max_day as
                (
                    select de.tank_id, max(de.entry_date) as max_entry_date
                    from day_entry de 
                    where de.deleted = false and de.entry_date <= ${params.filter}
                        and ending is not null
                    group by de.tank_id 
                ),  cte_day_entries as 
                (
                    select de.tank_id, max(de.day_entry_id) as max_day_entry_id
                    from day_entry de
                    inner join cte_max_day cmax on de.tank_id = cmax.tank_id and de.entry_date = cmax.max_entry_date
                    where de.deleted = false and de.entry_date <= ${params.filter}
                        and ending is not null
                    group by de.tank_id 
                )
                
                select b.tank_id, coalesce(b.tank_no, a.tank_report_name) as tank_no, b.tank_code, b.content, (b.capacity/1000) as x_1m_liter, de.ending as x_1kg, ROUND((de.ending/b.capacity)*100, 0) as  pct, a.header_id
                from tanks_report_order a
                left join tanks b on a.tank_id = b.tank_id
                left join cte_day_entries cte on a.tank_id = cte.tank_id
                left join day_entry de on cte.tank_id = de.tank_id and de.day_entry_id = cte.max_day_entry_id 
                order by a.order_shown;
                
                select * from temp_tank_farms;
                 

                select y.tank_report_name,  x.tank_code, x.pct
                from 
                (
                        select header_id, 
                                json_arrayagg(tank_code) as tank_code,
                                json_arrayagg(coalesce(pct,0)) as pct
                        from temp_tank_farms 
                        where header_id is not null
                        group by header_id
                ) x
                inner join tanks_report_order y on x.header_id = y.recid
                order by order_shown;

                select 
                        json_arrayagg(tank_code) as tank_code,
                        json_arrayagg(coalesce(pct,0)) as pct
                from temp_tank_farms 
                where header_id is not null; 

                drop temporary table if exists temp_tank_farms;
                `;
                const res = await db.query(qry);
                // let chartdata = {};
                // // chartdata.headers = res[3];
                // chartdata.groupdata = [];
                // chartdata.groupdata.push(res[4]);
                // chartdata.groupdata.push(res[5]);
                // chartdata.groupdata.push(res[6]);
                response.json({ success: true, list: res[2], groupchartdata: res[3], chartdata: res[4][0] });
        }catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const TankFarm = {
        GetAllTanksinFarm, 
}

module.exports = TankFarm;