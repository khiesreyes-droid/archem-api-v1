const db = require('../.././../database');

module.exports = {
  SaveDnDrReport: async (req, response, next) => {
    let conn = null;
    try {
      const { changed_records, entered_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const qry = `
          insert into logistics.dn_dr_remarks (dr_no, remarks, entered_by, date_entered)
          values (?, ?, ?, now())
          ON DUPLICATE KEY UPDATE
            remarks = ?,
            entered_by = ?,
            date_entered = now()
          `

      for (let change of changed_records) {
        const params = [change.dr_no, change.remarks, entered_by, change.remarks, entered_by]
        await conn.query(qry, params);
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
  getDrDnReport: async (request, response, next) => {
    try {
      const { from, to } = request.query;

      const _from = from || 8000001;
      const _to = to || 8001000;

      const qryDr = `            
            call logistics.generate_series(${_from}, ${_to}, 1);

            WITH cte_dr_nos AS 
            (
                SELECT x.dr_no * 1 AS dr_no, x.is_cancelled
                FROM (
                    SELECT dr_no, dr_no REGEXP '^[0-9]+$' AS isNumeric, is_cancelled
                    from logistics.customer_delivery 
                    WHERE dr_no LIKE '${_from.toString().substring(0, 1)}%'
                ) x  
                WHERE x.isNumeric = 1 
            )

            SELECT a.series as dr_no, CASE WHEN b.dr_no IS NULL THEN 'No' else 'Yes' END AS utilized, 
                CASE 
                  WHEN c.remarks is not null then c.remarks
                  WHEN IFNULL(b.is_cancelled,0) = 1 then 'Cancelled' 
                  ELSE '' 
                END as remarks
            FROM logistics.series_tmp a 
            LEFT JOIN cte_dr_nos b ON a.series = b.dr_no
            left join logistics.dn_dr_remarks c on a.series = c.dr_no;

            DROP TEMPORARY TABLE IF EXISTS logistics.series_tmp; 
            `;

      const res = await db.query(qryDr);
      return response.json(res[1]);
    } catch (err) {
      next(err);
    }
  },
}