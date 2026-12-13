const db = require('../db'); 

const GetLockedDates = async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry = `select settings_value from settings where settings_name = 'lock_dates_until'`;
                const res = await db.query(qry);
                response.json({lockeddate: res[0].settings_value});
        } catch (error) {
                if (error != null) response.json({ customers: [], error: error.message });
        }
}

const SaveLockDate = async(request, response) => {
        try {
                db.SetDbName('archem');

                const qry = `update settings set settings_value = ? where settings_name = 'lock_dates_until'`;
                await db.query(qry, [request.body.dt]);
                response.json({});
        } catch (error) {
                if (error != null) response.json({ customers: [], error: error.message });
        }
}

const GetPendingPMS = async(request, response) => {
        try {
                const qry = `
                select count(*) as total_count, group_concat(control_no separator ', ') as pending_control_no 
                from pws a
                left join pws_movements b on a.pws_id = b.pws_id and b.deleted = false and b.is_cancelled = false
                where b.pws_id is null and a.deleted = false and a.is_cancelled = false
                `;

                db.SetDbName('archem');
                const res = await db.query(qry);
                response.json({ success: true, stats: res[0]});
        }catch (error){
                response.status(500).send({ success: false, error: error.message });
        } 
}

const GetDashboardDateSummary = async(request, response) => {
        try {
                const params = request.query;
                const qry = `call sp_DashboardDates(?,?)`;
                const qryParams = [params.start, params.end];


                db.SetDbName('archem');
                const res = await db.query(qry, qryParams);
                response.json({ success: true, error: '', list: res[0] });
        }catch (error){
                response.status(500).send({ success: false, error: error.message, events: [] });
        } 
}

const GetTankFarmStats = async(request, response) => {
        try {
                const qry = `drop temporary table if exists temp_tank_farms;
                create temporary table if not exists temp_tank_farms as
                with cte_max_day as
                (
                    select de.tank_id, max(de.entry_date) as max_entry_date
                    from day_entry de 
                    where de.deleted = false and de.entry_date <= cast(now() as date)
                        and ending is not null
                    group by de.tank_id 
                ),  cte_day_entries as 
                (
                    select de.tank_id, max(de.day_entry_id) as max_day_entry_id
                    from day_entry de
                    inner join cte_max_day cmax on de.tank_id = cmax.tank_id and de.entry_date = cmax.max_entry_date
                    where de.deleted = false and de.entry_date <= cast(now() as date)
                        and ending is not null
                    group by de.tank_id 
                )
                
                select b.tank_id, coalesce(b.tank_no, a.tank_report_name) as tank_no, b.tank_code, b.content, (b.capacity/1000) as x_1m_liter, de.ending as x_1kg, ROUND((de.ending/b.capacity)*100, 0) as  pct, a.header_id
                from tanks_report_order a
                left join tanks b on a.tank_id = b.tank_id
                left join cte_day_entries cte on a.tank_id = cte.tank_id
                left join day_entry de on cte.tank_id = de.tank_id and de.day_entry_id = cte.max_day_entry_id
                order by a.order_shown;
 

                select b.tank_report_name, x.*
                from
                (
                    select 
                        a.header_id,
                            json_arrayagg(tank_code) as tank_code,
                            json_arrayagg(coalesce(pct,0)) as pct
                    from temp_tank_farms a 
                    where a.header_id is not null 
                    group by a.header_id
                ) x
                inner join tanks_report_order b on x.header_id = b.recid;

                drop temporary table if exists temp_tank_farms;`;

                db.SetDbName('archem');
                const res = await db.query(qry);  
                let rawmat = {  };
                let wip = {};
                let fp = {};

                for (let row of res[2]) {
                        if (row.tank_report_name === 'RAW MATERIALS') {
                                rawmat = row;
                        } else if (row.tank_report_name === 'WORK-IN-PROGRESS') {
                                wip = row
                        } else if (row.tank_report_name === 'FINISHED PRODUCTS') {
                                fp = row
                        }
                }
                response.json({ success: true, rawmat, wip, fp, error: '' });
        } catch (error){
                response.status(500).send({ success: false, error: error.message });
        } 
}

const GetDayEntryStats = async(request, response) => {
        try {
                const qry = `set @total_no_of_tanks = 0;
                select count(*) into @total_no_of_tanks from tanks where deleted = 0;
                
                with cte_dayentries as
                (
                    select entry_date, tank_id
                    from day_entry 
                    where entry_date = cast(now() as date)
                        and deleted = 0 and is_cancelled = 0
                ) 
                
                select coalesce(max(count_with_entries),0) as count_with_entries,
                    coalesce(max(count_without_entries),0) as count_without_entries,
                    coalesce(max(tanks_with_entries),0) as tanks_with_entries,
                    coalesce(max(tanks_without_entries),0) as tanks_without_entries, 
                    ROUND((coalesce(max(count_with_entries),0) / @total_no_of_tanks) * 100, 0) as percent_complete
                from
                (
                    select sum(case when a.tank_id is not null then 1 else 0 end) as count_with_entries, sum(case when a.tank_id is not null then 0 else 1 end) as count_without_entries, null as tanks_with_entries, null as tanks_without_entries
                    from cte_dayentries a
                    right join tanks b on a.tank_id = b.tank_id
                    
                    union all
                    
                    select null as count_with_entries, null as count_without_entries, group_concat(distinct b.tank_no separator ', ') as tanks_with_entries, null as tanks_without_entries
                    from cte_dayentries a
                    left join tanks b on a.tank_id = b.tank_id
                    where b.tank_id is not null
                    
                    union all
                    
                    select null as count_with_entries, null as count_without_entries, null as tanks_with_entries, group_concat(b.tank_no separator ', ') as tanks_without_entries
                    from cte_dayentries a
                    right join tanks b on a.tank_id = b.tank_id
                    where a.tank_id is null
                ) x  
                `;

                db.SetDbName('archem');
                const res = await db.query(qry);  
                response.json({ success: true, stats: res[2][0], error: '' });
        }  catch (error){
                response.status(500).send({ success: false, error: error.message });
        } 
}

const Dashboard = {
        GetDayEntryStats,
        GetTankFarmStats,
        GetPendingPMS,
        GetDashboardDateSummary,
        GetLockedDates,
        SaveLockDate
}

module.exports = Dashboard;