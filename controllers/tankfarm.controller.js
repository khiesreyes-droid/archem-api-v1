const db = require('../db');
const Excel = require('exceljs');
const uuid = require('uuid');

const ExportTankFarm = async (request, response) => {

  const params = request.query;

  try {
    db.SetDbName('archem');
    const qry = TankFarmGenerateSql(params);
    const res = await db.query(qry);

    let workbook = new Excel.Workbook();
    let ws = workbook.addWorksheet('Report')

    ws.getCell("A1").value = "Tank No";
    ws.getCell("B1").value = "Tank Code";
    ws.getCell("C1").value = "Content";
    ws.getCell("D1").value = "x1M liter";
    ws.getCell("E1").value = "x 1kg";
    ws.getCell("F1").value = "%";


    // ws.mergeCells("A1","A2");
    // ws.mergeCells("B1","B2");
    // ws.mergeCells("C1","C2");
    // ws.mergeCells("D1","D2");
    // ws.mergeCells("E1","E2");
    // ws.mergeCells("L1","L2");

    ws.columns = [
      { key: "tank_no" },
      { key: "tank_code" },
      { key: "content" },
      { key: "x_1m_liter" },
      { key: "x_1kg" },
      { key: "pct" }
    ];

    const rows = res[6];
    rows.forEach((e, index) => {
      ws.addRow({
        ...e
      }).commit();
    });

    const rows2 = res[9];
    rows2.forEach((e, index) => {
      ws.addRow({
        ...e
      }).commit();
    });


    ws.getColumn(4).numFmt = '#,##0';
    ws.getColumn(5).numFmt = '#,##0';
    ws.getColumn(6).numFmt = "0.0\\%";

    // ws.getCell("E1").alignment = { vertical: 'middle', horizontal: 'center' }; 
    // ws.getCell("F1").alignment = { vertical: 'middle', horizontal: 'center' }; 
    // ws.getCell("I1").alignment = { vertical: 'middle', horizontal: 'center' }; 
    // ws.getCell("L1").alignment = { vertical: 'middle', horizontal: 'center' }; 
    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader("Content-Disposition", "attachment; filename=inventorysummaryreport.xlsx");
    return workbook.xlsx.write(response).then(function () { response.end(); })
    // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

    // response.setHeader("Content-disposition", `attachment;`); 
    // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    // streamFile.pipe(response);
  } catch (error) {
    response.status(500).send({ error: error.message });
  }
}

const TankFarmGenerateSql = (params, user) => {
  db.SetDbName('archem');
  const qry = `
                SET @header_id_finished_products = null;
                SET @header_id_wip = null;
                SELECT recid INTO @header_id_finished_products FROM tanks_report_order WHERE tank_report_name = 'FINISHED PRODUCTS';
                SELECT recid INTO @header_id_wip FROM tanks_report_order WHERE tank_report_name = 'WORK-IN-PROGRESS';
        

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
                
                select b.tank_id, coalesce(b.tank_no, a.tank_report_name) as tank_no, b.tank_code, b.content, (b.capacity/1000) as x_1m_liter, de.ending as x_1kg, ROUND((de.ending/b.capacity)*100, 0) as  pct, a.header_id, case when a.is_header = 1 then a.recid else a.header_id end as master_recid
                from tanks_report_order a
                left join tanks b on a.tank_id = b.tank_id
                left join cte_day_entries cte on a.tank_id = cte.tank_id
                left join day_entry de on cte.tank_id = de.tank_id and de.day_entry_id = cte.max_day_entry_id 
                where (
                -- 1. If the user has NO allowed tanks (or user_id is null), include ALL tanks
                    not exists (
                        select 1 
                        from archem_system.user_allowed_tanks uat 
                        where uat.user_id = '${user}'
                    )
                    or 
                    -- 2. Otherwise, include ONLY the tanks allowed for this user
                    a.tank_id in (
                        select uat.tank_id 
                        from archem_system.user_allowed_tanks uat 
                        where uat.user_id = '${user}'
                    )
                )
                order by a.order_shown;
                
                select * from temp_tank_farms where (master_recid <> @header_id_finished_products and master_recid <> @header_id_wip );
                 
                select y.tank_report_name,  cast(x.tank_code as JSON) as tank_code, cast(x.pct as JSON) as pct
                from 
                (
                        select a.header_id, 
                        concat(
                          '[',
                          group_concat(
                            concat('"', tank_code, '"')
                            order by b.order_shown
                          ),
                          ']'
                        ) as tank_code,
                        concat(
                            '[',
                            group_concat(
                                    concat(coalesce(pct,0))
                                    order by b.order_shown
                            ),
                            ']'
                        ) as pct
                from temp_tank_farms a
                inner join tanks_report_order b on a.tank_id = b.tank_id
                where a.header_id is not null
                group by a.header_id
                ) x
                inner join tanks_report_order y on x.header_id = y.recid
                order by order_shown;

                select 
                        json_arrayagg(tank_code) as tank_code,
                        json_arrayagg(coalesce(pct,0)) as pct
                from temp_tank_farms 
                where header_id is not null; 

                select * from temp_tank_farms where (master_recid = @header_id_finished_products or master_recid = @header_id_wip );
                drop temporary table if exists temp_tank_farms;
                `;
  return qry;
}

const GetAllTanksinFarm = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const user = request.user.username;
    const qry = TankFarmGenerateSql(params, user);
    const res = await db.query(qry);
    // let chartdata = {};
    // // chartdata.headers = res[3];
    // chartdata.groupdata = [];
    // chartdata.groupdata.push(res[4]);
    // chartdata.groupdata.push(res[5]);
    // chartdata.groupdata.push(res[6]);
    response.json({ success: true, list: res[6], groupchartdata: res[7], chartdata: res[8][0], list_finished_products: res[9] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const TankFarm = {
  GetAllTanksinFarm,
  ExportTankFarm
}

module.exports = TankFarm;