const db = require('../../../database');

module.exports = {
  SaveDeleteNonRawSupplier: async (req, response, next) => {
    try {
      const { suppliers_to_delete, cancelled_by } = req.body;

      await db.query(`update purchasing.suppliers_nonraw set is_cancelled = true, date_cancelled = now(), cancelled_by = ? where supplier_id in (${suppliers_to_delete.join(',')})`, [cancelled_by])
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveNonRawSupplier: async (req, response, next) => {
    let conn = null;
    try {
      const { details, mappings } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/maintenance/nonrawsuppliers');

      const supplier_id = await util.SaveSupplier({ conn, details });
      await util.SaveMapping({ conn, mappings, supplier_id })
      await conn.commit();
      await conn.release();
      return response.json({ supplier_name: details.supplier_name });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const qry = `
        select delivery_id, delivery_name from purchasing.master_sc_delivery a where a.is_cancelled = false order by delivery_name;
        select method_id, method_name FROM purchasing.master_sc_method where is_cancelled = false order by method_name;
        select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms 
        from purchasing.master_shipping_payment_terms 
        where transaction_type = 'PO' and is_cancelled = FALSE 
        order BY shipping_payment_terms;
        select tax_rate_id, tax_rate_name FROM purchasing.master_tax_rates where transaction_type = 'PO' and is_cancelled = false order by tax_rate_name;
        select bin_to_uuid(currency_id, 1) as currency_id, concat(currency_symbol_description, ' - ', currency_symbol) as currency_name from archem_system.master_currency mc order by currency_name;
        `

      const res = await db.query(qry);
      return response.json({
        shipping_terms: res[0],
        shipping_method: res[1],
        payment_terms: res[2],
        tax_rates: res[3],
        currency: res[4]
      });
    } catch (err) {
      next(err);
    }
  },
  GetNonRawSupplierDetails: async (request, response, next) => {
    try {
      const { supplier_id } = request.query;
      const qry = `
      SELECT 
        sn.supplier_name, 
        sn.address,
        sn.tin,
        sn.representative,
        sn.phone,
        sn.email,
        sn.purchase_order_cc,
        sn.is_no_email 
      from purchasing.suppliers_nonraw sn
      where supplier_id = ?;

      SELECT currency_id_text AS currency_id FROM purchasing.supplier_currency where supplier_id = ?;
      SELECT method_id FROM purchasing.supplier_shipping_method where supplier_id = ?;
      SELECT shipping_payment_terms_id_text AS shipping_payment_terms_id FROM purchasing.supplier_shipping_payment_terms where supplier_id = ?;
      SELECT shipping_terms_id FROM purchasing.supplier_shipping_terms where supplier_id = ?;
      SELECT tax_rate_id FROM purchasing.supplier_tax_rate where supplier_id = ?;
      `

      const res = await db.query(qry, [supplier_id, supplier_id, supplier_id, supplier_id, supplier_id, supplier_id]);
      return response.json({
        details: res[0][0],
        mappings: {
          currency: res[1].map(c => c.currency_id),
          method: res[2].map(m => m.method_id),
          payment_terms: res[3].map(p => p.shipping_payment_terms_id),
          shipping_terms: res[4].map(s => s.shipping_terms_id),
          tax_rates: res[5].map(t => t.tax_rate_id),

        }
      });
    } catch (err) {
      next(err);
    }
  },
  GetNonRawMatsSuppliers: async (request, response, next) => {
    try {
      // const {} = request.query;
      const qry = `            
            SELECT
                supplier_id,
                supplier_name, 
                representative,
                phone,
                email,
                is_no_email,
                entered_by,
                date_entered     
            FROM purchasing.suppliers_nonraw
            WHERE is_cancelled = false
            ORDER BY supplier_name
            `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}