const db = require('../../../database');
const { NullIfEmpty } = require('../../../helpers/utils');
const { RemoveObjectKeys, GenerateSnowflakeIdIfNeeded } = require('../../../utils/utils');

module.exports = {
  SaveTankClassification: async (req, response, next) => {
    let conn = null;
    try {
      const { production_date,
        production,
        intermediate,
        product,
        production_second } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      const tables = [
        { rows: production, table: 'dpr.tank_classification_production', remove: ['isEdited'], primaryKey: 'tank_classification_production_id' },
        { rows: intermediate, table: 'dpr.tank_classification_intermediate', remove: ['isEdited', 'tank_capacity'], primaryKey: 'tank_classification_intermediate_id' },
        { rows: product, table: 'dpr.tank_classification_product', remove: ['isEdited', 'tank_capacity'], primaryKey: 'tank_classification_product_id' },
        { rows: production_second, table: 'dpr.tank_classification_production_second', remove: ['isEdited', 'tank_capacity'], primaryKey: 'tank_classification_production_second_id' },
      ]

      for (const table of tables) {
        for (const row of table.rows) {
          const data = RemoveObjectKeys(row, table.remove);
          data.production_date = production_date;
          data[table.primaryKey] = await GenerateSnowflakeIdIfNeeded({ conn, id: data[table.primaryKey], database: 'dpr' });
          const keys = Object.keys(data);
          for (const key of keys) {
            data[key] = NullIfEmpty(data[key])
          }

          const qry = sql.insertOnDuplicateUpdate(table.table, data)
          await conn.query(qry.text, qry.values);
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
  GetTankClassifications: async (request, response, next) => {
    try {
      const { production_date, tank_classification_id } = request.query;

      let additionalFields = '';
      let additionalJoin = '';
      if (+tank_classification_id === 1) {
        additionalFields = 't.tank_classification_production_id, t.today_opening_stock, t.today_load_out, t.today_load_in, t.content_ester, t.content_gly, t.content_methanol, t.content_water, t.closing_stock, t.volume_in_tank'
        additionalJoin = 'LEFT JOIN dpr.tank_classification_production t on t.tank_classification_detail_id = d.tank_classification_detail_id and t.production_date = ?';
      } else if (+tank_classification_id === 2) {
        additionalFields = 't.tank_classification_intermediate_id, t.acid_value, t.fame_percent, t.purity, t.methanol_percent, t.water_sediments, t.density, t.ffa, t.free_gly, t.specific_gravity';
        additionalJoin = 'left join dpr.tank_classification_intermediate t ON t.tank_classification_detail_id = d.tank_classification_detail_id and t.production_date =  ?';
      } else if (+tank_classification_id === 3) {
        additionalFields = 't.tank_classification_product_id, t.acid_value, t.fame_percent, t.kinematic, t.c12_me, t.water_sediments, t.density, t.flash_point, t.appearance_color, t.iodine_value';
        additionalJoin = 'left join dpr.tank_classification_product t ON t.tank_classification_detail_id = d.tank_classification_detail_id and t.production_date = ?';
      } else if (+tank_classification_id === 4) {
        additionalFields = 't.tank_classification_production_second_id, t.acid_value, t.ester_percent, t.total_glycerine, t.methanol_content, t.water_sediments, t.density, t.oxidation_stability, t.appearance, t.tfm';
        additionalJoin = 'left JOIN dpr.tank_classification_production_second t ON t.tank_classification_detail_id = d.tank_classification_detail_id and t.production_date = ?';
      }


      const qry = `
          SELECT  
              coalesce(t.tank_classification_detail_id, d.tank_classification_detail_id) AS tank_classification_detail_id, 
              coalesce( t.tank_classification_name, c.tank_classification_name) AS tank_classification_name, 
              coalesce(t.tank_no_code, d.tank_no_code) AS tank_no_code, 
              coalesce(t.tank_capacity,d.tank_capacity) AS tank_capacity, 
              coalesce(t.material_content, d.material_content) AS material_content, 
              coalesce(t.show_order, d.show_order) AS show_order,
              ${additionalFields}
          FROM dpr.tank_classifications c 
          inner JOIN dpr.tank_classification_details d ON c.tank_classification_id = d.tank_classification_id
          ${additionalJoin}
          where c.tank_classification_id = ?
          
          `

      const res = await db.query(qry, [production_date, tank_classification_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveForceReload: async (req, response, next) => {
    let conn = null;
    try {

      conn = await db.connection();
      await conn.beginTransaction();

      const { production_date, type } = req.body;
      if (type === 'tank_farm') {
        await conn.query('delete from dpr.tank_farm_tanks where production_date = ?', [production_date])
      } else if (type === 'process_flow') {
        await conn.query('delete from dpr.tank_report_process where production_date = ?', [production_date])
      } else if (type === 'classification') {
        await conn.query(`
        delete FROM dpr.tank_classification_production where production_date = ?;
        delete FROM dpr.tank_classification_intermediate where production_date = ?;
        delete FROM dpr.tank_classification_product where production_date = ?;
        delete FROM dpr.tank_classification_production_second where production_date = ?;
        `, [production_date, production_date, production_date, production_date])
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
  SaveTankFarmGroup: async (req, response, next) => {
    let conn = null;
    try {
      const { production_date, lists } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      for (const row of lists) {
        const data = RemoveObjectKeys(row, ['isEdited'])

        data.production_date = production_date;
        data.tank_farm_tank_id = await GenerateSnowflakeIdIfNeeded({ conn, id: data.tank_farm_tank_id, database: 'dpr' });
        ['today_opening_stock', 'today_load_out', 'today_load_in', 'today_closing_stock', 'volume_in_tank', 'month_to_date_load_out', 'month_to_date_load_in', 'year_to_date_load_out', 'year_to_date_load_in'].forEach(k => {
          data[k] = NullIfEmpty(data[k])
        })

        const qry = sql.insertOnDuplicateUpdate('dpr.tank_farm_tanks', data)
        await conn.query(qry.text, qry.values);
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
  ProcessFlow: async (request, response, next) => {
    try {
      const { production_date } = request.query;

      const resDpr = await db.query(`CALL dpr.sp_dpr_process_reports(?)`, [production_date])

      // const res = await db.query(qry, [tank_farm_group_name]);
      if (resDpr.length === 3) {
        return response.json(resDpr[1]);
      }

      if (resDpr.length > 3) {
        return response.json(resDpr[4]);
      }
      return response.json(resDpr[0]);
    } catch (err) {
      next(err);
    }
  },
  SaveProcessFlow: async (req, response, next) => {
    let conn = null;
    try {
      const { production_date, lists } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      await conn.query('delete from dpr.tank_report_process where production_date = ?', [production_date]);
      for (const row of lists) {
        const data = RemoveObjectKeys(row, ['row_editable']);
        data.production_date = production_date;
        data.tank_report_process_id = await GenerateSnowflakeIdIfNeeded({ conn, id: data.tank_report_process_id, database: 'dpr' });
        ['today_quantity', 'today_yield_ratio', 'month_to_date_quantity', 'month_to_date_yield_ratio', 'year_to_date_quantity', 'year_to_date_yield_ratio'].forEach(k => {
          data[k] = NullIfEmpty(data[k])
        })
        const qry = sql.insertOnDuplicateUpdate('dpr.tank_report_process', data)
        await conn.query(qry.text, qry.values);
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
  TankFarmTanks: async (request, response, next) => {
    try {
      const { production_date, tank_farm_group_name } = request.query;

      const resDpr = await db.query(`CALL dpr.sp_dpr_tank_farm(?, ?)`, [production_date, tank_farm_group_name])

      // const res = await db.query(qry, [tank_farm_group_name]);
      if (resDpr.length > 2) {
        return response.json(resDpr[3]);
      }
      return response.json(resDpr[0]);
    } catch (err) {
      next(err);
    }
  },
  ProductionTime: async (request, response, next) => {
    try {
      const { production_date } = request.query;

      const qry = `
          SELECT 
            a.group_id,
            a.group_name,
            a.show_order,
            b.dpr_id,
            b.production_date,
            b.today_no_of_hours,
            b.today_percentage,
            b.month_to_date_no_of_hours,
            b.month_to_date_days_equiv,
            b.year_to_date_no_of_hours,
            b.year_to_date_days_equiv
          FROM dpr.production_time_groups a
          left join dpr.production_time b on a.group_id = b.group_id and b.production_date = ?
          `

      const res = await db.query(qry, [production_date]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveProductionTime: async (req, response, next) => {
    let conn = null;
    try {
      const { production_date, lists } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');

      await conn.query(`delete from dpr.production_time where production_date = ?`, [production_date])
      for (const row of lists) {
        const data = RemoveObjectKeys(row, ['isEdited']);
        data.production_date = production_date;
        data.dpr_id = await GenerateSnowflakeIdIfNeeded({ conn, id: data.dpr_id, database: 'dpr' });
        ['today_no_of_hours', 'today_percentage', 'month_to_date_no_of_hours', 'month_to_date_days_equiv', 'year_to_date_no_of_hours', 'year_to_date_days_equiv'].forEach(k => {
          data[k] = NullIfEmpty(data[k])
        })

        const qry = sql.insertOnDuplicateUpdate('dpr.production_time', data)
        await conn.query(qry.text, qry.values);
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