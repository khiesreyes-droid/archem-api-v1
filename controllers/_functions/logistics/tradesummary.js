const db = require('../../../database');

const fns = {};

fns.GetOpenQuantityReport = async ({ report_date }) => {
  const qry = `
set @date := '${report_date}'; 
 
drop TEMPORARY TABLE if EXISTS temp_open_po;
drop TEMPORARY TABLE if EXISTS temp_open_so;

create temporary TABLE temp_open_po as
SELECT
    po.po_number,
    p.name AS product,
    s.business_name AS supplier,
    po.balance AS contract_balance_official,
    
    (po.quantity + coalesce(po.adjustments,0)) - coalesce(atl.total_qty_delivered,0) as contract_balance
    , po.quantity,
    po.adjustments,
    atl.total_qty_delivered
FROM logistics.purchase_order po
inner JOIN 
(
    SELECT ppo.purchase_order_id 
    from purchasing.purchase_order ppo 
    inner join purchasing.purchase_order_noa noa on ppo.purchase_order_id = noa.purchase_order_id AND noa.purchase_order_date <= @date
    WHERE noa.sub_order_no = 0 and noa.is_cancelled = 0
) ppo on po.purchasing_purchase_order_id = ppo.purchase_order_id
inner join logistics.vw_products p ON po.product_id = p.product_id
INNER JOIN logistics.suppliers s ON po.supplier_id = s.supplier_id 
LEFT JOIN 
(
    SELECT a.main_purchase_order_id as purchase_order_id,
        sum(a.qty_delivered) AS total_qty_delivered
    FROM logistics.atl a 
    where a.is_cancelled = 0 
        AND a.status_id <> 5 
        AND a.loading_date <= @date
    GROUP BY
        a.main_purchase_order_id 
) atl ON po.purchase_order_id = atl.purchase_order_id
WHERE
   (po.quantity + coalesce(po.adjustments,0)) - coalesce(atl.total_qty_delivered,0) > 0 
 AND po.is_cancelled = 0 
order by po.po_number;

create temporary TABLE temp_open_so as
SELECT 
    so.contract,
    p.name as product,
    c.name AS customer,
    so.balance AS contract_balance_official,
    (so.quantity + coalesce(so.adjustments, 0)) - coalesce(atw.total_qty_delivered,0) AS contract_balance
FROM logistics.sales_order so
inner JOIN 
(
    SELECT sc1.sales_contract_id
    from purchasing.sales_contract sc1
    inner join purchasing.sales_contract_noa noa on noa.sales_contract_id = sc1.sales_contract_id AND noa.sales_date <= @date
    WHERE noa.sub_order_no = 0 and noa.is_cancelled = 0
) sc ON so.purchasing_purchase_order_id = sc.sales_contract_id
inner join logistics.vw_products p on so.product_id = p.product_id
inner join archem_master.customers c on so.customer_id = c.customer_id
left JOIN
(
    select 
        cd.sales_order_id,
        sum(cd.qty_delivered) as total_qty_delivered
    from logistics.customer_delivery cd
    WHERE cd.is_cancelled = 0
        and cd.status_id <> 5
        AND cd.loading_date <= @date 
    group BY 
        cd.sales_order_id
) atw on atw.sales_order_id = so.sales_order_id
WHERE so.is_cancelled = 0
    AND (so.quantity + coalesce(so.adjustments, 0)) - coalesce(atw.total_qty_delivered,0) > 0;


SELECT 
    po_number, 
    product, 
    supplier, 
    sum(case WHEN @date = CURRENT_DATE() then contract_balance_official else contract_balance end) AS contract_balance  
FROM temp_open_po 
group BY po_number, product, supplier;

SELECT
    po.product,
    sum(case WHEN @date = CURRENT_DATE() then contract_balance_official else contract_balance end) as contract_balance
from temp_open_po po
group BY po.product;

SELECT 
    contract, product, customer, 
    sum(case WHEN @date = CURRENT_DATE() then contract_balance_official else contract_balance end) AS contract_balance  
FROM temp_open_so
group BY contract, product, customer
;

SELECT 
    so.product,
    sum(case WHEN @date = CURRENT_DATE() then contract_balance_official else contract_balance end) AS contract_balance  
from temp_open_so so
group BY so.product;

drop TEMPORARY TABLE if EXISTS temp_open_po;
drop TEMPORARY TABLE if EXISTS temp_open_so;  
`

  const res = await db.query(qry);
  return {
    purchase: res[5],
    purchase_summary: res[6],
    sales: res[7],
    sales_summary: res[8],
  }

}

