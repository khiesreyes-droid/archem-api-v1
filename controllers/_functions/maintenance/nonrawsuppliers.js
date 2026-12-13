const { IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const sql = require('../../../sql-query-generator');

module.exports = {
  SaveSupplier: async ({ conn, details }) => {
    let supplierId = details?.supplier_id;
    details.supplier_id = IsEmptyNullOrUndefined(supplierId) ? null : supplierId;
    const qry = sql.insertOnDuplicateUpdate('purchasing.suppliers_nonraw', details);
    const res = await conn.query(qry.text, qry.values);

    supplierId = IsEmptyNullOrUndefined(supplierId) ? res[0].insertId : supplierId;
    return supplierId;
  },
  SaveMapping: async ({ conn, mappings, supplier_id }) => {
    await conn.query(`delete from purchasing.supplier_currency where supplier_id = ?`, [supplier_id]);
    for (let c of mappings.currency) {
      await conn.query(`insert into purchasing.supplier_currency (supplier_id, currency_id)
        values (?, uuid_to_bin(?,1))
      `, [supplier_id, c]);
    };

    await conn.query(`delete from purchasing.supplier_shipping_method where supplier_id = ?`, [supplier_id]);
    for (let m of mappings.method) {
      await conn.query(`insert into purchasing.supplier_shipping_method (supplier_id, method_id)
        values (?, ?)
      `, [supplier_id, m]);
    };

    await conn.query(`delete from purchasing.supplier_shipping_payment_terms where supplier_id = ?`, [supplier_id]);
    for (let p of mappings.payment_terms) {
      await conn.query(`insert into purchasing.supplier_shipping_payment_terms (supplier_id, shipping_payment_terms_id)
        values (?, uuid_to_bin(?,1))
      `, [supplier_id, p]);
    };

    await conn.query(`delete from purchasing.supplier_shipping_terms where supplier_id = ?`, [supplier_id]);
    for (let s of mappings.shipping_terms) {
      await conn.query(`insert into purchasing.supplier_shipping_terms (supplier_id, shipping_terms_id)
        values (?, ?)
      `, [supplier_id, s]);
    };

    await conn.query(`delete from purchasing.supplier_tax_rate where supplier_id = ?`, [supplier_id]);
    for (let t of mappings.tax_rates) {
      await conn.query(`insert into purchasing.supplier_tax_rate (supplier_id, tax_rate_id)
        values (?, ?)
      `, [supplier_id, t]);
    };
  }
}