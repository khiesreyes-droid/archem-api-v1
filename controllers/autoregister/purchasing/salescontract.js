const db = require('../../../database');
const moment = require('moment');

function GetDefaultAttachmentsDirectory(txnid) {
    const path = require('path');

    const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    // const fs = require('fs');
    let _newtxnid = txnid.replace(/-/g, '');
    const config = require('config');

    const attachmentsDirectory = path.join(config.get('directory_mails'), `/${_folderYearMonth}/${_newtxnid}`);
    const scFilesDirectory = path.join(config.get('directory_scfiles'), `/${_folderYearMonth}/${_newtxnid}`);
    const tempAttachments = config.get('directory_temporary');
    const confirmPoManual = path.join(config.get('directory_confirmpomanual'), `/${_folderYearMonth}`);
    const customerConfirm = path.join(config.get('directory_customer_confirm'), `/${_folderYearMonth}/${_newtxnid}`);

    return {
        attachments: attachmentsDirectory,
        scfiles: scFilesDirectory,
        tempattachments: tempAttachments,
        confirmpomanual: confirmPoManual,
        customerConfirm: customerConfirm
    }
}

function MovePurchaseOrderAttachments(files, isInternal, txnid) {
    const _defaultDirectory = GetDefaultAttachmentsDirectory(txnid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');

    const _newDir = path.join(_defaultDirectory.scfiles, (isInternal ? '/internal' : '/external'));

    fs.mkdirSync(_newDir, { recursive: true });

    files.forEach(file => {
        const _newpath = path.join(_newDir, '/', (file.new_file_uid + '.' + file.extension));
        const _oldpath = path.join(_defaultDirectory.tempattachments, (file.new_file_uid + '.' + file.extension));
        if (!fs.existsSync(_newpath)) {
            fs.copyFileSync(_oldpath, _newpath);
        }
        let _newfile = JSON.parse(JSON.stringify(file));
        _newfile.path = _newpath;
        _movedFiles.push(_newfile);
    });
    return _movedFiles;
}

function WriteToCellAndIncreaseRow({ worksheet, colAValue, colBValue, colCValue, colDValue, rowCtr, mergeCells, rowCtrInsertBy = 2 }) {
    if (colAValue) {
        worksheet.getCell("A" + rowCtr).value = colAValue;
        // worksheet.getCell("A" + rowCtr).style.font = { bold: true };

    }
    if (colBValue) worksheet.getCell("B" + rowCtr).value = colBValue;
    if (colCValue) worksheet.getCell("C" + rowCtr).value = colCValue;
    if (colDValue) worksheet.getCell("D" + rowCtr).value = colDValue;

    if (mergeCells) {
        worksheet.mergeCells(mergeCells.fromCol + rowCtr + ':' + mergeCells.toCol + (rowCtr + (mergeCells.rowSpan - 1)));
        // worksheet.getCell((mergeCells.fromCol + rowCtr)).style.alignment = { vertical: 'top' };
        rowCtr += mergeCells.rowSpan + 1;
    } else {
        rowCtr += rowCtrInsertBy;
    }
    return rowCtr;
}

function setCellToBold({ worksheet, cellAddress }) {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, font: { ...cellPrice.font, bold: true } };
}

function setCellBottomBorder({ worksheet, cellAddress }) {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, bottom: { style: 'thin' } } };
}

function setCellAlignment({ worksheet, cellAddress, horizontal = 'left', vertical = 'top', wrapText = true }) {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, alignment: { ...cellPrice.alignment, horizontal, vertical, wrapText } };
}

