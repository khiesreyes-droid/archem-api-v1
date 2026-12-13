const db = require('../../../../../database');

module.exports = {
  GetMailSettings: async (request, response, next) => {
    try {
      const qry = `
          select field_id, upper(field_name) as field_name, is_purchase from purchasing.purchase_order_field_mappings where is_purchase = 0 order by field_name;
          call purchasing.sp_maintenance_get_settings();
          `

      const res = await db.query(qry);
      return response.json({
        field_mappings: res[0],
        mailsettings: res[1][0]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveMailSettings: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      let sql = ``;
      let sqlParams = [];
      Object.keys(params).forEach(key => {
        sql += `update purchasing.settings set settings_value = ? where settings_name = '${key}';`
        sqlParams.push(params[key])
      })

      await conn.query(sql, sqlParams);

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