fns.GetDailySalesReport = async ({ report_date }) => {
  const qry = `
set @date := '${report_date}';
SELECT date_add(@date,interval -DAY(@date)+1 DAY) AS first_day, LAST_DAY(@date) AS last_date
INTO @first_day_of_the_month, @last_day_of_the_month;
select status_id into @cancelled_status_id from purchasing.master_sales_contract_status WHERE status_name = 'Cancelled';

drop temporary table if EXISTS temp_new_sales;
drop temporary table if EXISTS temp_sales_delivery;

create temporary table temp_new_sales as
SELECT
    sc.sales_contract_id,
    sc.sales_contract_id_text,
    c.business_name as customer,
    sc.contract_number,
    p.description as product,
    upper(u.abbreviation) AS uom,
    sc.quantity,
    concat(c.currency_symbol, ' ', format(noa.price, 2)) AS formatted_unit_price
from purchasing.sales_contract sc
inner JOIN purchasing.sales_contract_noa noa on sc.sales_contract_id = noa.sales_contract_id
inner JOIN archem_master.customers c ON sc.customer_id = c.customer_id
INNER JOIN logistics.vw_products_and_finished_products p ON sc.product_id = p.product_id
inner JOIN purchasing.vw_master_uom u on sc.quantity_uom_id = u.uom_id
inner JOIN archem_system.master_currency c ON noa.currency_id = c.currency_id
where noa.sales_date = @date
    and noa.status_id <> @cancelled_status_id
    AND noa.is_cancelled = 0
    and sc.is_cancelled = 0;

select * from temp_new_sales tns;

SELECT
    sc.sales_contract_id,
    sc.sales_contract_id_text,
    c.business_name as customer,
    sc.contract_number,
    p.description as product,
    upper(u.abbreviation) AS uom,
    sc.quantity,
    concat(c.currency_symbol, ' ', format(noa.price, 2)) AS formatted_unit_price
from purchasing.sales_contract sc
inner JOIN purchasing.sales_contract_noa noa on sc.sales_contract_id = noa.sales_contract_id
inner JOIN archem_master.customers c ON sc.customer_id = c.customer_id
INNER JOIN logistics.vw_products_and_finished_products p ON sc.product_id = p.product_id
inner JOIN purchasing.vw_master_uom u on sc.quantity_uom_id = u.uom_id
inner JOIN archem_system.master_currency c ON noa.currency_id = c.currency_id
left join temp_new_sales tns on tns.sales_contract_id = sc.sales_contract_id
where noa.sales_date >= @first_day_of_the_month and noa.sales_date <= @last_day_of_the_month
    and noa.status_id <> @cancelled_status_id
    AND noa.is_cancelled = 0
    and sc.is_cancelled = 0
    and tns.sales_contract_id is null;

create TEMPORARY TABLE temp_sales_delivery AS 
SELECT
    p.description as product,
    c.business_name as customer,
    upper(u.abbreviation) as uom,
    sum(cd.qty_delivered + cd.qty_delivered_on_allowable_for_main) as quantity 
from logistics.customer_delivery cd
inner join logistics.sales_order so on cd.sales_order_id = so.sales_order_id
inner join logistics.vw_products p on so.product_id = p.product_id
inner join archem_master.customers c ON so.customer_id = c.customer_id
inner join logistics.uom u ON so.uom_id = u.uom_id
WHERE 
        cd.status_id <> 5 
    and cd.is_cancelled = 0
    and cd.loading_date >= @first_day_of_the_month and cd.loading_date <= @last_day_of_the_month 
group by 
    p.description,
    c.business_name,
    upper(u.abbreviation);

select * from temp_sales_delivery;

select
product,
uom,
sum(quantity) as quantity
from temp_sales_delivery
group by 
product,
uom;


drop temporary table if EXISTS temp_new_sales;
drop temporary table if EXISTS temp_sales_delivery;
`;

  const res = await db.query(qry);
  return {
    new_sales: res[6],
    sales_for_the_month: res[7],
    delivery_sales_for_the_month: res[9],
    delivery_report: res[10]
  }
}