async function ConvertToPDF(inputFile, outputFile) {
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

async function GenerateExcelPdfAndSendToApprover({ details, email, emailSentBy, attachments_external, attachments_internal, saveasdraft }) {
    try {
        const Excel = require('exceljs');
        // console.log('start generating excelpdf');
        const path = require('path');
        let workbook = new Excel.Workbook();
        // console.log('start generating excel');         
        // const qry = `SELECT
        //                 currency_symbol, is_local_currency
        //             FROM archem_system.master_currency
        //             WHERE currency_id = UUID_TO_BIN(?, 1);`;

        // const resCurrency = await db.query(qry, [details.currency_id]);
        // const _currencySymbol = resCurrency[0][0].currency_symbol;
        // const _isLocalCurrency = resCurrency[0][0].is_local_currency; 

        let _template = 'SalesContract.xlsx';
        let _worksheet = 'SalesContract';
        const file = __dirname + `/templates/${_template}`;
        workbook = await workbook.xlsx.readFile(file);
        let worksheet = workbook.getWorksheet(_worksheet);
        const scdate = moment(details.sales_date, 'YYYY-MM-DD').format('dddd, D MMMM YYYY');

        worksheet.getCell("I11").value = scdate;
        // worksheet.getCell("I5").value = params.details.revision_no;
        const numeral = require('numeral');
        const _qty = numeral(+details.quantity).format('0,0');
        const _qty_with_uom = _qty + ' ' + details.qty_uom_name;

        worksheet.getCell("C11").value = details.customer_name;
        worksheet.getCell("C12").value = details.email;
        worksheet.getCell("C13").value = details.tin;
        worksheet.getCell("C14").value = details.address;
        worksheet.getCell("K12").value = details.contract_number;
        worksheet.getCell("C21").value = details.seller_name;
        worksheet.getCell("C23").value = details.product_name;
        worksheet.getCell("C25").value = details.packaging_name;
        worksheet.getCell("C27").value = details.method_name;
        worksheet.getCell("C29").value = _qty_with_uom; //+details.quantity;
        // worksheet.getCell("D28").value = details.qty_uom_name;
        worksheet.getCell("C30").value = details.quantity_in_words;
        worksheet.getCell("C31").value = details.quantity_comments;

        // worksheet.getCell("C28").numFmt = '_(* #,##0.000_);_(* (#,##0.000);_(* "-"??_);_(@_)';
        let rowCtr = 33;
        for (i = 0, t = details.quality.length; i < t; i++) {
            worksheet.getCell("C" + rowCtr).value = details.quality[i].quality_name;
            worksheet.mergeCells("C" + rowCtr + ":K" + rowCtr);
            setCellAlignment({ worksheet: worksheet, cellAddress: "C" + rowCtr });
            rowCtr++;
        }

        rowCtr++;
        // const cellPrice = worksheet.getCell("A" + rowCtr);
        // cellPrice.style = { ...cellPrice.style, font: { ...cellPrice.font, bold: true } };
        setCellToBold({ worksheet: worksheet, cellAddress: ("A" + rowCtr) });

        const _price = numeral(+details.price).format('0,0.00');
        const _price_with_uom = _price + ' ' + details.price_uom_name;
        const _priceRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Price", colBValue: ":", colCValue: (details.currency_symbol + ' ' + _price_with_uom), rowCtr: rowCtr, rowCtrInsertBy: 1 });
        // worksheet.getCell("C"+ _priceRow).style.alignment = { wrapText: false, vertical: 'top' };
        worksheet.mergeCells("C" + _priceRow + ":K" + _priceRow);
        setCellAlignment({ worksheet: worksheet, cellAddress: "C" + _priceRow });
        // worksheet.getCell("C" + rowCtr).style.alignment = { horizontal: 'left' };
        const _priceInWordsRow = rowCtr;
        // rowCtr = WriteToCellAndIncreaseRow({ worksheet, colCValue: details.price_in_words, rowCtr: rowCtr, rowCtrInsertBy: 1 });
        worksheet.getCell("C" + rowCtr).value = details.price_in_words;
        worksheet.mergeCells("C" + _priceInWordsRow + ":K" + _priceInWordsRow);
        rowCtr++;

        const _taxRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colCValue: details.tax_rate_name, rowCtr: rowCtr });
        worksheet.mergeCells("C" + _taxRow + ":K" + _taxRow);

        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        const _deliveryRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Delivery", colBValue: ":", colCValue: details.delivery_name, rowCtr: rowCtr });
        worksheet.mergeCells("C" + _deliveryRow + ":K" + _deliveryRow);

        const _periodRow = rowCtr;
        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Period", colBValue: ":", colCValue: details.period, rowCtr: rowCtr });
        worksheet.mergeCells("C" + _periodRow + ":K" + _periodRow);

        const _paymentRowCtr = rowCtr;
        // worksheet.getCell("C" + rowCtr).style.alignment = { vertical: 'top' };
        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        const _paymentRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Payment", colBValue: ":", colCValue: details.payment_name, rowCtr: rowCtr, mergeCells: { fromCol: "C", toCol: "K", rowSpan: 2 } });
        worksheet.getCell("C" + _paymentRow).style.alignment = { wrapText: true, vertical: 'top' };
        // worksheet.getCell("C" + _paymentRowCtr).alignment = { horizontal: 'left' };
        // worksheet.getCell("C" + _paymentRowCtr).alignment = { top: 'left' };

        // worksheet.getCell("C" + rowCtr).style.alignment = { vertical: 'top' };
        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        const _termsRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Terms", colBValue: ":", colCValue: details.terms, rowCtr: rowCtr, mergeCells: { fromCol: "C", toCol: "K", rowSpan: 4 } });
        worksheet.getCell("C" + _termsRow).style.alignment = { wrapText: true, vertical: 'top' };

        // worksheet.getCell("C" + rowCtr).style.alignment = { vertical: 'top' };
        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        const _othersRow = rowCtr;
        rowCtr = WriteToCellAndIncreaseRow({ worksheet, colAValue: "Others", colBValue: ":", colCValue: details.others, rowCtr: rowCtr, mergeCells: { fromCol: "C", toCol: "K", rowSpan: 3 } });
        worksheet.getCell("C" + _othersRow).style.alignment = { wrapText: true, vertical: 'top' };
        rowCtr++;

        worksheet.getCell("A" + rowCtr).value = "Kindly confirm acceptance of above by signing and returning by e-mail copy of this contract. If do not object to any of its contents within two (2) working days from receipt, this contract shall be deemed binding and conclusive. Buyer to return to Seller signed original copy of this contract immediately.";
        worksheet.mergeCells("A" + rowCtr + ":K" + (rowCtr + 3));
        setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        // worksheet.getCell("A"+ rowCtr).style.alignment = { wrapText: true, vertical: 'top' };

        rowCtr += 6;
        setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        setCellToBold({ worksheet: worksheet, cellAddress: "G" + rowCtr });
        worksheet.getCell("A" + rowCtr).value = "Buyer";
        worksheet.getCell("G" + rowCtr).value = "Seller";

        rowCtr += 4;
        worksheet.getCell("A" + rowCtr).value = details.buyer_signatory_name;

        // worksheet.getCell("A" + rowCtr).style.alignment = { horizontal: 'center' };
        setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr, horizontal: 'center' });
        setCellBottomBorder({ worksheet: worksheet, cellAddress: "A" + rowCtr });
        // worksheet.getCell("A" + rowCtr).style.border = { bottom: { style: 'thin' } };

        // name of the signatory , need to save to the database the row number for the signatory
        const qryFinalApprover = `select settings_value from purchasing.settings where settings_name ='sc_final_approver_full_name'`;
        const resFinalApprover = await db.query(qryFinalApprover);

        worksheet.getCell("G" + rowCtr).value = resFinalApprover[0].settings_value;
        setCellAlignment({ worksheet: worksheet, cellAddress: "G" + rowCtr, horizontal: 'center' });
        setCellBottomBorder({ worksheet: worksheet, cellAddress: "G" + rowCtr });

        worksheet.mergeCells("A" + rowCtr + ":E" + rowCtr);
        worksheet.mergeCells("G" + rowCtr + ":K" + rowCtr);
        rowCtr++;

        worksheet.getCell("A" + rowCtr).value = details.customer_name;
        worksheet.getCell("G" + rowCtr).value = "ARCHEMICALS CORP.";

        const _poid = details.sales_contract_id;
        // _cell = "A" + rowCtr;
        // worksheet.getCell(`${_cell}`).style.alignment = { horizontal: 'center' };
        await db.query(`update purchasing.sales_contract set signatory_row_number=? where sales_contract_id = uuid_to_bin(?,1);`, [rowCtr, _poid])
        setCellAlignment({ worksheet: worksheet, cellAddress: "G" + rowCtr, horizontal: 'center' });
        worksheet.mergeCells("A" + rowCtr + ":E" + rowCtr);
        setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr, horizontal: 'center' });

        worksheet.mergeCells("G" + rowCtr + ":K" + rowCtr);
        // _cell = "G" + rowCtr;
        // worksheet.getCell(`${_cell}`).style.alignment = { horizontal: 'center' };

        // worksheet.getCell(`A${_paymentRowCtr}`).style.font = { bold: true };


        const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(_poid);

        const newFileName = path.join(_generatedDefaultDirectory.scfiles, `/external/${_poid}.xlsx`);
        const newPdfFileName = path.join(_generatedDefaultDirectory.scfiles, `/external/${_poid}.pdf`);
        const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);


        // add image to workbook by filename
        const imageId1 = workbook.addImage({
            filename: archemLogo,
            extension: 'png',
        });
        // insert an image over part of B2:D6
        worksheet.addImage(imageId1, {
            tl: { col: 3.5, row: 0 },
            // br: { col: 2.5, row: 5.5 },
            ext: { width: 190, height: 50 },
            editAs: 'absolute'
        });

        await workbook.xlsx.writeFile(newFileName);
        await ConvertToPDF(newFileName, newPdfFileName);
        // MOVE INTERNAL FILES TO POFILES DIRECTORY

        const _fileAttachments = {
            new_file_uid: _poid,
            extension: 'pdf',
            filename: details.contract_number,
            name: `${details.contract_number}.pdf`,
            path: newPdfFileName
        };

        // console.log(_fileAttachments);
        if (attachments_external === undefined || attachments_external === null) {
            attachments_external = [];
        }
        if (attachments_internal === undefined || attachments_internal === null) {
            attachments_internal = [];
        }
        attachments_external.push(_fileAttachments);

        // console.log(attachments_internal);
        // console.log(attachments_external);
        const fileAttachments = attachments_internal.concat(attachments_external);

        if (!saveasdraft) {
            SendMail(details.sales_contract_id, details.contract_number, email.for_approval_to, email.for_approval_cc, email.for_approval_subject, email.for_approval_body, emailSentBy, fileAttachments, email.for_approval_user_ids, false, '', '');
            //     SendEmailToApprover(_poid, _poSaveDetails.approver_user_id, _poSaveDetails.approver_full_name, _poSaveDetails.approver_email, _purchase_order_no, params.pageType, _poSaveDetails.purchase_order_approver_id, attachments_internal, attachments_external);
        }
        // console.log('email sent to approver');
    } catch (err) {
        console.log(err);
    }
}

