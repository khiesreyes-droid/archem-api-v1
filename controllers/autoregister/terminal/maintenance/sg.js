const db = require('../../../../database');

module.exports = {
  GetAllSG: async (request, response, next) => {
    try {
      const qry = `CALL archem.sp_SG_GetAll();`

      const res = await db.query(qry);
      return response.json({
        table: res[0],
        columns: res[1]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveSG: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      for (let change of changed_records) {
        const keys = Object.keys(change)

        for (let key of keys) {
          if (['temp_degc'].indexOf(key) > -1) continue;
          if (change[key] === null) continue;

          const tankid = key.replace('t_', '');
          const qry = `
              set @sgid = null;

              select sg_id into @sgid from archem.sg where temp_degc = ${change.temp_degc} and tank_id = ${tankid} and deleted = false;
              REPLACE INTO archem.sg SET gravity = ${change[key]}, sg_id = @sgid, temp_degc = ${change.temp_degc}, tank_id = ${tankid}; 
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