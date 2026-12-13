const db = require('../db');
const ExportToExcel = require('./exporttoexcel');
const moment = require('moment');

const Excel = require('exceljs');
const uuid = require('uuid');

db.SetDbName('archem');

const ExportDayEntries = async (request, response) => {

  const params = request.query;
  db.SetDbName('archem');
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
    ws.getCell("F2").value = "Tank Level";
    ws.getCell("G2").value = "Temp, degC";
    ws.getCell("H2").value = "Kilogram";

    ws.getCell("I2").value = "Tank Level";
    ws.getCell("J2").value = "Temp, degC";
    ws.getCell("K2").value = "Kilogram";

    ws.mergeCells("A1", "A2");
    ws.mergeCells("B1", "B2");
    ws.mergeCells("C1", "C2");
    ws.mergeCells("D1", "D2");
    ws.mergeCells("E1", "E2");
    ws.mergeCells("L1", "L2");

    ws.columns = [
      { key: "weekday" },
      { key: "date_entry" },
      { key: "tank_no" },
      { key: "tank_code" },
      { key: "tank_name" },
      { key: "open_tank_meter" },
      { key: "open_temp" },
      { key: "beginning" },
      { key: "close_tank_meter" },
      { key: "close_temp" },
      { key: "ending" },
      { key: "remarks" }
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
    return workbook.xlsx.write(response).then(function () { response.end(); })
    // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

    // response.setHeader("Content-disposition", `attachment;`); 
    // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    // streamFile.pipe(response);
  } catch (error) {
    response.status(500).send({ error: error.message });
  }
}


