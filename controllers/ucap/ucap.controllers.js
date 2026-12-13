const db = require('../../database');

module.exports = {
  GetUcapMonthlySummary: async (request, response, next) => {
    try {
      // const params = request.query;

      const qry = `call ucap.sp_UcapMonthlySummary(?)`;
      const res = await db.query(qry, [request.query.pricemonth]);

      response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetUcapDayCountWithNoEntries: async function (request, response, next) {
    try {
      const res = await db.query('call ucap.sp_Ucap_GetDayCountWithNoEntry()');
      response.json(res[0][0]);
    } catch (err) {
      next(err);
    }
  },
  GetPriceForMonth: async function (request, response, next) {
    try {
      const qry = `call ucap.sp_GetPriceForTheMonth(?)`;
      const res = await db.query(qry, [request.query.pricemonth]);

      const qryMonthly = `call ucap.sp_Ucap_GetDayCountWithNoEntryPerMonth(?)`;
      const resMonthly = await db.query(qryMonthly, [request.query.pricemonth]);

      const qrySummary = `
                select b.details_name,
                    a.per_shell, a.per_archem, a.per_petron, a.per_archem_after, a.per_bioenergy, a.per_archem_after_bioenergy, a.entered_by, a.date_entered
                from ucap.ucap_month_summary a
                inner join ucap.master_monthly_summary_details b on a.master_monthly_summary_details_id = b.master_monthly_summary_details_id
                where summary_for_month = ?
                ;`

      const resSummary = await db.query(qrySummary, [request.query.pricemonth]);
      let _SummaryDetails = {};
      for (let i = 0, t = resSummary.length; i < t; i++) {
        const _sum = resSummary[i];
        if (_sum.details_name === "Month's Average") {
          _SummaryDetails.months_average = _sum;
        } else if (_sum.details_name === "Yield Conversion") {
          _SummaryDetails.yield_conversion = _sum;
        } else if (_sum.details_name === "In Liters") {
          _SummaryDetails.in_liters = _sum;
        } else if (_sum.details_name === "Prices") {
          _SummaryDetails.prices = _sum;
        } else if (_sum.details_name === "Discount") {
          _SummaryDetails.discount = _sum;
        }
      }

      response.json({ price: res[0], summary: _SummaryDetails, monthlyopen: resMonthly[0][0] });
    } catch (err) {
      next(err);
    }
  },
  GetStartDate: async function (request, response, next) {
    try {
      const res = await db.query(`select settings_value as entry_start_date from ucap.settings where settings_name = 'entry_start_date';`);
      response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetYieldConversion: async function (request, response, next) {
    try {
      const qry = `
            select 
                max(case when settings_name = 'yield_conversion_per_shell' then settings_value else null end) as yield_conversion_per_shell,
                max(case when settings_name = 'yield_conversion_per_archem' then settings_value else null end) as yield_conversion_per_archem,
                max(case when settings_name = 'yield_conversion_per_petron' then settings_value else null end) as yield_conversion_per_petron,
                max(case when settings_name = 'yield_conversion_per_bioenergy' then settings_value else null end) as yield_conversion_per_bioenergy
            from ucap.settings
            where settings_name in ('yield_conversion_per_shell','yield_conversion_per_archem','yield_conversion_per_petron','yield_conversion_per_bioenergy')`;

      const res = await db.query(qry);
      response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetSettings: async function (request, response, next) {
    try {
      const qry = `
            select 
                max(case when settings_name = 'yield_conversion_per_shell' then settings_value else null end) as yield_conversion_per_shell,
                max(case when settings_name = 'yield_conversion_per_archem' then settings_value else null end) as yield_conversion_per_archem,
                max(case when settings_name = 'yield_conversion_per_petron' then settings_value else null end) as yield_conversion_per_petron,
                max(case when settings_name = 'yield_conversion_per_bioenergy' then settings_value else null end) as yield_conversion_per_bioenergy,
                max(case when settings_name = 'off_days' then settings_value else null end) as off_days,
                max(case when settings_name = 'entry_start_date' then settings_value else null end) as entry_start_date
            from ucap.settings
            where settings_name in ('yield_conversion_per_shell','yield_conversion_per_archem','yield_conversion_per_petron','off_days','entry_start_date','yield_conversion_per_bioenergy')
            `;

      const res = await db.query(qry);
      response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  CancelNoTradeDay: async function (request, response, next) {
    try {
      const qry = `delete from ucap.ucap_no_trade_day where no_trade_date = ?`;

      await db.query(qry, [request.body.entry_date]);
      response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveSettings: async function (request, response, next) {
    try {
      const params = request.body;
      const qry = `update ucap.settings set settings_value =? where settings_name = 'off_days';
            update ucap.settings set settings_value =? where settings_name = 'yield_conversion_per_shell';
            update ucap.settings set settings_value =? where settings_name = 'yield_conversion_per_archem';
            update ucap.settings set settings_value =? where settings_name = 'yield_conversion_per_petron';
            update ucap.settings set settings_value =? where settings_name = 'entry_start_date';`

      await db.query(qry, [params.off_days, params.yield_conversion_per_shell, params.yield_conversion_per_archem, params.yield_conversion_per_petron, params.entry_start_date]);
      response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveNoTradeDay: async function (request, response, next) {
    try {
      const params = request.body;
      const qry = `replace into ucap.ucap_no_trade_day set no_trade_date =?, entered_by=?, remarks=?, date_entered = now();`
      await db.query(qry, [params.date, params.entered_by, params.remarks]);
      response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveUCAP: async function (request, response, next) {
    let conn = null;
    const util = require('../../utils');
    try {
      const { discount, in_liters, month_average, price_for_month, prices, yield_conversion, entered_by, price_month } = request.body;

      conn = await db.connection();
      await conn.beginTransaction();
      for (let i = 0, t = price_for_month.length; i < t; i++) {
        const _row = price_for_month[i];
        const _lowprice = _row.is_no_trade_day === 1 || _row.is_no_trade_day === '1' ? null : _row.low_price;
        const qryPrice = `replace into ucap.ucap_price set ucap_id=uuid_to_bin(?,1), entry_date=?, low_price =?, high_price =?, average_price=?, per_archem=?, off_day=?, is_no_trade_day=?, entered_by=?, date_entered=now()`;
        await conn.query(qryPrice, [_row.ucap_id, _row.entry_date, util.IfEmptyNull(_lowprice), util.IfEmptyNull(_row.high_price), util.IfEmptyNull(_row.average_price), util.IfEmptyNull(_row.per_archem), _row.off_day, _row.is_no_trade_day, entered_by]);
      }

      const resSummaryIds = await conn.query(`select 
                                                max(case when details_name = 'Month''s Average' then bin_to_uuid(master_monthly_summary_details_id,1) else null end) as months_average,
                                                max(case when details_name = 'Yield Conversion' then bin_to_uuid(master_monthly_summary_details_id,1) else null end) as yield_conversion,
                                                max(case when details_name = 'In Liters' then bin_to_uuid(master_monthly_summary_details_id,1) else null end) as in_liters,
                                                max(case when details_name = 'Discount' then bin_to_uuid(master_monthly_summary_details_id,1) else null end) as discount,
                                                max(case when details_name = 'Prices' then bin_to_uuid(master_monthly_summary_details_id,1) else null end) as prices
                                            from ucap.master_monthly_summary_details`);

      const qry = `insert into ucap.ucap_month_summary set master_monthly_summary_details_id = uuid_to_bin(?,1)
                            ,summary_for_month=?
                            ,per_shell=?
                            ,per_archem=?
                            ,per_petron=?
                            ,per_archem_after=?
                            ,entered_by=?
                            ,date_entered= now()
                            ,per_bioenergy=?
                            ,per_archem_after_bioenergy=?`;

      await conn.query('delete from ucap.ucap_month_summary where summary_for_month=?', [price_month]);

      const _summary = [
        { details_id: resSummaryIds[0][0].months_average, details: month_average },
        { details_id: resSummaryIds[0][0].yield_conversion, details: yield_conversion },
        { details_id: resSummaryIds[0][0].in_liters, details: in_liters },
        { details_id: resSummaryIds[0][0].discount, details: discount },
        { details_id: resSummaryIds[0][0].prices, details: prices },
      ]

      for (let i = 0, t = _summary.length; i < t; i++) {
        const _sum = _summary[i];
        const details = _sum.details;
        // _summary.forEach(async(_sum) => {
        await conn.query(qry, [_sum.details_id, price_month, util.IfEmptyNull((details.per_shell || '').replace(/,/g, '')), util.IfEmptyNull((details.per_archem || '').replace(/,/g, '')), util.IfEmptyNull((details.per_petron || '').replace(/,/g, '')), util.IfEmptyNull((details.per_archem_after || '').replace(/,/g, '')), entered_by, util.IfEmptyNull((details.per_bioenergy || '').replace(/,/g, '')), util.IfEmptyNull((details.per_archem_after_bioenergy || '').replace(/,/g, ''))]);
        // })
      }


      await conn.commit();
      await conn.release();

      response.json(true);

    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  }
}