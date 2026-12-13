require('isomorphic-fetch');
const db = require('../db');
const jwt = require('../jwt');
const bcrypt = require('bcryptjs');
const RequestIp = require('@supercharge/request-ip')
// const fetch = require('node-fetch')

const RECAPTCHA_SERVER_KEY = '6LeMdVIcAAAAAN0VDxpbfGaVAY8a7WYnYC0iZTM7';


const comparePassword = async (password, hash) => {
  try {
    // Compare password
    return await bcrypt.compare(password, hash);
  } catch (error) {
    console.log(error);
  }

  // Return false if error
  return false;
};

const LogoutUser = async (request, response) => {
  try {
    const params = request.body;
    const username = params.userid.toString().toLowerCase();
    const ip = RequestIp.getClientIp(request);
    const qrylogin = `insert into archem.audit_user_login_logout (user_id, login_date, login_ip, is_login) values (?,now(),?,?)`;
    const qryloginparams = [username, ip, 0];
    db.SetDbName('archem');
    await db.query(qrylogin, qryloginparams);
    return response.json({ success: true });
  } catch (error) {
    if (error != null) response.json({ valid: false, error: error.message });
  }
}

const GetUserRolesForApp = async (request, response, next) => {
  try {
    // group_concat(distinct app.application_name SEPARATOR ',') as applications
    const qry = `SET SESSION group_concat_max_len = 1048576;
                select  
                        group_concat(b.module_permission_name SEPARATOR ',') as userroles 
                from archem_system.users a
                left join archem_system.user_permissions b on a.user_id = b.user_id
                left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                left join archem_system.modules m on c.module_id = m.module_id
                left join archem_system.applications app on m.application_id = app.application_id
                where lower(a.user_id) = lower(?);`; // and lower(app.application_name) = lower(?)

    const res = await db.query(qry, [request.query.user]); //, request.query.app
    response.json((res[1][0].userroles || '').split(','));

  } catch (error) {
    next(error);
  }
}

const GetUserRolesAndAllowedApps = async (request, response, next) => {
  try {
    // group_concat(distinct app.application_name SEPARATOR ',') as applications
    const qry = `SET SESSION group_concat_max_len = 1048576;
                select  
                        group_concat(b.module_permission_name SEPARATOR ',') as userroles 
                from archem_system.users a
                left join archem_system.user_permissions b on a.user_id = b.user_id
                left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                left join archem_system.modules m on c.module_id = m.module_id
                left join archem_system.applications app on m.application_id = app.application_id
                where lower(a.user_id) = lower(?);
                select  
                        group_concat(distinct app.application_name SEPARATOR ',') as applications
                from archem_system.users a
                left join archem_system.user_permissions b on a.user_id = b.user_id
                left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                left join archem_system.modules m on c.module_id = m.module_id
                left join archem_system.applications app on m.application_id = app.application_id
                where lower(a.user_id) = lower(?);
                `;

    const res = await db.query(qry, [request.query.user, request.query.user]); //, request.query.app

    return response.json({
      roles: (res[1][0].userroles || '').split(','),
      allowed_apps: res[2][0].applications
    });

  } catch (error) {
    next(error);
  }
}

const GetUserAllowedApplications = async (request, response, next) => {
  try {
    // group_concat(distinct app.application_name SEPARATOR ',') as applications
    const qry = `SET SESSION group_concat_max_len = 1048576;
                select  
                        group_concat(distinct app.application_name SEPARATOR ',') as applications
                from archem_system.users a
                left join archem_system.user_permissions b on a.user_id = b.user_id
                left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                left join archem_system.modules m on c.module_id = m.module_id
                left join archem_system.applications app on m.application_id = app.application_id
                where lower(a.user_id) = lower(?);
                
                `;

    const res = await db.query(qry, [request.query.user]);
    response.json((res[1][0].applications || '').split(','));

  } catch (error) {
    next(error);
  }
}

