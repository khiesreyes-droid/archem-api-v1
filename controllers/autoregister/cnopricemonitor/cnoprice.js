const db = require('../../../database');
const { NullIfEmpty } = require('../../../helpers/utils');
const { SelectObjectKeys, RemoveObjectKeys } = require('../../../utils/utils');

module.exports = {
    GetAllPercentage: async (request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `select uuid() as percent_uuid, 1 as sortorder, DATE_FORMAT(effective_month, '%d-%b-%Y' ) as effective_month, percentage from cnoprice.pairing_oil_price_percentage
                         union all
                         select uuid() as percent_uuid, 2 as sortorder, null, null
                        ;`;

            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetPriceForTheMonth: async (request, response, next) => {
        try {
            const { pricemonth } = request.query;
            const qry = `call cnoprice.sp_get_cno_price_monitoring(?)`;
            const res = await db.query(qry, [pricemonth]);

            const qryPercentage = `SELECT percentage, effective_month  FROM cnoprice.pairing_oil_price_percentage WHERE ? BETWEEN first_day AND last_day or last_day <= ? ORDER BY effective_month DESC LIMIT 1;`;
            const resPercentage = await db.query(qryPercentage, [pricemonth, pricemonth]);

            return response.json({ price: res[0], percentage: resPercentage[0].percentage || 0 });
        } catch (err) {
            next(err);
        }
    },
    SavePairingOilPercentage: async (req, response, next) => {
        let conn = null;
        try {
            const { percentage, entered_by } = req.body;

            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../sql-query-generator');

            await conn.query('delete from cnoprice.pairing_oil_price_percentage');
            for (let i = 0, t = percentage.length; i < t; i++) {
                let _price = RemoveObjectKeys(percentage[i], ['sortorder', 'rowid']);
                // ['buyer_low','buyer_high','seller_low','']
                _price.entered_by = entered_by;
                const qryPrice = sql.replaceInto('cnoprice.pairing_oil_price_percentage', _price);
                await conn.query(qryPrice.text, qryPrice.values);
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
    SaveNoTradeDay: async function (request, response, next) {
        try {
            const params = request.body;
            const qry = `replace into cnoprice.cno_price_no_trade_day set no_trade_date =?, entered_by=?, remarks=?, date_entered = now();`
            await db.query(qry, [params.date, params.entered_by, params.remarks]);
            response.json(true);
        } catch (err) {
            next(err);
        }
    },
    SaveCnoPrice: async (req, response, next) => {
        let conn = null;
        try {
            const { price, entered_by, price_month } = req.body;

            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../sql-query-generator'); // require('../../../../sql-query-generator');

            for (let i = 0, t = price.length; i < t; i++) {
                let _price = RemoveObjectKeys(price[i], ['week_day', 'date_formmated', 'off_day', 'tomorrow_is_locked', 'entered_by', 'date_entered']);
                _price.entered_by = entered_by;
                ['buyer_low', 'buyer_high', 'seller_low', 'seller_high', 'cno_price', 'cno_weekly', 'pairing_oil', 'per_franklin_baker'].forEach(f => {
                    _price[f] = NullIfEmpty(_price[f]);
                })
                const qryPrice = sql.replaceInto('cnoprice.cno_price', _price, { cno_price_uuid: `uuid_to_bin('${price[i].cno_price_uuid}',1)` });
                await conn.query(qryPrice.text, qryPrice.values);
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