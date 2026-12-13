const { Uuid_To_Bin } = require('../../../utils/utils');
const sql = require('../../../sql-query-generator');
const { strToNumber } = require('../../../utils');
const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
module.exports = {
  SaveRawMaterials: async ({ conn, raw_materials }) => {
    let rawMaterialsId = raw_materials?.raw_material_id;
    raw_materials.sg = IsEmptyNullOrUndefined(raw_materials.sg) ? null : raw_materials.sg;
    if (strToNumber(rawMaterialsId) === 0) {
      const res = await conn.query('select archem_master.new_snowflake_id() as newid');
      rawMaterialsId = res[0][0].newid;
      raw_materials.raw_material_id = rawMaterialsId;
    }

    const qry = sql.insertOnDuplicateUpdate('archem_master.raw_materials', raw_materials);
    const resIns = await conn.query(qry.text, qry.values);

    return rawMaterialsId;
  },
  SaveQualityMapping: async ({ conn, raw_material_id, mappings }) => {
    const { addedRecords, changedRecords, deletedRecords } = mappings;
    for (let map of addedRecords) {
      map.raw_material_id = raw_material_id;
      const qry = sql.replaceInto('archem_master.raw_material_qualities', map, {
        raw_material_quality_id: 'archem_master.new_snowflake_id()'
      });

      await conn.query(qry.text, qry.values);
    }

    for (let map of changedRecords) {
      map.raw_material_id = raw_material_id;
      const qryEdit = sql.update('archem_master.raw_material_qualities', map).where({ raw_material_quality_id: map.raw_material_quality_id })
      await conn.query(qryEdit.text, qryEdit.values);
    }

    for (let map of deletedRecords) {
      const qryDelete = `delete from archem_master.raw_material_qualities where raw_material_quality_id = ?`;
      await conn.query(qryDelete, [map.raw_material_quality_id]);

    }
  }
}