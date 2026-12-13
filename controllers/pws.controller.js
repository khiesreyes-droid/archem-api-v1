const db = require('../db');
const Excel = require('exceljs');
const uuid = require('uuid');
const fs = require('fs');
const moment = require('moment');
const utils = require('../utils');

const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

const GetAllDropDownSource = async (request, response) => {
  try {
    db.SetDbName('archem');
    const user = request.user.username;
    const qry = ` 
      select distinct case when movement_type_name like 'Inter-Tank%' then -2 else movement_type_id end as movement_type_id, 
              case when movement_type_name like 'Inter-Tank%' then 'Inter-Tank' else movement_type_name end as movement_type_name,
              order_shown
      from movement_type 
      where deleted = 0 
      order by order_shown;
      select -100 as tank_id, 'Tank No' as tank_no, null as tank_num, 'Content' as content, 'Tank Code' as tank_code, 'Item Group' as item_group
      UNION ALL
      select 
        tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group 
      from tanks 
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
      select settings_value from archem.settings where settings_name = 'lock_dates_until';
    `;
    const res = await db.query(qry);
    response.json({ success: true, movementtype: res[0], tanks: res[1], lockDatesUntil: res[2][0].settings_value });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SavePWS = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;

    const qry = `call sp_PWS_Save(?,?,?,?,?,?)`;
    const qryParams = [params.pwsid, params.movementdate, params.pws_movement_type.movement_type_id, params.source_tank_id.tank_id, params.receiving_tank_id === null ? null : params.receiving_tank_id.tank_id, params.entered_by];

    const res = await db.query(qry, qryParams);
    response.json({ success: true, controlno: res[0][0], error: '', });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, controlno: '' });
  }
}

