const db = require('../../../../database');
const { IsTrue } = require('../../../../helpers/utils');
module.exports = {
  GetMasterTables: async (request, response, next) => {
    try {
      // const qry = `
      //     select plant_uuid_text as plant_uuid, plant_name from archem_system.archem_plants order by plant_name;
      //     ` 
      const qry = `select bin_to_uuid(seal_plant_uuid,1) as plant_uuid, plant_name from logistics.master_seal_plants order by plant_name`
      const res = await db.query(qry);
      return response.json({
        archem_plants: res
      });
    } catch (err) {
      next(err);
    }
  },
  SaveSealNumber: async (req, response, next) => {
    let conn = null;
    try {
      conn = await db.connection();
      await conn.beginTransaction();
      const { plant_uuid, min_seal_no, max_seal_no, entered_by, id, is_move_to_seal_monitoring } = req.body;

      // check if overlaps
      const qry = `
        SELECT concat(min_seal_no, ' to ', max_seal_no) as seal_range
        FROM logistics.master_seals a
        WHERE NOT (a.max_seal_no < ? OR a.min_seal_no > ?) 
          and id <> ?
        `;

      const resOverlap = await conn.query(qry, [min_seal_no, max_seal_no, id || 0]);
      let overlap = '';
      if (resOverlap[0].length > 0) {
        overlap = resOverlap[0][0].seal_range;
      } else {
        const qryMaster = `
        insert into logistics.master_seals (id, min_seal_no, max_seal_no, entered_by, date_entered, plant_uuid, is_move_to_seal_monitoring)
        values (?, ?, ?, ?, now(), uuid_to_bin(?,1), ?)
        on duplicate key
          update min_seal_no = ?, max_seal_no = ?, entered_by = ?, date_entered = now(), plant_uuid = uuid_to_bin(?,1), is_move_to_seal_monitoring = ? ;
        `;

        const paramsMaster = [id || null, min_seal_no, max_seal_no, entered_by, plant_uuid, is_move_to_seal_monitoring, min_seal_no, max_seal_no, entered_by, plant_uuid, is_move_to_seal_monitoring];
        const resMaster = await conn.query(qryMaster, paramsMaster);
        const _Id = resMaster[0].insertId;

        if (IsTrue(is_move_to_seal_monitoring)) {
          const qryIns = `
          SET SESSION cte_max_recursion_depth=100000;

          insert into logistics.seals (seal_no, entered_by, date_entered) 
          with RECURSIVE cte_numbers AS 
          (
              SELECT ${min_seal_no} AS num 
              union ALL
              select num + 1
              FROM cte_numbers
              WHERE num + 1 <= ${max_seal_no}
          )
          select num, '${entered_by}', now() FROM cte_numbers;

          select null, null into @seal_id_from, @seal_id_to;
          SELECT seal_id INTO @seal_id_from from logistics.seals where seal_no * 1 = ${min_seal_no} ;
          SELECT seal_id INTO @seal_id_to from logistics.seals where seal_no * 1 = ${max_seal_no};
          update logistics.master_seals set seal_id_from = @seal_id_from, seal_id_to = @seal_id_to where id = ${_Id};
          `;

          await conn.query(qryIns);
        }
      }

      await conn.commit();
      await conn.release();
      return response.json({ overlap, range: `${min_seal_no} to ${max_seal_no}` });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetSealMasterDetail: async (request, response, next) => {
    try {
      const { id } = request.query;
      const qry = `
        select plant_uuid_text as plant_uuid, min_seal_no, max_seal_no, total_count as total, is_move_to_seal_monitoring from logistics.master_seals where id = ?;`
      const res = await db.query(qry, [id]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetAllSeals: async (request, response, next) => {
    try {
      const qry = `
      SELECT 
        ms.id, 
        ms.seal_id_from, 
        ms.seal_id_to, 
        ms.min_seal_no, 
        ms.max_seal_no, 
        count(su.seal_id) as total_used, 
        ms.total_count as total_seal,
        ms.total_count - count(su.seal_id) as remaining,
        u.full_name as entered_by,
        logistics.fn_display_date(ms.date_entered) as date_entered,
        ap.plant_name,
        case when ms.is_move_to_seal_monitoring = 1 then 'Yes' else 'No' end as is_move_to_seal_monitoring,
        logistics.fn_display_date(ms.date_moved_to_seal_monitoring) as date_moved_to_seal_monitoring
      from logistics.master_seals ms 
      left JOIN logistics.seals_usage su ON su.seal_id >=  ms.seal_id_from  AND su.seal_id <= ms.seal_id_to 
      left JOIN archem_system.users u ON ms.entered_by = u.user_id
      left join logistics.master_seal_plants ap ON  ap.seal_plant_uuid = ms.plant_uuid
      -- left join archem_system.archem_plants ap on ms.plant_uuid = ap.plant_uuid
      group BY ms.id, ms.seal_id_from, ms.seal_id_to, ms.min_seal_no, ms.max_seal_no
      order by min_seal_no * 1; 

      `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}