const db = require('../../../../database');
const { IsEmptyNullOrUndefined } = require('../../../../helpers/utils');

module.exports = {
  GetSupplierDetails: async (request, response, next) => {
    try {
      const { supplier_id } = request.query;
      const qryOLD = `
            SELECT display_name, business_name, address, tin_number, representative, contact_no, purchase_order_cc from logistics.suppliers where supplier_id = ?; 
            SELECT bin_to_uuid(currency_id,1) AS currency_id FROM purchasing.master_currency_mappings where transaction_type = 'PO' and supplier_customer_id = ?;
            SELECT bin_to_uuid(shipping_method_id,1) AS shipping_method_id FROM purchasing.master_shipping_method_mappings where transaction_type = 'PO' and supplier_customer_id = ?;
            SELECT bin_to_uuid(shipping_payment_terms_id,1) AS shipping_payment_terms_id FROM purchasing.master_shipping_payment_terms_mappings where transaction_type = 'PO' and supplier_customer_id = ?;
            SELECT bin_to_uuid(shipping_terms_id,1) AS shipping_terms_id  FROM purchasing.master_shipping_terms_mappings where transaction_type = 'PO' and supplier_customer_id = ?;
            SELECT tax_rate_id FROM purchasing.master_tax_rates_mappings where transaction_type = 'PO' and supplier_customer_id = ?;
            SELECT raw_material_id from archem_master.supplier_raw_materials where supplier_id = ?;
            `;

      const qry = `
      SELECT display_name, business_name, address, tin_number, representative, contact_no, purchase_order_cc from logistics.suppliers where supplier_id = ?; 
      select bin_to_uuid(currency_id,1) AS currency_id FROM archem_master.supplier_currencies where supplier_id = ?;
      select method_id from archem_master.supplier_shipping_methods where supplier_id = ?;
      select payment_term_id from archem_master.supplier_payment_terms where supplier_id = ?;
      select shipping_terms_id from archem_master.supplier_shipping_terms where supplier_id = ?;
      select tax_rate_id from archem_master.supplier_tax_rates where supplier_id = ?;
      SELECT raw_material_id from archem_master.supplier_raw_materials where supplier_id = ?;
      select quality_id from archem_master.supplier_terms_quality where supplier_id = ?;
      `
      // SELECT product_id FROM purchasing.master_product_mappings where supplier_customer_id = ?;
      const res = await db.query(qry, [supplier_id, supplier_id, supplier_id, supplier_id, supplier_id, supplier_id, supplier_id, supplier_id]);
      const mappings = {
        // product: res[1].map(c => c.product_id),
        currency: res[1].map(c => c.currency_id),
        method: res[2].map(c => c.method_id),
        payment_terms: res[3].map(c => c.payment_term_id),
        shipping_terms: res[4].map(c => c.shipping_terms_id),
        tax_rates: res[5].map(c => c.tax_rate_id),
        raw_materials: res[6].map(c => c.raw_material_id),
        terms_quality: res[7].map(c => c.quality_id),
      }
      return response.json({ details: res[0][0], mappings });
    } catch (err) {
      next(err);
    }
  },
  GetAllSuppliers: async (request, response, next) => {
    try {
      // const {} = request.query;
      const qry = `
            SELECT supplier_id, display_name, business_name, address, tin_number, representative, contact_no, purchase_order_cc, entered_by, date_entered FROM logistics.suppliers where is_cancelled = 0 order by display_name;
            `

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      // const qry = `
      //       select product_id, concat_ws(' - ', description, name) as name from logistics.products where is_cancelled = false order by name;
      //       select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_tax_rates where transaction_type = 'PO' and is_cancelled = false order by tax_rate_name;
      //       select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description from archem_system.master_currency where is_cancelled = false order by currency_symbol_description;
      //       select bin_to_uuid(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = 'PO' and is_cancelled = false order by shipping_method;
      //       select bin_to_uuid(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = 'PO' and is_cancelled = false order by shipping_terms;
      //       select bin_to_uuid(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = 'PO' and is_cancelled = false order by shipping_payment_terms;
      //       SELECT raw_material_id, concat_ws(' - ', raw_material_code, raw_material_name) AS raw_material  FROM archem_master.raw_materials where is_cancelled = 0 order by raw_material;
      //       `

      const qry = `
      SELECT raw_material_id, concat_ws(' - ', raw_material_code, raw_material_name) AS raw_material  FROM archem_master.raw_materials where is_cancelled = 0 order by raw_material;
      select tax_rate_id, tax_rate_name from purchasing.master_sc_tax_rates where is_cancelled = 0 order by tax_rate_name;
      select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description from archem_system.master_currency where is_cancelled = false order by currency_symbol_description;
      select method_id as shipping_method_id, method_name as shipping_method from purchasing.master_sc_method where is_cancelled = 0 order by method_name;
      select delivery_id as shipping_terms_id, delivery_name as shipping_terms from purchasing.master_sc_delivery where is_cancelled = 0 order by delivery_name;
      select payment_id as shipping_payment_terms_id, payment_name as shipping_payment_terms from purchasing.master_sc_payment where is_cancelled = 0 order by payment_name;
      select quality_id, quality_name from purchasing.master_sales_contract_quality where is_cancelled = 0 order by quality_name;
      `
      const res = await db.query(qry);
      return response.json({
        // products: res[0],
        raw_materials: res[0],
        tax_rates: res[1],
        currencies: res[2],
        shipping_methods: res[3],
        shipping_terms: res[4],
        payment_terms: res[5],
        terms_quality: res[6]

      });
    } catch (err) {
      next(err);
    }
  },
  SaveDeletedSuppliers: async (req, response, next) => {
    try {
      const { suppliers_to_delete, cancelled_by } = req.body;

      const qry = `
            update logistics.suppliers set is_cancelled = 1, date_cancelled = now(), cancelled_by = ? where supplier_id in (${suppliers_to_delete.join(',')})
            `

      await db.query(qry, [cancelled_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveSupplier: async (req, response, next) => {
    let conn = null;
    try {
      const { details, mappings } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../../sql-query-generator') // require('../../../../sql-query-generator');

      const qryDetails = sql.insertOnDuplicateUpdate('logistics.suppliers', details);

      const res = await conn.query(qryDetails.text, qryDetails.values);
      const _supplierid = IsEmptyNullOrUndefined(details.supplier_id) ? res[0].insertId : details.supplier_id;

      await conn.query(`delete from archem_master.supplier_raw_materials where supplier_id = ?`, [_supplierid]);
      const products = (mappings.raw_materials || []).map(p => `(${_supplierid}, ${p})`);
      if (products.length > 0) {
        await conn.query(`insert into archem_master.supplier_raw_materials (supplier_id, raw_material_id) VALUES ${products.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_currencies where supplier_id = ?`, [_supplierid]);
      const currency = (mappings.currency || []).map(c => `(${_supplierid}, uuid_to_bin('${c}', 1))`);
      if (currency.length > 0) {
        await conn.query(`insert into archem_master.supplier_currencies (supplier_id, currency_id) VALUES ${currency.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_shipping_methods where supplier_id = ?`, [_supplierid]);
      const method = (mappings.method || []).map(c => `(${_supplierid}, ${c})`);
      if (method.length > 0) {
        await conn.query(`insert into archem_master.supplier_shipping_methods (supplier_id, method_id) VALUES ${method.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_payment_terms where supplier_id = ?`, [_supplierid]);
      const payment_terms = (mappings.payment_terms || []).map(c => `(${_supplierid}, ${c})`);
      if (payment_terms.length > 0) {
        await conn.query(`insert into archem_master.supplier_payment_terms (supplier_id, payment_term_id) VALUES ${payment_terms.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_shipping_terms where supplier_id = ?`, [_supplierid]);
      const shipping_terms = (mappings.shipping_terms || []).map(c => `(${_supplierid}, ${c})`);
      if (shipping_terms.length > 0) {
        await conn.query(`insert into archem_master.supplier_shipping_terms (supplier_id, shipping_terms_id) VALUES ${shipping_terms.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_tax_rates where supplier_id = ?`, [_supplierid]);
      const tax_rates = (mappings.tax_rates || []).map(c => `(${_supplierid}, ${c})`);
      if (tax_rates.length > 0) {
        await conn.query(`insert into archem_master.supplier_tax_rates (supplier_id, tax_rate_id) VALUES ${tax_rates.join(',')}`)
      }

      await conn.query(`delete from archem_master.supplier_terms_quality where supplier_id = ?`, [_supplierid]);
      const terms_quality = (mappings.terms_quality || []).map(c => `(${_supplierid}, ${c})`);
      if (tax_rates.length > 0) {
        await conn.query(`insert into archem_master.supplier_terms_quality (supplier_id, quality_id) VALUES ${terms_quality.join(',')}`)
      }

      await conn.commit();
      await conn.release();
      return response.json({ display_name: details.display_name });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}