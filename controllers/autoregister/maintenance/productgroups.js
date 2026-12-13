const db = require('../../../database');
const { strToNumber } = require('../../../utils');
const { GenerateSnowFlakeFromDB } = require('../../../utils/utils');

module.exports = {
  List: async (request, response, next) => {
    try {
      const qry = `

 
SELECT 
    pg.product_group_id, 
    pg.product_group_name,
    pg.dpr_group_name,
    f.finished_product_codes,
    r.raw_material_product_codes,
    rep.show_in_reports
FROM archem_master.product_group pg
left JOIN 
(
    SELECT fpg.product_group_id, GROUP_CONCAT(fp.finished_product_code SEPARATOR '\n') AS finished_product_codes
    FROM archem_master.product_group_finished_products fpg -- on pg.product_group_id = fpg.product_group_id
    left JOIN archem_master.finished_products fp on fp.finished_product_id = fpg.product_id
    group BY fpg.product_group_id
) f ON f.product_group_id = pg.product_group_id
left join 
(
    SELECT rmg.product_group_id, GROUP_CONCAT(rm.raw_material_name SEPARATOR '\n') AS raw_material_product_codes
    FROM archem_master.product_group_raw_materials rmg -- on pg.product_group_id = rmg.product_group_id
    left join archem_master.raw_materials rm ON rm.raw_material_id = rmg.product_id
    group BY rmg.product_group_id
) r ON r.product_group_id = pg.product_group_id
left JOIN
(
    SELECT a.product_group_id, GROUP_CONCAT(r.report_name SEPARATOR '\n') AS show_in_reports
    from archem_master.product_group_in_reports a
    left JOIN archem_master.reports r ON a.report_id = r.report_id
    group BY a.product_group_id
) rep on rep.product_group_id = pg.product_group_id
where pg.is_cancelled = 0
order by product_group_name
          `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  MasterTables: async (request, response, next) => {
    try {
      const qry = `
SELECT 
    finished_product_id, finished_product_code,  concat(finished_product_code, ' - ', finished_product_name) as finished_product_name
from archem_master.finished_products 
WHERE is_cancelled = 0
order by finished_product_code;

select raw_material_id, raw_material_name as raw_material_code, concat(raw_material_name, ' - ', raw_material_code) as raw_material_name FROM archem_master.raw_materials where is_cancelled = 0 order by raw_material_code;

select report_id, report_name FROM archem_master.reports WHERE is_cancelled = 0 order by report_name;
      `
      const res = await db.query(qry);
      return response.json({
        finished_products: res[0],
        raw_materials: res[1],
        reports: res[2]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveGroup: async (req, response, next) => {
    let conn = null;
    try {
      const { changes, deleted } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      for (const change of changes) {
        let product_group_id = change.product_group_id;
        if ((product_group_id || '').toString().indexOf('-') > -1) {
          product_group_id = await GenerateSnowFlakeFromDB({ conn })
        }

        const qry = sql.insertOnDuplicateUpdate("archem_master.product_group", { product_group_name: change.product_group_name, product_group_id, dpr_group_name: change.dpr_group_name })

        await conn.query(qry.text, qry.values);

        await conn.query('delete from archem_master.product_group_finished_products where product_group_id = ?', [product_group_id]);
        for (const fp of change.finished_product_ids) {
          await conn.query(`
                insert into archem_master.product_group_finished_products 
                  (product_group_fp_id,product_group_id, product_id)
                values (logistics.snowflake_id(),?,?)
                `, [product_group_id, fp])
        }

        await conn.query('delete from archem_master.product_group_raw_materials where product_group_id = ?', [product_group_id]);
        for (const rm of change.raw_material_product_ids) {
          await conn.query(`
                insert into archem_master.product_group_raw_materials 
                  (product_group_raw_mats_id,product_group_id, product_id)
                values (logistics.snowflake_id(),?,?)
                `, [product_group_id, rm])
        }

        await conn.query('delete from archem_master.product_group_in_reports where product_group_id = ?', [product_group_id])
        for (const rep of change.show_in_reports) {
          await conn.query(`
                insert into archem_master.product_group_in_reports 
                  (product_group_id, report_id)
                values (?,?)
                `, [product_group_id, rep])
        }
      }

      for (const del of deleted) {
        await conn.query(`update archem_master.product_group set is_cancelled = 1 where product_group_id = ?`, [del.product_group_id])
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