const LoginUser = async (request, response) => {
  try {
    const params = request.body;
    const username = params.userid.toString().toLowerCase();
    let userRoles = [];
    console.log(username);

    const qryOrig = `select full_name as fullname, pwd, 
                                        concat_ws(',', if(day_entry_view, 'day_entry_view',''),
                                        if(day_entry_crud, 'day_entry_crud',''),
                                        if(pms_view, 'pms_view',''),
                                        if(pms_crud, 'pms_crud',''),
                                        if(movements_crud, 'movements_crud',''),
                                        if(movements_view, 'movements_view',''),
                                        if(reports_view, 'reports_view',''),
                                        if(inventory_summary_view, 'inventory_summary_view',''),
                                        if(maintenance_user_crud, 'maintenance_user_crud',''),
                                        if(maintenance_user_view, 'maintenance_user_view',''),
                                        if(maintenance_tanks_view, 'maintenance_tanks_view',''),
                                        if(maintenance_tanks_crud, 'maintenance_tanks_crud',''),
                                        if(maintenance_fractional_view, 'maintenance_fractional_view',''),
                                        if(maintenance_fractional_crud, 'maintenance_fractional_crud',''),
                                        if(maintenance_height_view, 'maintenance_height_view',''),
                                        if(maintenance_height_crud, 'maintenance_height_crud',''),
                                        if(maintenance_sg_view, 'maintenance_sg_view',''),
                                        if(maintenance_sg_crud, 'maintenance_sg_crud','')
                        ) as userroles
                                from users
                                where lower(user_id) = lower(?);`;

    // TEMPORARILY REMOVED: 23 SEP 2022
    // // // const humanKey = params.recaptcha; // "value_that_we_got_from_the_frontend"

    // // // // Validate Human
    // // // const isHuman = await fetch(`https://www.google.com/recaptcha/api/siteverify`, {
    // // //         method: "post",
    // // //         headers: {
    // // //         Accept: "application/json",
    // // //         "Content-Type": "application/x-www-form-urlencoded; charset=utf-8"
    // // //         },
    // // //         body: `secret=${RECAPTCHA_SERVER_KEY}&response=${humanKey}`
    // // // })
    // // //         .then(res => res.json())
    // // //         .then(json => json.success )
    // // //         .catch(err => {
    // // //                 console.log(`Error in Google Siteverify API. ${err.message}`);
    // // //                 return response.json({ valid: false, error: `Error in Google Siteverify API. ${err.message}` });
    // // //         })

    // // // if (humanKey === null || !isHuman) { 
    // // //         return response.json({ valid: false, error: '' });
    // // //         // throw new Error(`YOU ARE NOT A HUMAN.`)
    // // // }
    // EOL: TEMPORARILY REMOVED: 23 SEP 2022

    // // const qry = `SET SESSION group_concat_max_len = 1048576;
    // //         select full_name as fullname, pwd, 
    // //                 group_concat(b.module_permission_name SEPARATOR ',') as userroles
    // //         from archem_system.users a
    // //         left join archem_system.user_permissions b on a.user_id = b.user_id
    // //         where lower(a.user_id) = lower(?);`;
    const qry = `SET SESSION group_concat_max_len = 1048576;
                        select full_name as fullname, pwd, 
                                group_concat(b.module_permission_name SEPARATOR ',') as userroles,
                                group_concat(distinct app.application_name SEPARATOR ',') as applications
                        from archem_system.users a
                        left join archem_system.user_permissions b on a.user_id = b.user_id
                        left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                        left join archem_system.modules m on c.module_id = m.module_id
                        left join archem_system.applications app on m.application_id = app.application_id
                        where lower(a.user_id) = lower(?) and a.is_cancelled =false
                        group by full_name, pwd;`;

    db.SetDbName('archem');
    // console.log('query');   
    const res = await db.query(qry, [username]);

    // // const resUUID = await db.query(`select employee_uuid_text from payroll.vw_employees where ess_user_name = ?`, [username]);
    // // const empUuid = resUUID[0].employee_uuid_text || '';
    const empUuid = '';
    // console.log('qry return')
    if (res && res.length > 0) {
      // console.log(params.password);
      // console.log(res[1][0].pwd);
      const isValidPass = await comparePassword(params.password, res[1][0].pwd);
      if (!isValidPass) {
        return response.json({ valid: false, error: '' });
      }

      userRoles = (res[1][0].userroles || '').split(',');
      const apps = (res[1][0].applications || '').split(',');
      userRoles.push.apply(userRoles, apps);

      const ip = RequestIp.getClientIp(request);
      const qrylogin = `insert into archem.audit_user_login_logout (user_id, login_date, login_ip, is_login) values (?,now(),?,?)`;
      const qryloginparams = [username, ip, 1];

      await db.query(qrylogin, qryloginparams);

      const qryAbility = `SELECT  
                                                b.module_permission_name,
                                                m.module_name
                                        from archem_system.users a
                                        left join archem_system.user_permissions b on a.user_id = b.user_id
                                        left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                                        left join archem_system.modules m on c.module_id = m.module_id
                                        left join archem_system.applications app on m.application_id = app.application_id
                                        where lower(a.user_id) = LOWER(?);`

      const resAbility = await db.query(qryAbility, [username]);
      let rolesAbility = [];
      for (let ability of resAbility) {
        rolesAbility.push({ action: ability.module_permission_name, subject: ability.module_name });
      }

      // // WORKING ON VUE XY
      // // const payload = {
      // //         fullname: res[1][0].fullname,
      // //         username: username,
      // //         roles: userRoles,
      // //         role: 'user',
      // //         ability: rolesAbility,
      // //         uuid: empUuid
      // // };
      // // const token = jwt.encode(payload);
      // // return response.json({ valid: true, accessToken: token, abilities: rolesAbility, refreshToken: token, userData: payload });

      const payload = {
        fullname: res[1][0].fullname,
        username: username,
        roles: userRoles,
        uuid: empUuid
      };
      const token = jwt.encode(payload);
      return response.json({ valid: true, accessToken: token, abilities: rolesAbility, userData: { user_name: username, full_name: res[1][0].fullname } });

      // else if (authenticated.authenticated) {
      //         SendEmailNotificationForRequest(adUser.name.name, username, (adUser.name.hasOwnProperty('mail') ? adUser.name.mail : ''), params.remarks, serverview, serveradd, serveredit );
      //         return response.json({ valid: authenticated.authenticated });
      // }   
    }

    return response.json({ valid: false, error: '' });
  } catch (error) {
    if (error != null) response.json({ valid: false, error: error.message });
  }
};


const VerifyToken = (request, response) => {
  try {
    const params = request.headers.authorization; // request.query;

    // let ab= jwt.forcedecode(params.token);

    const accessToken = params.slice("Bearer ".length);
    let tok = jwt.decode(accessToken);
    // const user = tok;
    // return response.json({user});
    // return [200, {...user, password: undefined}];
    // if (tok.valid) {
    //         const user = tok.payload;
    //         return response.json({ ...user, password: undefined}];
    // }
    return response.json({ valid: tok.valid, expired: tok.expired, user: tok.payload, password: undefined });
  } catch (error) {
    if (error != null) response.status(400).send({ error: error.message });
  }
};

const login = {
  LoginUser,
  VerifyToken,
  LogoutUser,
  GetUserRolesForApp,
  GetUserAllowedApplications,
  GetUserRolesAndAllowedApps
  // GrantAccess,
};

module.exports = login;