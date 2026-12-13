const { Uuid_To_Bin } = require('../../../utils/utils');
const sql = require('../../../sql-query-generator');
const { strToNumber } = require('../../../utils');
const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
module.exports = {
    SaveFinishedProduct: async ({ conn, finished_product }) => {
        let finishedProductId = finished_product?.finished_product_id;
        finished_product.sg = IsEmptyNullOrUndefined(finished_product.sg) ? null : finished_product.sg;
        if (strToNumber(finishedProductId) === 0) {
            const res = await conn.query('select archem_master.new_snowflake_id() as newid');
            finishedProductId = res[0][0].newid;
            finished_product.finished_product_id = finishedProductId;
        }

        const qry = sql.insertOnDuplicateUpdate('archem_master.finished_products', finished_product);
        const resIns = await conn.query(qry.text, qry.values);

        return finishedProductId;
    },
    SaveMapping: async ({ conn, finished_product_id, mappings }) => {
        // await conn.query(`delete from archem_master.finished_products_qualities where finished_product_id = ?`, [finished_product_id]);

        const { addedRecords, changedRecords, deletedRecords } = mappings;
        for (let map of addedRecords) {
            map.finished_product_id = finished_product_id;
            const qry = sql.replaceInto('archem_master.finished_products_qualities', map, {
                finished_products_quality_id: 'archem_master.new_snowflake_id()'
            });

            await conn.query(qry.text, qry.values);
        }

        for (let map of changedRecords) {
            map.finished_product_id = finished_product_id;
            const qryEdit = sql.update('archem_master.finished_products_qualities', map).where({ finished_products_quality_id: map.finished_products_quality_id })
            await conn.query(qryEdit.text, qryEdit.values);
        }

        for (let map of deletedRecords) {
            const qryDelete = `delete from archem_master.finished_products_qualities where finished_products_quality_id = ?`;
            await conn.query(qryDelete, [map.finished_products_quality_id]);

        }
    }
}