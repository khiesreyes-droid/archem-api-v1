const Excel = require('exceljs');

const tryParseStringToNumber = (val) => {
  let v = val === undefined || val == null || val === '' ? 0 : val;
  v = v.toString().replace(",", "");
  if (isNaN(Number(v))) {
    return val;
  } else {
    return parseFloat(v);
  }
}
function toColumnName(num) {
  for (var ret = '', a = 1, b = 26; (num -= a) >= 0; a = b, b *= 26) {
    ret = String.fromCharCode(parseInt((num % b) / a) + 65) + ret;
  }
  return ret;
}

const ExportRowsToExcel = (rows) => {
  let workbook = new Excel.Workbook();
  let ws = workbook.addWorksheet('Report')
  let col = 1;
  let cell = '';
  const firstRow = rows[0];

  let sheetColumns = [];
  for (let key in firstRow) {
    cell = toColumnName(col) + "1";
    col++;
    ws.getCell(cell).value = key;
    sheetColumns.push({ key: key });
  }

  ws.columns = sheetColumns;

  rows.forEach((e, index) => {
    ws.addRow({
      ...e
    }).commit();
  });

  return workbook;
}

async function wrappedSendMail(mailOptions) {
  const nodemailer = require('nodemailer');
  return new Promise((resolve, reject) => {
    let transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: 'archem.user@gmail.com',
        pass: 'dpcleinbhmfjnbud'
      },
      secure: false,
    });

    transporter.sendMail(mailOptions, function (error, info) {
      if (error) {
        console.log("error is " + error);
        resolve(false); // or use rejcet(false) but then you will have to handle errors
      }
      else {
        // console.log('Email sent: ' + info.response);
        // console.log(info.messageId);    
        resolve(info.messageId);
      }
    });
  })
}

const IsEmpty = (val) => {
  return (val === undefined || val === null || val.toString().trim() === '');
}

const IfEmptyNull = (val) => {
  return IsEmpty(val) ? null : val;
}

const IsEmptyOrNullOrUndefined = (val) => {
  return !(val !== null && val !== undefined && val.toString().trim().length > 0);
}


function parseStringToMySqlDate(val) {
  const moment = require('moment');
  let _dt = moment(val, "DD-MMM-YYYY");
  if (!_dt.isValid()) {
    _dt = moment(val, "YYYY-MM-DD");
  }
  return _dt.isValid() ? _dt.format("YYYY-MM-DD") : null;
}

function strToNumber(val) {
  let v = val === undefined || val == null || val === '' ? 0 : val;
  v = v.toString().replace(",", "");
  if (isNaN(Number(v))) {
    return 0;
  } else {
    return parseFloat(v);
  }
}

const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

async function wrappedOutlookSendMail(mailOptions, user, password) {
  const nodemailer = require('nodemailer');
  return new Promise((resolve, reject) => {
    let transporter = nodemailer.createTransport({
      // host: 'smtp.office365.com',
      service: "Outlook365",
      host: 'smtp.office365.com',
      port: '587',
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      },
      auth: {
        user: user, //'archem.user@gmail.com',
        pass: password //'dpcleinbhmfjnbud'
      }
    });

    transporter.sendMail(mailOptions, function (error, info) {
      console.log(error);

      if (error) {
        console.log("error is " + error);
        resolve(false); // or use rejcet(false) but then you will have to handle errors
      }
      else {
        // console.log('Email sent: ' + info.response);
        // console.log(info.messageId);    
        resolve(info.messageId);
      }
    });
  })
}

function JsonArrayToBatchInsertQuery({ tableName, jsonData, functions, deleteOldWhereColumn }) {
  const functionKeys = Object.keys(functions || {});
  let columns = Object.keys(jsonData[0]);
  columns = columns.concat(functionKeys);
  let colValsToDelete = [];

  let sql = `insert into ${tableName} (${columns.join(', ')}) values `;
  let values = [];
  for (let row of jsonData) {
    let value = [];
    for (let col of columns) {
      if (functionKeys.indexOf(col) > -1) continue;
      value.push(IsEmptyOrNullOrUndefined(row[col]) ? null : `'${row[col]}'`)
    }

    if (deleteOldWhereColumn) {
      colValsToDelete.push(`'${row[deleteOldWhereColumn]}'`)
    }
    let sqlValues = value.reduce((p, c) => `${p},${c}`);
    for (let col of functionKeys) {
      sqlValues += `, ${functions[col]}`
    }
    values.push(`(${sqlValues})`)
    // values.push(`(${value.reduce((p, c) => `${p},${c}`)})`)
  }
  return {
    sql: `${sql} ${values}`,
    delete: deleteOldWhereColumn ? `delete from ${tableName} where ${deleteOldWhereColumn} in (${colValsToDelete.join(',')})` : ''
  }
}

module.exports = { JsonArrayToBatchInsertQuery, IsEmptyOrNullOrUndefined, NullIfEmpty, strToNumber, tryParseStringToNumber, toColumnName, ExportRowsToExcel, wrappedSendMail, wrappedOutlookSendMail, IsEmpty, IfEmptyNull, parseStringToMySqlDate };