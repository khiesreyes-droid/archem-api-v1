const db = require('../../../../database');
const { RemoveObjectKeys } = require('../../../../utils/utils');

module.exports = {
  GetAllProducts: async (request, response, next) => {
    try {
      const qry = `
          select product_id, name, description, product_category FROM logistics.vw_finished_products_raw_materials where is_cancelled =0 order by description ;
          select group_name from archem.tank_item_groups order by group_name;
          select sub_group_name FROM archem.tank_item_sub_groups order by sub_group_name;
          select group_name FROM archem.master_daily_production_report_groups order BY group_name;
          select group_name from master_ending_inventory_groups order by group_name;
          `

      const res = await db.query(qry);
      return response.json({
        products: res[0],
        item_groups: res[1],
        item_sub_groups: res[2],
        dpr_groups: res[3],
        ending_groups: res[4]
      });
    } catch (err) {
      next(err);
    }
  },
  GetAllTanks: async (request, response, next) => {
    try {
      const qry = `
      select 
        tank_id, tank_no, tank_code, content, item_group, item_sub_group, capacity, x_1m_liter, x_1kg,
        daily_production_report_content,daily_production_report_group,ending_inventory_report_content,ending_inventory_report_group
      from tanks where deleted = 0 order by tank_no;`

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveTanks: async (req, response, next) => {
    let conn = null;
    try {
      const { changes, deleted, edited_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const sql = require('../../../../sql-query-generator') // require('../../../../sql-query-generator');

      for (const change of changes) {
        const fields = RemoveObjectKeys(change, ['isEdited']);
        fields.edited_by = edited_by;
        fields.date_edited = '';
        const qry = sql.insertOnDuplicateUpdate('archem.tanks', fields, {
          tank_id: +fields.tank_id < 1 ? 'default' : fields.tank_id,
          date_edited: 'now()'
        });

        await conn.query(qry.text, qry.values);
      }

      for (let del of deleted) {
        const qryDel = 'update archem.tanks set deleted = 1, deleted_by = ?, deleted_datetime = now() where tank_id = ? ';
        await conn.query(qryDel, [edited_by, del.tank_id])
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