const GetAllTanks = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `select tank_id, concat_ws(' - ', lpad(cast(tank_no as char), 2, ' '), concat(rpad(tank_code,6, ' '), ' | ', content) ) as tank  from tanks where deleted = 0`;
    const res = await db.query(qry);
    response.json({ success: true, tanks: res });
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

    const qry = `select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?;
                                select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?`;
    const res = await db.query(qry, [tankid, opentemp, tankid, closetemp]);
    response.json({ success: true, opengravity: res[0].length === 0 ? 0 : res[0][0].gravity, closegravity: res[1].length === 0 ? 0 : res[1][0].gravity });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetCourses = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `select courses_id 
                                from fractional_per_tank_daily 
                                where tank_id = ? and fractional <= ?  and fractional_daily_source_id = 'F'
                                order by courses_id desc limit 1;
                        select courses_id 
                        from fractional_per_tank_daily 
                        where tank_id = ? and fractional <= ?  and fractional_daily_source_id = 'F'
                        order by courses_id desc limit 1;`;
    const res = await db.query(qry, [params.tankid, params.opentankmeter, params.tankid, params.closetankmeter]);
    response.json({ success: true, opencourse: res[0].length > 0 ? res[0][0]['courses_id'] : '', closecourse: res[1].length > 0 ? res[1][0]['courses_id'] : '' });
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

    const qry = `select volume from tank_heights th inner join tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?;
                             select volume from tank_heights th inner join tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?`;
    const res = await db.query(qry, [open, tankid, close, tankid]);
    response.json({ success: true, openvolume: res[0].length === 0 ? 0 : res[0][0].volume, closevolume: res[1].length === 0 ? 0 : res[1][0].volume });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetAdditionalLiters = async (request, response, next) => {
  try {
    const params = request.query;
    const qry = `select fractional from archem.fractional_per_tank where tank_id = ? and courses_id = ? and fraction_m = ?`;
    const res = await db.query(qry, [params.tankid, params.course, params.digit]);

    response.json({ additional: res && res.length > 0 ? res[0].fractional : 0 });
  } catch (err) {
    next(err);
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

    const qry = `select f.fractional from fractional_per_tank f inner join tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?;
                             select f.fractional from fractional_per_tank f inner join tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?;`;
    const res = await db.query(qry, [tankid, openfracmeter, opencourse, tankid, closefracmeter, closecourse]);
    response.json({ success: true, openfractional: res[0].length === 0 ? 0 : res[0][0].fractional, closefractional: res[1].length === 0 ? 0 : res[1][0].fractional });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetAllDayEntriesOLD = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const monthyear = params.monthyear;
    let tanksFilter = params.tanks;
    let noTankFilter = 1;
    let tanks = "0";

    if (tanksFilter !== undefined && tanksFilter !== null && tanksFilter.length > 0) {
      noTankFilter = 0;
      tanks = tanksFilter.join(",");
    }
    const qry = `
                create temporary table if not exists cte_tanks
                as
                (
                select t.tank_id, t.tank_no, t.tank_code, t.content, dt.dayentry_type_name, dt.dayentry_type_id, m.measurement_id, m.measurement_name, 
                        m.shown_order as m_shown_order,  dt.show_order as dt_show_order, 
                        case when dt.cross_join_to_measurements = 0 and dt.row_separator = 0  then 'kg' else null end as uom,
                        dt.row_separator, m.show_day_entry_type, m.cell_color
                from tanks t
                cross join dayentry_type dt on dt.cross_join_to_measurements = 1 and dt.deleted = false
                cross join measurements m
                where 1=${noTankFilter} or t.tank_id in (${tanks})
                
                union all
                
                select t.tank_id, t.tank_no, t.tank_code, t.content, dt.dayentry_type_name, dt.dayentry_type_id, null as measurement_id, null as measurement_name, 
                        null as m_shown_order, dt.show_order as dt_show_order,
                        case when dt.cross_join_to_measurements = 0 and dt.row_separator = 0 then 'kg'  else null end as uom,
                        dt.row_separator, 1 as show_day_entry_type, '#FFF2CC' as cell_color
                from tanks t
                cross join dayentry_type dt on dt.cross_join_to_measurements = 0 and dt.deleted = false
                where 1=${noTankFilter} or t.tank_id in (${tanks})
                ); 

                create temporary table if not exists tmpDayEntries as
                select row_number() over (order by tank_no, dt_show_order, m_shown_order) as row_ctr,  t.tank_no, case when t.measurement_id = 1 and t.dayentry_type_id = 'B' then cast(t.tank_no as char) else t.tank_code end as tank_code,
                        t.content, 
                        case when t.show_day_entry_type = 1 then t.dayentry_type_name else null end as dayentry_type_name,  
                        t.measurement_name, t.m_shown_order, t.dt_show_order, t.uom, t.row_separator, t.cell_color,
                        de.*
                from cte_tanks t
                left join dayentry de on t.tank_id = de.tank_id and t.dayentry_type_id = de.dayentry_type_id and t.measurement_id = de.measurement_id  and de.month_year = '${monthyear}'
                order by tank_no, dt_show_order, m_shown_order;


                select * from tmpDayEntries;
                select tank_no, min(row_ctr) as min_row, max(row_ctr) as max_row from tmpDayEntries group by tank_no;

                drop temporary table if exists cte_tanks;
                drop temporary table if exists tmpDayEntries;
                `;
    const res = await db.query(qry);

    return response.json({ success: true, entries: res[2], groupings: res[3], error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
};

const GetAllDropDownOptions = async (request, response) => {
  try {
    db.SetDbName('archem');
    const user = request.user.username;
    const qry = `
                select -100 as tank_id, 'Tank No' as tank_no, null as tank_num, 'Content' as content, 'Tank Code' as tank_code, 'Item Group' as item_group
                UNION ALL
                select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group 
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
                `;
    const res = await db.query(qry);
    response.json({ success: true, tanks: res });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetMovementSummary = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const user = request.user.username;
    const qry = `with cte_data as (
                        select a.movement_type_id, sum(final_weight) as final_weight
                        from movements a  
                        where a.tank_id = ?
                            and a.movement_date = ?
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
                        group by a.movement_type_id 
                    )
                    
                    select mt.movement_type_name, coalesce(b.final_weight, 0) as final_weight
                    from movement_type mt
                    left join cte_data b on mt.movement_type_id = b.movement_type_id`;

    const res = await db.query(qry, [params.tankid, params.entrydate]);
    response.json({ success: true, summary: res });

  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

const GetDayEntryDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `
                select a.day_entry_id,
                        a.entry_date, date_format(a.entry_date, '%a') as weekday, date_format(a.entry_date, '%d-%b-%y') as date_entry, 
                        date_format(a.entry_date, '%m/%d/%Y') as date, a.tank_id, a.open_tank_meter, a.open_frac_meter, a.open_temp, a.open_course, a.open_sg, a.open_tank_liter, a.open_frac_liter, a.beginning, b.delivery, b.from_prod, b.inter_tank_in,
                        a.close_tank_meter, a.close_frac_meter, a.close_temp, coalesce(a.close_course, '') as close_course, a.close_sg, a.close_tank_liter, a.close_frac_liter, a.ending, b.to_prod, b.sale, b.inter_tank_out,
                        t.tank_code, t.content as tank_name, a.is_cancelled, a.remarks
                from day_entry a
                inner join tanks t on a.tank_id = t.tank_id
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
                        group by date(a.movement_date), a.tank_id, a.movement_type_id  
                ) b on date(a.entry_date) = date(b.movement_date) and a.tank_id = b.tank_id 
                where a.day_entry_id = ?`;

    const res = await db.query(qry, [params.dayentryid]);
    return response.json({ success: true, details: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const DayEntriesGenerateSQL = (params, user) => {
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
    filter = filter.replace(/datemovement/g, 'movement_date');
    filter = filter.replace(/"/g, '');
    filter = `and ${filter}`;
  }

  const qry = `
                drop temporary table if exists temp_dayentry_list;

                create temporary table if not exists temp_dayentry_list
                select a.day_entry_id,
                        a.entry_date, date_format(a.entry_date, '%a') as weekday, date_format(a.entry_date, '%d-%b-%y') as date_entry, a.tank_id, 
                        format(yesterday.open_tank_meter,3) as open_tank_meter, format(yesterday.open_frac_meter, 3) as open_frac_meter, format(yesterday.open_temp, 1) as open_temp, yesterday.open_course, format(yesterday.open_sg, 4) as open_sg, 
                        format(yesterday.open_tank_liter, 0) as open_tank_liter, format(yesterday.open_frac_liter,0) as open_frac_liter, format(yesterday.beginning, 0) as beginning, format(b.delivery,0) as delivery, format(b.from_prod,0) as from_prod, format(b.inter_tank_in,0) as inter_tank_in,
                        format(a.close_tank_meter, 3) as close_tank_meter, format(a.close_frac_meter, 3) as close_frac_meter, format(a.close_temp,1) as close_temp, a.close_course, format(a.close_sg, 4) as close_sg, 
                        format(a.close_tank_liter,0) as close_tank_liter, format(a.close_frac_liter,0) as close_frac_liter, format(a.ending,0) as ending, format(b.to_prod,0) as to_prod, format(b.sale,0) as sale, format(b.inter_tank_out, 0) as inter_tank_out,
                        t.tank_no, t.content as tank_name, t.tank_code, a.is_cancelled, a.remarks
                from day_entry a
                left join vw_day_entry_yesterday yesterday  on a.tank_id = yesterday.tank_id and a.entry_date = date_add(yesterday.yesterday_entry_date, interval 1 day) 
                left join vw_tanks t on a.tank_id = t.tank_id and a.entry_date between t.effective_from and t.effective_until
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
                        where a.deleted = false
                        group by date(a.movement_date), a.tank_id 
                ) b on date(a.entry_date) = date(b.movement_date) and a.tank_id = b.tank_id
                where a.deleted = false 
                  and (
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
                ${filter}
                order by ${sortcolumn} ${sorttype};

                set @tank_with_entries = 0;
                set @total_no_of_tanks = 0;
                set @tanks_without_entries = '';
                set @tanks_with_entries = '';

                select count(distinct a.tank_no) into @tank_with_entries 
                from temp_dayentry_list a  
                where a.tank_no is not null and a.is_cancelled = false;

                select count(*) into @total_no_of_tanks from tanks where deleted = false;

                select group_concat(distinct t.tank_no separator ', ') into @tanks_without_entries 
                from tanks t
                left join temp_dayentry_list b on t.tank_id = b.tank_id and b.is_cancelled = false
                where b.day_entry_id is null
                  and (
                    not exists (
                      select 1 
                      from archem_system.user_allowed_tanks uat 
                      where uat.user_id = '${user}'
                    )
                    or 
                    t.tank_id in (
                      select uat.tank_id 
                      from archem_system.user_allowed_tanks uat 
                      where uat.user_id = '${user}'
                    )
                  );

                select group_concat(distinct t.tank_no separator ', ') into @tanks_with_entries 
                from tanks t
                left join temp_dayentry_list b on t.tank_id = b.tank_id and b.is_cancelled = false
                where b.day_entry_id is not null
                  and (
                    not exists (
                      select 1 
                      from archem_system.user_allowed_tanks uat 
                      where uat.user_id = '${user}'
                    )
                    or 
                    t.tank_id in (
                      select uat.tank_id 
                      from archem_system.user_allowed_tanks uat 
                      where uat.user_id = '${user}'
                    )
                  );

                select @tank_with_entries as tanks_count_with_entries, @total_no_of_tanks as total_no_of_tanks, ROUND((@tank_with_entries/@total_no_of_tanks) * 100, 0) as percent_complete, 
                @tanks_without_entries  as tanks_without_entries, @tanks_with_entries as tanks_with_entries ;

                select * from temp_dayentry_list;

                drop temporary table if exists temp_dayentry_list;
                `;
  return qry;
}

const GetAllDayEntries = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const user = request.user.username;
    const qry = DayEntriesGenerateSQL(params, user);
    const res = await db.query(qry);
    let summary = res[10][0];
    summary.totalcount = res[11].length;
    response.json({ success: true, entries: res[11], summary: summary });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SaveEntry = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;
    let qry = '';
    qry = `call sp_DayEntry_Save(?,?,?,?,?,?,?,?,?,?,?,?,?)`;

    let qryParams = [
      params.dayentryid, params.tank.tank_id, params.entrydate,
      NullIfEmpty(params.close_tank_meter), NullIfEmpty(params.close_frac_meter), NullIfEmpty(params.close_temp), NullIfEmpty(params.close_course), NullIfEmpty(params.close_sg),
      NullIfEmpty(params.close_tank_liter), NullIfEmpty(params.close_frac_liter), NullIfEmpty(params.ending), NullIfEmpty(params.entered_by), NullIfEmpty(params.remarks)
    ];

    const res = await db.query(qry, qryParams);
    if (res[0][0].success === 0 && res[0][0].alreadyexists === 1) {
      const errormsg = `There is already an entry for tank no ${params.tank.tank_no} for date ${params.entrydate}. Please edit this entry instead of adding a new entry.`;
      return response.json({ success: true, alreadyexists: true, error: errormsg });
    } else if (res[0][0].success === 0 && res[0][0].is_prev_day_empty === 1) {
      const errormsg = `There is no entry for tank no ${params.tank.tank_no} for date ${res[0][0].prev_day_empty}. Please add an entry for this date.`;
      return response.json({ success: true, alreadyexists: true, error: errormsg });
    }
    response.json({ success: true, alreadyexists: false, error: '' });

  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const CancelEntry = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;

    const qry = `update day_entry set is_cancelled = true, reason_for_cancellation = ?, cancelled_by = ?, date_cancelled = current_timestamp()
                           where day_entry_id = ?;`;
    const qryParams = [params.reason, params.cancelby, params.dayentryid];
    await db.query(qry, qryParams);
    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const DayEntries = {
  GetAllDayEntries,
  GetAllTanks,
  GetAllDropDownOptions,
  GetCourses,
  GetSgValueOfTankAndTemp,
  GetTankLiter,
  GetFractional,
  GetMovementSummary,
  SaveEntry,
  GetDayEntryDetails,
  CancelEntry,
  ExportDayEntries,
  GetAdditionalLiters,
}

module.exports = DayEntries;