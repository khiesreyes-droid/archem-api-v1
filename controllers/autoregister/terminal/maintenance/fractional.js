const db = require('../../../../database');

module.exports = {
  GetAllTanks: async (request, response, next) => {
    try {
      const qry = `
      select tank_id, concat(tank_no, ' - ', tank_code, ' - ', content) AS  name, item_group, capacity, x_1m_liter from tanks where deleted = 0 order by tank_no;
      select courses_id from courses where deleted = 0 order by order_shown;`

      const res = await db.query(qry);
      return response.json({
        tanks: res[0],
        course: res[1]
      });
    } catch (err) {
      next(err);
    }
  },
  GetTankFractional: async (request, response, next) => {
    try {
      const { tank_id } = request.query;
      const qry = `CALL archem.sp_Fractional_GetAll(?);`

      const res = await db.query(qry, [tank_id]);
      return response.json({
        list: res[0],
        course: res[1]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveFractional: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records, changed_records_daily, entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      for (let change of changed_records) {
        const keys = Object.keys(change)

        for (let key of keys) {
          if (['fraction_m', 'tank_id'].indexOf(key) > -1) continue;
          if (change[key] === null) continue;

          const tankid = change.tank_id;
          const coursesid = key.replace('t_', '');
          const qry = `
          set @fractionalpertankid = null;

          select fractional_per_tank_id into @fractionalpertankid from archem.fractional_per_tank where fraction_m = ${change.fraction_m} and courses_id = '${coursesid}' and tank_id=${tankid} and deleted = false;
          REPLACE INTO archem.fractional_per_tank SET fractional = ${change[key]}, 
                fractional_per_tank_id = @fractionalpertankid, 
                fraction_m = ${change.fraction_m}, 
                courses_id = '${coursesid}', 
                tank_id = ${tankid}; 
              `;
          await conn.query(qry);
        }
      }

      for (let change of changed_records_daily) {
        const keys = Object.keys(change)

        for (let key of keys) {
          if (['fractional_daily_source_id', 'fractional_daily_source_name', 'tank_id'].indexOf(key) > -1) continue;
          if (change[key] === null) continue;

          const tankid = change.tank_id;
          const dailySourceId = change.fractional_daily_source_id;
          const coursesid = key.replace('t_', '');
          const qry = ` 
          set @fractionalpertankdaily = null;
 
          select fractional_per_tank_daily into @fractionalpertankdaily 
          from archem.fractional_per_tank_daily 
          where fractional_daily_source_id = '${dailySourceId}' and courses_id = '${coursesid}' and tank_id=${tankid} and deleted = false;

          REPLACE INTO archem.fractional_per_tank_daily SET fractional = ${change[key]}, 
            fractional_per_tank_daily = @fractionalpertankdaily, 
            fractional_daily_source_id = '${dailySourceId}',  
            courses_id = '${coursesid}', 
            tank_id = ${tankid}; 


              `;
          await conn.query(qry);
        }
      }

      await conn.commit();
      await conn.release();
      return response.json(true);
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}