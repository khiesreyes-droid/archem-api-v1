const db = require('../../../../database');

module.exports = {
    GetAllMasterTableForMapping: async (request, response, next) => {
        try {

            const qry = ` 
            select product_id, name, description from logistics.products where is_cancelled = false order by description;
            select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_sc_tax_rates where is_cancelled = 0;
            select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description from archem_system.master_currency order by currency_symbol_description;
            select method_id, method_name from purchasing.master_sc_method where is_cancelled = 0 order by method_name;
            select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = 0 order by payment_name;
            select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = 0 order by quality_name;  
            `;

            const res = await db.query(qry);
            return response.json({
                products: res[0],
                tax_rates: res[1],
                currencies: res[2],
                methods: res[3],
                payments: res[4],
                qualities: res[5],
            });
        } catch (err) {
            next(err);
        }
    },
}