const db = require('../../../database');
const { IsTrue } = require('../../../helpers/utils');
const { parseStringToMySqlDate } = require('../../../utils');
const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

module.exports = {
  GetUserPermissions: async (request, response, next) => {
    try {
      const { user_name } = request.query;
      const qryAbility = `
      SELECT  
        b.module_permission_name,
        m.module_name
      from archem_system.users a
      left join archem_system.user_permissions b on a.user_id = b.user_id
      left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
      left join archem_system.modules m on c.module_id = m.module_id
      left join archem_system.applications app on m.application_id = app.application_id
      where lower(a.user_id) = LOWER(?);`

      const resAbility = await db.query(qryAbility, [user_name]);
      let rolesAbility = [];
      for (let ability of resAbility) {
        rolesAbility.push({ action: ability.module_permission_name, subject: ability.module_name });
      }

      return response.json(rolesAbility);
    } catch (err) {
      next(err);
    }
  },
  GetAppVersions: async (request, response, next) => {
    try {
      const appVersions = require('../../../app.versions.json');


      return response.json(appVersions);
    } catch (err) {
      next(err);
    }
  },
  GetArchemPlantsList: async (request, response, next) => {
    try {
      const qry = `SELECT plant_uuid_text AS plant_uuid, plant_name, 0 is_default, plant_id 
                        FROM archem_system.archem_plants 
                        union all
                        SELECT '1' as plant_uuid, 'Show All Plants', 1 as is_default, 1 as plant_id
                        order BY plant_name;`;

      const res = await db.query(qry);
      const default_plant = res.find(p => IsTrue(p.is_default));
      return response.json({ archem_plants: res, default_plant });
    } catch (err) {
      next(err);
    }
  },
  SaveCurrency: async (request, response, next) => {
    let conn = null;
    try {
      const { saved_by, currencylist } = request.body;

      conn = await db.connection();
      await conn.beginTransaction();
      await conn.query('delete from archem_system.master_currency');
      for (let currency of currencylist) {
        const qry = `insert into archem_system.master_currency (currency_id, currency_symbol, currency_symbol_description, is_local_currency)
                            values (uuid_to_bin(?,1), ?,?,?)`;

        const qryParams = [currency.currency_id, currency.currency_symbol, currency.currency_symbol_description, currency.is_local_currency];
        await conn.query(qry, qryParams);
      }


      await conn.commit();
      await conn.release();
      return response.json();
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetCurrencyList: async (request, response, next) => {
    try {
      const params = request.query;
      const res = await db.query(`
                select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description, is_local_currency, 1 as sortorder
                from archem_system.master_currency
                union all
                select uuid(), null, null, 0, 2
                order by sortorder, currency_symbol_description
                `);

      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetNewUuid: async (request, response, next) => {
    try {
      const res = await db.query(`select uuid() as new_uuid;`);

      return response.json(res[0].new_uuid);
    } catch (err) {
      next(err);
    }
  },
}