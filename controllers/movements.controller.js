const db = require('../db');
const db2 = require('../database');
const Excel = require('exceljs');
const uuid = require('uuid');
const fs = require('fs');
const moment = require('moment');
const { exit } = require('process');

const ExportMovement = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = MovementEntryGenerateSQL(params);
    const res = await db.query(qry);


    let workbook = new Excel.Workbook();
    let ws = workbook.addWorksheet('Report')

    ws.getCell("A1").value = "Month";
    ws.getCell("B1").value = "Date";
    ws.getCell("C1").value = "Ctrl No";
    ws.getCell("D1").value = "PMS No";
    ws.getCell("E1").value = "Type";
    ws.getCell("F1").value = "Tank No";
    ws.getCell("G1").value = "Tank Code";
    ws.getCell("H1").value = "Tank Name";
    ws.getCell("I1").value = "Item Group";

    ws.mergeCells("J1", "L1");
    ws.getCell("J1").value = "BEGINNING";
    ws.getCell("J2").value = "Open";
    ws.getCell("K2").value = "Temp";
    ws.getCell("L2").value = "Kilogram";

    ws.mergeCells("M1", "O1");
    ws.getCell("M1").value = "ENDING";
    ws.getCell("M2").value = "Open";
    ws.getCell("N2").value = "Temp";
    ws.getCell("O2").value = "Kilogram";

    ws.getCell("P1").value = "Movement";
    ws.getCell("Q1").value = "Remarks";
    ws.columns = [
      { key: "month_name" },
      { key: "datemovement" },
      { key: "control_no" },
      { key: "pms_no" },
      { key: "movement_type_name" },
      { key: "tank_no" },
      { key: "tank_code" },
      { key: "tank_name" },
      { key: "item_group" },
      { key: "open" },
      { key: "open_temp" },
      { key: "open_kilogram" },
      { key: "close" },
      { key: "close_temp" },
      { key: "close_kilogram" },
      { key: "movement" },
      { key: "remarks" }
    ];

    const rows = res;
    rows.forEach((e, index) => {
      ws.addRow({
        ...e
      }).commit();
    });

    ws.mergeCells("A1", "A2");
    ws.mergeCells("B1", "B2");
    ws.mergeCells("C1", "C2");
    ws.mergeCells("D1", "D2");
    ws.mergeCells("E1", "E2");
    ws.mergeCells("F1", "F2");
    ws.mergeCells("G1", "G2");
    ws.mergeCells("H1", "H2");
    ws.mergeCells("I1", "I2");
    ws.mergeCells("P1", "P2");
    ws.mergeCells("Q1", "Q2");

    ws.getColumn(10).numFmt = '#,##0.000;[Red](#,##0.000);"-";@';
    ws.getColumn(11).numFmt = '#,##0;[Red](#,##0);"-";@';
    ws.getColumn(12).numFmt = '#,##0.00;[Red](#,##0.00);"-";@';

    ws.getColumn(13).numFmt = '#,##0.000;[Red](#,##0.000);"-";@';
    ws.getColumn(14).numFmt = '#,##0;[Red](#,##0);"-";@';
    ws.getColumn(15).numFmt = '#,##0.00;[Red](#,##0.00);"-";@';


    ws.getCell("A1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("B1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("C1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("D1").alignment = { vertical: 'middle', horizontal: 'center' };

    ws.getCell("E1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("F1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("G1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("H1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("I1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("L1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("O1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("P1").alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getCell("Q1").alignment = { vertical: 'middle', horizontal: 'center' };
    response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader("Content-Disposition", "attachment; filename=inventorysummaryreport.xlsx");
    return workbook.xlsx.write(response).then(function () { response.end(); })


  } catch (error) {
    response.status(500).send({ error: error.message });
  }
}


const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

const CancelMovement = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;

    const qry = `update pws_movements set is_cancelled = true, reason_for_cancellation = ?, cancelled_by = ?, date_cancelled = current_timestamp()
                           where pws_movement_id = ? or pws_movement_id = ?;`;
    const qryParams = [params.reason, params.cancelby, params.movementid, params.tankoutmovementid];
    await db.query(qry, qryParams);
    response.json({ success: true });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SaveMovement = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;

    let qry = '';
    qry = `select 1 from holidays where holiday_date = STR_TO_DATE(?,'%m/%d/%Y') and is_cancelled = 0 and deleted = false`;
    const resIsHoliday = await db.query(qry, [params.movementdate]);
    if (resIsHoliday.length > 0) {
      const errormsg = `The entry date ${params.movementdate} is marked as holiday. No entry is allowed for this day. Please select a different date.`;
      return response.json({ success: false, controlno: '', error: errormsg });
    }

    let qryParams = [
      params.pwsmovementid, params.pwsid, params.outpwsmovementid, params.intertankid,
      params.monthname, params.movementdate, params.movement_type, params.tank,
      NullIfEmpty(params.close), NullIfEmpty(params.close_temp), NullIfEmpty(params.close_frac_meter), NullIfEmpty(params.close_course), NullIfEmpty(params.close_sg), NullIfEmpty(params.close_tank_liter), NullIfEmpty(params.close_frac_liter), NullIfEmpty(params.close_kilogram),
      null, NullIfEmpty(params.remarks),
      NullIfEmpty(((params.out_tank !== undefined && params.out_tank !== null) ? params.out_tank : null)),
      NullIfEmpty(params.out_close), NullIfEmpty(params.out_close_temp), NullIfEmpty(params.out_close_frac_meter), NullIfEmpty(params.out_close_course), NullIfEmpty(params.out_close_sg), NullIfEmpty(params.out_close_tank_liter), NullIfEmpty(params.out_close_frac_liter), NullIfEmpty(params.out_close_kilogram),
      null, NullIfEmpty(params.out_remarks), NullIfEmpty(params.username), params.tank_in_kilograms_entry, params.tank_out_kilograms_entry, params.pms_no
    ];

    qry = `call sp_Movements_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

    const res = await db.query(qry, qryParams);
    console.log(res);

    response.json({ success: true, controlno: res[0][0].ctrl_no, error: '' });

  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetMovementEntryDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `call sp_Movements_GetDetails(?)`;

    const res = await db.query(qry, [request.query.movementid]);
    let tankin = {};
    let tankout = {};
    let ids = res[0][0];
    for (let row of res[1]) {
      if (row.pws_movement_id === row.tank_in_movement_id) {
        tankin = row;
      } else {
        tankout = row;
      }
    }
    return response.json({ success: true, ids: ids, tankin: tankin, tankout: tankout, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, ids: [], tankin: [], tankout: [] });
  }
}

const MovementEntryGenerateSQL = (params) => {
  db.SetDbName('archem');
  let sortcolumn = params.sortcolumn;
  let sorttype = params.sorttype;
  let filter = params.filter;
  let sortforrownum = sortcolumn;

  if (sortcolumn === undefined || sortcolumn === null || sortcolumn === '' || sortcolumn === 'movement_date') {
    sortcolumn = "datemovement";
  }
  if (sorttype === undefined || sorttype === null) {
    sorttype = '';
  }

  if (filter === undefined || filter === null) {
    filter = '';
  }



  if (filter.trim().length > 0) {
    filter = filter.replace(/datemovement/g, 'a.movement_date');
    filter = filter.replace(/"/g, '');
    filter = filter.replace(/movement_id/g, 'movement_type_id');
    // filter = `where ${filter}`; original
    filter = ` and ${filter}`;
  }
  // added to filter cancelled by default
  filter = ' where a.is_cancelled = false ' + filter;

  const qry = ` 
                
        with cte_movements_close_temp as
        ( 
                select  
                        (row_number() over (partition by tank_id, movement_date order by pws_id))  as priority,
                        a.pws_movement_id, a.month_name, a.movement_date as datemovement, 
                        a.movement_date, a.movement_type_id, null as movement_type_name,
                        a.tank_id,  
                        a.close_tank_meter, a.close_temp, a.close_kilogram,
                        a.remarks, a.is_cancelled, a.pws_id, 0 as is_no_ops_day,
                        a.pms_no
                from pws_movements a  

                union all

                select 1000 as priority,-1 as pws_movement_id, 
                        date_format(no_ops_date, '%b') as month_name, 
                        no_ops_date as datemovement, 
                        no_ops_date as movement_date,
                        -100 as movement_type_id,
                        concat('No Operations Day', coalesce(concat(' - ', reason, ''), '')) as  movement_type_name,
                        null as tank_id,
                        null as close_tank_meter, null as close_temp, null as close_kilogram,
                        null as remarks, is_cancelled, no_ops_id * -1 as pws_id, 1 as is_no_ops_day,
                        null pms_no
                from pws_movements_no_operations 
                where is_cancelled = false 
        ), cte_movements_close as (
            select 
                    
                    a.priority,
                    a.pws_movement_id, a.month_name, a.datemovement, a.movement_date, a.movement_type_id, a.movement_type_name, tank_id, close_tank_meter, close_temp, close_kilogram, remarks, is_cancelled, pws_id, is_no_ops_day, a.pms_no
            from cte_movements_close_temp a
            where a.tank_id not in (select tank_id from cte_movements_close_temp where is_cancelled = true)
        ), cte_movements_close_cancelled_reorder as 
        (
            select 
                    case when is_cancelled = 1 then priority - 1 else priority end as priority,  
                    a.pws_movement_id, a.month_name, a.datemovement, a.movement_date, a.movement_type_id, a.movement_type_name, tank_id, close_tank_meter, close_temp, close_kilogram, remarks, is_cancelled, pws_id, is_no_ops_day, a.pms_no
            from cte_movements_close_temp a 
            where a.tank_id in (select tank_id from cte_movements_close_temp where is_cancelled = true)
        ), cte_movements_close_cancelled as
        (
            select
                    (row_number() over (partition by tank_id, datemovement order by pws_id))  as priority,
                    a.pws_movement_id, a.month_name, a.datemovement, a.movement_date, a.movement_type_id, a.movement_type_name, tank_id, close_tank_meter, close_temp, close_kilogram, remarks, is_cancelled, pws_id, is_no_ops_day, a.pms_no
            from cte_movements_close_cancelled_reorder a
            where is_cancelled = false
            
            union all
            select 
                    a.priority,
                    a.pws_movement_id, a.month_name, a.datemovement, a.movement_date, a.movement_type_id, a.movement_type_name, tank_id, close_tank_meter, close_temp, close_kilogram, remarks, is_cancelled, pws_id, is_no_ops_day, a.pms_no
            from cte_movements_close_cancelled_reorder a
            where is_cancelled = true
        ), cte_close as
        (
            select * 
            from cte_movements_close  
            union all
            select * from cte_movements_close_cancelled 
        )  

        select
                a.pws_movement_id, a.month_name, a.movement_date as datemovement, 
                date_format(a.movement_date, '%d-%b') as movement_date, pws.control_no, 
                case when a.pws_id < 0 then a.movement_type_name else c.movement_type_name end as movement_type_name, 
                t.tank_no, t.tank_code, t.content as tank_name, t.item_group,
                b.open_tank_meter as open, b.open_temp as open_temp, round(cast(b.open_kilogram as double),2) as open_kilogram, 
                a.close_tank_meter as close, a.close_temp as close_temp, round(a.close_kilogram,2) as close_kilogram,
                abs(round(b.open_kilogram - a.close_kilogram,2)) as movement, remarks, a.is_cancelled, a.pws_id, a.pms_no
        from cte_close a
        left join vw_movements_yesterday b on a.tank_id = b.tank_id and a.movement_date = b.movement_date and a.priority = b.priority
        left join pws on a.pws_id = pws.pws_id
        --         left join pws_movements move on pws.pws_id = move.pws_id
        left join movement_type c on a.movement_type_id = c.movement_type_id
        left join vw_tanks t on a.tank_id = t.tank_id and a.movement_date between t.effective_from and t.effective_until
        left join movement_type mt on case when a.pws_id < 0 then a.movement_type_name else c.movement_type_name end = mt.movement_type_name
        ${filter}
        order by ${sortcolumn} ${sorttype}, control_no ${sorttype}, mt.qry_sort_order asc; 
        `;

  // format(b.open_tank_meter, 3) as open, format(b.open_temp, 0) as open_temp, format(b.open_kilogram,2) as open_kilogram, 
  //         format(a.close_tank_meter, 3) as close, format(a.close_temp, 0) as close_temp, format(a.close_kilogram,2) as close_kilogram,
  //         format(b.open_kilogram - a.close_kilogram,2) as movement, remarks, a.is_cancelled, a.pws_id
  return qry;
}

const GetAllMovementEntries = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;

    const qry = MovementEntryGenerateSQL(params);
    // order by datemovement, tank_no, pws_movement_id
    // db.SetDbName('tanksounding');
    const res = await db.query(qry);

    return response.json({ success: true, items: res, totalcount: res.length, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetFractional = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const tankid = params.tankid;

    const openfracmeter = params.openfracmeter;
    const opencourse = params.opencourse;
    const closefracmeter = params.closefracmeter;
    const closecourse = params.closecourse;
    const outprefix = params.outprefix;

    const qry = `select f.fractional from fractional_per_tank f inner join tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?;
                             select f.fractional from fractional_per_tank f inner join tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?`;
    const res = await db.query(qry, [tankid, openfracmeter, opencourse, tankid, closefracmeter, closecourse]);
    response.json({ success: true, outprefix: outprefix, openfractional: res[0].length === 0 ? 0 : res[0][0].fractional, closefractional: res[1].length === 0 ? 0 : res[1][0].fractional });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetCourse = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const tankid = params.tankid;
    const open = params.open;
    const close = params.close;
    const outprefix = params.outprefix;

    // const qry = `select a.frac_course from tank_frac_height_course a inner join tanks t on a.tank_id = t.tank_id and t.deleted = false where a.tank_frac_heights_id = ? and t.tank_id = ?;
    //                 select a.frac_course from tank_frac_height_course a inner join tanks t on a.tank_id = t.tank_id and t.deleted = false where a.tank_frac_heights_id = ? and t.tank_id = ?`;
    const qry = `select courses_id as frac_course from fractional_per_tank_daily where tank_id = ? and fractional <= ? order by fractional limit 1;
                             select courses_id as frac_course from fractional_per_tank_daily where tank_id = ? and fractional <= ? order by fractional limit 1;
                `;
    const res = await db.query(qry, [tankid, open, tankid, close]);
    response.json({ success: true, outprefix: outprefix, opencourse: res[0].length === 0 ? '' : res[0][0].frac_course, closecourse: res[1].length === 0 ? '' : res[1][0].frac_course });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetTankLiter = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const tankid = params.tankid;
    const open = params.open;
    const close = params.close;
    const outprefix = params.outprefix;

    const qry = `select volume from tank_heights th inner join tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?;
                             select volume from tank_heights th inner join tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?`;
    const res = await db.query(qry, [open, tankid, close, tankid]);
    response.json({ success: true, outprefix: outprefix, openvolume: res[0].length === 0 ? 0 : res[0][0].volume, closevolume: res[1].length === 0 ? 0 : res[1][0].volume });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetSgValueOfTankAndTemp = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const tankid = params.tankid;
    const opentemp = params.opentemp;
    const closetemp = params.closetemp;
    const outprefix = params.outprefix;

    const qry = `select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?;
                                select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?`;
    const res = await db.query(qry, [tankid, opentemp, tankid, closetemp]);
    response.json({ success: true, outprefix: outprefix, opengravity: res[0].length === 0 ? 0 : res[0][0].gravity, closegravity: res[1].length === 0 ? 0 : res[1][0].gravity });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetAllDropDownOptions = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `select ref_doc_id, ref_doc_name from ref_doc where deleted = 0;
                                select distinct case when movement_type_name like 'Inter-Tank%' then -2 else movement_type_id end as movement_type_id, 
                                        case when movement_type_name like 'Inter-Tank%' then 'Inter-Tank' else movement_type_name end as movement_type_name, order_shown
                                from movement_type 
                                where deleted = 0 
                                order by order_shown;
                             select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group from tanks where deleted = 0 order by tank_num;
                  
                             select so.contract, cd.atw_no, cd.customer_delivery_id, cd.product, cd.customer
                            from logistics.customer_delivery cd 
                            left JOIN logistics.sales_order so on cd.sales_order_id = so.sales_order_id
                            left JOIN archem.pws_movements pm on pm.customer_delivery_id = cd.customer
                            where cd.is_cancelled = FALSE 
                                and cd.status_id IN (2,3)
                                AND pm.pws_movement_id is null;
                             `;
    const res = await db.query(qry);
    response.json({ success: true, refdoc: res[0], movementtype: res[1], tanks: res[2], pending_atw: res[3] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetControlNo = async (request, response) => {
  try {
    console.log('getcontrolno')
    db.SetDbName('archem');
    const params = request.query;
    let qry = `
                        SELECT -100 as pws_id, 'Ctrl No' as control_no, -100 as movement_type_id, -100 as source_tank_id, -100 as receiving_tank_id,
                                'Type' as movement_type_name, 'Source Tank' as source_tank_no, 'Tank Code' as source_tank_code, 'Content' as source_content,
                                'Receiving Tank' as receiving_tank_no, 'Tank Code' as receiving_tank_code, 'Content' as receiving_content, 'Date' as movement_date, '' as control_no_int
                        UNION ALL
                        select a.pws_id, cast(a.control_no as char) as control_no, a.movement_type_id, a.source_tank_id, a.receiving_tank_id, 
                                case when a.movement_type_id = -2 then 'Inter Tank' else mt.movement_type_name end as movement_type_name,  
                                t1.tank_no as source_tank_no, t1.tank_code as source_tank_code, t1.content as source_content, 
                                t2.tank_no as receiving_tank_no, t2.tank_code as receiving_tank_code, t2.content as receiving_content, 
                                date_format(a.movement_date, '%d-%b-%y') as movement_date, a.control_no as control_no_int
                        from pws a
                        left join pws_movements b on a.pws_id = b.pws_id and b.is_cancelled = false and b.deleted = false and b.pws_id <> ${params.pwsidtoedit || -1}
                        left join movement_type mt on a.movement_type_id = mt.movement_type_id
                        left join tanks t1 on a.source_tank_id = t1.tank_id
                        left join tanks t2 on a.receiving_tank_id = t2.tank_id
                        where b.pws_movement_id is null
                                and a.is_cancelled = false 
                        order by a.control_no_int
                        `;

    if (params.pwsidtoedit > 0) {
      qry = `
                        SELECT -100 as pws_id, 'Ctrl No' as control_no, -100 as movement_type_id, -100 as source_tank_id, -100 as receiving_tank_id,
                                'Type' as movement_type_name, 'Source Tank' as source_tank_no, 'Tank Code' as source_tank_code, 'Content' as source_content,
                                'Receiving Tank' as receiving_tank_no, 'Tank Code' as receiving_tank_code, 'Content' as receiving_content, 'Date' as movement_date
                        UNION ALL
                        select a.pws_id, cast(a.control_no as char) as control_no, a.movement_type_id, a.source_tank_id, a.receiving_tank_id, mt.movement_type_name, 
                                t1.tank_no as source_tank_no, t1.tank_code as source_tank_code, t1.content as source_content, 
                                t2.tank_no as receiving_tank_no, t2.tank_code as receiving_tank_code, t2.content as receiving_content, 
                                date_format(a.movement_date, '%d-%b-%y') as movement_date
                        from pws a
                        left join pws_movements b on a.pws_id = b.pws_id
                        left join movement_type mt on a.movement_type_id = mt.movement_type_id
                        left join tanks t1 on a.source_tank_id = t1.tank_id
                        left join tanks t2 on a.receiving_tank_id = t2.tank_id
                        where a.pws_id = ${params.pwsidtoedit}
                            order by a.control_no
                        `;
    }

    const res = await db.query(qry);
    let found = false;
    for (let row of res) {
      if (row.pws_id !== -100) {
        found = true;
      }
    }
    response.json({ success: true, controlno: (found ? res : []) });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }

}

const GetAllTanks = async (request, response) => {
  try {
    const params = request.query;

    const qry = `select a.tank_id, a.tank_no, a.tank_code, a.content, concat('Tank ', a.tank_no, ' - ', a.tank_code, ' (', a.content, ')') as tankname,
                        case when b.recid is null then 0 else 1 end as is_mapped
                    from pws_movements_no_operations c
                    inner join pws_movements_no_operations_tanks b on b.no_ops_id = c.no_ops_id and c.no_ops_date = ?
                    right join tanks a on a.tank_id = b.tank_id
                    where a.deleted = 0`;
    const res = await db.query(qry, [params.no_operations_date]);
    response.json(res);
  } catch (err) {
    next(err);
  }
}

const SaveNoOperationsDayPerTank = async (request, response) => {
  let conn = null;
  try {
    const params = request.body;
    if (params.deleted) {
      const qry = `
            with cte_tanks_for_cancellation as
            (
                select a.no_ops_id, a.no_ops_date, b.tank_id
                from pws_movements_no_operations a
                inner join pws_movements_no_operations_tanks b on a.no_ops_id = b.no_ops_id
                where a.no_ops_id = ?
            ) 
            update day_entry a
            inner join cte_tanks_for_cancellation b
                on a.entry_date = b.no_ops_date and a.tank_id = b.tank_id
            set 
                a.is_cancelled = 1, 
                a.date_cancelled = now(), 
                a.cancelled_by = ?, 
                a.reason_for_cancellation = 'No Operations Day Cancelled';
            

                        delete from pws_movements_no_operations_tanks where no_ops_id =?;
                        delete from pws_movements_no_operations where no_ops_id = ?;
            `;

      const qryParams = [params.no_ops_id, params.username, params.no_ops_id, params.no_ops_id];
      const res = await db.query(qry, qryParams);
      response.json({ success: true, error: '' });
      return;
    }

    conn = await db2.connection();
    await conn.beginTransaction();

    const tankIdsToCheck = params.selected_tank_ids.map(t => t.tank_id).join(',');
    const qryCheckPrevDayEntry = `
        SELECT
            tank_id,
            COUNT(*) as no_of_entry
        FROM archem.day_entry
        WHERE entry_date = DATE_ADD(?, INTERVAL -1 DAY)
            AND tank_id IN (${tankIdsToCheck})
            AND deleted = 0
            AND is_cancelled = 0
        group by tank_id;
        `;

    const resCheck = await conn.query(qryCheckPrevDayEntry, [params.no_ops_date]);
    if (resCheck[0].length !== params.selected_tank_ids.length) {
      const tanksWithMissingPrevEntry = params.selected_tank_ids.filter(t => !resCheck[0].some(tc => tc.tank_id === t.tank_id));
      const error = 'Tank sounding for date ' + moment(params.no_ops_date, "YYYY-MM-DD").add(-1, 'd').format("MMMM D, YYYY") + ' for tank no ' + tanksWithMissingPrevEntry.map(t => t.tank_no).join(', ') + ' is still incomplete. Plese complete this entry first.';
      await conn.rollback();
      await conn.release();
      response.json({ success: false, error });
      return;
    }

    const qryMain = `
            REPLACE INTO archem.pws_movements_no_operations
            SET
                no_ops_id = ?,
                no_ops_date = ?,
                reason = ?,
                entered_by = ?,
                date_entered = now();
        `;
    const qryParamsMain = [(params.no_ops_id === -1 ? null : params.no_ops_id), params.no_ops_date, params.remarks, params.username];
    const resMain = await conn.query(qryMain, qryParamsMain);
    const _noOpsId = resMain[0].insertId;

    await conn.query('update pws_movements_no_operations_tanks set for_deletion = true where no_ops_id = ?', [_noOpsId]);
    // await conn.query('delete from pws_movements_no_operations_tanks where no_ops_id = ?', [_noOpsId]);

    for (let tank of params.selected_tank_ids) {
      await conn.query(`insert into pws_movements_no_operations_tanks (no_ops_id, tank_id) values (?,?)`, [_noOpsId, tank.tank_id]);
    }



    const resSave = await conn.query(`call sp_NoOperationsDay_PerTank_Save(?)`, [params.no_ops_date]);

    await conn.commit();
    await conn.release();
    response.json({ success: true, error: '' });
  } catch (err) {
    if (conn) {
      await conn.rollback();
      await conn.release();
    }
    next(err);
  }
}

const SaveNoOperationsDay = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;
    if (!params.deleted) {
      // const qry = `replace into pws_movements_no_operations set no_ops_id = ?, no_ops_date =?, reason=?, entered_by=?, date_entered = now();`;
      const qry = `call sp_NoOperationsDay_Save(?,?,?,?)`;
      const qryParams = [(params.no_ops_id === -1 ? null : params.no_ops_id), params.no_ops_date, params.remarks, params.username];
      const res = await db.query(qry, qryParams);
      let error = '';
      let success = true;
      if (res[0][0].prev_day_entry_incomplete === 1) {
        success = false;
        error = 'Tank sounding for date ' + moment(params.no_ops_date, "YYYY-MM-DD").add(-1, 'd').format("MMMM D, YYYY") + ' is still incomplete. Plese complete this entry first.';
      }
      response.json({ success, error, cancelled: false, datecancelled: null });
    } else {
      const qry = `update pws_movements_no_operations set is_cancelled = true, cancelled_by = ?, date_cancelled = now() where no_ops_id = ?; 
                        update day_entry set is_cancelled = 1, date_cancelled = now(), cancelled_by = 'system', reason_for_cancellation = 'No Operations Day Cancelled' where entry_date = (select no_ops_date from pws_movements_no_operations where no_ops_id = ?);`;
      const qryParams = [params.username, params.no_ops_id, params.no_ops_id];
      const res = await db.query(qry, qryParams);
      response.json({ success: true, error: '', cancelled: true, datecancelled: (moment(params.no_ops_date).format("ddd, DD-MMM-YY")) });
    }

  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetAllNoOperationsDay = async (request, response) => {
  try {
    db.SetDbName('archem');
    // const params = request.query;
    // const qry = 'select no_ops_id as id, date_format(cast(no_ops_date as datetime), \'%Y-%m-%d %H:%i:%s\') as `start`, date_format(date_add(date_add(no_ops_date, interval 1 day), interval -1 second), \'%Y-%m-%d %H:%i:%s\') as `end`, \'No Operations Day\' as title,reason as `desc`, entered_by, true as allDay from pws_movements_no_operations where is_cancelled = false';
    const qry = 'call sp_NoOperations_GetAll()';
    const res = await db.query(qry);
    response.json({ success: true, list: res[0], error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, list: [], error: error.message });
  }
}

const Movements = {
  GetAllDropDownOptions,
  GetSgValueOfTankAndTemp,
  GetTankLiter,
  GetCourse,
  GetFractional,
  SaveMovement,
  GetAllMovementEntries,
  GetMovementEntryDetails,
  CancelMovement,
  ExportMovement,
  GetControlNo,
  SaveNoOperationsDay,
  GetAllNoOperationsDay,
  GetAllTanks,
  SaveNoOperationsDayPerTank
}

module.exports = Movements;