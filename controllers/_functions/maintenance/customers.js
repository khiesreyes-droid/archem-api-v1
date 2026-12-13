const { Uuid_To_Bin } = require('../../../utils/utils');
const sql = require('../../../sql-query-generator');
const { strToNumber } = require('../../../utils');
const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
module.exports = {
    SaveCustomer: async ({ conn, customer }) => {
        const qry = sql.insertOnDuplicateUpdate('archem_master.customers', customer, null);
        const resIns = await conn.query(qry.text, qry.values);
        if (customer.hasOwnProperty('customer_id') && strToNumber(customer?.customer_id) > 0) {
            return customer.customer_id;
        }
        return resIns[0].insertId;
    },
    SaveSiteLocation: async ({ conn, locations, customerId }) => {
        const { addedRecords, changedRecords, deletedRecords } = locations;
        for (let add of addedRecords) {
            add.customer_id = customerId;
            const qry = sql.replaceInto(`archem_master.customer_site_locations`, add,
                { site_location_uuid: Uuid_To_Bin(add.site_location_uuid) }
            );
            await conn.query(qry.text, qry.values)
        }

        for (let del of deletedRecords) {
            await conn.query('delete from archem_master.customer_site_locations where site_location_uuid = uuid_to_bin(?,1)', [del.site_location_uuid_text])
        }

        for (let upd of changedRecords) {
            await conn.query(`update archem_master.customer_site_locations set 
                    site_location = ?,  
                    barge_rate = ?, 
                    hauling_rate = ?,
                    pumping_rate = ?
                where site_location_uuid = uuid_to_bin(?,1)`, [
                upd.site_location,
                IsEmptyNullOrUndefined(upd.barge_rate) ? null : upd.barge_rate,
                IsEmptyNullOrUndefined(upd.hauling_rate) ? null : upd.hauling_rate,
                IsEmptyNullOrUndefined(upd.site_location_uuid) ? null : upd.site_location_uuid,
                upd.site_location_uuid_text])
        }
    },
    SaveCustomerMapping: async ({ conn, customerId, mappings, tableName, field }) => {
        await conn.query(`delete from ${tableName} where customer_id = ?`, [customerId]);
        for (let map of mappings) {
            let functions = {};
            const row = {
                customer_id: customerId,
                [field]: map
            }

            if (tableName === 'archem_master.customer_currencies') {
                functions = { currency_id: Uuid_To_Bin(map) }
            } else if (tableName === 'archem_master.customer_terms_quality') {
                functions = { quality_uuid: Uuid_To_Bin(map) }
            }
            const qry = sql.replaceInto(tableName, row, functions);

            await conn.query(qry.text, qry.values);
        }

    }
}