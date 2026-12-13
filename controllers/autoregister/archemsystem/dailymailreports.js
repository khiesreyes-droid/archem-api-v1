const db = require('../../../database');

const reports = {};

reports.GetAutoSendReportsSettings = async (request, response, next) => {
  try {
    const qry = `SELECT report_id, report_name, date_format(schedule_time, '%h:%i %p') AS schedule_time, recipients, cc from archem_master.auto_reports order by report_name`

    const res = await db.query(qry);
    return response.json(res);
  } catch (err) {
    next(err);
  }
}

reports.SaveReportSettings = async (req, response, next) => {
  let conn = null;
  try {
    const params = req.body;

    conn = await db.connection();
    await conn.beginTransaction();
    const sql = require('../../../sql-query-generator') // require('../../../../sql-query-generator');

    for (let row of params) {
      const qry = sql.insertOnDuplicateUpdate('archem_master.auto_reports', row);
      await conn.query(qry.text, qry.values);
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
  module.exports = reports;