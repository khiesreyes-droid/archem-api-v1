const db = require('../../../../database');
const { GenerateSnowFlakeFromDB } = require('../../../../utils/utils');

const service = {};

service.AtwTasksList = async (request, response, next) => {
  try {
    const qry = `
      select atw_status_id, status_name from logistics.master_atw_status;
      `

    const res = await db.query(qry);
    return response.json(res);
  } catch (err) {
    next(err);
  }
}

service.SaveAtwTasks = async (req, response, next) => {
  let conn = null;
  try {
    const { tasks } = req.body;

    conn = await db.connection();
    await conn.beginTransaction();

    let sortOrder = 1;
    await conn.query('update logistics.master_atw_status set date_edited = null;');
    for (const task of tasks) {
      let id = task.atw_status_id;
      if (task.atw_status_id.toString().indexOf('-') > -1) {
        id = await GenerateSnowFlakeFromDB({ conn })
      }

      const qry = `
          insert into logistics.master_atw_status (atw_status_id, status_name, status_order, date_edited)
          values (?, ?, ?, now())
          on duplicate key update
            status_name = ?,
            status_order = ?,
            date_edited = now()
          `;

      await conn.query(qry, [id, task.status_name, sortOrder, task.status_name, sortOrder]);
      sortOrder++;
    }

    await conn.query('delete from logistics.master_atw_status where date_edited is null');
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