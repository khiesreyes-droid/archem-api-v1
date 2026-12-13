const Excel = require('exceljs');
const db = require('../../../database') //require('../../database');
const { ConvertToExcel, IsTrue, IsEmptyNullOrUndefined, NullIfEmpty } = require('../../../helpers/utils');
const { RemoveObjectKeys, Uuid_To_Bin, ToBitTrueOrFalse } = require('../../../utils/utils');
const { strToNumber } = require('../../../utils');


module.exports = {
  SendEmailToNonRawApprover: async ({ poid }) => {
    const qryApprovers = `
            SELECT
                bin_to_uuid(purchase_order_approver_id,1) as purchase_order_approver_uuid,
                concat_ws(',', approver_user_id, poa.alternate_approver_user_id) as approver_user_id,
                concat_ws(';', u.email, au.email) as approver_email,
                concat_ws(' / ', u.full_name, au.full_name) AS full_name 
            FROM purchasing.purchase_order_approvers poa
            INNER JOIN archem_system.users u ON poa.approver_user_id = u.user_id
            LEFT JOIN archem_system.users au ON au.user_id = poa.alternate_approver_user_id
            WHERE purchase_order_id = uuid_to_bin(?,1)
                AND date_approved IS NULL
            ORDER BY approver_sequence
            LIMIT 1;
            
            SELECT  
                    mpot.purchase_order_type_formatted,
                    po.purchase_order_no,
                    po.attachments_internal, po.attachments_external
                FROM purchasing.purchase_order_non_raw po
                INNER JOIN purchasing.master_purchase_order_type mpot on po.purchase_order_type_id = mpot.purchase_order_type_id                
                WHERE po.purchase_order_id = uuid_to_bin(?, 1);
            `

    const resApprovers = await db.query(qryApprovers, [poid, poid]);
    const approvers = resApprovers[0][0];
    const details = resApprovers[1][0];
    let attachments_internal = details.attachments_internal;
    let attachments_external = details.attachments_external;

    const _qryApproverMail = `call purchasing.sp_nonraw_get_default_email_content(?)`;
    const _approverMailDefaults = await db.query(_qryApproverMail, [poid]);
    const path = require('path');
    // console.log(_approverMailDefaults);

    let _approverBody = _approverMailDefaults[0][0].for_approval_body;
    _approverBody = _approverBody.replace(/{APPROVER NAME}/g, approvers.full_name);

    let _fileprefix = 'PO';
    const util = require('../PurchaseOrder') // require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(poid);
    const _newFileName = `${_fileprefix}_${details.purchase_order_no}`;

    // console.log(_newFileName);
    const _fileAttachments = {
      new_file_uid: poid,
      extension: 'pdf',
      filename: _newFileName,
      name: `${_fileprefix}_${details.purchase_order_no}.pdf`,
      path: path.join(_generatedDefaultDirectory.pofiles, `/external/${poid}.pdf`)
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

    // console.log(fileAttachments);

    // console.log("Send Mail To Approver - SendMail"); 
    const _mailError = await util.SendMail({
      txnId: poid,
      poNo: details.purchase_order_no,
      to: approvers.approver_email,
      cc: _approverMailDefaults[0][0].for_approval_cc,
      subject: _approverMailDefaults[0][0].for_approval_subject,
      content: _approverBody,
      sentBy: 'System',
      fileAttachments,
      approverUserId: approvers.approver_user_id,
      pageType: 'Purchase Order',
      isConfirmPO: false,
      poApproverUuId: approvers.purchase_order_approver_uuid
    });

  },
  GenerateNonRawExcelPdf: async ({
    poid, saveasdraft,
    with_signature = true,

  }) => {
    // try { 
    const path = require('path');
    const moment = require('moment');
    let workbook = new Excel.Workbook();

    const qryPO = `
                SELECT 
                    purchasing.fn_short_date(po.purchase_order_date) AS purchase_order_date,
                    mpot.purchase_order_type_formatted,
                    po.purchase_order_no, 
                    po.supplier_name, 
                    po.address, po.tin, po.representative, 
                    po.phone, po.email, po.ship_to_name, po.ship_to_address, po.ship_to_tin, 
                    po.ship_to_representative, po.ship_to_phone, scm.method_name as shipping_method_name, po.shipping_terms_name, 
                    purchasing.fn_short_date(po.date_from) AS date_from, 
                    purchasing.fn_short_date(po.date_to) AS date_to, po.payment_mode_name,
                    mc.currency_symbol, mc.is_local_currency, mat.account_type_name,
                    vt.vat_type_name AS unit_price_vat_type_name,
                    po.account_name, po.account_number, po.bank_branch, po.account_type_others, 
                    po.beneficiary_complete_name, po.beneficiary_account_number, po.beneficiary_contact_number,
                    po.beneficiary_complete_address, po.beneficiary_bank_name, po.beneficiary_bank_address_branch, po.beneficiary_others,
                    po.untaxed_amount, po.vat_amount, po.tax_rate_value, po.total,
                    po.attachments_internal, po.attachments_external,
                    ap.plant_name,
                    po.shipping_remarks, 
                    po.cif_freight,
                    po.cif_insurance,
                    po.cif_purchase_cost_net_of_vat,
                    po.cif_purchase_cost_total,
                    po.cif_total,
                    po.cif_vat_amount,
                    po.purchase_cost,
                    po.insurance,
                    po.freight
                FROM purchasing.purchase_order_non_raw po
                INNER JOIN purchasing.master_purchase_order_type mpot on po.purchase_order_type_id = mpot.purchase_order_type_id
                LEFT JOIN archem_system.master_currency mc ON po.currency_id = mc.currency_id
                LEFT JOIN logistics.master_account_type mat ON po.account_type_code = mat.account_type_code
                LEFT JOIN purchasing.master_unit_price_vat_types vt ON po.unit_price_vat_type_id = vt.vat_types_id 
                left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
                left JOIN purchasing.master_sc_method scm on scm.method_id = po.shipping_method_id
                WHERE po.purchase_order_id = uuid_to_bin(?, 1);

                select type_of_data, booking_note, description, unit, quantity, unit_price, total
                from purchasing.purchase_order_products 
                where purchase_order_id = uuid_to_bin(?, 1)
                order by purchase_order_products_id;

                select comments FROM purchasing.purchase_order_comments where purchase_order_id = uuid_to_bin(?, 1);
                select instructions FROM purchasing.purchase_order_instructions where purchase_order_id = uuid_to_bin(?, 1);

                
            `;
    const resPO = await db.query(qryPO, [poid, poid, poid, poid, poid]);

    const grid_products = resPO[1].filter(p => p.type_of_data === 'PRD');
    const grid_quality = resPO[1].filter(p => p.type_of_data === 'QLY');
    const grid_quantity = resPO[1].filter(p => p.type_of_data === 'QTY');

    const grid_comments = resPO[2];
    const grid_instructions = resPO[3];


    const details = resPO[0][0];


    const attachments_internal = resPO[0][0].attachments_internal;
    const attachments_external = resPO[0][0].attachments_external;

    const _currencySymbol = details.currency_symbol;
    const _isLocalCurrency = details.is_local_currency;
    const _account_type_name = details.account_type_name || '';
    const isRawMats = details.purchase_order_type_formatted === 'rawmaterials';

    const potemplatefile = isRawMats ? 'PurchaseOrder.xlsx' : 'PurchaseOrderNonRawJO.xlsx';
    let _template = potemplatefile
    let _worksheet = 'Purchase Order';
    const file = __dirname + `/templates/${_template}`;
    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet(_worksheet);
    const podate = moment(details.purchase_order_date, 'YYYY-MM-DD').format('MMMM DD, YYYY');

    worksheet.getCell("I4").value = podate;
    // worksheet.getCell("I5").value = details.revision_no;
    worksheet.getCell("I5").value = details.purchase_order_no;
    worksheet.getCell("I6").value = details.plant_name;
    worksheet.getCell("D12").value = details.supplier_name;
    worksheet.getCell("D13").value = details.address;
    worksheet.getCell("D15").value = details.tin;
    worksheet.getCell("D16").value = details.representative;
    worksheet.getCell("D17").value = details.phone;
    worksheet.getCell("D18").value = details.email;
    worksheet.getCell("G12").value = details.ship_to_name;
    worksheet.getCell("G13").value = details.ship_to_address;
    worksheet.getCell("G15").value = details.ship_to_tin;
    worksheet.getCell("G16").value = details.ship_to_representative;
    worksheet.getCell("G17").value = details.ship_to_phone;
    worksheet.getCell("G18").value = details.ship_to_email;
    worksheet.getCell("C21").value = details.shipping_method_name;
    worksheet.getCell("D21").value = details.shipping_terms_name;
    worksheet.getCell("E21").value = details.shipping_remarks;

    const _dfrom = moment(details.date_from, 'YYYY-MM-DD');
    const _dto = moment(details.date_to, 'YYYY-MM-DD');
    let _daterange = '';
    if (_dto.isAfter(_dfrom)) {
      if (_dto.format("MMMM") === _dfrom.format("MMMM")) {
        _daterange = _dfrom.format("MMMM DD") + '-' + _dto.format("DD, YYYY");
      } else {
        _daterange = _dfrom.format("MMM DD") + '-' + _dto.format("MMM DD, YYYY");
      }
    } else {
      _daterange = _dto.format("MMM DD, YYYY");
    }

    worksheet.getCell("F21").value = _daterange;
    worksheet.getCell("G21").value = details.payment_mode_name;

    const isCIF = ((details.shipping_terms_name || '').toUpperCase() === 'CIF');

    let _rowCounter = 26;
    if (!isRawMats) {
      _rowCounter = 24;
    }

    for (let i = 0, t = grid_products.length; i < t; i++) {
      const product = grid_products[i];

      worksheet.getCell("C" + _rowCounter).value = product.booking_note || '';
      worksheet.getCell("D" + _rowCounter).value = product.description;
      worksheet.getCell("F" + _rowCounter).value = product.unit;

      if (product.is_details !== 1 && product.is_details !== true) {
        if (product.quantity && product.quantity.toString().trim() !== '') {
          worksheet.getCell("G" + _rowCounter).value = +product.quantity;
        }

        // if (product.unit_price && product.unit_price.toString().trim() !== '') {
        if (!IsEmptyNullOrUndefined(product.unit_price)) {
          if (isNaN(product.unit_price)) {
            worksheet.getCell("H" + _rowCounter).value = product.unit_price;
          } else {
            worksheet.getCell("H" + _rowCounter).value = +product.unit_price;
          }
        } //else if (isCIF) {
        //  worksheet.getCell(`H${_rowCounter}`).value = +details.purchase_cost;
        //}

        if (!IsEmptyNullOrUndefined(product.total)) { //if (product.total && product.total.toString().trim() !== '') {
          worksheet.getCell("I" + _rowCounter).value = +product.total;
        }
        // else if (isCIF) {
        //   worksheet.getCell("I" + _rowCounter).value = +(strToNumber(product.quantity) * strToNumber(details.purchase_cost)).toFixed(2);
        // }
      } else {
        worksheet.getCell("G" + _rowCounter).value = +product.quantity;
        worksheet.getCell("H" + _rowCounter).value = +product.unit_price;
        worksheet.getCell("I" + _rowCounter).value = +product.total;
      }


      worksheet.getCell("G" + _rowCounter).numFmt = '_(* #,##0.0000_);_(* (#,##0.0000);_(* "-"??_);_(@_)';
      worksheet.getCell("H" + _rowCounter).numFmt = `_-${_currencySymbol}* #,##0.0000_-;-${_currencySymbol}* #,##0.0000_-;_-${_currencySymbol}* "-"??_-;_-@_-`; // '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
      worksheet.getCell("I" + _rowCounter).numFmt = `_-${_currencySymbol}* #,##0.00_-;-${_currencySymbol}* #,##0.00_-;_-${_currencySymbol}* "-"??_-;_-@_-`;//'_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';


      _rowCounter++;
      while ([28, 29, 30, 31].indexOf(_rowCounter) > -1) {
        _rowCounter++;
      }
      // _productsRow++;
    }

    if (isRawMats) {
      worksheet.getCell("H27").value = details.unit_price_vat_type_name;
      // let _rowQualityHeader = 32;

      _rowCounter = 38;
      // let _additionalRow = 0;
      for (let i = 0, t = grid_quality.length; i < t; i++) {
        const _quality = grid_quality[i];
        worksheet.getCell("C" + _rowCounter).value = _quality.description;
        _rowCounter++;
        if (_rowCounter > 48) break;
      }

      _rowCounter = 50
      for (let i = 0, t = grid_quantity.length; i < t; i++) {
        const _quantity = grid_quantity[i];
        worksheet.getCell("C" + _rowCounter).value = _quantity.description;
        _rowCounter++;
        if (_rowCounter > 60) break;
      }
    }

    if (_isLocalCurrency === 1 || _isLocalCurrency === true) {
      worksheet.getCell("C62").value = "Account Name:";
      worksheet.getCell("C63").value = "Account Number:";
      worksheet.getCell("C64").value = "Bank & Branch:";
      worksheet.getCell("C65").value = "Account Type:";
      worksheet.getCell("C66").value = "Others:";

      worksheet.getCell("D62").value = details.account_name;
      worksheet.getCell("D63").value = details.account_number;
      worksheet.getCell("D64").value = details.bank_branch;
      worksheet.getCell("D65").value = _account_type_name; // details.account_type_code;
      worksheet.getCell("D66").value = details.account_type_others;

    } else {
      worksheet.getCell("C62").value = "Complete Name:";
      worksheet.getCell("C63").value = "Account Number:";
      worksheet.getCell("C64").value = "Contact Number:";
      worksheet.getCell("C65").value = "Complete Address:";
      worksheet.getCell("C66").value = "Bank Name:";
      worksheet.getCell("C67").value = "Bank Addr./Branch:";
      worksheet.getCell("C68").value = "Others:";

      worksheet.getCell("D62").value = details.beneficiary_complete_name;
      worksheet.getCell("D63").value = details.beneficiary_account_number;
      worksheet.getCell("D64").value = details.beneficiary_contact_number;
      worksheet.getCell("D65").value = details.beneficiary_complete_address;
      worksheet.getCell("D66").value = details.beneficiary_bank_name;
      worksheet.getCell("D67").value = details.beneficiary_bank_address_branch;
      worksheet.getCell("D68").value = details.beneficiary_others;
    }

    _rowCounter = 71;
    for (let i = 0, t = grid_comments.length; i < t; i++) {
      const comment = grid_comments[i];
      worksheet.getCell("C" + _rowCounter).value = comment.comments;
      _rowCounter++;
      if (_rowCounter > 76) break;
    }

    _rowCounter = 79;
    for (let i = 0, t = grid_instructions.length; i < t; i++) {
      const inst = grid_instructions[i];
      worksheet.getCell("C" + _rowCounter).value = inst.instructions;
      _rowCounter++;
      if (_rowCounter > 84) break;
    }
    const _tax = (details.tax_rate_value / 100);

    if ((details.shipping_terms_name || '').toUpperCase() === 'CIF') {
      worksheet.getCell("H62").value = "Insurance";
      worksheet.getCell("H63").value = "Freight";
      worksheet.getCell("I62").value = +strToNumber(details.insurance)
      worksheet.getCell("I63").value = +strToNumber(details.freight)

      worksheet.getCell("I70").value = +details.cif_purchase_cost_net_of_vat; // /  +_net_of_vat;
      worksheet.getCell("I71").value = +_tax;
      worksheet.getCell("I72").value = +details.cif_vat_amount; // +_vat_amount;  
      worksheet.getCell("I74").value = +details.cif_total; // +(+(_net_of_vat) + +(_vat_amount));
    } else {

      worksheet.getCell("I70").value = details.untaxed_amount; // /  +_net_of_vat;
      worksheet.getCell("I71").value = +_tax;
      worksheet.getCell("I72").value = +details.vat_amount; // +_vat_amount;  
      worksheet.getCell("I74").value = details.total; // +(+(_net_of_vat) + +(_vat_amount));
    }

    ////${_currencySymbol}

    //_currencySymbol
    let _accountingFormula = `_-"${_currencySymbol}"* #,##0.00_-;-"${_currencySymbol}"* #,##0.00_-;_-"${_currencySymbol}"* "-"??_-;_-@_-`;
    // if (_currencySymbol === '$') {
    //     _accountingFormula = `_-[$${_currencySymbol}-en-US]* #,##0.00_ ;_-[$${_currencySymbol}-en-US]* -#,##0.00 ;_-[$${_currencySymbol}-en-US]* "-"??_ ;_-@_`;
    // } else if (_currencySymbol === '$') {
    //     _accountingFormula = `_-[$${_currencySymbol}-en-PH]* #,##0.00_-;-[$${_currencySymbol}-en-PH]* #,##0.00_-;_-[$${_currencySymbol}-en-PH]* "-"??_-;_-@_-`;
    // } else {
    //     _accountingFormula = `_-[$${_currencySymbol}-en-PH]* #,##0.00_-;-[$${_currencySymbol}-en-PH]* #,##0.00_-;_-[$${_currencySymbol}-en-PH]* "-"??_-;_-@_-`;
    // }

    for (let i = 70; i < 75; i++) {
      if (i === 71) continue;
      worksheet.getCell("I" + i).numFmt = _accountingFormula; //`_-[$${_currencySymbol}-en-PH]* #,##0.00_-;-[$${_currencySymbol}-en-PH]* #,##0.00_-;_-[$${_currencySymbol}-en-PH]* "-"??_-;_-@_-`;// '_-[$₱-en-PH]* #,##0.00_-;-[$₱-en-PH]* #,##0.00_-;_-[$₱-en-PH]* "-"??_-;_-@_-';                
    }

    const util = require('../PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(poid);

    const fs = require('fs');

    const _dirToMake = path.join(path.join(_generatedDefaultDirectory.pofiles, `/external`));

    fs.mkdirSync(_dirToMake, { recursive: true });

    const noSigFilename = IsTrue(with_signature) ? '' : '_nosign'
    const newFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${poid}${noSigFilename}.xlsx`);
    const newPdfFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${poid}${noSigFilename}.pdf`);
    const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);

    // add image to workbook by filename
    const imageId1 = workbook.addImage({
      filename: archemLogo,
      extension: 'png',
    });
    // insert an image over part of B2:D6
    worksheet.addImage(imageId1, {
      tl: { col: 1.2, row: 2.5 },
      // br: { col: 2.5, row: 5.5 },
      ext: { width: 109, height: 103 },
      editAs: 'absolute'
    });

    await workbook.xlsx.writeFile(newFileName);
    await ConvertToExcel(newFileName, newPdfFileName);
    // MOVE INTERNAL FILES TO POFILES DIRECTORY

    // if (!saveasdraft) {
    //     SendEmailToApprover(_poid, 
    //         approvers.approver_user_id, 
    //         approvers.approver_full_name,
    //         approvers.approver_email,
    //          details.purchase_order_no, 
    //          details.purchase_order_type_formatted, 
    //          approvers.purchase_order_approver_id, 
    //          attachments_internal, attachments_external);
    // }
    // console.log('email sent to approver');
    // } catch (err) {
    //     console.log(err);
    // }
  },
}