const db = require('../db');
const bcrypt = require('bcryptjs');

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

const GetAllHolidays = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `
                select holiday_id, date_format(holiday_date, '%d-%b-%Y') as holiday_date, date_format(holiday_date, '%W') as weekday_name, remarks, is_cancelled from holidays where deleted = false order by holiday_date;
                `;
    const res = await db.query(qry);

    response.json({ success: true, list: res });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SaveHoliday = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    const qryExists = `select 1 from holidays where holiday_date = ? and holiday_id <> ?`;
    const resExists = await db.query(qryExists, [params.data.holidaydate, params.data.holidayid]);
    if (resExists.length > 0) {
      return response.json({ success: true, alreadyexists: true, error: '', duplicatevalue: params.data.holidaydate })
    }

    const qry = `REPLACE INTO holidays SET holiday_id = ?, holiday_date = ?, remarks = ?, add_by = ?, date_added = now();`;
    const res = await db.query(qry, [(params.data.holidayid === -1 ? null : params.data.holidayid), params.data.holidaydate, params.data.remarks, params.data.username]);
    response.json({ success: true, alreadyexists: false, error: '', duplicatevalue: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, alreadyexists: false, error: error.message, duplicatevalue: '' });
  }
}

const GetHolidayDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `select holiday_id, date_format(holiday_date, '%m/%d/%Y') as holiday_date, remarks, is_cancelled from holidays where holiday_id = ?`;
    const res = await db.query(qry, [params.holidayid]);
    response.json({ success: true, details: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const CancelHoliday = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    const qry = `update holidays set is_cancelled = 1, cancelled_by = ?, cancelled_date = now() where holiday_id = ?`;
    await db.query(qry, [params.username, params.holidayid]);
    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetAllTanks = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    const qry = `select tank_id, tank_no, tank_code, content, item_group, capacity from tanks where deleted = 0 order by tank_no;`

    const res = await db.query(qry);
    response.json({ success: true, error: '', list: res });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const CancelTank = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;
    const qry = `update tanks set deleted = 1, deleted_reason = ?, deleted_datetime = now(), deleted_by = ? where tank_id = ?;`;
    await db.query(qry, [params.reason, params.deletedby, params.tankid]);
    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}


const SaveTank = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    const qryExists = `select 1 from tanks where tank_no = ? and tank_id <> ?`;
    const resExists = await db.query(qryExists, [params.data.tankno, params.data.tankid]);
    if (resExists.length > 0) {
      return response.json({ success: true, alreadyexists: true, error: '', duplicatevalue: params.data.tankno })
    }

    const qryHistory = `insert into tanks_history (tank_id, tank_no, tank_code, content, x_1m_liter, capacity, item_group, effective_until, modified_by, modified_datetime)
                select tank_id, tank_no, tank_code, content, x_1m_liter, capacity, item_group, cast(now() as date), ?, now() from tanks where tank_id = ?`;

    await db.query(qryHistory, [params.data.username, params.data.tankid]);

    const qry = `REPLACE INTO tanks SET tank_id = ?, tank_no = ?, tank_code = ?, content = ?, item_group = ?, capacity = ?, x_1m_liter = ROUND(capacity/1000, 0), edited_by = ?, date_edited = now();`;
    const res = await db.query(qry, [(params.data.tankid === -1 ? null : params.data.tankid),
    params.data.tankno, params.data.tankcode, params.data.content, params.data.group, params.data.capacity, params.data.username]);

    // if (params.data.tankid === -1) {
    const qryReport = 'call sp_TankReportOrder(?,?)';
    const resReport = await db.query(qryReport, [res.insertId, params.data.group]);
    // }

    response.json({ success: true, alreadyexists: false, error: '', duplicatevalue: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, alreadyexists: false, error: error.message, duplicatevalue: '' });
  }
}

const GetTankDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `select tank_id, tank_no, tank_code, content, item_group, capacity from tanks where tank_id = ?`;
    const res = await db.query(qry, [params.tankid]);
    response.json({ success: true, details: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}


const GetAllUsers = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = `select * from users where deleted = false;`
    const res = await db.query(qry);
    response.json({ success: true, list: res });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetPasswordSettings = async (request, response) => {
  try {
    db.SetDbName('archem');
    const qry = `select * from password_settings`
    const res = await db.query(qry);
    response.json({ success: true, settings: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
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

const SaveUser = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;
    let qry = 'select 1 from users where lower(trim(user_id)) = lower(trim(?)) and recid <> ?';
    const resCheck = await db.query(qry, [params.userid, params.recid]);
    if (resCheck.length > 0) {
      const errormsg = `The user id you have entered (${params.userid}) already exists. Please enter a different user id.`
      return response.json({ success: true, error: errormsg });
    }

    // let oldPassword = '';
    let hashPwd = '';
    if (params.recid !== -1 && !params.pwdcheklistvalid) {
      const qryPwd = 'select pwd from users where recid = ?';
      const resPwd = await db.query(qryPwd, [params.recid]);
      hashPwd = resPwd[0].pwd;
    } else if (params.recid !== -1 && params.pwdcheklistvalid) {
      hashPwd = await hashPassword(params.password);
    } else {
      hashPwd = await hashPassword(params.password);
    }

    qry = `replace into users set recid = ?, user_id = ?, first_name=?, last_name=?, pwd = ?, 
                        day_entry_view =?, day_entry_crud=?, pms_view=?,pms_crud=?, movements_view=?, movements_crud=?, 
                        reports_view=?, inventory_summary_view=?, maintenance_user_view=?, maintenance_user_crud=?, maintenance_tanks_view=?, maintenance_tanks_crud=?, 
                        maintenance_fractional_view=?,maintenance_fractional_crud=?,maintenance_height_view=?, maintenance_height_crud=?, maintenance_sg_view=?, maintenance_sg_crud=?,
                        login_on_this_ips_only = ?, adjustment_entry = ?
                        ;`

    // const hashPwd = await hashPassword(params.password);
    const qryParams = [(params.recid === -1 ? null : params.recid), params.userid, params.firstname, params.lastname, hashPwd,
    (params.day_entry_view || params.day_entry_crud), params.day_entry_crud, (params.pms_view || params.pms_crud), params.pms_crud, (params.movements_view || params.movements_crud), params.movements_crud,
    params.reports, params.inventorysummary, (params.users_view || params.users_crud), params.users_crud, (params.tanks_view || params.tanks_crud), params.tanks_crud,
    (params.fractional_view || params.fractional_crud), params.fractional_crud, (params.height_view || params.height_crud), params.height_crud, (params.sg_view || params.sg_crud), params.sg_crud,
    params.allowedips, params.adjustmententry
    ];

    await db.query(qry, qryParams);
    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const DisableUser = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    const qry = 'update users set is_cancelled = true, cancelled_by = ?, date_cancelled = now(), reason_cancelled = ? where recid = ?;'
    const qryParams = [params.username, params.reason, params.recid];

    await db.query(qry, qryParams);
    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const GetUserDetails = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.query;
    const qry = 'select * from users where recid = ?';
    const res = await db.query(qry, [params.recid]);
    response.json({ success: true, error: '', details: res[0] });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SaveNewPassword = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body;
    let isValidPass = false;
    const qry = 'select pwd from archem_system.users where user_id = ? and is_cancelled = false';

    const res = await db.query(qry, [params.username]);

    if (res && res.length > 0) {
      isValidPass = await comparePassword(params.oldpassword, res[0].pwd);
      if (isValidPass) {
        const hashPwd = await hashPassword(params.newpassword);
        const qryUpdate = `update archem_system.users set pwd = ? where user_id = ? and is_cancelled = false`;
        await db.query(qryUpdate, [hashPwd, params.username])
      } else {
        return response.json({ success: false, error: 'The old password you have entered is not correct.', isvalid: isValidPass });
      }
    }
    response.json({ success: true, error: '', isvalid: isValidPass });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const SavePasswordSettings = async (request, response) => {
  try {
    db.SetDbName('archem');
    const params = request.body.data;
    const qry = 'replace into password_settings set password_length = ?, password_special_chars = ?, password_with_number =?, password_with_capital =?, settings_id = 1;';

    await db.query(qry, [params.passwordlength, params.specialcharacters, params.passwordwithnumber, params.passwordwithcapital]);

    response.json({ success: true, error: '' });
  } catch (error) {
    if (error != null) response.json({ success: false, error: error.message });
  }
}

const Maintenance = {
  GetAllHolidays,
  SaveHoliday,
  GetHolidayDetails,
  CancelHoliday,
  GetAllTanks,
  SaveTank,
  GetTankDetails,
  GetAllUsers,
  GetPasswordSettings,
  SaveUser,
  GetUserDetails,
  DisableUser,
  SaveNewPassword,
  SavePasswordSettings,
  CancelTank
}

module.exports = Maintenance;