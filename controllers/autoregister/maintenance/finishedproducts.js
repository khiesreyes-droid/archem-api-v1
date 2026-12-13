const db = require('../../../database');
const { Uuid_To_Bin } = require('../../../utils/utils');

module.exports = {
  GetFinishedProductsList: async (request, response, next) => {
    try {
      const qry = `
      select finished_product_id, finished_product_code, finished_product_name from archem_master.finished_products where is_cancelled = 0 order by finished_product_code;
      `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetMappingMasterTables: async (request, response, next) => {
    try {
      const qry = `
      select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = false;
      `

      const res = await db.query(qry);
      return response.json({ qualities: res });
    } catch (err) {
      next(err);
    }
  },
  GetFinishedProductDetails: async (request, response, next) => {
    try {
      const { finished_product_id } = request.query;
      const qry = `
        select finished_product_code, finished_product_name, hs_code, sg, method from archem_master.finished_products where finished_product_id = ?;
        select finished_products_quality_id, finished_product_id, unit, test_description, specification 
        from archem_master.finished_products_qualities where finished_product_id = ?;
      `

      const res = await db.query(qry, [finished_product_id, finished_product_id]);
      return response.json({ details: res[0][0], qualities: res[1] });
    } catch (err) {
      next(err);
    }
  },
  DeleteFinishedProducts: async (req, response, next) => {
    try {
      const { finished_product_ids, deleted_by } = req.body;

      const qry = ` update archem_master.finished_products set is_cancelled = 1, cancelled_by = ? where finished_product_id in (${finished_product_ids.join(',')})`;

      const res = await db.query(qry, [deleted_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveFinishedProduct: async (req, response, next) => {
    let conn = null;
    try {
      const { finished_product, qualities } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/maintenance/finishedproduct');

      const finishedProductId = await util.SaveFinishedProduct({ conn, finished_product });

      await util.SaveMapping({ conn, finished_product_id: finishedProductId, mappings: qualities })

      await conn.commit();
      await conn.release();
      return response.json({ finished_product: finished_product.finished_product_name });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}