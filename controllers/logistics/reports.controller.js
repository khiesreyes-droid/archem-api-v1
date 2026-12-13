const db = require('../../database');
const utils = require('../../utils');

const NullIfEmpty = (val) => {
        if (val === undefined || val === null || val.toString().trim() === '') {
                return null;
        } else {
                return val;
        }
}


const SealUsageReport = async(request, response) => {
        try {
                const p = request.query;
                const qry = `call logistics.sp_SealUsageReport(?)`;
                const qryParams = [p.reportdate];

                // db.SetDbName('logistics');
                const res = await db.query(qry, qryParams);

                response.json({ report: res[0], summary: res[1], totalsealcount: res[2][0].total_seal });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const HaulingSelfBillingReport = async(request, response) => {
        try {
                const p = request.query;
                let filter = '';
                if (p.filter) {
                        filter = ' and ' + p.filter;
                        filter = filter.replace(/"/g,'');
                } 

                const qry =` select x.customer_delivery_id, 
                                x.is_customer_delivery,
                                x.atw_atl_no,
                                date_format(x.delivery_date, '%m/%d/%Y') as delivery_date, 
                                x.supplier_client,
                                x.commodity,
                                x.truck_plate_no,
                                x.trucker,
                                x.basis_for_billing,
                                x.quantity,
                                x.hauling_rate,
                                x.pumping_rate,x.barge_cost, x.total_rate, 
                                cast(coalesce(bd.backload_cost, 0) as double) as backload_cost,
                                cast(coalesce(bd.cost,0) as double) as demurrage_cost, 
                                round((x.quantity * x.total_rate) + x.barge_cost + coalesce(bd.cost, 0) + coalesce(bd.backload_cost, 0), 0) as total_trucking_cost
                from 
                (
                    select  *
                    from logistics.vw_hauler_billing_customer a 
                    where a.is_cancelled = false ${filter}

                    union all
                    
                    select *
                    from logistics.vw_hauler_billing_supplier a
                    where a.is_cancelled = false ${filter}
                ) x
                left join logistics.hauler_bill_demurrage bd on bd.atw_atl_no = x.atw_atl_no
                order by delivery_date, atw_atl_no;`;

                // db.SetDbName('logistics');
                const res = await db.query(qry);

                response.json({ report: res });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const HaulingReportExportList = async(request, response) => {   

        try {
                // db.SetDbName('logistics');
                const p = request.query;
                let filter = '';
                if (p.filter) {
                        filter = ' and ' + p.filter;
                        filter = filter.replace(/"/g,'');
                } 

                const qry =` select x.customer_delivery_id, 
                                x.is_customer_delivery,
                                x.atw_atl_no,
                                date_format(x.delivery_date, '%m/%d/%Y') as delivery_date, 
                                x.supplier_client,
                                x.commodity,
                                x.truck_plate_no,
                                x.trucker,
                                x.basis_for_billing,
                                x.quantity,
                                x.hauling_rate,
                                x.pumping_rate,x.barge_cost, x.total_rate,
                        coalesce(bd.cost,0) as demurrage_cost, round((x.quantity * x.total_rate) + x.barge_cost + coalesce(bd.cost, 0), 0) as total_trucking_cost
                from 
                (
                    select  *
                    from logistics.vw_hauler_billing_customer a 
                    where a.is_cancelled = false ${filter}

                    union all
                    
                    select *
                    from logistics.vw_hauler_billing_supplier a
                    where a.is_cancelled = false ${filter}
                ) x
                left join logistics.hauler_bill_demurrage bd on bd.atw_atl_no = x.atw_atl_no
                order by delivery_date, atw_atl_no;`;

                const res = await db.query(qry); 
                 
                let workbook = utils.ExportRowsToExcel(res); 
 
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=hauling_self_billing_report.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })
                // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);
                
                // response.setHeader("Content-disposition", `attachment;`); 
                // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                // streamFile.pipe(response);
        }  catch (error){
                response.status(500).send({ error: error.message });
        } 
}

const HaulingSelfBillingGetDropDowns = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                const qry = `select supplier_id, business_name from logistics.suppliers where is_cancelled = false;
                select customer_id, name from logistics.customers where is_cancelled = false;
                select product_id, description from logistics.products where is_cancelled = false;
                select hauler_id, name from logistics.haulers where is_cancelled = false;`;

                const res = await db.query(qry);
                response.json({ suppliers: res[0], customers: res[1], products: res[2], haulers: res[3] });
        
                // const params = request.query;
                // let where = ' show_in_supplier = true';
                // if (params.iscustomerdelivery === '1' || params.iscustomerdelivery === 1) {
                //         where =' show_in_customer = true';
                // }

                // const qry = `select basis_for_billing_id, basis_for_billing_name from master_basis_for_billing where is_cancelled = false and ${where};
                // select uom_id, uom_name from uom where is_cancelled = false;
                // select billing_per_delivery_id, billing_per_delivery_name from master_basis_for_billing_per_delivery where is_cancelled = false;
                // call sp_hauling_self_billing_get_details(?,?);`

                // const res = await db.query(qry, [params.id, params.iscustomerdelivery]);
                // response.json({ basisforbilling: res[0], uomlist: res[1], perdeliverylist: res[2], details: res[3][0] });

        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
} 
  
const HaulingSelfBillingSave = async(request, response) => {
        try {
                const p = request.body;

                const qry = `delete from logistics.hauler_bill_demurrage where atw_atl_no = ?;
                            insert into logistics.hauler_bill_demurrage (atw_atl_no, cost, backload_cost, entered_by, date_entered) 
                            values (?,?,?,?,now());`

                await db.query(qry, [p.atwatlno, p.atwatlno, p.cost, p.backload_cost, p.entered_by]);
                // const qry = `replace into hauling_self_billing_custom_rates SET 
                //         billing_custom_rate_id = ?,
                //         id =?,
                //         iscustomerdelivery = ?,
                //         hauling_rate = ?,
                //         pumping_rate = ?,
                //         barge_cost=?,
                //         total_rate=?,
                //         total_trucking_cost=?,
                //         remarks=?,
                //         basis_for_billing_id=?,
                //         basis_for_billing_uom_id=?,
                //         per_delivery_id=?;
                // `; 

                // db.SetDbName('logistics');
                // await db.query(qry, [p.customrateid === -1 ? null : p.customrateid, p.id, p.iscustomerdelivery, NullIfEmpty(p.hauling_rate), NullIfEmpty(p.pumping_rate),
                //         NullIfEmpty(p.barge_cost), NullIfEmpty(p.total_rate), NullIfEmpty(p.total_trucking_cost), p.remarks,NullIfEmpty(p.basis_for_billing_id), NullIfEmpty(p.basis_for_billing_uom_id),
                //         NullIfEmpty(p.per_delivery_id)
                //         ]);

                response.json({ success: true });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}


const WeighingReportGetDropDowns = async(request, response) => {
        try {
                // const params = request.query; 
                // db.SetDbName('logistics');
                const qry = `select supplier_id, business_name from logistics.suppliers where is_cancelled = false;
                select product_id, name from logistics.products where is_cancelled = false;
                select driver_id, name from logistics.drivers where is_cancelled = false;
                select customer_id, name from logistics.customers where is_cancelled = false;`;

                const res = await db.query(qry);
                response.json({ suppliers: res[0], products: res[1], drivers: res[2], customers: res[3] });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
} 

const WeighingReport = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                const p = request.query;
                let filter = '';
                let filter2 = '';
                if (p.filter) {
                        filter = p.filter;
                        filter = filter.replace(/"/g, '');
                        filter = ' and ' + filter;
                        filter2 = filter;

                        filter = filter.replace(/created_date/g, 'cd.created_date');
                        filter = filter.replace(/ticket_no/g, 'cd.ticket_no');
                        filter = filter.replace(/lorry_plate_iso_tank_no/g, 'cd.lorry_plate_iso_tank_no');
                        filter = filter.replace(/gross/g, 'cd.gross');
                        filter = filter.replace(/tare/g, 'cd.tare');
                        filter = filter.replace(/net/g, 'cd.net');
                        
                        filter2 = filter2.replace(/created_date/g, 'atl.created_date');
                        filter2 = filter2.replace(/ticket_no/g, 'sm.ticket_no');
                        filter2 = filter2.replace(/lorry_plate_iso_tank_no/g, 'sm.lorry_plate_iso_tank_no');
                        filter2 = filter2.replace(/gross/g, 'sm.gross');
                        filter2 = filter2.replace(/tare/g, 'sm.tare');
                        filter2 = filter2.replace(/net/g, 'sm.net');
                        
                }
                const qry = `select cd.atw_no as atw_atl_no, cd.ticket_no, cd.tractor_plate_number as plate_no, cd.gross, cd.tare, cd.net, 'Administrator' as operator,  c.name as customer_supplier, 
                p.description as commodity, d.name as driver, 'OUT' as note
            from logistics.customer_delivery cd 
            inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            inner join logistics.customers c on so.customer_id = c.customer_id
            inner join logistics.products p on so.product_id = p.product_id
            inner join logistics.drivers d on cd.driver_id = d.driver_id
            where cd.is_cancelled = false ${filter}
            
            union all
            
            select
                atl.hauler_atl_no as atw_atl_no,
                sm.ticket_no, 
                atl.tractor_plate_number as plate_no,
                sm.gross, sm.tare, sm.net, 'Administrator' as operator,
                s.business_name as customer_supplier,
                p.description as commodity, d.name as driver, 'IN' as note
            from logistics.authority_to_load atl
            inner join logistics.supplier_monitoring sm on sm.authority_to_load_id = atl.authority_to_load_id
            inner join logistics.purchase_order po on atl.purchase_order_id = po.purchase_order_id
            inner join logistics.suppliers s on po.supplier_id = s.supplier_id
            inner join logistics.products p on po.product_id = p.product_id
            inner join logistics.drivers d on atl.driver_id = d.driver_id
            where atl.is_cancelled = false ${filter2}`;
                // const qryParams = [p.reportdate];

                // db.SetDbName('logistics');
                const res = await db.query(qry);

                response.json({ report: res });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}


const WeighingReportExportList = async(request, response) => {   

        try {
                // db.SetDbName('logistics');
                const p = request.query;
                let filter = '';
                let filter2 = '';
                if (p.filter) {
                        filter = p.filter;
                        filter = filter.replace(/"/g, '');
                        filter = ' and ' + filter;
                        filter2 = filter;

                        filter = filter.replace(/created_date/g, 'cd.created_date');
                        filter = filter.replace(/ticket_no/g, 'cd.ticket_no');
                        filter = filter.replace(/lorry_plate_iso_tank_no/g, 'cd.lorry_plate_iso_tank_no');
                        filter = filter.replace(/gross/g, 'cd.gross');
                        filter = filter.replace(/tare/g, 'cd.tare');
                        filter = filter.replace(/net/g, 'cd.net');
                        
                        filter2 = filter2.replace(/created_date/g, 'atl.created_date');
                        filter2 = filter2.replace(/ticket_no/g, 'sm.ticket_no');
                        filter2 = filter2.replace(/lorry_plate_iso_tank_no/g, 'sm.lorry_plate_iso_tank_no');
                        filter2 = filter2.replace(/gross/g, 'sm.gross');
                        filter2 = filter2.replace(/tare/g, 'sm.tare');
                        filter2 = filter2.replace(/net/g, 'sm.net');
                        
                }
                const qry = `select cd.ticket_no, cd.lorry_plate_iso_tank_no as plate_no, cd.gross, cd.tare, cd.net, 'Administrator' as operator,  c.name as customer_supplier, 
                p.description as commodity, d.name as driver, 'OUT' as note
            from logistics.customer_delivery cd 
            inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
            inner join logistics.customers c on so.customer_id = c.customer_id
            inner join logistics.products p on so.product_id = p.product_id
            inner join logistics.drivers d on cd.driver_id = d.driver_id
            where cd.is_cancelled = false ${filter}
            
            union all
            
            select
                sm.ticket_no, 
                atl.lorry_plate_iso_tank_no as plate_no,
                sm.gross, sm.tare, sm.net, 'Administrator' as operator,
                s.business_name as customer_supplier,
                p.description as commodity, d.name as driver, 'IN' as note
            from logistics.authority_to_load atl
            inner join logistics.supplier_monitoring sm on sm.authority_to_load_id = atl.authority_to_load_id
            inner join logistics.purchase_order po on atl.purchase_order_id = po.purchase_order_id
            inner join logistics.suppliers s on po.supplier_id = s.supplier_id
            inner join logistics.products p on po.product_id = p.product_id
            inner join logistics.drivers d on atl.driver_id = d.driver_id
            where atl.is_cancelled = false ${filter2}`;

                // db.SetDbName('logistics');
                const res = await db.query(qry, [filter]);
                 
                let workbook = utils.ExportRowsToExcel(res); 
 
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=weighing_report.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })
                // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);
                
                // response.setHeader("Content-disposition", `attachment;`); 
                // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                // streamFile.pipe(response);
        }  catch (error){
                response.status(500).send({ error: error.message });
        } 
}

const Report = {
        HaulingSelfBillingSave,
        HaulingSelfBillingGetDropDowns,
        HaulingSelfBillingReport,
        SealUsageReport,
        WeighingReport,
        WeighingReportGetDropDowns,
        WeighingReportExportList,
        HaulingReportExportList
}

module.exports = Report;