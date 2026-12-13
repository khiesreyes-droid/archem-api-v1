const db = require('../../../database');

const fns = {};

fns.SupplierToBuyer = async () => {
  const qry = `
SELECT
    a.supplier_to_buyer_id AS uuid, 
    y.name,
    y.address,
    a.distrace_from_plant_site_km, 
    mru.route_uom_name AS uom, 
    a.vat_ex_liter, 
    a.vat_ex_kg, 
    a.pumping_rate_per_liter, 
    a.demurrage_rate_day, 
    a.total_fixed_cost, 
    h.name as hauler, 
    a.remarks, 
    u.full_name as entered_by, 
    logistics.fn_display_date(a.date_entered) as date_entered
FROM logistics.hauling_rates_supplier_to_buyer a 
LEFT JOIN logistics.master_route_uom mru ON a.route_uom_uuid = mru.route_uom_uuid
LEFT JOIN logistics.haulers h on a.hauler_id = h.hauler_id
LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
LEFT JOIN 
(
    SELECT supplier_to_buyer_id , GROUP_CONCAT(name SEPARATOR '\n\r') AS name, GROUP_CONCAT(address SEPARATOR  '\n') as address
    FROM logistics.hauling_rates_supplier_to_buyer_routes
    group BY supplier_to_buyer_uuid 
) y ON a.supplier_to_buyer_id = y.supplier_to_buyer_id
 WHERE a.is_cancelled=0
  `

  return await db.query(qry);
}

fns.SupplierToArchem = async () => {
  const qry = `
SELECT
  a.supplier_to_archem_id AS uuid, 
  a.supplier_name,
  -- b.display_name AS supplier_name,
  a.address,
  ap.plant_name as s_to_a_plant_name,
  a.distrace_from_plant_site_km,
  mru.route_uom_name AS uom,
  a.vat_ex_liter,
  a.vat_ex_kg,
  a.pumping_rate_per_liter,
  a.demurrage_rate_day,
  a.total_fixed_cost,
  h.name as hauler,
  a.remarks,
  u.full_name AS entered_by,
  logistics.fn_display_date(a.date_entered) as date_entered
FROM logistics.hauling_rates_supplier_to_archem a 
-- INNER JOIN logistics.suppliers b ON a.supplier_id = b.supplier_id
INNER JOIN archem_system.archem_plants ap ON a.plant_uuid = ap.plant_uuid
left JOIN logistics.master_route_uom mru ON a.route_uom_uuid = mru.route_uom_uuid
LEFT JOIN logistics.haulers h on a.hauler_id = h.hauler_id
LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
WHERE a.is_cancelled=0
  `

  return await db.query(qry);
}

fns.ArchemToBuyer = async () => {
  const qry = `
SELECT
  a.archem_to_buyer_id AS uuid, 
  a.buyers_name,
  a.address,
  ap.plant_name,
  a.distrace_from_plant_site_km,
  mru.route_uom_name AS uom,
  a.vat_ex_liter,
  a.vat_ex_kg,
  a.pumping_rate_per_liter,
  a.demurrage_rate_day,
  a.total_fixed_cost,
  h.name as hauler,
  a.remarks,
  u.full_name AS entered_by,
  logistics.fn_display_date(a.date_entered) as date_entered
FROM logistics.hauling_rates_archem_to_buyer a  
INNER JOIN archem_system.archem_plants ap ON a.plant_uuid = ap.plant_uuid
left JOIN logistics.master_route_uom mru ON a.route_uom_uuid = mru.route_uom_uuid
LEFT JOIN logistics.haulers h on a.hauler_id = h.hauler_id
LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
WHERE a.is_cancelled=0
  `

  return await db.query(qry);
}

module.exports = fns;