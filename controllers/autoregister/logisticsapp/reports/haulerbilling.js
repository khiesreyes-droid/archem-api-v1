const db = require('../../../../database');
const { RemoveObjectKeys } = require('../../../../utils/utils');

const report = {};

report.HaulerBillingReport = async (request, response, next) => {
  try {
    const { from, to } = request.query;
    const qry = `CALL logistics.sp_hauler_billing_report(?,?)`
    const res = await db.query(qry, [from, to]);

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

module.exports = report;