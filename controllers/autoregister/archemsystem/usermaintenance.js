const db = require('../../../database');
const bcrypt = require('bcryptjs');
const { NullIfEmpty } = require('../../../helpers/utils');
const hashPassword = async (password, saltRounds = 10) => {
  try {
    // Generate a salt
    const salt = await bcrypt.genSalt(saltRounds);

    // Hash password
    return await bcrypt.hash(password, salt);
  } catch (error) {
    console.log(error);
  }

  // Return null if error
  return null;
};

module.exports = {
  GetJobTitleDetails: async (request, response, next) => {
    try {
      const qry = `
          SELECT
            accounting_supervisor_user_id,
            logistics_supervisor_user_id,
            plant_manager_user_id,
            terminal_head_user_id
        FROM archem_master.job_designations
        limit 1;
          `

      const res = await db.query(qry);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  SaveJobTitles: async (req, response, next) => {
    try {
      let details = req.body;

      details.row_id = 1;
      const sql = require('../../../sql-query-generator');
      const qry = sql.insertOnDuplicateUpdate('archem_master.job_designations',
        details
      );

      await db.query(qry.text, qry.values);

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const qry = `
          select a.recid, a.user_id, a.display_name as full_name 
            from archem_system.users a 
            where is_cancelled = false
            order by a.display_name;
        `

      const res = await db.query(qry);
      return response.json({
        users: res
      });
    } catch (err) {
      next(err);
    }
  },
  SaveUser: async (req, response, next) => {
    let conn = null;
    try {

      conn = await db.connection();
      await conn.beginTransaction();

      const p = req.body;

      let qry = 'select 1 from archem_system.users where lower(trim(user_id)) = lower(trim(?)) and recid <> ?';
      const resCheck = await conn.query(qry, [p.user_id, p.recid]);
      if (resCheck[0].length > 0) {
        const errormsg = `The user id you have entered (${p.user_id}) already exists. Please enter a different user id.`
        // return response.json({success: true, error: errormsg });
        throw new Error(errormsg);
      }

      // let oldPassword = '';
      let hashPwd = '';
      if (p.recid !== -1 && !p.pwdcheklistvalid) {
        const qryPwd = 'select pwd from archem_system.users where recid = ?';
        const resPwd = await conn.query(qryPwd, [p.recid]);
        hashPwd = resPwd[0][0].pwd;
      } else if (p.recid !== -1 && p.pwdcheklistvalid) {
        hashPwd = await hashPassword(p.password);
      } else {
        hashPwd = await hashPassword(p.password);
      }
      let qrySignature = `select digital_signature_id, is_approver from archem_system.users where user_id = ?`;
      const _signature = await conn.query(qrySignature, [p.user_id]);
      qry = `replace into archem_system.users set recid = ?, user_id = ?, first_name=?, last_name=?, pwd = ?, email=?, digital_signature_id = ?, is_approver = ?;`

      // const hashPwd = await hashPassword(params.password);
      const qryParams = [(p.recid === -1 ? null : p.recid), p.user_id, p.first_name, p.last_name, hashPwd,
      p.email,
      (_signature[0].length === 0 ? null : _signature[0][0].digital_signature_id),
      (_signature[0].length === 0 ? false : _signature[0][0].is_approver)
      ];// _signature[0].digital_signature_id];
      await conn.query(qry, qryParams);

      await conn.query('delete from archem_system.user_permissions where user_id = ?', [p.user_id]);

      // let permissions = [];
      Object.entries(p).forEach(async (param) => {
        const [key, value] = param;
        if (key !== 'pwdcheklistvalid' && typeof value === 'boolean' && p[key] === true) {
          await conn.query('insert into archem_system.user_permissions values (?,?);', [p.user_id, key]);
        }
      });

      await conn.commit();
      await conn.release();
      return response.json({ saveduser: p.user_id });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveDeleteUser: async (req, response, next) => {
    try {
      const { recids } = req.body;

      const qry = `update archem_system.users set is_cancelled = true where recid IN (${recids}); 
                        `;

      await db.query(qry);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetUserDetails: async (request, response, next) => {
    try {
      const { recid } = request.query;
      const qry = `select user_id, first_name, last_name,email,digital_signature_id,'' as password, '' as repeatpassword from archem_system.users where recid = ?;
                    SELECT mp.module_permission_name, CASE WHEN up.user_id IS NULL THEN 0 ELSE 1 END AS with_permissions
                    FROM archem_system.module_permissions mp
                    LEFT JOIN
                    (
                        SELECT p.user_id, p.module_permission_name
                        from archem_system.user_permissions p
                        inner join archem_system.users u on p.user_id = u.user_id
                        where u.recid = ?
                    ) up ON mp.module_permission_name = up.module_permission_name;
                        `;
      const res = await db.query(qry, [recid, recid]);
      return response.json({ userdetails: res[0][0], permissions: res[1] })

    } catch (err) {
      next(err);
    }
  },
  GetApplicationsModules: async (request, response, next) => {
    try {
      const qry = `
                select * FROM archem_system.applications a;
                select * FROM archem_system.modules m;
                SELECT * FROM archem_system.module_permissions mp;
                select password_length,password_special_chars,password_with_number,password_with_capital  from archem_system.password_settings;
            `;

      const res = await db.query(qry);
      return response.json({ applications: res[0], modules: res[1], module_permissions: res[2], password_settings: res[3][0] });
    } catch (err) {
      next(err);
    }
  },
  GetAllUsers: async (request, response, next) => {
    try {
      const { active } = request.query;
      const qry = `
            WITH cte_last_login AS 
            (
                SELECT user_id, MAX(login_date) AS last_login
                FROM archem.audit_user_login_logout
                WHERE is_login = 1
                GROUP BY user_id
            ), cte_last_login_ip AS 
            (
                SELECT a.user_id, MAX(b.last_login) AS last_login, MAX(a.login_ip) AS login_ip
                FROM archem.audit_user_login_logout a 
                inner JOIN cte_last_login b ON a.user_id = b.user_id AND a.login_date = b.last_login
                WHERE a.is_login = 1
                group by a.user_id
            ) 
            
            select a.recid, a.user_id, a.full_name, a.email, 
              convert_tz(b.last_login, @@session.time_zone, '+00:00') as last_login, 
              b.login_ip
            from archem_system.users a
            left join cte_last_login_ip b on a.user_id = b.user_id
            where is_cancelled = ?
            order by a.full_name;
            
            `;

      const res = await db.query(qry, [!(active === 'true' || active === true)]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
}