const db = require('../../../../database');

const reports = {};

reports.GetWeighingReport = async (request, response, next) => {
  try {
    const { filter } = request.query;

    let filter1 = '';
    let filter2 = '';

    filter1 = filter.replace(/"/g, '');
    filter1 = ' and ' + filter1;
    filter2 = filter1;

    filter1 = filter1.replace(/created_date/g, 'cd.created_date');
    filter1 = filter1.replace(/atw_atl_no/g, 'cd.atw_no');
    filter1 = filter1.replace(/ticket_no/g, 'cd.ticket_no');
    filter1 = filter1.replace(/lorry_plate_iso_tank_no/g, 'cd.lorry_plate_iso_tank_no');
    filter1 = filter1.replace(/gross/g, 'cd.gross');
    filter1 = filter1.replace(/tare/g, 'cd.tare');
    filter1 = filter1.replace(/net/g, 'cd.net');

    filter2 = filter2.replace(/created_date/g, 'atl.created_date');
    filter2 = filter2.replace(/atw_atl_no/g, 'atl.atl_no');
    filter2 = filter2.replace(/ticket_no/g, 'sm.ticket_no');
    filter2 = filter2.replace(/lorry_plate_iso_tank_no/g, 'sm.lorry_plate_iso_tank_no');
    filter2 = filter2.replace(/gross/g, 'sm.gross');
    filter2 = filter2.replace(/tare/g, 'sm.tare');
    filter2 = filter2.replace(/net/g, 'sm.net');

    const qry = `
  SELECT 
    cd.created_date,
    cd.atw_no as atw_atl_no, 
    ifnull(tk.ticket_no, cd.ticket_no) AS ticket_no, 
    ifnull(pn.plate_number, cd.tractor_plate_number_id) as plate_no, 
    ifnull(tk.gross, cd.gross) as gross, 
    ifnull(tk.tare, cd.tare) AS tare, 
    ifnull(tk.net, cd.net) as net, 
    'Administrator' as operator,  
    c.name as customer_supplier, 
    p.description as commodity, 
    ifnull(d.name, cd.driver_id) as driver, 'OUT' as note
from logistics.customer_delivery cd 
inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
inner join archem_master.customers c on so.customer_id = c.customer_id
inner join logistics.vw_products p on so.product_id = p.product_id
left join logistics.drivers d on cd.driver_id = d.driver_id
left join logistics.plate_numbers pn ON cd.tractor_plate_number_id = pn.plate_number_id
left join logistics.customer_delivery_ticket_details tk on cd.customer_delivery_id = tk.customer_delivery_id
where cd.is_cancelled = false ${filter1}

union all

select
    atl.created_date,
    atl.atl_no as atw_atl_no,
    atl.weighing_info_ticket_no as ticket_no, 
    ifnull(pn.plate_number, atl.tractor_plate_no) as plate_no,
    atl.weighing_info_gross AS gross, 
    atl.weighing_info_tare AS tare, 
    atl.weighing_info_net AS net, 
    'Administrator' as operator,
    s.business_name as customer_supplier,
    p.description as commodity, 
    ifnull(d.name, atl.driver_name) as driver, 'IN' as note
from logistics.atl 
inner join logistics.purchase_order po on atl.main_purchase_order_id = po.purchase_order_id
inner join logistics.suppliers s on po.supplier_id = s.supplier_id
inner join logistics.vw_products p on po.product_id = p.product_id
left join logistics.drivers d on atl.driver_name = d.driver_id
left JOIN logistics.plate_numbers pn ON atl.tractor_plate_no = pn.plate_number_id
where atl.is_cancelled = false ${filter2}
    `

    const res = await db.query(qry);
    return response.json(res);
  } catch (err) {
    next(err);
  }
}

module.exports = reports;