const ExportPMS = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    let filter = params.filter;
    if (filter === null || filter === undefined) { filter = '' };
    filter = filter.replace(/ispending = '1'/g, 'pws.pws_movement_id is null');
    filter = filter.replace(/ispending = '0'/g, 'pws.pws_movement_id is not null');
    filter = filter.replace(/"/g, '');
    filter = filter.length > 0 ? 'where ' + filter : '';
    const qry = `
                with cte_movements_last_entry_per_day as
                (
                        select tank_id, movement_date, max(pws_movement_id) as max_pws_movement_id
                        from pws_movements 
                        where deleted = false and is_cancelled = false
                        group by tank_id, movement_date 
                ), cte_today as
                (
                        SELECT  pws_movement_id,a.tank_id, a.movement_date, pws_id,
                                close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, close_kilogram 
                        FROM pws_movements a
                        inner join cte_movements_last_entry_per_day b on a.pws_movement_id = b.max_pws_movement_id
                ), cte_yesterday as
                (
                        SELECT
                                tank_id, entry_date, close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, ending
                        FROM day_entry
                        WHERE deleted = false
                                AND is_cancelled = false
                )

                select  distinct a.pws_id, a.control_no, date_format(a.movement_date, '%a') as week_day, date_format(a.movement_date, '%d-%M-%Y') as movement_date, 
                        case when a.movement_type_id = -2 then 'Inter Tank' else b.movement_type_name end as movement_type_name,
                        st.tank_no as source_tank_no, rt.tank_no as receiving_tank_no,
                        case when today.pws_movement_id is not null then today.close_tank_meter else yesterday.close_tank_meter end as source_open_tank_meter,  
                        case when today.pws_movement_id is not null then today.close_tank_liter else yesterday.close_temp end as source_open_tank_liter, 
                        case when today.pws_movement_id is not null then today.close_kilogram else yesterday.close_temp end as source_open_kilogram,

                        case when today_receive.pws_movement_id is not null then today_receive.close_tank_meter else yesterday_receive.close_tank_meter end as receive_open_tank_meter,  
                        case when today_receive.pws_movement_id is not null then today_receive.close_tank_liter else yesterday_receive.close_temp end as receive_open_tank_liter, 
                        case when today_receive.pws_movement_id is not null then today_receive.close_kilogram else yesterday_receive.close_temp end as receive_open_kilogram,
                        st.tank_code as source_tank_code, st.content as source_tank_name, 
                        rt.tank_code as receive_tank_code, rt.content as receive_tank_name
                from pws a
                left join movement_type b on a.movement_type_id = b.movement_type_id
                inner join vw_tanks st on a.source_tank_id = st.tank_id and a.movement_date between st.effective_from and st.effective_until
                left join vw_tanks rt on a.receiving_tank_id = rt.tank_id and a.movement_date between rt.effective_from and rt.effective_until
                left join pws_movements pws on a.pws_id = pws.pws_id
                left join cte_today today on (a.source_tank_id = today.tank_id ) and today.movement_date = a.movement_date
                left join cte_yesterday yesterday on (a.source_tank_id = yesterday.tank_id) and yesterday.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
                left join cte_today today_receive on (a.receiving_tank_id = today.tank_id) and today.movement_date = a.movement_date
                left join cte_yesterday yesterday_receive on (a.receiving_tank_id = yesterday_receive.tank_id) and yesterday_receive.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
                ${filter}
                order by a.control_no
                `;

    const res = await db.query(qry);

    let workbook = new Excel.Workbook();
    const filename = `product_movement_slip${moment().format('MMddyyyy')}.xlsx`;
    const file = __dirname + `/templates/pmslist.xlsx`;

    // const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true});

    let rowCtr = 2, rowStart = 6;
    workbook.xlsx.readFile(file)
      .then(function () {
        let worksheet = workbook.getWorksheet("Sheet1");
        for (let report of res) {
          rowCtr++;
          worksheet.getCell(`A${rowCtr}`).value = report.control_no;
          worksheet.getCell(`B${rowCtr}`).value = report.movement_date;
          worksheet.getCell(`C${rowCtr}`).value = report.movement_type_name;
          worksheet.getCell(`D${rowCtr}`).value = utils.tryParseStringToNumber(report.source_tank_no);
          worksheet.getCell(`E${rowCtr}`).value = report.source_tank_code;
          worksheet.getCell(`F${rowCtr}`).value = report.source_tank_name;
          worksheet.getCell(`G${rowCtr}`).value = utils.tryParseStringToNumber(report.source_open_tank_meter);
          worksheet.getCell(`H${rowCtr}`).value = utils.tryParseStringToNumber(report.source_open_tank_liter);
          worksheet.getCell(`I${rowCtr}`).value = utils.tryParseStringToNumber(report.source_open_kilogram);
          worksheet.getCell(`J${rowCtr}`).value = report.receiving_tank_no;
          worksheet.getCell(`K${rowCtr}`).value = utils.tryParseStringToNumber(report.receive_tank_code);
          worksheet.getCell(`L${rowCtr}`).value = utils.tryParseStringToNumber(report.receive_tank_name);
          worksheet.getCell(`M${rowCtr}`).value = utils.tryParseStringToNumber(report.receive_open_tank_meter);
          worksheet.getCell(`N${rowCtr}`).value = report.receive_open_liter;
          worksheet.getCell(`O${rowCtr}`).value = utils.tryParseStringToNumber(report.receive_open_kilogram);


          worksheet.getCell(`G${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          worksheet.getCell(`H${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          worksheet.getCell(`I${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          worksheet.getCell(`M${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          worksheet.getCell(`N${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
          worksheet.getCell(`O${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
        }

        for (let rowNumber = rowStart; rowNumber <= rowCtr; rowNumber++) {
          for (let i = 2; i <= 22; i++) {
            worksheet.getCell(`${utils.toColumnName(i)}${rowNumber}`).border = {
              top: { style: 'thin' },
              left: { style: 'thin' },
              bottom: { style: 'thin' },
              right: { style: 'none' }
            }
          }
        }

      })
      .then(function () {
        response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.setHeader("Content-Disposition", "attachment; filename=" + filename);
        return workbook.xlsx.write(response).then(function () { response.end(); })
      });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, details: null });
  }

}

const GetAllPMS = async (request, response) => {
  try {
    db.SetDbName('archem');
    const user = request.user.username;
    const params = request.query;
    let filter = params.filter;
    if (filter === null || filter === undefined) { filter = '' };
    filter = filter.replace(/ispending = '1'/g, 'pws.pws_movement_id is null');
    filter = filter.replace(/ispending = '0'/g, 'pws.pws_movement_id is not null');
    filter = filter.replace(/"/g, '');
    filter = filter.length > 0 ? 'where ' + filter : '';

    filter += filter.length > 0 ? ' AND  a.is_cancelled = false' : ' where a.is_cancelled = false';

    const qry = `
                with cte_movements_last_entry_per_day as
                (
                        select tank_id, movement_date, max(pws_movement_id) as max_pws_movement_id
                        from pws_movements 
                        where deleted = false and is_cancelled = false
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
                        group by tank_id, movement_date 
                ), cte_today as
                (
                        SELECT  pws_movement_id,a.tank_id, a.movement_date, pws_id,
                                close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, close_kilogram 
                        FROM pws_movements a
                        inner join cte_movements_last_entry_per_day b on a.pws_movement_id = b.max_pws_movement_id
                        where
                              (
                            not exists (
                              select 1 
                              from archem_system.user_allowed_tanks uat 
                              where uat.user_id = '${user}'
                            )
                            or 
                            a.tank_id in (
                              select uat.tank_id 
                              from archem_system.user_allowed_tanks uat 
                              where uat.user_id = '${user}'
                            )
                          )
                ), cte_yesterday as
                (
                        SELECT
                                tank_id, entry_date, close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, ending
                        FROM day_entry
                        WHERE deleted = false
                          AND is_cancelled = false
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
                )

                select  distinct a.pws_id, a.control_no, date_format(a.movement_date, '%a') as week_day, date_format(a.movement_date, '%d-%b-%Y') as movement_date, 
                        case when a.movement_type_id = -2 then 'Inter Tank' else b.movement_type_name end as movement_type_name,
                        st.tank_no as source_tank_no, rt.tank_no as receiving_tank_no,
                        case when today.pws_movement_id is not null then today.close_tank_meter else yesterday.close_tank_meter end as source_open_tank_meter,  
                        case when today.pws_movement_id is not null then today.close_tank_liter else yesterday.close_temp end as source_open_tank_liter, 
                        case when today.pws_movement_id is not null then today.close_kilogram else yesterday.close_temp end as source_open_kilogram,

                        case when today_receive.pws_movement_id is not null then today_receive.close_tank_meter else yesterday_receive.close_tank_meter end as receive_open_tank_meter,  
                        case when today_receive.pws_movement_id is not null then today_receive.close_tank_liter else yesterday_receive.close_temp end as receive_open_tank_liter, 
                        case when today_receive.pws_movement_id is not null then today_receive.close_kilogram else yesterday_receive.close_temp end as receive_open_kilogram,
                        st.tank_code as source_tank_code, st.content as source_tank_name, 
                        rt.tank_code as receive_tank_code, rt.content as receive_tank_name
                from pws a
                left join movement_type b on a.movement_type_id = b.movement_type_id and a.is_cancelled = false
                left join vw_tanks st on a.source_tank_id = st.tank_id and a.movement_date between st.effective_from and st.effective_until
                left join vw_tanks rt on a.receiving_tank_id = rt.tank_id and a.movement_date between rt.effective_from and rt.effective_until
                left join pws_movements pws on a.pws_id = pws.pws_id  and pws.is_cancelled = false
                left join cte_today today on (a.source_tank_id = today.tank_id ) and today.movement_date = a.movement_date
                left join cte_yesterday yesterday on (a.source_tank_id = yesterday.tank_id) and yesterday.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
                left join cte_today today_receive on (a.receiving_tank_id = today.tank_id) and today.movement_date = a.movement_date
                left join cte_yesterday yesterday_receive on (a.receiving_tank_id = yesterday_receive.tank_id) and yesterday_receive.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
                ${filter}
                order by a.control_no;

                select count(*) as total_pending
                from pws a
                left join pws_movements pws on a.pws_id = pws.pws_id  and pws.is_cancelled = false
                where  pws.pws_movement_id is null
                AND a.is_cancelled = false;
                `;

    const res = await db.query(qry);
    response.json({ success: true, list: res[0], totalpending: res[1][0].total_pending, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, controlno: '' });
  }
}

const GetPwsDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `select pws_id, control_no, movement_date, movement_type_id, source_tank_id, receiving_tank_id from pws where pws_id = ?`;
    const res = await db.query(qry, [params.pwsid]);

    response.json({ success: true, error: '', details: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, details: null });
  }
}

const ExportPMSToExcel = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `with cte_movements_last_entry_per_day as
        (
                select tank_id, movement_date, max(pws_movement_id) as max_pws_movement_id
                from pws_movements 
                where deleted = false and is_cancelled = false
                group by tank_id, movement_date 
        ), cte_today as
        (
                SELECT  pws_movement_id,a.tank_id, a.movement_date, pws_id,
                        close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, close_kilogram 
                FROM pws_movements a
                inner join cte_movements_last_entry_per_day b on a.pws_movement_id = b.max_pws_movement_id
        ), cte_yesterday as
        (
                SELECT
                        tank_id, entry_date, close_tank_meter, close_temp, close_frac_meter, close_course, close_sg, close_tank_liter, close_frac_liter, ending
                FROM day_entry
                WHERE deleted = false
                        AND is_cancelled = false
        )

        select  distinct a.pws_id, a.control_no, date_format(a.movement_date, '%a') as week_day, date_format(a.movement_date, '%d-%M-%Y') as movement_date, 
                case when a.movement_type_id = -2 then 'Inter Tank' else b.movement_type_name end as movement_type_name,
                st.tank_no as source_tank_no, rt.tank_no as receiving_tank_no,
                case when today.pws_movement_id is not null then today.close_tank_meter else yesterday.close_tank_meter end as source_open_tank_meter,  
                case when today.pws_movement_id is not null then today.close_tank_liter else yesterday.close_temp end as source_open_tank_liter, 
                case when today.pws_movement_id is not null then today.close_kilogram else yesterday.close_temp end as source_open_kilogram,

                case when today_receive.pws_movement_id is not null then today_receive.close_tank_meter else yesterday_receive.close_tank_meter end as receive_open_tank_meter,  
                case when today_receive.pws_movement_id is not null then today_receive.close_tank_liter else yesterday_receive.close_temp end as receive_open_tank_liter, 
                case when today_receive.pws_movement_id is not null then today_receive.close_kilogram else yesterday_receive.close_temp end as receive_open_kilogram,
                st.tank_code as source_tank_code, st.content as source_tank_name, 
                rt.tank_code as receive_tank_code, rt.content as receive_tank_name
        from pws a
        left join movement_type b on a.movement_type_id = b.movement_type_id 
        inner join vw_tanks st on a.source_tank_id = st.tank_id and a.movement_date between st.effective_from and st.effective_until
        left join vw_tanks rt on a.receiving_tank_id = rt.tank_id and a.movement_date between rt.effective_from and rt.effective_until
        left join pws_movements pws on a.pws_id = pws.pws_id
        left join cte_today today on (a.source_tank_id = today.tank_id ) and today.movement_date = a.movement_date
        left join cte_yesterday yesterday on (a.source_tank_id = yesterday.tank_id) and yesterday.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
        left join cte_today today_receive on (a.receiving_tank_id = today.tank_id) and today.movement_date = a.movement_date
        left join cte_yesterday yesterday_receive on (a.receiving_tank_id = yesterday_receive.tank_id) and yesterday_receive.entry_date = date_add(a.movement_date, INTERVAL -1 DAY)
        where a.pws_id = ?`;

    const res = await db.query(qry, [params.pwsid]);
    const guidForClient = uuid.v1();
    // const pathNameWithGuid = `${guidForClient}_result.xlsx`;
    let workbook = new Excel.Workbook();
    // const path = __dirname;
    const filename = `pms_control_no_${res[0].control_no}.xlsx`;
    const file = __dirname + `/templates/pms.xlsx`;


    workbook.xlsx.readFile(file)
      .then(function () {
        let worksheet = workbook.getWorksheet("pms");
        worksheet.getCell("W1").value = res[0].control_no;
        let movementCell = 'W3';
        switch (res[0].movement_type_name) {
          case "From Prod":
            movementCell = 'W3';
            break;
          case "To Prod":
            movementCell = 'W5';
            break;
          case "Inter Tank":
            movementCell = 'W7';
            break;
          case "Sale":
            movementCell = 'W9';
            break;
          case "Delivery":
            movementCell = 'W11';
            break;
          default:
            break;
        }
        worksheet.getCell(movementCell).value = 'X';
        worksheet.getCell("B16").value = res[0].source_tank_name;
        worksheet.getCell("I16").value = res[0].source_tank_no;
        worksheet.getCell("V16").value = res[0].receiving_tank_no;
        worksheet.getCell("D24").value = res[0].movement_date;
        worksheet.getCell("G24").value = res[0].source_open_tank_meter;
        worksheet.getCell("K24").value = res[0].source_open_tank_liter;
        worksheet.getCell("N24").value = res[0].source_open_kilogram;
        worksheet.getCell("Q24").value = res[0].receive_open_tank_meter;
        worksheet.getCell("U24").value = res[0].receive_open_tank_liter;
        worksheet.getCell("Y24").value = res[0].receive_open_kilogram;
      })
      .then(function () {
        response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.setHeader("Content-Disposition", "attachment; filename=" + filename);
        return workbook.xlsx.write(response).then(function () { response.end(); })
      });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message, details: null });
  }
}

const PWS = {
  GetAllDropDownSource,
  SavePWS,
  GetAllPMS,
  GetPwsDetails,
  ExportPMSToExcel,
  ExportPMS
}

module.exports = PWS;