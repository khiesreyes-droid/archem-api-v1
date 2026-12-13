const db = require('../../../../database');   
const { getLogger } = require('../../../../logger');
const { getPinoLogger } = require('../../../../logger-pino');
const { RemoveObjectKeys } = require('../../../../utils/utils');

module.exports = {
    GetLogGrafana: async(request, response, next) => {
        try {
            await db.query('select * from archem_plants;'); 
            // const logger = getPinoLogger();
            // const loggerWinston = getLogger();
            // loggerWinston.error('new winston error')
            // logger.error('new pino error message');
            // loggerWinston.info({ labels: { 'app': 'archem-api', 'val': 'test'} })
            // logger.debug({ message: 'test', labels: { 'key': 'value', 'app': 'archem-api' } })
            // logger.info({ message: `method url  status=  duration= `, labels: { 'app': 'archem-api' } })
            // logger.info("new message")
            
            // logger.info({customTag:"BEEP BOOP"}, "Hello world with tags!")

            return response.json({});
        } catch (err) {
            next(err);
        }
    },
    GetRouteDetails: async(request, response, next) => {
        try {
            const { hauling_rate_type, uuid } = request.query;
            let routes = [];
            let qry = '';
            if (hauling_rate_type === 'suppliertoarchem') {
                qry = `
                SELECT 
                    a.supplier_id, a.address, a.plant_uuid_text as plant_uuid, 
                    a.distrace_from_plant_site_km, 
                    a.route_uuom_uuid_text as route_uom_uuid, a.vat_ex_liter, a.vat_ex_kg, 
                    a.pumping_rate_per_liter, a.demurrage_rate_day, a.total_fixed_cost, a.hauler_id, a.remarks 
                FROM logistics.hauling_rates_supplier_to_archem a
                WHERE a.supplier_to_archem_uuid = uuid_to_bin(?,1)`;
            } else if (hauling_rate_type === 'archemtobuyer') {
                qry = `
                SELECT 
                    archem_to_buyer_uuid_text AS archem_to_buyer_uuid, plant_uuid_text AS plant_uuid, buyers_name, address, distrace_from_plant_site_km, 
                    route_uuom_uuid_text AS route_uom_uuid, vat_ex_liter, vat_ex_kg, pumping_rate_per_liter, demurrage_rate_day, total_fixed_cost, hauler_id, 
                    remarks 
                FROM logistics.hauling_rates_archem_to_buyer
                WHERE archem_to_buyer_uuid = uuid_to_bin(?,1)`
            } else if (hauling_rate_type === 'suppliertobuyer') {
                const qryRoutes = `
                    select name, address 
                    from logistics.hauling_rates_supplier_to_buyer_routes
                    where supplier_to_buyer_uuid = uuid_to_bin(?,1);
                `;
                const resRoutes = await db.query(qryRoutes, [uuid]);

                routes = resRoutes;
                // for (let row of resRoutes) {
                //     routes.push({ name: row.name, address: row.address });
                // }

                qry = `
                SELECT 
                    a.distrace_from_plant_site_km, a.route_uuom_uuid_text AS route_uom_uuid, 
                    a.vat_ex_liter, a.vat_ex_kg, a.pumping_rate_per_liter, a.demurrage_rate_day, a.total_fixed_cost, a.hauler_id, 
                    a.remarks 
                FROM logistics.hauling_rates_supplier_to_buyer a 
                where a.supplier_to_buyer_uuid = uuid_to_bin(?,1)
                `
            }
    
            const res = await db.query(qry, [uuid]);

            let details = res[0];
            if (hauling_rate_type === 'suppliertobuyer') {
                details.routes = routes;
            }
            return response.json(details);
        } catch (err) {
            next(err);
        }
    },
    GetArchemToBuyer: async(request, response, next) => {
        try {
            const {} = request.query;
            const qry = ` 
            SELECT
                a.archem_to_buyer_uuid_text AS archem_to_buyer_uuid, 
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
            `
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetSupplierToArchem: async(request, response, next) => {
        try {
            const {} = request.query;
            const qry = ` 
            SELECT
                a.supplier_to_archem_uuid_text AS supplier_to_archem_uuid, 
                b.display_name AS supplier_name,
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
            FROM logistics.hauling_rates_supplier_to_archem a 
            INNER JOIN logistics.suppliers b ON a.supplier_id = b.supplier_id
            INNER JOIN archem_system.archem_plants ap ON a.plant_uuid = ap.plant_uuid
            left JOIN logistics.master_route_uom mru ON a.route_uom_uuid = mru.route_uom_uuid
            LEFT JOIN logistics.haulers h on a.hauler_id = h.hauler_id
            LEFT JOIN archem_system.users u ON a.entered_by = u.user_id
            `
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetSupplierToBuyer: async(request, response, next) => {
        try {
            const {} = request.query;
            const qry = ` 
            SELECT
                a.supplier_to_buyer_uuid_text AS supplier_to_buyer_uuid, 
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
                SELECT supplier_to_buyer_uuid , GROUP_CONCAT(name SEPARATOR '\n') AS name, GROUP_CONCAT(address SEPARATOR  '\n') as address
                FROM logistics.hauling_rates_supplier_to_buyer_routes
                group BY supplier_to_buyer_uuid 
            ) y ON a.supplier_to_buyer_uuid = y.supplier_to_buyer_uuid
            `
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetMasterTables: async(request, response, next) => {
        try {
            const qry = `
            SELECT supplier_id, display_name FROM logistics.suppliers where is_cancelled = FALSE order BY display_name;
            select ap.plant_uuid_text AS plant_uuid, plant_name FROM archem_system.archem_plants ap;
            select route_uom_uuid_text as route_uom_uuid, route_uom_name from logistics.master_route_uom where is_cancelled = 0;
            select hauler_id, name from logistics.haulers where is_cancelled = false;
            `
    
            const res = await db.query(qry);
            return response.json({
                suppliers: res[0],
                archem_plants: res[1],
                route_uoms: res[2],
                haulers: res[3]
            });
        } catch (err) {
            next(err);
        }
    }, 
    SaveSupplierToArchem: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            const sql = require('../../../../sql-query-generator')  //('../../../../sql-query-generator');
            let route = RemoveObjectKeys(params,['hauling_rate_type','routes']);
            route.date_entered = '';
            let tableName = '';
            let primaryKeyName = '';
            if (params.hauling_rate_type === 'suppliertoarchem') {
                tableName = 'logistics.hauling_rates_supplier_to_archem';
                primaryKeyName = 'supplier_to_archem_uuid';
            } else if (params.hauling_rate_type === 'archemtobuyer') {
                tableName = 'logistics.hauling_rates_archem_to_buyer'
                primaryKeyName = 'archem_to_buyer_uuid';
            } else if (params.hauling_rate_type === "suppliertobuyer") {
                tableName = 'logistics.hauling_rates_supplier_to_buyer'
                primaryKeyName = 'supplier_to_buyer_uuid';
            }
            
            const uuid = require('uuid');
            const isEditing = uuid.validate(params[primaryKeyName]);
            
            let __uuid = params[primaryKeyName];
            if (!isEditing) {
                const resUuid = await conn.query('select uuid() as uuid');
                __uuid = resUuid[0][0].uuid;
            }
            const qryRoute = sql.replaceInto(tableName, route, 
                                { 
                                    [primaryKeyName]: `uuid_to_bin('${__uuid}',1)`, // `uuid_to_bin('${params[primaryKeyName]}',1)` : 'default',
                                    plant_uuid: `uuid_to_bin('${route.plant_uuid}',1)`,
                                    route_uom_uuid: `uuid_to_bin('${route.route_uom_uuid}',1)`,
                                    date_entered: 'now()'
                                });
            
            await conn.query(qryRoute.text, qryRoute.values);
            
            if (params.hauling_rate_type === "suppliertobuyer") {
                await conn.query(`delete from logistics.hauling_rates_supplier_to_buyer_routes where supplier_to_buyer_uuid = uuid_to_bin(?,1)`, [__uuid]);
                for (let route of params.routes) {
                    const qryRoute = `
                        insert into logistics.hauling_rates_supplier_to_buyer_routes 
                            (supplier_to_buyer_uuid, name, address)
                        values (uuid_to_bin(?,1), ?, ?);
                    `

                    await conn.query(qryRoute, [__uuid, route.name, route.address]);
                }
            }
                                
            await conn.commit();
            await conn.release(); 
            return response.json(true);
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
}