async function SendMail(txnId, contract_number, to, cc, subject, content, sentBy, fileAttachments, approverUserId, isConfirmPO = false, scApproverId, messageId) {
    try {
        const fs = require('fs');
        const files = fileAttachments;
        let attachments = [];
        const path = require('path');
        const { v4: uuidv4 } = require('uuid')
        const token = uuidv4();
        const tokenNormalized = token.replace(/-/g, '');
        // const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
        const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(txnId);

        const attachmentsDirectory = _generatedDefaultDirectory.attachments;
        const scFilesDirectory = _generatedDefaultDirectory.scfiles;

        if (files.length > 0) {
            fs.mkdirSync(attachmentsDirectory, { recursive: true });
            fs.mkdirSync(scFilesDirectory, { recursive: true });
        }

        files.forEach(file => {
            const descriptiveFileName = file.filename + '.' + file.extension;
            attachments.push({ filename: descriptiveFileName, path: file.path });

        });

        const SendEmail = require('../../purchasing/purchaseorder.email');
        // console.log('send mail purchase order');
        const _messageId = await SendEmail.PurchaseOrder('', to, cc, subject, content, attachments, contract_number, tokenNormalized, (approverUserId !== ''), 'Sales Contract', isConfirmPO, messageId);
        const qry = `call purchasing.sp_sales_contract_send_mail(?,?,?,?,?,?,?,?,?,?,?)`;
        const _msgid = _messageId.hasOwnProperty('messageId') ? _messageId.messageId : null;
        const qryParams = [token, txnId, to, cc, subject, content, JSON.stringify(attachments), sentBy, approverUserId, scApproverId, _msgid];

        await db.query(qry, qryParams);
        return _messageId;
    } catch (err) {
        console.log(err)
        return err.message;
    }

}

async function AttachDigitalSignature(worksheet, workbook, userid, sales_transaction_id, approverFullName) {
    const path = require('path');
    const qry = `select digital_signature_id , b.top_cell, b.bottom_cell, b.is_stretch, coalesce(b.top_cell_row_adjustment,0) as top_cell_row_adjustment
        from archem_system.users a
        left join archem_system.user_signature_settings b on a.user_id = b.user_id
        where a.user_id = (select settings_value from purchasing.settings where settings_name = 'sc_final_approver') and app_name = 'purchasing_so';
        select signatory_row_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1);
        `;
    const res = await db.query(qry, [sales_transaction_id]);

    // await attach(res[0]);
    if (res[0].length === 0) { return; }
    const settings = res[0][0];
    const signatureRowStart = res[1][0].signatory_row_number;
    if (settings.digital_signature_id === null) {
        throw new Error('Your digital signature could not be found. Please upload a digital signature first.');
    }
    const config = require('config');
    const _signaturefilepath = path.join(config.get('digital'), '/', settings.digital_signature_id);

    const fs = require('fs');
    if (!fs.existsSync(_signaturefilepath)) {
        throw new Error('Your digital signature could not be found. Please upload a digital signature first.');
    }
    const _ext = path.extname(_signaturefilepath).replace('.', '');

    const imageId1 = workbook.addImage({
        filename: _signaturefilepath,
        extension: _ext,
    });

    const sizeOf = require('image-size')
    const dimensions = sizeOf(_signaturefilepath)

    const _topCol = settings.top_cell + ((signatureRowStart - 3) + res[0][0].top_cell_row_adjustment).toString();
    // worksheet.getCell("G" + (signatureRowStart -1).toString()).value = approverFullName;
    // setCellAlignment({worksheet: worksheet, cellAddress: "G" + (signatureRowStart -1).toString(), horizontal: 'center'}); 

    const _topCell = worksheet.getCell(_topCol);

    if (settings.is_stretch) {
        const _bottomCol = settings.bottom_cell + (signatureRowStart - 2).toString()
        const _bottomCell = worksheet.getCell(_bottomCol);
        // _bottomcell = worksheet.getCell(settings.bottom_cell);
        worksheet.addImage(imageId1, `${_topCol}:${_bottomCol}`);
    } else {
        worksheet.addImage(imageId1, {
            tl: { col: (_topCell.col - 1), row: _topCell.row - 1 },
            ext: { width: dimensions.width, height: dimensions.height },
            editAs: 'absolute'
        });
    }

}

