const db = require('../../../../database');
const { GenerateSnowFlakeFromDB } = require('../../../../utils/utils');

const service = {};

service.AtlTasksList = async (request, response, next) => {
  try {
    const qry = `
      select atl_task_id, task_name from logistics.master_atl_tasks
      `

    const res = await db.query(qry);
    return response.json(res);
  } catch (err) {
    next(err);
  }
}

service.SaveAtlTasks = async (req, response, next) => {
  let conn = null;
  try {
    const { tasks } = req.body;

    conn = await db.connection();
    await conn.beginTransaction();

    let sortOrder = 1;
    await conn.query('update logistics.master_atl_tasks set date_edited = null;');
    for (const task of tasks) {
      let id = task.atl_task_id;
      if (task.atl_task_id.toString().indexOf('-') > -1) {
        id = await GenerateSnowFlakeFromDB({ conn })
      }

      const qry = `
          insert into logistics.master_atl_tasks (atl_task_id, task_name, task_order, date_edited)
          values (?, ?, ?, now())
          on duplicate key update
            task_name = ?,
            task_order = ?,
            date_edited = now()
          `;

      await conn.query(qry, [id, task.task_name, sortOrder, task.task_name, sortOrder]);
      sortOrder++;
    }

    await conn.query('delete from logistics.master_atl_tasks where date_edited is null');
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