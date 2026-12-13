// const db = require('../../db');
const db = require('../../database');

const DashboardGetDropDowns = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                const table = await db.query(`select -100 as product_id, 'Name' as name, 'Description' as description, 0 as sortorder, 'Label' as label
                union all
                select product_id, name, description, row_number() over(order by name) as sortorder, concat(name, '(', description, ')') as label  from logistics.products where is_cancelled =false order by sortorder`)
                response.json({ products: table });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const DashboardGetGainLossSupplier = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                const table = await db.query('call logistics.sp_DashboardGetGainLoss_Supplier(?,?)', [request.query.from, request.query.to]);
                response.json({ gainloss: table[0][0].gainloss, rejects: table[0][0].rejects });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const DashboardGetGainLoss = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                const table = await db.query('call logistics.sp_DashboardGetGainLoss(?,?)', [request.query.from, request.query.to]);
                response.json({ gainloss: table[0][0].gainloss, rejects: table[0][0].rejects });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const DashboardGetData = async(request, response) => {
        try {
                // db.SetDbName(request.headers.modulename);
                const table = await db.query('call logistics.sp_Dashboard(?)', [request.query.year])
                response.json({ table: table[0] });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const DashboardGetMonthlyData = async(request, response) => {
        try {
                // db.SetDbName(request.headers.modulename); 
                // const table = await db.query('call logistics.sp_DashboardGetMonthlyData(?,?)', [request.query.reportfrom, request.query.reportto]);
                const table = await db.query('call logistics.sp_Dashboard_SuppliersOpen()');
                const tableCustomer = await db.query('call logistics.sp_Dashboard_CustomersOpen()');  // await db.query('call logistics.sp_DashboardGetMonthlyData_Customer(?,?)', [request.query.reportfrom, request.query.reportto]);
                const tableRejects = await db.query(` SELECT
                                                        coalesce(COUNT(*), 0) AS rejects
                                                FROM logistics.customer_delivery
                                                WHERE EXTRACT(YEAR_MONTH FROM created_date) = EXTRACT(YEAR_MONTH FROM now())
                                                AND is_pass = 2
                                                OR status_id = 3;`)
                response.json({ summary: table[0], customersummary: tableCustomer[0], rejects: tableRejects[0].rejects });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const DashboardGetDetails = async(request, response) => {
        try {
                // db.SetDbName(request.headers.modulename); 
                let qry = `select   po.supplier_id, sup.display_name as supplier, po.purchase_order_no as po_number, 
                                extract(YEAR_MONTH FROM po.order_date) as monthyear, 
                                sum(po.quantity) - coalesce(sum(atl.quantity),0) as contract_balance, group_concat(distinct st.name separator ', ') as status
                        from logistics.purchase_order po 
                        inner join logistics.suppliers sup on po.supplier_id = sup.supplier_id
                        left join logistics.authority_to_load atl on po.purchase_order_id = atl.purchase_order_id and atl.is_cancelled = false
                        left join logistics.supplier_monitoring sm on atl.authority_to_load_id = sm.authority_to_load_id
                        left join logistics.status st on sm.status_id = st.status_id
                        where po.is_cancelled = false 
                                and po.supplier_id = ?
                        group by po.supplier_id, sup.display_name,  po.po_number, monthyear;`;

                if (request.query.issupplier === 'false') {
                        qry = `select  
                                        cust.customer_id,
                                        cust.name as customer,
                                        so.sales_order_no as po_number,
                                        extract(YEAR_MONTH FROM so.order_date) as monthyear,
                                        sum(so.quantity) - coalesce(sum(coalesce(cd.customer_net, 0)), 0) as contract_balance,
                                        cd.status
                                from logistics.sales_order so
                                inner join logistics.customers cust on so.customer_id = cust.customer_id
                                left join 
                                (
                                        select 
                                        cd.sales_order_id,  
                                        sum(coalesce(case when so.uom_id = cd2.quantity_uom_id then cd2.quantity_delivered else cd2.quantity_conversion end,0)) as customer_net, 
                                        group_concat(distinct st.name separator ', ') as status
                                        from logistics.sales_order so
                                        left join logistics.vw_customer_delivery cd on so.sales_order_id = cd.sales_order_id
                                        left join logistics.vw_customer_delivery_quantity_delivered cd2 on cd.customer_delivery_id = cd2.customer_delivery_id
                                        left join logistics.status st on cd.status_id = st.status_id
                                        where cd.is_cancelled = false
                                        group by sales_order_id
                                ) cd on so.sales_order_id = cd.sales_order_id 
                                where so.is_cancelled = false
                                        and cust.customer_id = ?
                                group by cust.customer_id, cust.name, monthyear
                                -- having sum(so.quantity) - coalesce(sum(coalesce(cd.customer_net, 0)), 0) > 0
                                order by cust.name;`
                }

                const table = await db.query(qry, [request.query.supplierid]);
                response.json({ details: table });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const Dash = {
        DashboardGetData,
        DashboardGetMonthlyData,
        DashboardGetDetails,
        DashboardGetDropDowns,
        DashboardGetGainLoss,
        DashboardGetGainLossSupplier
}

module.exports = Dash;