module.exports = {
    SaveManualConfirmSC: async (req, response, next) => {
        try {
            const { txnid, currentusername, comments } = req.body;

            const qry = `call purchasing.sp_sales_contract_confirm_receipt_manual(?,?,?)`;

            const res = await db.query(qry, [txnid, currentusername, comments]);
            return response.json(true);
        } catch (err) {
            next(err);
        }
    },
    GetMailApproverDetails: async (request, response, next) => {
        try {
            const params = request.query;

            const qry = `
            select bin_to_uuid(a.sales_contract_id, 1) as sales_contract_id,
                b.total_pending_approval,
                b.first_approver_user_ids,
                b.first_approver_full_name,
                sc.contract_number
            from purchasing.sales_contract_sent_mails a
            inner join purchasing.vw_sales_contract_approval_details b on a.sales_contract_id = b.sales_contract_id
            inner join purchasing.sales_contract sc on b.sales_contract_id = sc.sales_contract_id
            where a.sales_contract_sent_mail_id = uuid_to_bin(purchasing.uuid_of(?), 1)
            `;
            const res = await db.query(qry, [params.mailid]);

            response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetSalesContractDetailsForConfirmation: async (request, response, next) => {
        try {
            const { sales_contract_id, noa_uuid } = request.query;

            const qry = `call purchasing.sp_sales_contract_get_details_for_supplier_confirmation(?,?)`; // `call purchasing.sp_sales_contract_get_details_for_acknowledgement(?)`;
            const res = await db.query(qry, [sales_contract_id, noa_uuid]);
            response.json({ details: res[0][0] });
        } catch (err) {
            next(err);
        }
    },
    GetDownloadSalesContractFiles: async (request, response, next) => {
        try {
            const config = require('config');
            const path = require('path');
            const scid = request.query.sales_contract_id;
            const extension = request.query.type === 'excel' ? '.xlsx' : '.pdf';
            const isApproving = request.query.isapproving;
            const _defaultDirectory = GetDefaultAttachmentsDirectory(scid);
            const Excel = require('exceljs');

            if (isApproving === 'true') {
                const qryApprover = `select full_name from archem_system.users where user_id = ?;`;
                const resApp = await db.query(qryApprover, [request.query.approved_by]);

                const path = require('path');
                let workbook = new Excel.Workbook();

                const file = path.join(_defaultDirectory.scfiles, `/external/${scid}.xlsx`);
                workbook = await workbook.xlsx.readFile(file);
                let worksheet = workbook.getWorksheet("SalesContract");
                // worksheet.getCell('D90').value = resApp[0].full_name;
                await AttachDigitalSignature(worksheet, workbook, request.query.approved_by, scid, resApp[0].full_name);


                const { v4: uuidv4 } = require('uuid')
                // const _newname = uuidv4();
                const _newFilePreview = path.join(config.get('directory_temporary'), '/', (scid + request.query.approved_by.replace(' ', '_') + '.xlsx'));
                const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (scid + request.query.approved_by.replace(' ', '_') + '.pdf'));
                await workbook.xlsx.writeFile(_newFilePreview);
                await ConvertToPDF(_newFilePreview, _newFilePreviewPDF);

                response.sendFile(_newFilePreviewPDF, function (err) {
                    if (err) { console.log(err); }
                });

            } else {
                const file = path.join(_defaultDirectory.pofiles, `/external/${scid + extension}`);
                response.sendFile(file, function (err) {
                    if (err) {
                        console.log(err);
                    }
                })
            }
        } catch (error) {
            next(error);
            // if (error != null) response.status(500).json({ error: error.message });
        }
    },
    SaveAttachmentVerified: async (request, response, next) => {
        try {
            const params = request.body;
            const qry = `call purchasing.sp_sales_contract_attachment_verified(?,?)`;
            const res = await db.query(qry, [params.sales_contract_id, params.verified_by]);

            // SendEmailToApprover(params.txnid, res[0][0].approver_user_id, res[0][0].approver_full_name, res[0][0].approver_email, params.pono, params.pageType, res[0][0].purchase_order_approver_id );
            response.json(true);
        } catch (err) {
            next(err);
        }
    },
    SaveSalesContractConfirmation: async (request, response, next) => {
        try {
            const params = request.body;
            const fs = require('fs');
            const files = params.attachments;
            let attachments = [];
            const path = require('path');
            // const { v4: uuidv4 } = require('uuid')
            const token = params.token;
            const tokenNormalized = token.replace(/-/g, '');
            const _defaultDirectory = GetDefaultAttachmentsDirectory(token)

            const attachmentsDirectory = _defaultDirectory.customerConfirm;
            if (files.length > 0) {
                fs.mkdirSync(attachmentsDirectory, { recursive: true });
            }
            let _movedAttachments = [];

            files.forEach(file => {
                const old = path.join(_defaultDirectory.tempattachments, `/${file.new_file_uid}.${file.extension}`);
                const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
                const descriptiveFileName = file.filename + '.' + file.extension;

                fs.copyFileSync(old, newPath);
                attachments.push({ filename: descriptiveFileName, path: newPath });
                let _newFile = JSON.parse(JSON.stringify(file));
                _newFile.path = newPath;
                _movedAttachments.push(_newFile);
            });

            const qryConfirm = `call purchasing.sp_sales_contract_confirm_receipt(?)`;
            const resConfirm = await db.query(qryConfirm, [params.txnid]);
            const _sales_contract_id = resConfirm[0][0].sales_contract_id;
            const _to = resConfirm[0][0].confirm_order_recipients;
            const _cc = resConfirm[0][0].confirm_order_cc;

            const qry = `insert into purchasing.sales_contract_customer_message (message_id, sales_contract_sent_mail_id, message, attachments) values (uuid_to_bin(?,1), uuid_to_bin(purchasing.uuid_of(?),1),?,?)`;
            const qryParams = [token, params.txnid, params.message, JSON.stringify(attachments)];
            await db.query(qry, qryParams);
            // const token = res[0][0].token;


            const qry2 = `
            select b.contract_number
            from purchasing.sales_contract_sent_mails a
            inner join purchasing.sales_contract b on a.sales_contract_id = b.sales_contract_id
            where sales_contract_sent_mail_id = uuid_to_bin(purchasing.uuid_of(?),1)`;
            const resDetails = await db.query(qry2, [params.txnid])

            const SendEmail = require('../../purchasing/purchaseorder.email');
            const subject = 'Customer Message - ' + resDetails[0].contract_number;
            // const error = await SendEmail.CustomerMessage('', 'reyes_michael_s@yahoo.com', '', subject, params.message, attachments, '', '');

            const _content = `Customer Message: ${params.message.trim().length === 0 ? "No message was entered by the vendor." : params.message}`;


            const error = await SendMail(_sales_contract_id, resDetails[0].contract_number, _to, _cc, `Receipt Acknowledged - ${resDetails[0].contract_number}`, _content, 'System', _movedAttachments, '', true);

            if (error.hasOwnProperty('error') === true) {
                throw new Error(error.error);
                // response.status(500).json(err.error);
            } else {
                response.json({ emailsent: true });
            }
        } catch (err) {
            next(err);
        }
    },
    SaveApproveAndSendToCustomer: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            const path = require('path');
            const fs = require('fs');
            const config = require('config');

            conn = await db.connection();
            await conn.beginTransaction();

            const _directory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
            let _signedPdfMoved = false;
            let _fileAttachments = [];
            for (let i = 0, t = params.attachments.length; i < t; i++) {
                const file = params.attachments[i];
                if (file.new_file_uid === params.sales_contract_id && !fs.existsSync(file.path)) {
                    throw new Error('The signed PDF could not be found. Please refresh the page to regenerate the signed PDF.');
                } else if (file.new_file_uid === params.sales_contract_id && fs.existsSync(file.path)) {
                    const _signedPdfMainFolder = path.join(_directory.scfiles, '/external/', (params.sales_contract_id) + '.pdf');
                    await fs.promises.copyFile(file.path, _signedPdfMainFolder);
                    let _fileToPush = file;
                    _fileToPush.path = _signedPdfMainFolder;
                    _fileAttachments.push(_fileToPush);
                    _signedPdfMoved = true;
                } else {
                    _fileAttachments.push(file);
                }
            }

            if (!_signedPdfMoved) {
                throw new Error('The signed sales contract could not be found. Please refresh the page to regenerate the signed PDF.');
            }

            await conn.query(`call purchasing.sp_sales_contract_approve_and_send(?,?)`, [params.sales_contract_id, params.approved_by]);

            const resSCDetails = await conn.query(`select contract_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1)`, [params.sales_contract_id]);

            const err = await SendMail(params.sales_contract_id, resSCDetails[0][0].contract_number, params.to, params.cc, params.subject, params.content, params.approved_by, _fileAttachments, '', false, '', '');

            if (err.hasOwnProperty('error') === true) {
                throw new Error(err.error);
            } else {
                // emailSent = true;
                nextStatus = 'For Supplier Acknowledgement';
            }

            const qry = ` 
                select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
                    update purchasing.sales_contract set status_id = @statusid where sales_contract_id = uuid_to_bin(?,1);
                    `;
            await conn.query(qry, [nextStatus, params.sales_contract_id]);

            await conn.commit();
            await conn.release();



            response.json({ contract_number: resSCDetails[0][0].contract_number });
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    SaveCancelSalesContract: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;

            conn = await db.connection();
            await conn.beginTransaction();

            const qry = `insert into purchasing.sales_contract_history set
                            sales_contract_id = uuid_to_bin(?,1),
                            sales_contract_sent_mail_id = null,
                            transaction_date = now(),
                            transaction_by = ?,
                            transaction_description = 'Sales contract cancelled',
                            transaction_details = ?;
                        update purchasing.sales_contract set is_cancelled = true, 
                            cancelled_by =?, date_cancelled = now(), cancelled_remarks = ?
                        where sales_contract_id = uuid_to_bin(?,1);
                            `;
            const qryParams = [params.sales_contract_id, params.cancelled_by, params.comments,
            params.cancelled_by, params.comments, params.sales_contract_id
            ];

            await conn.query(qry, qryParams);

            await conn.commit();
            await conn.release();
            response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    SaveApproveAndSend: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;

            conn = await db.connection();
            await conn.beginTransaction();

            const resSend = await conn.query('call purchasing.sp_sales_contract_approve_and_send(?,?)', [params.sales_contract_id, params.approved_by]);

            const _scApproversId = resSend[0].length > 0 ? resSend[0][0].sales_contract_approver_id : null;
            const path = require('path');
            const resEmail = await conn.query(`call purchasing.sp_sales_contract_get_email_defaults(?)`, [params.sales_contract_id]);
            const _newFileName = `${resEmail[0][0][0].contract_number}`;

            const scid = params.sales_contract_id;
            const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(scid);
            // console.log(_newFileName);
            const _fileAttachments = {
                new_file_uid: scid,
                extension: 'pdf',
                filename: _newFileName,
                name: `${resEmail[0][0][0].contract_number}.pdf`,
                path: path.join(_generatedDefaultDirectory.scfiles, `/external/${scid}.pdf`)
            };

            // console.log(_fileAttachments);
            let attachments_external = resEmail[0][0][0].attachments_external;
            let attachments_internal = resEmail[0][0][0].attachments_internal;

            attachments_external.push(_fileAttachments);
            const fileAttachments = attachments_internal.concat(attachments_external);

            SendMail(params.sales_contract_id, resEmail[0][0][0].contract_number, resEmail[0][0][0].for_approval_to, resEmail[0][0][0].for_approval_cc, resEmail[0][0][0].for_approval_subject, resEmail[0][0][0].for_approval_body, params.approved_by, fileAttachments, params.approved_by, false, _scApproversId, '');
            await conn.commit();
            await conn.release();
            response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    GetSalesContractDetails: async (request, response, next) => {
        try {
            const params = request.query;
            const qry = `
            SELECT 
                bin_to_uuid(a.status_id, 1) as status_id,
                b.status_name,
                contract_number,
                date_format(sales_date, '%Y-%m-%d') as sales_date,
                seller_id,
                customer_id,
                buyers_name,
                email,
                tin,
                address,
                product_id,
                quantity,
                quantity_uom_id,
                quantity_in_words,
                quantity_comments,
                bin_to_uuid(currency_id,1) as currency_id,
                currency_symbol,
                price,
                price_uom_id,
                price_in_words,
                tax_rate_id,
                packaging_id,
                method_id,
                delivery_id,
                period,
                terms,
                others,
                payment_id,
                payment_account_name,
                payment_bank_and_branch,
                payment_account_number,
                payment_account_type_id,
                payment_name_or_comp_name,
                payment_beneficiary_account_no,
                payment_contact_number,
                payment_complete_address,
                payment_beneficiary_bank_name,
                payment_beneficiary_bank_address_or_branch,
                freight_type_id,
                freight_type_others,
                shipping_terms,
                tender_of_pickup_id,
                pickup_dates,
                hauler_company_id,
                hauler_representative,
                hauler_contact_no,
                allowable_lead_time,
                p_o_company_id,
                p_o_address,
                p_o_representative,
                p_o_contact_no,
                p_d_company_id,
                p_d_address,
                p_d_representative,
                p_d_contact_no,
                other_terms,
                documents_required,
                order_acknowledged,
                order_acknowledged_date,
                order_acknowledged_by,
                transaction_paid,
                transaction_served,
                remarks,
                send_reminder,
                hours_reminder,
                attachments_internal,
                attachments_external,
                other_terms,
                documents_required,
                entered_by,
                date_entered,
                a.is_cancelled,
                cancelled_by,
                date_cancelled,
                cancelled_remarks,
                attachments_internal,
                attachments_external,
                c.total_pending_approval,
                c.first_approver_user_ids,
                c.first_approver_full_name,
                a.buyer_signatory_name
            FROM purchasing.sales_contract a
            left join purchasing.master_purchase_order_status b on a.status_id = b.status_id
            left join purchasing.vw_sales_contract_approval_details c on a.sales_contract_id = c.sales_contract_id
            WHERE a.sales_contract_id = uuid_to_bin(?,1);

            select bin_to_uuid(sales_contract_quality_id,1) as sales_contract_quality_id, quality_name 
            from purchasing.sales_contract_quality scq
            inner join purchasing.master_sc_quality q on scq.quality_id = q.quality_id
            where sales_contract_id = uuid_to_bin(?,1)
            union all 
            select uuid(), '';
            `;

            const res = await db.query(qry, [params.sales_contract_id, params.sales_contract_id]);
            response.json({ details: res[0][0], quality: res[1] });
        } catch (err) {
            next(err);
        }
    },
    DownloadSalesContractExcelPdf: async (request, response, next) => {
        try {
            const params = request.query;
            const path = require('path');
            const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
            const file = path.join(_defaultDirectory.scfiles, `/external/${params.sales_contract_id + '.' + params.extension}`);
            response.sendFile(file, function (err) {
                if (err) {
                    console.log(err);
                }
            });

        } catch (err) {
            next(err);
        }
    },
    DownloadActivityLogAttachment: async (request, response, next) => {
        try {
            const path = request.query.path;

            const fs = require('fs');
            if (fs.existsSync(path)) {
                response.download(path, function (err) {
                    if (err) {
                        console.log(err);
                    }
                });
            } else {
                response.send('file not found');
            }

            response.json();
        } catch (err) {
            next(err);
        }
    },
    GetAllSalesContract: async (request, response, next) => {
        try {
            const params = request.query;

            let _filter = (params.filter ? " and " : "") + params.filter;
            _filter = _filter.replace(/"/g, '');
            const qry = `            
                
            select
                bin_to_uuid(sc.sales_contract_id, 1) as sales_contract_id, 
                st.status_name,
                st.status_color, 
                sc.contract_number,
                cust.business_name as company_seller,
                sc.buyers_name as seller,
                date_format(sc.sales_date, '%a, %d-%b-%Y') as sales_date,
                prod.description as product,
                user.full_name,
                date_format(sc.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
                app.total_pending_approval, 
                coalesce(app.first_approver_user_ids,'') as first_approver_user_ids,
                coalesce(app.first_approver_full_name,'') as first_approvers,
                seller.business_name as buyers_name
            from purchasing.sales_contract sc 
            left join purchasing.master_purchase_order_status st on sc.status_id = st.status_id
            inner join archem_master.customers cust on sc.seller_id = cust.customer_id
            left join archem_master.customers seller on sc.customer_id = seller.customer_id
            inner join logistics.products prod on sc.product_id = prod.product_id
            left join archem_system.users user on sc.entered_by = user.user_id
            left join purchasing.vw_sales_contract_approval_details app on sc.sales_contract_id = app.sales_contract_id
            where sc.is_cancelled = false
                ${_filter}
            order by sales_date desc
            `;

            const res = await db.query(qry);

            response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetDropDownSourcePerCustomer: async (request, response, next) => {
        try {
            const params = request.query;
            // const qry = `
            // select a.customer_id, b.currency_symbol, bin_to_uuid(a.currency_id, 1) as currency_id, b.currency_symbol_description  from purchasing.master_sc_mapping_currency a inner join archem_system.master_currency b on a.currency_id = b.currency_id where a.customer_id = ?;
            // select a.customer_id, a.product_id, b.description as product from purchasing.master_sc_mapping_product a inner join logistics.products b on a.product_id = b.product_id and b.is_cancelled = false where a.customer_id = ?;
            // select a.customer_id, a.method_id, b.method_name from purchasing.master_sc_mapping_method a inner join purchasing.master_sc_method b on a.method_id = b.method_id and b.is_cancelled = false where a.customer_id = ?;
            // select a.customer_id, a.payment_id, b.payment_name from purchasing.master_sc_mapping_payment a inner join purchasing.master_sc_payment b on a.payment_id = b.payment_id and b.is_cancelled = false where a.customer_id = ?;
            // select a.customer_id, a.tax_rate_id, b.tax_rate_name from purchasing.master_sc_mapping_tax_rates a inner join purchasing.master_sc_tax_rates b on a.tax_rate_id = b.tax_rate_id and b.is_cancelled = false where a.customer_id = ?;
            // select a.customer_id, a.quality_id, b.quality_name from purchasing.master_sc_mapping_quality a inner join purchasing.master_sc_quality b on a.quality_id = b.quality_id and b.is_cancelled = false where a.customer_id = ?;
            // `;

            // const res = await db.query(qry, [params.customer_id,params.customer_id,params.customer_id,params.customer_id,params.customer_id,params.customer_id]);

            const res = await db.query('call purchasing.sp_sales_contract_getdropdown_per_customer(?,?)', [params.customer_id, params.sales_contract_id]);
            response.json({
                currency: res[0], products: res[1], method: res[2], payments: res[3], taxrates: res[4], quality: res[5]
            });
        } catch (err) {
            next(err);
        }
    },
    SaveRejectSalesContract: async (request, response, next) => {
        try {
            const params = request.body;
            const qry = `
                    insert into purchasing.sales_contract_history
                    SET sales_contract_id=uuid_to_bin(?,1), transaction_date=now(), transaction_by=?, transaction_description='Rejected', transaction_details=?;
                    update purchasing.sales_contract SET status_id = (select status_id from purchasing.master_purchase_order_status where status_name = 'Rejected - for Revision')
                     where sales_contract_id = uuid_to_bin(?, 1);
        `
            const qryParams = [params.sales_contract_id, params.rejected_by, 'Remarks: ' + params.remarks, params.sales_contract_id];
            await db.query(qry, qryParams);
            response.json(true);

            response.json();
        } catch (err) {
            next(err);
        }
    },
    SaveSalesContract: async (request, response, next) => {
        let conn = null;
        try {
            const params = request.body;
            // conn = await db.connection();
            // await conn.beginTransaction();

            // let tmpSCID = params.sales_contract_id;
            // if (tmpSCID === -1 || tmpSCID === '-1') {
            //     const { v4: uuidv4 } = require('uuid')
            //     tmpSCID = uuidv4();
            // }

            const util = require('../../../helpers/SaveTable');
            const excludefields = ['customer_name', 'seller_name', 'product_name', 'packaging_name', 'method_name', 'qty_uom_name', 'price_uom_name', 'tax_rate_name', 'delivery_name', 'attachments', 'quality', 'save_as_draft', 'currency_symbol', 'payment_name'];
            const replaceFieldWithFunction = [{ fieldname: 'sales_contract_id', function: 'sales_contract_id = uuid_to_bin(?,1)' }, { fieldname: 'currency_id', function: 'currency_id = uuid_to_bin(?,1)' }];
            const script = util.GenerateSqlScriptAndValuesFromParams({ params: params, excludeFields: excludefields, fieldFunctions: replaceFieldWithFunction })

            const qryAudit = `SELECT
                    bin_to_uuid(sales_contract_id,1) as sales_contract_id,
                    contract_number, sales_date, seller, customer, buyers_name,
                    email tin, address, product, quantity, quantity_uom, quantity_in_words, quantity_comments, currency_symbol, price, price_uom, price_in_words, tax_rate_name,
                    packaging_name, method_name, delivery_name, period, terms, others, payment_name, freight_type_name,
                    freight_type_others, shipping_terms, tender_of_delivery_name, pickup_dates, hauler_representative, hauler_contact_no, allowable_lead_time,
                    point_of_origin_company, p_o_address, p_o_representative, p_o_contact_no, point_of_destination_company, p_d_address, p_d_representative,  p_d_contact_no,
                    other_terms, documents_required
                FROM purchasing.vw_sales_contract_for_audit
                where sales_contract_id = uuid_to_bin(?,1)
                `;
            const resOldRecord = await conn.query(qryAudit, [params.sales_contract_id]);
            const _isNewRecord = resOldRecord[0].length === 0;

            if (_isNewRecord) {
                await conn.query(`insert into purchasing.sales_contract_history set sales_contract_id = uuid_to_bin(?,1),
                             sales_contract_sent_mail_id = null, transaction_date = now(), 
                             transaction_by=?, transaction_description='Created Sales Contract';`, [params.sales_contract_id, params.entered_by]);
            }

            const qry = `
                replace into purchasing.sales_contract SET
                    date_entered=now(),
                     ${script.sql.join(',')}
            `;

            await conn.query(qry, script.sqlParamValues);

            if (!_isNewRecord) {
                const resNewRecord = await conn.query(qryAudit, [params.sales_contract_id]);

                const _diffTable = require('../../../helpers/DeepDiffTable');
                const _changesLogs = _diffTable.DeepDiffTable(resOldRecord[0], resNewRecord[0], 'sales_contract_id');
                await conn.query(`insert into purchasing.sales_contract_history set sales_contract_id = uuid_to_bin(?,1),
                             sales_contract_sent_mail_id = null, transaction_date = now(), 
                             transaction_by=?, transaction_description='Updated Values',transaction_details=?;`, [params.sales_contract_id, params.entered_by, _changesLogs]);
            }

            await conn.query('delete from purchasing.sales_contract_quality where sales_contract_id = uuid_to_bin(?,1)', [params.sales_contract_id]);
            for (let i = 0, t = params.quality.length; i < t; i++) {
                const qryQuality = `insert into purchasing.sales_contract_quality set 
                        sales_contract_quality_id = uuid_to_bin(?,1), sales_contract_id = uuid_to_bin(?,1), quality_id = ?;`;
                await conn.query(qryQuality, [params.quality[i].sales_contract_quality_id, params.sales_contract_id, params.quality[i].quality_id]);
            }

            const _internalAttachments = MovePurchaseOrderAttachments(params.attachments.internal, true, params.sales_contract_id);
            const _externalAttachments = MovePurchaseOrderAttachments(params.attachments.external, false, params.sales_contract_id);

            const qryUpdateAttachments = `update purchasing.sales_contract set attachments_internal=?, attachments_external = ? where sales_contract_id = UUID_TO_BIN(?,1)`;
            await conn.query(qryUpdateAttachments, [JSON.stringify(_internalAttachments), JSON.stringify(_externalAttachments), params.sales_contract_id]);

            let statusId = null;
            if (params.save_as_draft) {
                const resStatus = await conn.query(`SELECT bin_to_uuid(status_id,1) as status_id FROM purchasing.master_purchase_order_status WHERE status_name = 'Draft';`);
                statusId = resStatus[0][0].status_id;
            } else {
                const resStatus = await conn.query(`SELECT bin_to_uuid(status_id,1) as status_id FROM purchasing.master_purchase_order_status WHERE status_name <> 'Draft' ORDER BY status_order LIMIT 1;`);
                statusId = resStatus[0][0].status_id;
            }

            await conn.query(`update purchasing.sales_contract set status_id = uuid_to_bin(?,1) where sales_contract_id = UUID_TO_BIN(?,1)`, [statusId, params.sales_contract_id]);

            const resAssignedApprovers = await conn.query(`SELECT 1 FROM purchasing.master_sc_approvers WHERE user_id = ?`, [params.entered_by]);
            let _approver_for_userid = 'defaultapproversforallusers';
            if (resAssignedApprovers[0].length > 0) {
                _approver_for_userid = params.entered_by;
            }

            // APPROVERS
            const qryApprovers = `
            update purchasing.sales_contract_approvers set date_approved = now(), approved_by ='system-cancelled' where sales_contract_id = uuid_to_bin(?,1) and date_approved is null;
            insert into purchasing.sales_contract_approvers (sales_contract_id, approver_user_id, alternate_approver_user_id,third_approver_user_id, approver_sequence)
            select uuid_to_bin(?,1), lower(a.approver_user_id), lower(a.alternate_approver_user_id), lower(a.third_approver_user_id), a.approver_order
            from purchasing.master_sc_approvers a
            where IFNULL(a.user_id, 'defaultapproversforallusers') = '${_approver_for_userid}'
            order by a.approver_order;
            select first_approver_user_ids, approver_emails from purchasing.vw_sales_contract_approval_details where sales_contract_id = uuid_to_bin(?,1);
            `;
            //select concat_ws(',', approver_user_id, alternate_approver_user_id, third_approver_user_id) as app from purchasing.sales_contract_approvers where sales_contract_id = uuid_to_bin(?,1) and date_approved is null order by approver_sequence limit 1;
            const resApprovers = await conn.query(qryApprovers, [params.sales_contract_id, params.sales_contract_id, params.sales_contract_id]);

            const resEmail = await conn.query(`call purchasing.sp_sales_contract_get_email_defaults(?)`, [params.sales_contract_id]);
            GenerateExcelPdfAndSendToApprover({
                details: params, email: resEmail[0][0][0], attachments_external: resEmail[0][0][0].attachments_external,
                attachments_internal: resEmail[0][0][0].attachments_internal, emailSentBy: params.entered_by, saveasdraft: params.save_as_draft
            });
            await conn.commit();
            await conn.release();
            response.json();
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
    GetLogsHistory: async (request, response, next) => {
        try {
            const params = request.query;

            const qry = `
            select date_format(sc.transaction_date, '%d-%b-%Y %r') as trans_date , coalesce(u.full_name, sc.transaction_by) as full_name, sc.transaction_description,
                case when sc.sales_contract_sent_mail_id is null then sc.transaction_details
                    else concat('Recipient: ', sm.recipients, '\n', 'Cc: ', sm.cc, '\nSubject: ', sm.subject, '\n\n', sm.content)  end as transaction_details,
                sm.attachments as emailattachments
            from purchasing.sales_contract_history sc
            left join purchasing.sales_contract_sent_mails sm on sc.sales_contract_sent_mail_id = sm.sales_contract_sent_mail_id
            left join archem_system.users u on sc.transaction_by = u.user_id
            where sc.sales_contract_id = UUID_TO_BIN(?,1)
            order by transaction_date desc, sales_contract_history_id desc ;
`
            const res = await db.query(qry, [params.sales_contract_id])
            response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetSalesContractDefaultEmailContent: async (request, response, next) => {
        try {
            const params = request.query;
            const path = require('path');
            const res = await db.query(`call purchasing.sp_sales_contract_get_email_defaults(?)`, [params.sales_contract_id]);

            const _newFileName = `${res[0][0].contract_number}`;
            const config = require('config');

            const scid = params.sales_contract_id;
            const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(scid);
            // console.log(_newFileName);
            const _fileAttachments = {
                new_file_uid: scid,
                extension: 'pdf',
                filename: _newFileName,
                name: `${res[0][0].contract_number}.pdf`,
                path: path.join(config.get('directory_temporary'), '/', (scid + params.approved_by.replace(' ', '_') + '.pdf'))
                // path.join(_generatedDefaultDirectory.scfiles, `/external/${scid}.pdf`)
            };

            // console.log(_fileAttachments);
            let attachments_external = res[0][0].attachments_external;
            let details = res[0][0];
            details.attachments_external = attachments_external;

            attachments_external.push(_fileAttachments);
            response.json(details);
        } catch (err) {
            next(err);
        }
    },
    GetDropDownLists: async (request, response, next) => {
        try {
            const qry = `
                select customer_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, '' as email, buyer_signatory, buyer_email from archem_master.customers where is_cancelled = false order by business_name;
                select tax_rate_id, tax_rate_name, tax_rate_value from archem_system.tax_rates order by tax_rate_name;  
                select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
                select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
                select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
                select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;  
                select uom_id, uom_name from purchasing.vw_master_uom order by uom_name;   
                select BIN_TO_UUID(currency_id,1) as currency_id, concat(currency_symbol, ' - ', currency_symbol_description) as currency_description, currency_symbol from archem_system.master_currency;
                select product_id, description from logistics.products where is_cancelled = false order by description;
                select method_id, method_name from purchasing.master_sc_method where is_cancelled = false order by method_name;
                select delivery_id, delivery_name from purchasing.master_sc_delivery where is_cancelled = false order by delivery_name;
                select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = false order by quality_name;
                select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = false order by payment_name;
                select price_uom_id, price_uom_name from purchasing.master_sc_price_uom where is_cancelled = false order by price_uom_name;
                select BIN_TO_UUID(status_id,1) as status_id, status_name from purchasing.master_purchase_order_status where is_cancelled = false order by status_name;
            `;

            const res = await db.query(qry);
            response.json({
                customers: res[0],
                taxrates: res[1],
                packaging: res[2],
                freighttypes: res[3],
                tenderofdelivery: res[4],
                haulers: res[5],
                uom: res[6],
                currency: res[7],
                products: res[8],
                methods: res[9],
                delivery: res[10],
                quality: res[11],
                payment: res[12],
                price_uom: res[13],
                status: res[14]
            });
        } catch (err) {
            next(err);
        }
    },
}