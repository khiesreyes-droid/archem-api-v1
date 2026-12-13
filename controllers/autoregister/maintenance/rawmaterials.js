const db = require('../../../database');

module.exports = {
  DeleteRawMaterials: async (req, response, next) => {
    try {
      const { raw_material_ids, deleted_by } = req.body;

      const qry = ` update archem_master.raw_materials set is_cancelled = 1, cancelled_by = ? where raw_material_id in (${raw_material_ids.join(',')})`;

      const res = await db.query(qry, [deleted_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  RawMaterials: async (request, response, next) => {
    try {
      const params = request.query;
      const qry = `
      select raw_material_id, raw_material_code, raw_material_name, u.full_name as entered_by, a.date_entered
      from archem_master.raw_materials a 
      left join archem_system.users u on a.entered_by = u.user_id
      where a.is_cancelled = 0
      order by a.raw_material_code
      `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetRawMatsDetailsAndMasterTable: async (request, response, next) => {
    try {
      const { raw_material_id } = request.query;

      const qry = `
        select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = false;
        select raw_material_code, raw_material_name, hs_code, sg, method from archem_master.raw_materials where raw_material_id = ?;
        select raw_material_quality_id, unit, test_description, specification from archem_master.raw_material_qualities where raw_material_id = ?;
        `

      const res = await db.query(qry, [raw_material_id || -1, raw_material_id || -1]);
      return response.json({
        master_qualities: res[0],
        details: res[1]?.[0],
        qualities: res[2],
      });
    } catch (err) {
      next(err);
    }
  },
  SaveRawMaterials: async (req, response, next) => {
    let conn = null;
    try {
      const { raw_materials, qualities } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/maintenance/rawmaterials');

      const rawMaterialsId = await util.SaveRawMaterials({ conn, raw_materials });

      await util.SaveQualityMapping({ conn, raw_material_id: rawMaterialsId, mappings: qualities })

      await conn.commit();
      await conn.release();
      return response.json({ raw_material: raw_materials.raw_materials_name });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}