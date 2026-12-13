const db = require('../../db');

const ATSViewDetailsGetSubDetails = async (req, res, next) => {
    try {
        const qry = `select cd.atw_no, cd.customer, cd.product, atscd.quantity_to_deliver 
        from logistics.authorize_to_serve_customer_deliveries atscd
        inner join logistics.customer_delivery cd on atscd.customer_delivery_id = cd.customer_delivery_id
        where  atscd.authorize_to_serve_id = ?
        `
        const table = await db.query(qry, [(req.query.authorize_to_serve_id || -1)]);
        res.json(table);
    } catch (err) {
        next(err);
    }
}

const ATSViewDetails = async (req, res, next) => {
    try {
        const params = req.query;
        const customer = params.customer || '';
        const product_id = params.product_id || -1;
        const uom_id = params.uom_id || -1;
        const qry = `select 
                        authorize_to_serve_id,
                        cust.business_name as customer,
                        prod.name as product,
                        uom.uom_name as uom,
                        ats.authorized_quantity,
                        ats.quantity_remaining,
                        ats.entered_by,
                        ats.date_entered
                    from logistics.authorize_to_serve ats
                    inner join logistics.products prod on ats.product_id = prod.product_id
                    inner join logistics.uom on ats.uom_id = uom.uom_id
                    inner join archem_master.customers_grouped cust on ats.customer_id = cust.customer_id
                    where  
                            cust.business_name = ?
                        and ats.product_id = ?
                        and ats.uom_id = ?
                        and quantity_remaining > 0
                    `;

        const table = await db.query(qry, [customer, product_id, uom_id]);
        res.json(table);
    } catch (err) {
        next(err);
    }
}

const ATSGetAll = async (req, res, next) => {
    try {
        const qry = `call logistics.sp_AuthoriseToServe_GetAll()`;

        const ret = await db.query(qry);
        res.json(ret[0]);
    } catch (err) {
        next(err);
    }
}

const ATSGetDropDowns = async (req, res, next) => {
    try {
        const qry = `select customer_id, business_name as customer from archem_master.customers_grouped where is_cancelled = false and business_name != 'Archemicals Corp.' order by business_name;
                    select product_id, description from logistics.products where is_cancelled = false order by description;
                    select uom_id, uom_name from logistics.uom where is_cancelled = false;
                    `;
        const ret = await db.query(qry);
        res.json({ customers: ret[0], products: ret[1], uom: ret[2] });
    } catch (err) {
        next(err);
    }
}

const ATSSave = async (req, res, next) => {
    try {
        const qry = 'insert into logistics.authorize_to_serve (customer_id, authorized_quantity, product_id, uom_id, entered_by, remarks, quantity_remaining) values (?,?,?,?,?,?,?);';
        await db.query(qry, [req.body.customer_id, req.body.quantity, req.body.product_id, req.body.uom_id, req.body.entered_by, req.body.remarks, req.body.quantity]);
        res.json('success');
    } catch (err) {
        next(err);
    }
}

const ATS = {
    ATSGetAll,
    ATSGetDropDowns,
    ATSSave,
    ATSViewDetails,
    ATSViewDetailsGetSubDetails
}

module.exports = ATS;