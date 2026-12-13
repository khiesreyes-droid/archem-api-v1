const db = require('../../../../database');
const { GenerateSnowFlakeFromDB } = require('../../../../utils/utils');

const service = {};

service.HaulerTypeList = async (request, response, next) => {
  try {
    const qry = `
      select hauler_type_id, hauler_type_name from logistics.hauler_types where is_cancelled = 0 order by hauler_type_name;
      `

    const res = await db.query(qry);
    return response.json(res);
  } catch (err) {
    next(err);
  }
}

service.SaveHaulerTypes = async (req, response, next) => {
  let conn = null;
  try {
    const { changes, deleted } = req.body;

    conn = await db.connection();
    await conn.beginTransaction();

    let sortOrder = 1;
    for (const type of changes) {
      let id = type.hauler_type_id;
      if (id.toString().indexOf('-') > -1) {
        id = await GenerateSnowFlakeFromDB({ conn })
      }

      const qry = `
          insert into logistics.hauler_types (hauler_type_id, hauler_type_name)
          values (?, ?)
          on duplicate key update
            hauler_type_name = ?
          `;

      await conn.query(qry, [id, type.hauler_type_name, type.hauler_type_name]);
      sortOrder++;
    }

    for (const del of deleted) {
      await conn.query('update logistics.hauler_types set is_cancelled =1  where hauler_type_id = ?', [del.hauler_type_id]);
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

  module.exports = service;