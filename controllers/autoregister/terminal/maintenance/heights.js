const db = require('../../../../database');

module.exports = {
  GetAllHeights: async (request, response, next) => {
    try {
      const qry = `CALL archem.sp_Heights_GetAll();`

      const res = await db.query(qry);
      return response.json({
        table: res[0],
        columns: res[1]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveHeights: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      for (let change of changed_records) {
        const height_meter = change.height_meter_id;
        const keys = Object.keys(change)

        for (let key of keys) {
          if (['height_meter', 'height_meter_id'].indexOf(key) > -1) continue;
          if (change[key] === null) continue;

          const tankid = key.replace('t_', '');
          const qry = `
              set @tankheightid = null;

              select tank_height_id into @tankheightid from archem.tank_heights where height_meter = ${height_meter} and tank_id = ${tankid} and deleted = false;
              REPLACE INTO archem.tank_heights SET volume = ${change[key] || 0}, tank_height_id = @tankheightid, height_meter = ${height_meter}, tank_id = ${tankid}; 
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