fns.GetDailyPurchasesReport = async ({ report_date }) => {
  const qry = `
          set @date := '${report_date}';
          SELECT date_add(@date,interval -DAY(@date)+1 DAY) AS first_day, LAST_DAY(@date) AS last_date
          INTO @first_day_of_the_month, @last_day_of_the_month;
          select status_id into @cancelled_status_id from purchasing.master_purchase_order_status mpos WHERE status_name = 'Cancelled';

          drop temporary table if exists temp_new_purchases;
          drop temporary table if exists temp_delivery_pickup;

          create temporary table temp_new_purchases as
          SELECT  
            po.purchase_order_id,
            po.purchase_order_id_text,
            po.purchase_order_no,
            prod.description as product, s.business_name as supplier, upper(u.abbreviation) AS uom,  noa.quantity, -- noa.unit_price,  c.currency_symbol, noa.purchase_order_date, 
            concat(c.currency_symbol, ' ', format(noa.unit_price, 4)) AS formatted_unit_price
          from purchasing.purchase_order po 
          inner join purchasing.purchase_order_noa noa on po.purchase_order_id = noa.purchase_order_id
          inner JOIN logistics.vw_products prod ON po.product_id = prod.product_id
          inner join logistics.suppliers s ON po.supplier_id = s.supplier_id
          inner JOIN purchasing.vw_master_uom u on po.uom_id = u.uom_id
          inner JOIN archem_system.master_currency c ON noa.currency_id = c.currency_id
          where noa.purchase_order_date = @date
            and noa.status_id <> @cancelled_status_id
            and po.is_cancelled = 0;
          
          select * FROM temp_new_purchases;

          SELECT  
            po.purchase_order_id,
            po.purchase_order_id_text,
            po.purchase_order_no,
            prod.description as product, s.business_name as supplier, upper(u.abbreviation) AS uom, noa.quantity, -- noa.unit_price,  c.currency_symbol, noa.purchase_order_date, 
            concat(c.currency_symbol, ' ', format(noa.unit_price, 4)) AS formatted_unit_price
          from purchasing.purchase_order po 
          inner join purchasing.purchase_order_noa noa on po.purchase_order_id = noa.purchase_order_id
          inner JOIN logistics.vw_products prod ON po.product_id = prod.product_id
          inner join logistics.suppliers s ON po.supplier_id = s.supplier_id
          inner JOIN purchasing.vw_master_uom u on po.uom_id = u.uom_id
          inner JOIN archem_system.master_currency c ON noa.currency_id = c.currency_id
          left join temp_new_purchases np on np.purchase_order_id = po.purchase_order_id
          where noa.purchase_order_date >= @first_day_of_the_month and noa.purchase_order_date <= @last_day_of_the_month
            and noa.status_id <> @cancelled_status_id
            and np.purchase_order_id is null
            and po.is_cancelled = 0;


        create temporary table temp_delivery_pickup as
        SELECT
            p.description AS product,
            s.business_name as supplier,
            upper(u.abbreviation) AS uom,
            sum(a.qty_delivered + a.qty_delivered_on_allowable_for_main) AS quantity
        FROM logistics.atl a
        inner join logistics.purchase_order po on a.main_purchase_order_id = po.purchase_order_id and po.is_cancelled = 0
        inner JOIN logistics.vw_products p on po.product_id = p.product_id
        inner join logistics.suppliers s ON po.supplier_id = s.supplier_id
        inner JOIN logistics.uom u on po.uom_id = u.uom_id
        WHERE 
                a.status_id <> 5 
            and a.is_cancelled = 0
            and a.loading_date >= @first_day_of_the_month and a.loading_date <= @date
        group BY  
            p.description ,
            s.business_name ,
            upper(u.abbreviation);

        select * from temp_delivery_pickup;

        select
          product,
          uom,
          sum(quantity) as quantity
        from temp_delivery_pickup
        group by 
          product,
          uom;

          drop temporary table if exists temp_new_purchases;
          drop temporary table if exists temp_delivery_pickup;
          `

  const res = await db.query(qry);
  return {
    new_purchases: res[6],
    purchases_for_the_month: res[7],
    deliveries_pickup: res[9],
    delivery_report: res[10]
  }
}

module.exports = fns;