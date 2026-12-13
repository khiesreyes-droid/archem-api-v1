const { getUserFromRequest } = require('../../../auth-helper');
const db = require('../../../database');
const { NullIfEmpty } = require('../../../utils/utils');
const moment = require('moment');
module.exports = {
  CancelMovementEntry: async (req, response, next) => {
    try {
      const { reason, cancelby, movementid, tankoutmovementid } = req.body;

      const qry = `update pws_movements set is_cancelled = true, reason_for_cancellation = ?, cancelled_by = ?, date_cancelled = current_timestamp()
                           where pws_movement_id = ? or pws_movement_id = ?;`;
      const qryParams = [reason, cancelby, movementid, tankoutmovementid];
      await db.query(qry, qryParams);
      response.json(true);

    } catch (err) {
      next(err);
    }
  },
  GetMovementDetails: async (request, response, next) => {
    try {
      const { pws_movement_id } = request.query;

      const qry = `call sp_Movements_GetDetails(?)`;

      const res = await db.query(qry, [pws_movement_id]);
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

    } catch (err) {
      next(err);
    }
  },
  SaveMovements: async (req, response, next) => {
    try {
      const params = req.body;

      // const params = request.body.data;

      let qry = '';
      qry = `select 1 from archem.holidays where holiday_date = STR_TO_DATE(?,'%m/%d/%Y') and is_cancelled = 0 and deleted = false`;
      const resIsHoliday = await db.query(qry, [params.movementdate]);
      if (resIsHoliday.length > 0) {
        const errormsg = `The entry date ${params.movementdate} is marked as holiday. No entry is allowed for this day. Please select a different date.`;
        throw new Error(errormsg)
      }

      qry = `SELECT settings_value from archem.settings where settings_name = 'lock_dates_until';`
      const resLock = await db.query(qry);
      if (moment(params.movementdate, 'MM/DD/YYYY').isSameOrBefore(moment(resLock[0].settings_value, 'YYYY-MM-DD'))) {
        const errormsg = `Date is already locked until ${moment(resLock[0].settings_value, 'YYYY-MM-DD').format('DD-MMM-YYYY')}`;
        throw new Error(errormsg)
      }

      let qryParams = [
        params.pwsmovementid, +params.pwsid, params.outpwsmovementid, params.intertankid,
        params.monthname, params.movementdate, params.movement_type_id, params.tank,
        NullIfEmpty(params.close), NullIfEmpty(params.close_temp), NullIfEmpty(params.close_frac_meter), NullIfEmpty(params.close_course), NullIfEmpty(params.close_sg), NullIfEmpty(params.close_tank_liter), NullIfEmpty(params.close_frac_liter), NullIfEmpty(params.close_kilogram),
        null, NullIfEmpty(params.remarks),
        NullIfEmpty(((params.out_tank !== undefined && params.out_tank !== null) ? params.out_tank : null)),
        NullIfEmpty(params.out_close), NullIfEmpty(params.out_close_temp), NullIfEmpty(params.out_close_frac_meter), NullIfEmpty(params.out_close_course), NullIfEmpty(params.out_close_sg), NullIfEmpty(params.out_close_tank_liter), NullIfEmpty(params.out_close_frac_liter), NullIfEmpty(params.out_close_kilogram),
        null, NullIfEmpty(params.out_remarks), NullIfEmpty(params.username), params.tank_in_kilograms_entry, params.tank_out_kilograms_entry, params.pms_no,
        NullIfEmpty(params.customer_delivery_id), NullIfEmpty(params.authority_to_load_id)
      ];

      qry = `call archem.sp_Movements_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

      const res = await db.query(qry, qryParams);
      console.log(res);

      response.json({ is_holiday: false, controlno: res[0][0].ctrl_no });
    } catch (err) {
      next(err);
    }
  },
  GetTankLiter: async (request, response, next) => {
    try {
      const { tankid, open, close, outprefix } = request.query;

      const qry = `select volume from archem.tank_heights th inner join archem.tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?;
                                select volume from archem.tank_heights th inner join archem.tanks t on th.tank_id = t.tank_id and t.deleted = false where th.height_meter = ? and t.tank_id = ?`;
      const res = await db.query(qry, [open, tankid, close, tankid]);
      response.json({ outprefix: outprefix || '', openvolume: res[0].length === 0 ? 0 : res[0][0].volume, closevolume: res[1].length === 0 ? 0 : res[1][0].volume });
    } catch (err) {
      next(err);
    }
  },
  GetCourse: async (request, response, next) => {
    try {
      const { tankid, open, close, outprefix } = request.query;


      // const qry = `select a.frac_course from tank_frac_height_course a inner join tanks t on a.tank_id = t.tank_id and t.deleted = false where a.tank_frac_heights_id = ? and t.tank_id = ?;
      //                 select a.frac_course from tank_frac_height_course a inner join tanks t on a.tank_id = t.tank_id and t.deleted = false where a.tank_frac_heights_id = ? and t.tank_id = ?`;
      const qry = `select courses_id as frac_course from archem.fractional_per_tank_daily where tank_id = ? and fractional <= ? order by fractional limit 1;
                                select courses_id as frac_course from archem.fractional_per_tank_daily where tank_id = ? and fractional <= ? order by fractional limit 1;
                    `;
      const res = await db.query(qry, [tankid, open, tankid, close]);
      response.json({ outprefix: outprefix || '', opencourse: res[0].length === 0 ? '' : res[0][0].frac_course, closecourse: res[1].length === 0 ? '' : res[1][0].frac_course });
    } catch (err) {
      next(err);
    }
  },
  GetFractional: async (request, response, next) => {
    try {
      const { tankid, openfracmeter, opencourse, closefracmeter, closecourse, outprefix } = request.query;

      const qry = `select f.fractional from archem.fractional_per_tank f inner join archem.tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?;
                                select f.fractional from archem.fractional_per_tank f inner join archem.tanks t on f.tank_id = t.tank_id where t.tank_id = ? and f.fraction_m = ? and courses_id = ?`;
      const res = await db.query(qry, [tankid, openfracmeter, opencourse, tankid, closefracmeter, closecourse]);
      return response.json({ outprefix: outprefix || '', openfractional: res[0].length === 0 ? 0 : res[0][0].fractional, closefractional: res[1].length === 0 ? 0 : res[1][0].fractional });

    } catch (err) {
      next(err);
    }
  },
  GetSgValueOfTank: async (request, response, next) => {
    try {
      const { tankid, opentemp, closetemp, outprefix } = request.query;

      const qry = `select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?;
                     select gravity from sg inner join tanks t on sg.tank_id = t.tank_id where sg.tank_id = ? and temp_degc = ?`;

      const res = await db.query(qry, [tankid, opentemp, tankid, closetemp]);
      return response.json({ outprefix: outprefix || '', opengravity: res[0].length === 0 ? 0 : res[0][0].gravity, closegravity: res[1].length === 0 ? 0 : res[1][0].gravity });
    } catch (err) {
      next(err);
    }
  },
  GetOpenControlNos: async (request, response, next) => {
    try {
      const { pws_id } = request.query;

      let qry = ` 
                        select a.pws_id, cast(a.control_no as char) as control_no, a.movement_type_id, a.source_tank_id, a.receiving_tank_id, 
                                case when a.movement_type_id = -2 then 'Inter Tank' else mt.movement_type_name end as movement_type_name,  
                                t1.tank_no as source_tank_no, t1.tank_code as source_tank_code, t1.content as source_content, 
                                t2.tank_no as receiving_tank_no, t2.tank_code as receiving_tank_code, t2.content as receiving_content, 
                                date_format(a.movement_date, '%d-%b-%y') as movement_date 
                        from pws a
                        left join pws_movements b on a.pws_id = b.pws_id and b.is_cancelled = false and b.deleted = false and b.pws_id <> ${pws_id || -1}
                        left join movement_type mt on a.movement_type_id = mt.movement_type_id
                        left join tanks t1 on a.source_tank_id = t1.tank_id
                        left join tanks t2 on a.receiving_tank_id = t2.tank_id
                        where b.pws_movement_id is null
                                and a.is_cancelled = false 
                        order by a.control_no
                        `;

      if (pws_id > 0) {
        qry = ` 
                        select a.pws_id, cast(a.control_no as char) as control_no, a.movement_type_id, a.source_tank_id, a.receiving_tank_id, mt.movement_type_name, 
                                t1.tank_no as source_tank_no, t1.tank_code as source_tank_code, t1.content as source_content, 
                                t2.tank_no as receiving_tank_no, t2.tank_code as receiving_tank_code, t2.content as receiving_content, 
                                date_format(a.movement_date, '%d-%b-%y') as movement_date
                        from pws a
                        left join pws_movements b on a.pws_id = b.pws_id
                        left join movement_type mt on a.movement_type_id = mt.movement_type_id
                        left join tanks t1 on a.source_tank_id = t1.tank_id
                        left join tanks t2 on a.receiving_tank_id = t2.tank_id
                        where a.pws_id = ${pws_id}
                        order by a.control_no
                        `;
      }
      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetAllPendingATL: async (request, response, next) => {
    try {
      const { pws_movement_id, tank_name } = request.query;

      const tanks = tank_name.split(' / ').length ? `'${tank_name.split(' / ').map(t => t.trim()).join("', '")}'` : ''

      const qry = `
with cte_atl AS
(
    SELECT 
        po.po_number,
        a.atl_no,
        a.authority_to_load_id,
        prod.description as product,
        a.main_supplier as supplier,
        case WHEN po.uom_id = 1 THEN ROUND(a.qty_delivered * coalesce(coalesce(ppo.sg, a.main_sg), 0.87)) 
          else a.qty_delivered
        end as total_qty_delivered
    from logistics.atl a
    inner JOIN logistics.purchase_order po ON a.main_purchase_order_id = po.purchase_order_id
    inner join purchasing.purchase_order ppo ON po.purchasing_purchase_order_id = ppo.purchase_order_id
    left JOIN logistics.vw_products prod ON po.product_id = prod.product_id
    WHERE a.is_cancelled = FALSE 
        and a.status_id IN (2,3,4)
        ${tanks !== '' ? `AND prod.description in (${tanks})` : ''}
        
)

select *
FROM 
(
    SELECT
        a.po_number,
        a.atl_no,
        a.authority_to_load_id,
        a.product,
        a.supplier,
        a.total_qty_delivered - coalesce(sum(pm.manual_kg_movement),0) AS qty_delivered
    FROM cte_atl a
    left JOIN archem.pws_movements pm on a.authority_to_load_id = pm.authority_to_load_id and pm.is_cancelled= 0 AND pm.pws_movement_id <> ${+pws_movement_id || -1} 
    group BY a.po_number,
        a.atl_no,
        a.authority_to_load_id,
        a.product,
        a.supplier
) x
where x.qty_delivered > 0          
          `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetAllPendingAtw: async (request, response, next) => {
    try {
      const { pws_movement_id, tank_name } = request.query;

      const qry = `
with cte_atw AS 
(
    SELECT 
        so.contract, cd.atw_no, cd.customer_delivery_id,
        cd.customer,
        prod.description as product,
        case WHEN so.uom_id = 1 THEN ROUND(cd.qty_delivered * coalesce(sc.sg, 0.87))
             else cd.qty_delivered
        end as total_qty_delivered
    from logistics.customer_delivery cd 
    inner JOIN logistics.sales_order so on cd.sales_order_id = so.sales_order_id
    inner join purchasing.sales_contract sc on so.purchasing_purchase_order_id = sc.sales_contract_id
    left JOIN logistics.vw_products_and_finished_products prod ON so.product_id = prod.product_id
    WHERE cd.is_cancelled = FALSE
        and cd.status_id IN (2,3,4)
        AND prod.description = ?
)

SELECT *
FROM 
(
    SELECT
        cd.contract,
        cd.atw_no,
        cd.customer_delivery_id,
        cd.product,
        cd.customer,
        cd.total_qty_delivered - coalesce(sum(pm.manual_kg_movement),0) AS qty_delivered
    from cte_atw cd
    left join archem.pws_movements pm ON pm.customer_delivery_id = cd.customer_delivery_id and pm.is_cancelled = 0 AND pm.pws_movement_id <> ${+pws_movement_id || -1} 
    group BY
        cd.contract,
        cd.atw_no,
        cd.customer_delivery_id,
        cd.product,
        cd.customer
) x
where x.qty_delivered > 0          
          `

      const res = await db.query(qry, [tank_name]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    const { pws_movement_id } = request.query;

    const { user } = getUserFromRequest(request);
    try {
      const qry = `
            select ref_doc_id, ref_doc_name from archem.ref_doc where deleted = 0;
            select distinct case when movement_type_name like 'Inter-Tank%' then -2 else movement_type_id end as movement_type_id, 
                    case when movement_type_name like 'Inter-Tank%' then 'Inter-Tank' else movement_type_name end as movement_type_name, order_shown
            from archem.movement_type 
            where deleted = 0 
            order by order_shown;
            select tank_id, concat(cast(tank_no as char), ' - ', tank_code) as tank_no, tank_no as tank_num, content, tank_code, item_group from archem.tanks where deleted = 0 order by tank_num;
            select tank_id, tank_no, concat(tank_no, ' - ', tank_code, ' - ', content) as tank from archem.tanks where deleted = 0 order by tank_no;
            select so.contract, cd.atw_no, cd.customer_delivery_id, cd.product, cd.customer, 
              coalesce(case WHEN so.uom_id = 1 THEN ROUND(cd.qty_delivered * coalesce(cd.sg, 0.87))
                   ELSE cd.qty_delivered
              END, cd.qty_delivered) as qty_delivered
            from logistics.customer_delivery cd 
            INNER JOIN logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            left JOIN archem.pws_movements pm on pm.customer_delivery_id = cd.customer_delivery_id AND pm.pws_movement_id <> ${pws_movement_id || -1} 
            where cd.is_cancelled = FALSE 
                and cd.status_id IN (2,3,4)
                AND pm.pws_movement_id is null;
            
            SELECT
              po.po_number, a.atl_no, a.authority_to_load_id, a.main_product as product, a.main_supplier as supplier,
              COALESCE(
                  case WHEN po.uom_id = 1 THEN ROUND(a.qty_delivered * coalesce(a.main_sg, 0.87))
                      else a.qty_delivered
                  end,
                  a.qty_delivered
              ) AS qty_delivered
          from logistics.atl a
          inner JOIN logistics.purchase_order po ON a.main_purchase_order_id = po.purchase_order_id
          left JOIN archem.pws_movements pm on pm.authority_to_load_id = a.authority_to_load_id AND pm.pws_movement_id <> ${pws_movement_id || -1}
          where a.is_cancelled = FALSE 
              and a.status_id IN (2,3,4)
              AND pm.pws_movement_id is null;
            `

      const res = await db.query(qry);
      return response.json({
        refdoc: res[0],
        movementtype: res[1],
        tanks: res[2],
        tank_for_filter: res[3],
        pending_atw: res[4],
        pending_atl: res[5]
      });
    } catch (err) {
      next(err);
    }
  },
  GetAllMovementEntries: async (request, response, next) => {
    try {
      const params = request.query;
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
                    from archem.pws_movements a  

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
                    from archem.pws_movements_no_operations 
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
                    abs(round(ifnull(b.open_kilogram,0) - ifnull(a.close_kilogram,0),2)) as movement, remarks, a.is_cancelled, a.pws_id, a.pms_no
            from cte_close a
            left join archem.vw_movements_yesterday b on a.tank_id = b.tank_id and a.movement_date = b.movement_date and a.priority = b.priority
            left join archem.pws on a.pws_id = pws.pws_id
            --         left join archem.pws_movements move on pws.pws_id = move.pws_id
            left join archem.movement_type c on a.movement_type_id = c.movement_type_id
            left join archem.vw_tanks t on a.tank_id = t.tank_id and a.movement_date between t.effective_from and t.effective_until
            left join archem.movement_type mt on case when a.pws_id < 0 then a.movement_type_name else c.movement_type_name end = mt.movement_type_name
            ${filter}
            order by ${sortcolumn} ${sorttype}, control_no ${sorttype}, mt.qry_sort_order asc; 
            `;

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}