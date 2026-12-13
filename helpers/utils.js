module.exports = {
  ZeroPad: (num, places) => {
    return String(num).padStart(places, '0');
  },
  IsEmptyNullOrUndefined: (val) => {
    return !(val !== null && val !== undefined && val.toString().trim().length > 0);
  },
  NullIfEmpty: (val) => {
    return (!(val !== null && val !== undefined && val.toString().trim().length > 0 && val.toString().trim() !== 'null')) ? null : val
  },
  SendMailFromTemplate: async ({ partials, views, emailCredetials = { user, password }, emailContext, from, to, cc, subject, template }) => {
    const hbs = require('nodemailer-express-handlebars');
    const nodemailer = require('nodemailer');

    let mail = nodemailer.createTransport({
      // host: 'smtp.office365.com',
      service: "Outlook365",
      host: 'smtp.office365.com',
      port: '587',
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      },
      auth: {
        user: emailCredetials.user, //'archem.user@gmail.com',
        pass: emailCredetials.password //'dpcleinbhmfjnbud'
      }
    });

    mail.use('compile', hbs({
      viewEngine: {
        extName: '.handlebars',
        layoutsDir: views,
        defaultLayout: false,
        partialsDir: partials,
        helpers: {
          isNotEmptyNullOrUndefined: (value) => {
            return !(value === undefined || value === null || value.trim().length === 0)
          },
        }
      },
      viewPath: views,
      extName: '.handlebars',
    }));

    const mailOptions = {
      from,
      to,
      cc,
      subject,
      template,
      context: emailContext
      // attachments: [
      //   { filename: 'abc.jpg', path: path.resolve(__dirname, './image/abc.jpg')}
      // ]
    };

    const info = await mail.sendMail(mailOptions)
    console.log(info);
  },
  SendMail: ({ subject, to, cc, body, attachments = [] }) => {

    const nodemailer = require('nodemailer');
    let mail = nodemailer.createTransport({
      host: '',
      port: 25
    });

    let htmlBody = '';

    htmlBody = `<html><head> <style>
        body {
                font-family: Calibri, Tahoma, Verdana; font-size: 11pt;
        }
        .pl20 { padding-left: 80px; }
        table { border-collapse: collapse; }
        .align-right { text-align: right; }
        .align-center { text-align: center; }
        
        table, th, td {  padding: 5px; }
        table.bordered, table.bordered th,  table.bordered td { border: 1px solid black; }
        th { background-color: #dddddd; }
        
        </style></head> <body>`;
    htmlBody += body;


    htmlBody += ` </body></html>`;

    // const emailTo = config.get('send_new_quotation');

    // let emailSendCC = `${emailTo};`;
    // emailSendCC = AppendStringIfNotExists(emailSendCC, filedByEmail);
    // emailSendCC = AppendStringIfNotExists(emailSendCC, "michael.reyes@cevalogistics.com");
    // emailSendCC = AppendStringIfNotExists(emailSendCC, "Oliver.Otte@Cevalogistics.com");

    const message = {
      from: ' ',
      to: to,
      cc: cc,
      // cc: `${emailTo};michael.reyes@cevalogistics.com;${filedByEmail};`,
      subject: subject,
      // replyTo: `${emailTo}`,
      html: htmlBody,
      attachments: attachments
    };


    mail.sendMail(message, function (err, info) {
      if (err != null) {
        console.log(err);
        // return response.json({ quoteID: null, success: false, errormessage: err.message});
      }
    });
  },
  IsTrue: (val) => {
    return (val === 1 || val === '1' || val === true || val === 'true');
  },
  GetFormattedAttachmentsDirectory: (directory, txnid) => {
    const path = require('path');
    const config = require('config');

    const _directoryName = directory;
    const _directory = config.get(_directoryName);
    const moment = require('moment');
    const _folderYearMonthDay = `${moment().format("YYYY")}/${moment().format("MMYYYY")}/${moment().format('DD')}`;

    let _formatted = path.join(_directory, `/${_folderYearMonthDay}`);
    const _withoutTxnid = _formatted;
    if (txnid) {
      _formatted += `/${txnid}`
    }

    const fs = require('fs');
    fs.mkdirSync(_formatted, { recursive: true });

    return {
      directory: _withoutTxnid,
      formatteddirectory: _formatted
    }
  },
  MoveAttachmentsFromUploadTemp: (type, files, txnid) => {
    const _tempDirectory = module.exports.GetFormattedAttachmentsDirectory('upload_temp', txnid);
    const _destinationDirectory = module.exports.GetFormattedAttachmentsDirectory(type, txnid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');
    // const _newDir = path.join(_destinationDirectory.formatteddirectory);

    fs.mkdirSync(_destinationDirectory.formatteddirectory, { recursive: true });

    files.forEach(file => {
      const _newpath = path.join(_destinationDirectory.formatteddirectory, '/', (file.new_file_uid + file.extension));
      const _oldpath = file.tempdirpath;
      // const _oldpath = path.join(_tempDirectory.formatteddirectory, (file.new_file_uid + file.extension));
      if (!fs.existsSync(_newpath)) {
        fs.copyFileSync(_oldpath, _newpath);
      }
      let _newfile = JSON.parse(JSON.stringify(file));
      _newfile.tempdirpath = _newpath;
      _newfile.path = _newpath;
      _movedFiles.push(_newfile);
    });
    return _movedFiles;
  },
  async MoveAttachments({
    files, configName, txnId, appTransactionIdName = '',
    application = '', transactionRemarks = ''
  }) {
    const moment = require('moment');
    const _defaultDirectory = this.GetFormattedAttachmentsDirectory(configName, txnId);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');

    const _newDir = path.join(_defaultDirectory.formatteddirectory);
    const db = require('../database');

    fs.mkdirSync(_newDir, { recursive: true });
    let _lastUploadDate = moment('1900-01-01', 'YYYY-MM-DD');

    // files.forEach(file => {
    for (let file of files) {
      let _newfile = JSON.parse(JSON.stringify(file));
      if (!(file.hasOwnProperty('path'))) {
        const _newpath = path.join(_newDir, '/', (file.new_file_uid + '.' + file.extension.replace('.', '')));
        const _oldpath = file.tempdirpath; // path.join(_defaultDirectory.tempattachments, (file.new_file_uid + '.' + file.extension));
        if (!fs.existsSync(_newpath)) {
          fs.copyFileSync(_oldpath, _newpath);
        }
        _newfile.path = _newpath;
        _newfile.dateuploaded = Date.now();
      }
      _movedFiles.push(_newfile);

      let qryLogs = `
                insert into logistics.uploaded_files_log set 
                    app_transaction_id = ?, 
                    app_transaction_id_name = ?, 
                    filename = ?,
                    path = ?,
                    tempdirpath = ?,
                    file_uuid_name = ?,
                    application = ?,
                    transaction_remarks = ?,
                    dateuploaded = ?; 
            `;
      const _fileUploadDate = moment(_newfile.dateuploaded);
      let qryLogsParams = [txnId, appTransactionIdName, _newfile.name,
        _newfile.path, _newfile.tempdirpath, _newfile.new_file_uid, application, transactionRemarks, _fileUploadDate.format('YYYY-MM-DD HH:mm:ss')];

      await db.query(qryLogs, qryLogsParams);


      if (_lastUploadDate.isBefore(_fileUploadDate)) {
        _lastUploadDate = _fileUploadDate;
      }
    }
    // });

    return { movedFiles: _movedFiles, lastUploadDate: _lastUploadDate.isSame(moment('1900-01-01', 'YYYY-MM-DD')) ? null : _lastUploadDate.format('YYYY-MM-DD HH:mm:ss') };
  },

  GetAttachmentsDirectoryStructure: ({ directory, txnid }) => {
    const path = require('path');
    const config = require('config');

    const _directoryName = directory;

    const _directory = config.get(_directoryName);

    // const _tempdir = config.get('upload_temp_directory');
    // const _rfdDir = config.get('request_for_design_directory');
    const moment = require('moment');
    // let _newtxnid = txnid.replace(/-/g, '');
    const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");

    const _formatted = path.join(_directory, `/${_folderYearMonth}/${txnid}`);
    // const _temp = path.join(_tempdir, `/${_folderYearMonth}/${txnid}`);


    const fs = require('fs');
    fs.mkdirSync(_formatted, { recursive: true });

    return {
      directory: _directory,
      formatteddirectory: _formatted
    }
  },
  MoveUploadedFilesFromUploadTemp: ({ directory, files, txnid }) => {
    const _tempDirectory = GetAttachmentsDirectoryStructure('upload_temp', txnid);
    const _destinationDirectory = GetAttachmentsDirectoryStructure(directory, txnid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');
    // const _newDir = path.join(_destinationDirectory.formatteddirectory);

    fs.mkdirSync(_destinationDirectory.formatteddirectory, { recursive: true });

    files.forEach(file => {
      const _newpath = path.join(_destinationDirectory.formatteddirectory, '/', (file.new_file_uid + file.extension));
      const _oldpath = file.tempdirpath;
      // const _oldpath = path.join(_tempDirectory.formatteddirectory, (file.new_file_uid + file.extension));
      if (!fs.existsSync(_newpath)) {
        fs.copyFileSync(_oldpath, _newpath);
      }
      let _newfile = JSON.parse(JSON.stringify(file));
      _newfile.tempdirpath = _newpath;
      _newfile.path = _newpath;
      _movedFiles.push(_newfile);
    });
    return _movedFiles;
  },
  ConvertToExcel: async (inputFile, outputFile) => {
    try {
      const libre = require('libreoffice-convert');

      // const path = require('path');
      const fs = require('fs');

      const extend = '.pdf'
      const enterPath = inputFile;
      const outputPath = outputFile;

      // Read file
      const file = fs.readFileSync(enterPath);
      // Convert it to pdf format with undefined filter (see Libreoffice doc about filter)
      return new Promise((resolve, reject) => {
        libre.convert(file, extend, undefined, (err, done) => {
          if (err) {
            console.log(`Error converting file: ${err}`);
            reject(err);
            return;
          }

          // Here in done you have pdf file which you can save or transfer in another stream
          fs.writeFileSync(outputPath, done);
          resolve('success');
          // response.json({sucess: true});
        });
      })

    } catch (error) {
      if (error != null) response.status(500).json({ error: error.message });
    }
  },
  ConvertToPdf: async (inputFile, outputFile) => {
    try {
      const libre = require('libreoffice-convert');

      // const path = require('path');
      const fs = require('fs');

      const extend = '.pdf'
      const enterPath = inputFile;
      const outputPath = outputFile;

      // Read file
      const file = fs.readFileSync(enterPath);
      // Convert it to pdf format with undefined filter (see Libreoffice doc about filter)
      return new Promise((resolve, reject) => {
        libre.convert(file, extend, undefined, (err, done) => {
          if (err) {
            console.log(`Error converting file: ${err}`);
            reject(err);
            return;
          }

          // Here in done you have pdf file which you can save or transfer in another stream
          fs.writeFileSync(outputPath, done);
          resolve('success');
          // response.json({sucess: true});
        });
      })

    } catch (error) {
      if (error != null) response.status(500).json({ error: error.message });
    }
  }


}