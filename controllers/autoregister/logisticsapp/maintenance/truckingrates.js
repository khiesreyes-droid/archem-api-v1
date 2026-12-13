const db = require('../../../../database');
const { IsEmptyNullOrUndefined } = require('../../../../helpers/utils');
const { getLogger } = require('../../../../logger');
const { getPinoLogger } = require('../../../../logger-pino');
const { RemoveObjectKeys, isNumber, GenerateUuidFromDB, Uuid_To_Bin } = require('../../../../utils/utils');

const routes = {};

routes.GetTruckingRates = async (request, response, next) => {
  try {
    const { trucking_rate_type_id } = request.query;
    const util = require('../../../_functions/logistics/truckingrates');
    let res = null;

    switch (trucking_rate_type_id) {
      case "supplier_to_buyer":
        res = await util.SupplierToBuyer();
        break;
      case "supplier_to_archem":
        res = await util.SupplierToArchem();
        break;
      case "archem_to_buyer":
        res = await util.ArchemToBuyer();
        break;
      default:
        break;
    }

    return response.json(res);
  } catch (err) {
    next(err);
  }
};

routes.GetMasterTables = async (request, response, next) => {
  try {
    const qry = `
      SELECT supplier_id, display_name FROM logistics.suppliers where is_cancelled = FALSE order BY display_name;
      select ap.plant_uuid_text AS plant_uuid, plant_name FROM archem_system.archem_plants ap;
      select route_uom_uuid_text as route_uom_uuid, route_uom_name from logistics.master_route_uom where is_cancelled = 0 order by route_uom_name;
      select hauler_id, name from logistics.haulers where is_cancelled = false order by name;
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
};

routes.GetRouteDetails = async (request, response, next) => {
  try {
    const { trucking_rate_type_id, uuid } = request.query;
    let truckingRoutes = [];
    let qry = '';

    const qryRoutes = `
              select name, address 
              from logistics.hauling_rates_supplier_to_buyer_routes
              where supplier_to_buyer_id = ?;
          `;
    const resRoutes = await db.query(qryRoutes, [uuid]);

    truckingRoutes = resRoutes;

    qry = `
          SELECT 
              a.distrace_from_plant_site_km, a.route_uuom_uuid_text AS route_uom_uuid, 
              a.vat_ex_liter, a.vat_ex_kg, a.pumping_rate_per_liter, a.demurrage_rate_day, a.total_fixed_cost, a.hauler_id, 
              a.remarks 
          FROM logistics.hauling_rates_supplier_to_buyer a 
          where a.supplier_to_buyer_id = ?
          `


    const res = await db.query(qry, [uuid]);

    let details = res[0];
    details.routes = truckingRoutes;

    return response.json(details);
  } catch (err) {
    next(err);
  }
}

routes.SaveSupplierToArchem = async (req, response, next) => {
  let conn = null;
  try {
    // const { distrace_from_plant_site_km, entered_by, pumping_rate_per_liter, route_uom_uuid,
    //   vat_ex_liter, vat_ex_kg, demurrage_rate_day, total_fixed_cost, hauler_id, remarks, routes
    // } = req.body;
    async function GenerateId(cn) {
      const rsId = await conn.query('select logistics.snowflake_id() as new_id');
      return rsId[0][0].new_id
    }

    const edit = req.body;

    conn = await db.connection();
    await conn.beginTransaction();

    const sql = require('../../../../sql-query-generator');
    const fields = RemoveObjectKeys(edit, ['routes', 'hauling_rate_type']);

    fields.date_entered = '';
    const _uuid = +fields['supplier_to_buyer_id'] < 0 || fields['supplier_to_buyer_id'].toString().indexOf('-') >= 0
      ? await GenerateId()
      : fields['supplier_to_buyer_id']

    const qry = sql.insertOnDuplicateUpdate('logistics.hauling_rates_supplier_to_buyer', fields, {
      supplier_to_buyer_id: _uuid,
      route_uom_uuid: Uuid_To_Bin(fields.route_uom_uuid),
      date_entered: 'now()'
    });

    await conn.query(qry.text, qry.values);

    await conn.query('delete from logistics.hauling_rates_supplier_to_buyer_routes')
    for (const route of edit.routes) {
      const routeParams = [_uuid, route.name, route.address]
      await conn.query('insert into logistics.hauling_rates_supplier_to_buyer_routes (supplier_to_buyer_route_id, supplier_to_buyer_id, name, address) values (logistics.snowflake_id(), ?,?,?)', routeParams)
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
}

routes.SaveTruckingRates = async (req, response, next) => {
  let conn = null;
  try {
    const { edited, trucking_rate_type_id, entered_by, deleted } = req.body;

    conn = await db.connection();
    await conn.beginTransaction();
    const sql = require('../../../../sql-query-generator');
    let tableName = '';
    let uuidField = '';

    if (trucking_rate_type_id === 'supplier_to_archem') {
      tableName = 'logistics.hauling_rates_supplier_to_archem';
      uuidField = 'supplier_to_archem_id'
    } else if (trucking_rate_type_id === 'archem_to_buyer') {
      tableName = 'logistics.hauling_rates_archem_to_buyer';
      uuidField = 'archem_to_buyer_id'
    } else if (trucking_rate_type_id === 'supplier_to_buyer') {
      tableName = 'logistics.hauling_rates_supplier_to_buyer';
      uuidField = 'supplier_to_buyer_id'
    }

    for (const edit of edited) {
      let uuid = edit.uuid;

      const fields = RemoveObjectKeys(edit, ['uuid', 'isEdited', 's_to_a_plant_name']);
      fields[uuidField] = uuid;
      fields.entered_by = entered_by;
      fields.date_entered = '';

      if (fields.hasOwnProperty('total_fixed_cost')) {
        fields.total_fixed_cost = IsEmptyNullOrUndefined(fields.total_fixed_cost) ? null : fields.total_fixed_cost
      }

      const qry = sql.insertOnDuplicateUpdate(tableName, fields, {
        [uuidField]: +fields[uuidField] < 0 || fields[uuidField].toString().indexOf('-') >= 0 ? 'logistics.snowflake_id()' : fields[uuidField],
        plant_uuid: Uuid_To_Bin(fields.plant_uuid),
        route_uom_uuid: Uuid_To_Bin(fields.route_uom_uuid),
        date_entered: 'now()'
      });

      await conn.query(qry.text, qry.values);
    }

    for (const del of deleted) {
      await conn.query(`update ${tableName} set is_cancelled = 1 where ${uuidField} = ?`, [del.uuid])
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

  module.exports = routes;