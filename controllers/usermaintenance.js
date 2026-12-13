const db = require('../db'); 
const bcrypt = require('bcryptjs');

const GetAllUsers = async(request, response) => {
        try {
                db.SetDbName('archem_system');
                const qry = `select recid, user_id, full_name, email, true as tanksounding, false as logistics from archem_system.users where is_cancelled = false;
                        select application_id, application_name from archem_system.applications; 
                        select module_id, application_id, module_name from archem_system.modules;
                        select a.application_id, a.application_name,
                                m.module_name, m.module_id,
                                p.module_permission_id, 
                                p.module_permission_name, p.description, p.required_permission
                        from archem_system.applications a 
                        inner join archem_system.modules m on a.application_id = m.application_id
                        inner join archem_system.module_permissions p on m.module_id = p.module_id;
                        select password_length,password_special_chars,password_with_number,password_with_capital  from archem_system.password_settings;
                        
                `;
                const res = await db.query(qry);
                response.json({list: res[0], applications: res[1], modules: res[2], modulepermissions: res[3], passwordsettings: res[4][0] });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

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

const GetUserDetails = async(request, response) => {
        try {
                const p = request.query;
                db.SetDbName('archem_system');
                const qry = `select user_id, first_name, last_name,email from archem_system.users where recid = ?;
                              select p.module_permission_name
                              from archem_system.user_permissions p
                              inner join archem_system.users u on p.user_id = u.user_id
                              where u.recid = ?;
                            `;
                const res = await db.query(qry, [p.recid, p.recid]);
                response.json({userdetails: res[0][0], permissions: res[1]})

        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const MakeUserInactive = async(request, response) => {
        try {
                const p = request.body;
                db.SetDbName('archem_system');
                const qry = `update archem_system.users set is_cancelled = true, date_cancelled = now(), cancelled_by = ? where recid = ?;`;
                await db.query(qry, [p.cancelby, p.recid]);
                response.json({cancelleduser: p.userid});
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const SaveUser = async(request, response) => {
        try {
                db.SetDbName('archem_system');
                const p = request.body;

                let qry = 'select 1 from archem_system.users where lower(trim(user_id)) = lower(trim(?)) and recid <> ?';
                const resCheck = await db.query(qry, [p.userid, p.recid]);
                if (resCheck.length > 0) {
                        const errormsg = `The user id you have entered (${p.userid}) already exists. Please enter a different user id.`
                        // return response.json({success: true, error: errormsg });
                        return response.status(400).send({ error: errormsg });
                }

                // let oldPassword = '';
                let hashPwd = '';
                if (p.recid !== -1 && !p.pwdcheklistvalid) {
                        const qryPwd = 'select pwd from archem_system.users where recid = ?';
                        const resPwd = await db.query(qryPwd, [p.recid]);
                        hashPwd = resPwd[0].pwd;
                } else if (p.recid !== -1 && p.pwdcheklistvalid) {
                        hashPwd = await hashPassword(p.password);
                } else {
                        hashPwd = await hashPassword(p.password);
                }
                let qrySignature = `select digital_signature_id from archem_system.users where user_id = ?`;
                const _signature = await db.query(qrySignature, [p.userid]);
                qry = `replace into archem_system.users set recid = ?, user_id = ?, first_name=?, last_name=?, pwd = ?, email=?, digital_signature_id = ?;`

                // const hashPwd = await hashPassword(params.password);
                const qryParams = [(p.recid === -1 ? null : p.recid), p.userid, p.firstname, p.lastname, hashPwd, p.email, (_signature[0] === undefined ? null : _signature[0].digital_signature_id)];// _signature[0].digital_signature_id];
                await db.query(qry, qryParams);

                await db.query('delete from archem_system.user_permissions where user_id = ?', [p.userid]);
 
                // let permissions = [];
                Object.entries(p).forEach(async(param) => {
                        const [key, value] = param;
                        if (key !== 'pwdcheklistvalid' && typeof value === 'boolean' && p[key] === true) {
                                // permissions.push(key);
                                await db.query('insert into archem_system.user_permissions values (?,?);', [p.userid, key]);
                        }
                });
                
                response.json({saveduser: p.userid});
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const UserMaintenance = {
        GetAllUsers,
        SaveUser,
        GetUserDetails,
        MakeUserInactive
};

module.exports = UserMaintenance;