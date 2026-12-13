const db = require('../../../database');
const { Uuid_To_Bin } = require('../../../utils/utils');

module.exports = {
  GetCustomerDetails: async (request, response, next) => {
    try {
      const { customer_id } = request.query;

      const qry = `
            SELECT 
                name,
                business_name,
                tin_number,
                address,
                contact_person,
                office_no,
                mobile_no,
                buyer_signatory,
                buyer_email,
                sales_contract_cc,
                avg_truck_capacity,
                avg_truck_capacity_uom_id     
            FROM archem_master.customers
            where customer_id = ?;

            SELECT bin_to_uuid(cc.currency_id,1) AS currency_id from archem_master.customer_currencies cc where customer_id = ?;
            SELECT cm.method_id from archem_master.customer_methods cm where customer_id = ?;
            SELECT cp.payment_id from archem_master.customer_payments cp where customer_id = ?;
            select cp.product_id from archem_master.customer_products cp where customer_id = ?;
            select cq.quality_id from archem_master.customer_qualities cq where customer_id = ?;
            select csl.site_location_uuid_text, csl.pumping_rate, csl.site_location, csl.hauling_rate, csl.barge_rate from archem_master.customer_site_locations csl where customer_id = ?;
            select ctr.tax_rate_id from archem_master.customer_tax_rates ctr where customer_id = ?;
            select shipping_terms_id from archem_master.customer_shipping_terms where customer_id = ?;
            `;
      const qryParams = new Array(9).fill([customer_id]).flat();

      const res = await db.query(qry, qryParams);
      return response.json({
        details: res[0][0],
        currencies: res[1].map(c => c.currency_id),
        methods: res[2].map(m => m.method_id),
        payments: res[3].map(p => p.payment_id),
        products: res[4].map(p => p.product_id),
        qualities: res[5].map(q => q.quality_id),
        site_locations: res[6],
        tax_rates: res[7].map(t => t.tax_rate_id),
        // terms_qualities: res[8].map(t => t.quality_uuid),
        shipping_terms: res[8].map(t => t.shipping_terms_id)
      });
    } catch (err) {
      next(err);
    }
  },
  GetCustomersList: async (request, response, next) => {
    try {
      const qry = `select customer_id, name, address, contact_person, office_no, mobile_no, business_name, tin_number 
            from archem_master.customers 
            where is_cancelled = FALSE 
            order by business_name;`;
      const res = await db.query(qry);

      return response.json(res);

    } catch (err) {
      next(err);
    }
  },
  GetDropDownSources: async (request, response, next) => {
    try {
      const params = request.query;
      const qry = `
                select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select account_type_code, account_type_name from logistics.master_account_type;
                select customer_delivery_fields_id as value, field_label as label from logistics.customer_delivery_fields order by field_label;
                select customer_delivery_fields_id, field_label, field_name from logistics.customer_delivery_fields where customer_delivery_fields_id in (36,37,59,62);
                select basis_for_billing_id, basis_for_billing_name, show_uom from logistics.master_basis_for_billing where is_cancelled= false and show_in_customer = true;
                select uom_id, uom_name, abbreviation from logistics.uom where is_cancelled = false;
                select billing_per_delivery_id, billing_per_delivery_name from logistics.master_basis_for_billing_per_delivery where is_cancelled = false;
                SELECT type_of_transport_code, description, concat(type_of_transport_code, ' - ', description) as transport_type FROM logistics.master_type_of_transport;
                select product_id, name, description, CONCAT(name, ' - ', description) AS product FROM logistics.products WHERE is_cancelled = FALSE order by name;
                select customer_delivery_fields_id, field_label, field_name FROM logistics.vw_customer_formula_balance_fields;
            `;

      // db.SetDbName('logistics');
      const res = await db.query(qry);
      return response.json({
        uom: res[0],
        accounttype: res[1],
        fields: res[2],
        numericfields: res[3],
        basisforbilling: res[4],
        uom: res[5],
        perdeliverylist: res[6],
        type_of_transport: res[7],
        products: res[8],
        formula_fields: res[9]
      });
    } catch (err) {
      next(err);
    }
  },
  GetAllMasterTableForMapping: async (request, response, next) => {
    try {

      const qry = ` 
            select product_id, name, description from logistics.products where is_cancelled = false order by description;
            select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_sc_tax_rates where is_cancelled = 0 order by tax_rate_name;
            select bin_to_uuid(currency_id,1) as currency_id, concat(currency_symbol_description, ' (',currency_symbol,')')as currency_name from archem_system.master_currency where is_cancelled = 0 order by currency_symbol_description;
            select method_id, method_name from purchasing.master_sc_method where is_cancelled = 0 order by method_name;
            select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = 0 order by payment_name;
            select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = 0 order by quality_name;
            select quality_uuid_text as quality_uuid, quality_name from purchasing.master_sales_contract_quality order by quality_name;
            select finished_product_id as product_id, concat_ws(' - ', finished_product_code, finished_product_name) as name FROM archem_master.finished_products where is_cancelled = false order by name;
            select delivery_id AS shipping_terms_id, delivery_name AS shipping_terms_name FROM purchasing.master_sc_delivery where is_cancelled = 0 order BY delivery_name;
            `;

      const res = await db.query(qry);
      const products = [
        {
          name: 'Finished Products',
          options: res[7]
        },
        // {
        //   name: 'Products',
        //   options: res[0]
        // }
      ]


      return response.json({
        products,
        tax_rates: res[1],
        currencies: res[2],
        methods: res[3],
        payments: res[4],
        qualities: res[5],
        terms_qualities: res[6],
        shipping_terms: res[8]
      });
    } catch (err) {
      next(err);
    }
  },
  DeleteCustomers: async (req, response, next) => {
    try {
      const { customer_ids, deleted_by } = req.body;

      const qry = ` update archem_master.customers set is_cancelled = 1, cancelled_by = ? where customer_id in (${customer_ids.join(',')})`;

      const res = await db.query(qry, [deleted_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveCustomer: async (req, response, next) => {
    let conn = null;
    try {
      const { customer, site_location, product, currency, method, payment, tax_rates, shipping_terms, terms_quality } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const utilCustomer = require('../../_functions/maintenance/customers');
      const customerId = await utilCustomer.SaveCustomer({ conn, customer });
      await utilCustomer.SaveSiteLocation({ conn, locations: site_location, customerId });

      const mappings = [
        { table: 'archem_master.customer_currencies', params: currency, field: 'currency_id' },
        { table: 'archem_master.customer_methods', params: method, field: 'method_id' },
        { table: 'archem_master.customer_payments', params: payment, field: 'payment_id' },
        { table: 'archem_master.customer_products', params: product, field: 'product_id' },
        { table: 'archem_master.customer_shipping_terms', params: shipping_terms, field: 'shipping_terms_id' },
        // { table: 'archem_master.customer_qualities', params: quality, field: 'quality_id' },
        { table: 'archem_master.customer_tax_rates', params: tax_rates, field: 'tax_rate_id' },
        { table: 'archem_master.customer_terms_quality', params: terms_quality, field: 'quality_uuid' }
      ];

      for (let m of mappings) {
        await utilCustomer.SaveCustomerMapping({ conn, customerId, mappings: m.params, tableName: m.table, field: m.field })
      }
      // mappings.forEach(async (m) => {
      //   await utilCustomer.SaveCustomerMapping({ conn, customerId, mappings: m.params, tableName: m.table })
      // });

      await conn.commit();
      await conn.release();
      return response.json({ customer: customer.name });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}