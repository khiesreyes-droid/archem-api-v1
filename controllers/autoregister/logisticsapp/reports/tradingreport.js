const db = require('../../../../database');
const { RemoveObjectKeys } = require('../../../../utils/utils');

const report = {};

report.GetTradingReport = async (request, response, next) => {
  try {
    // const {} = request.query;
    const qry = `call logistics.sp_trading_report()`

    const res = await db.query(qry);
    return response.json(res[0]);
  } catch (err) {
    next(err);
  }
}

report.GetAtlsToLink = async (request, response, next) => {
  try {
    const { cdid } = request.query;
    const qry = `call logistics.sp_trade_summary_atl_for_linking(?)`

    const res = await db.query(qry, [cdid]);
    return response.json({
      table: res[0],
      atw_details: res[1][0]
    });
  } catch (err) {
    next(err);
  }
}

report.SaveAtlLinkToAtw = async (req, response, next) => {
  try {
    const { link_id, customer_delivery_id, authority_to_load_id } = req.body;

    const qry = `call logistics.sp_atw_atl_link(?,?,?)`;
    await db.query(qry, [link_id, customer_delivery_id, authority_to_load_id])

    return response.json(true);
  } catch (err) {
    next(err);
  }
}

report.SaveUnlinkAtl = async (req, response, next) => {

  try {
    const { rowid } = req.body;
    const id = rowid.split('-')[0];
    const qry = `delete from logistics.atw_atl_links where authority_to_load_id = ?`


    const res = await db.query(qry, [id]);
    return response.json(true);
  } catch (err) {
    next(err);
  }
},

  report.SaveAtwAtlChanges = async (req, response, next) => {
    let conn = null;
    try {
      const { edited } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const sql = require('../../../../sql-query-generator');
      for (let edit of edited) {
        const rowid = edit.rowid.split('-');
        const id = rowid[0];
        const isCustomerDelivery = rowid[1] === 1 || rowid[1] === '1';
        let fields = [];
        let fieldValues = [];
        Object.keys(edit).forEach(k => {
          if (k !== 'rowid') {
            fields.push(`${k} = ?`);
            fieldValues.push(edit[k]);
          }
        })

        const qry = `
update logistics.${isCustomerDelivery ? 'customer_delivery' : 'atl'} set 
  ${fields.join(', ')}
where ${isCustomerDelivery ? 'customer_delivery_id' : 'authority_to_load_id'} = ?;
                  `;
        fieldValues.push(id)
        await conn.query(qry, fieldValues)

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
  module.exports = report;