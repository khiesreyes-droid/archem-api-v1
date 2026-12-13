
const db = require('../.././../database');

module.exports = {
  GetSealUsageReportOld: async (request, response, next) => {
    try {
      const p = request.query;
      const qry = `call logistics.sp_SealUsageReport(now())`;
      // const qryParams = [p.reportdate];

      // db.SetDbName('logistics');
      const res = await db.query(qry);

      response.json({ report: res[0], summary: res[1], totalsealcount: res[2][0].total_seal });
    } catch (error) {
      next(error)
    }
  },
  GetSealUsageReport: async (request, response, next) => {
    try {
      let { filter } = request.query;

      filter = filter.replace(/s.seal_no/g, 's.seal_no * 1')

      const qry = `
        

        SELECT s.seal_id, s.seal_no, case WHEN s.is_used = 1 then 'Yes' else 'No' end as is_used, date_format(cd.delivery_date, '%W, %M %e, %Y') as delivery_date, s.remarks, cd.atw_no
        FROM logistics.seals s
        left join logistics.seals_usage su on s.seal_id = su.seal_id  and su.is_cancelled = 0
        left JOIN logistics.customer_delivery cd ON cd.customer_delivery_id = su.customer_delivery_id
        WHERE ${filter} 
        order BY seal_id;
          `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveSealUsageReport: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records, entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      for (let change of changed_records) {
        await conn.query(`update logistics.seals set remarks = ?, remarks_entered_by = ?, remarks_entered_date = now() where seal_id =?`, [change.remarks, entered_by, change.seal_id])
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