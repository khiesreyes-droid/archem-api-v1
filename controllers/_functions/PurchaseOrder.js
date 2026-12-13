const Excel = require('exceljs');
const db = require('../../database');
const { ConvertToExcel, IsTrue, IsEmptyNullOrUndefined, NullIfEmpty } = require('../../helpers/utils');
const { RemoveObjectKeys, Uuid_To_Bin, ToBitTrueOrFalse } = require('../../utils/utils');
const { GenerateNonRawExcelPdf } = require('./purchase-contract/nonrawmats');
const { strToNumber } = require('../../utils');

const SIGNATURE_SETTINGS_TYPE = {
  PURCHASE_ORDER: 'purchasing_po',
  SALES_ORDER: 'purchasing_so'
}

module.exports = {
  LogToHistory: async ({ conn, sales_contract_id, noa_uuid, transaction_by, transaction_description, transaction_details = null }) => {
    const qry = `
            insert into purchasing.purchase_order_history 
                (transaction_date, purchase_order_id, noa_uuid, 
                transaction_by, transaction_description, transaction_details)
            values (now(), uuid_to_bin(?,1), uuid_to_bin(?,1), ?, ?, ?)
            `;
    await conn.query(qry, [sales_contract_id, noa_uuid, transaction_by, transaction_description, transaction_details]);
  },
  ChangeStatus: async ({ conn, noa_uuid, status_name }) => {
    const qry = `
            SELECT NULL INTO @status_id;
            SELECT status_id into @status_id FROM purchasing.master_purchase_order_status WHERE status_name = ?;
            UPDATE purchasing.purchase_order_noa set status_id = @status_id where noa_uuid = uuid_to_bin(?,1);
            `;

    await conn.query(qry, [status_name, noa_uuid]);

  },
  SavePurchaseContractAtlFields: async ({ conn, purchase_order_id, atl_rules_uuid }) => {

    await conn.query(`delete from purchasing.purchase_contract_atl_fields where purchase_order_id = uuid_to_bin(?,1)`, [purchase_order_id]);
    const qry = `                
        INSERT INTO purchasing.purchase_contract_atl_fields 
            (purchase_order_id, fields_in_atl_uuid, value_same_with_fields_in_atl_uuid, atl_field_name, value_same_with_fields_in_atl_name, 
                atl_field_uom_id, value_same_with_fields_in_atl_uom_id)
        SELECT 
            uuid_to_bin('${purchase_order_id}',1),
            b.fields_in_atl_uuid, 
            b.value_same_with_fields_in_atl_uuid,
            f.atl_field_name,
            f2.atl_field_name AS same,
            b.fields_in_atl_uuid_uom_id,
            b.value_same_with_fields_in_atl_uuid_uom_id 
        FROM purchasing.master_purchase_contract_fields_in_atl_rules  a 
        inner join purchasing.master_purchase_contract_fields_in_atl_rules_details b ON a.atl_rules_uuid = b.atl_rules_uuid
        INNER JOIN purchasing.master_purchase_contract_fields_in_atl f ON b.fields_in_atl_uuid = f.fields_in_atl_uuid
        LEFT JOIN purchasing.master_purchase_contract_fields_in_atl f2 ON b.value_same_with_fields_in_atl_uuid = f2.fields_in_atl_uuid
        WHERE a.atl_rules_uuid = uuid_to_bin(?,1);
        `;

    await conn.query(qry, [atl_rules_uuid]);
  },
  SavePurchaseContractNOA: async ({ conn, details, notice_of_awards, purchase_order_id, saveAsDraft }) => {
    const uuid = require('uuid');
    const util = require('./PurchaseOrder');
    const sql = require('../../sql-query-generator');
    const moment = require('moment');

    for (let i = 0, t = notice_of_awards.length; i < t; i++) {
      let noa = notice_of_awards[i];

      let noa_details = RemoveObjectKeys(noa, ['attachments', 'status_name', 'total_pending_approval', 'grid_comments', 'grid_instructions', 'grid_quality', 'grid_quantity', 'raw_materials_quality']);
      const __noa_uuid = uuid.validate(noa_details.noa_uuid) ? noa_details.noa_uuid : await util.GenerateUuid({ conn });
      const _internalAttachments = await util.MovePurchaseOrderAttachments({ files: noa.attachments.internal, isInternal: true, txnid: purchase_order_id, noa_uuid: __noa_uuid, purchase_order_date: noa_details.purchase_order_date });
      const _externalAttachments = await util.MovePurchaseOrderAttachments({ files: noa.attachments.external, isInternal: false, txnid: purchase_order_id, noa_uuid: __noa_uuid, purchase_order_date: noa_details.purchase_order_date });

      notice_of_awards[i].noa_uuid = __noa_uuid;
      noa_details.attachments_internal = JSON.stringify(_internalAttachments);
      noa_details.attachments_external = JSON.stringify(_externalAttachments);

      // SET TO NULL IF EMPTY
      ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => details[field] = NullIfEmpty(details[field]));

      if (!IsEmptyNullOrUndefined(noa_details.hauler_company_id)) {
        noa_details.hauler_company_id = JSON.stringify(!Array.isArray(noa_details.hauler_company_id) ? noa_details.hauler_company_id.split(',') : noa_details.hauler_company_id);
      }

      noa_details.purchase_order_id = '';
      noa_details.noa_uuid = __noa_uuid;
      if (noa?.status_name !== 'Temporary Contract') {
        noa_details.status_id = await util.GetStatusId({ conn, saveAsDraft });
      }

      let skipNoa = false;
      // TODO: ONLY SAVE NOA IF STATUS IS DRAFT OTHERWISE SKIP
      skipNoa = (['Final'].indexOf(noa?.status_name || '') > -1);
      if (!skipNoa) {
        const qryNOA = sql.replaceInto('purchasing.purchase_order_noa', noa_details, {
          noa_uuid: `uuid_to_bin('${__noa_uuid}',1)`,
          purchase_order_id: `uuid_to_bin('${purchase_order_id}',1)`,
          status_id: `UUID_TO_BIN('${NullIfEmpty(noa_details.status_id)}', 1)`,
          // shipping_method_id: Uuid_To_Bin(noa_details.shipping_method_id),// `UUID_TO_BIN('${NullIfEmpty(details.shipping_method_id)}', 1)`,
          // shipping_terms_id: Uuid_To_Bin(noa_details.shipping_terms_id), //`UUID_TO_BIN('${NullIfEmpty(details.shipping_terms_id)}', 1)`,
          // payment_mode_id: Uuid_To_Bin(noa_details.payment_mode_id), //`UUID_TO_BIN('${NullIfEmpty(details.payment_mode_id)}', 1)`
          currency_id: Uuid_To_Bin(noa_details.currency_id), //`UUID_TO_BIN('${NullIfEmpty(details.currency_id)}', 1)`,
          unit_price_vat_type_id: Uuid_To_Bin(noa_details.unit_price_vat_type_id), //`UUID_TO_BIN('${NullIfEmpty(details.unit_price_vat_type_id)}', 1)`,
          hauling_rate_type_uuid: Uuid_To_Bin(noa_details.hauling_rate_type_uuid),
          is_local_currency: ToBitTrueOrFalse(noa_details.is_local_currency),
        });

        await conn.query(qryNOA.text, qryNOA.values);

        await util.SaveGridsRawMats({
          conn,
          noa_uuid: __noa_uuid,
          gridQuantity: noa.grid_quantity || [],
          gridQuality: noa.grid_quality || [],
          gridComments: noa.grid_comments || [],
          gridInstructions: noa.grid_instructions || [],
          gridRawMatsQualities: noa.raw_materials_quality || []
        });
      }
    }

    // await SaveGrids({ conn, poid: __purchase_order_id, gridProducts: grid_products || [], gridQuantity: grid_quantity || [], gridQuality: grid_quality || [], gridComments: grid_comments || [], gridInstructions: grid_other_instruction || [] });
    const qryUpdateOrderNumber = `
        UPDATE purchasing.purchase_order_noa a
        INNER JOIN (
            SELECT noa_uuid, noa_uuid_text,  ROW_NUMBER() OVER(ORDER BY purchase_order_date) - 1 AS new_sub_order_no 
            FROM purchasing.purchase_order_noa 
            WHERE purchase_order_id = uuid_to_bin(?,1)
        ) b ON a.noa_uuid = b.noa_uuid
        set a.sub_order_no = b.new_sub_order_no`;

    await conn.query(qryUpdateOrderNumber, [purchase_order_id]);

    return notice_of_awards.reduce((a, b) => (moment(a.purchase_order_date).isAfter(moment(b.purchase_order_date)) ? a : b));
  },
  UpdatePurchaseOrderNo: async ({ conn, details, isEditing, purchase_order_id }) => {
    let purchase_order_no = details.purchase_order_no;

    if (!isEditing) {
      // insert zero as the first sequence of the month, ignore if there is already a record for the month 
      let qry = `INSERT IGNORE INTO purchasing.purchase_order_master_sequence (year, sequence_id) VALUES (date_format(now(), '%Y'), 0);`;
      await conn.query(qry);

      qry = `
            UPDATE purchasing.purchase_order_master_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE year = date_format(now(), '%Y');
            SELECT concat(date_format(now(), '%m%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @purchase_order_no;
            UPDATE purchasing.purchase_order SET purchase_order_no = @purchase_order_no WHERE purchase_order_id = uuid_to_bin(?,1);
            SELECT @purchase_order_no as purchase_order_no;
            SELECT @purchase_order_no := null;`;

      const resPurchaseOrder = await conn.query(qry, [purchase_order_id]);
      purchase_order_no = resPurchaseOrder[0][3][0].purchase_order_no
    }

    return purchase_order_no;
  },
  GenerateNewPurchaseOrderNo: async ({ conn, details, isEditing }) => {
    if (!isEditing) {
      const qryContractNo = `
                UPDATE purchasing.sales_contract_master_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE prefix = 'PO';
                SELECT CONCAT('PO', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @purchase_order_no;
                SELECT @purchase_order_no as purchase_order_no;
                SELECT @purchase_order_no := null;
            `;
      const resContractNo = await conn.query(qryContractNo);
      return resContractNo[0][2][0].purchase_order_no;
    }

    return details.purchase_order_no;
  },
  SavePurchaseContract: async ({ conn, details, detailsParam, purchase_order_id }) => {
    const sql = require('../../sql-query-generator');  //('../../../sql-query-generator');
    const qryPO = sql.replaceInto('purchasing.purchase_order', details, {
      purchase_order_id: Uuid_To_Bin(purchase_order_id), // `uuid_to_bin('${__purchase_order_id}',1)`,
      shipping_method_id: Uuid_To_Bin(details.shipping_method_id),// `UUID_TO_BIN('${NullIfEmpty(details.shipping_method_id)}', 1)`,
      shipping_terms_id: Uuid_To_Bin(details.shipping_terms_id), //`UUID_TO_BIN('${NullIfEmpty(details.shipping_terms_id)}', 1)`,
      payment_mode_id: Uuid_To_Bin(details.payment_mode_id), //`UUID_TO_BIN('${NullIfEmpty(details.payment_mode_id)}', 1)`, 
      purchase_order_type_id: Uuid_To_Bin(details.purchase_order_type_id), //`UUID_TO_BIN('${NullIfEmpty(po_details.purchase_order_type_id)}', 1)`,
      plant_uuid: Uuid_To_Bin(detailsParam.plant_uuid), //`UUID_TO_BIN('${NullIfEmpty(po_details.plant_uuid)}', 1)`,
      atl_rules_uuid: Uuid_To_Bin(details.atl_rules_uuid),
      purchase_type_uuid: Uuid_To_Bin(details.purchase_type_uuid),
      quantity_basis_for_billing_uuid: Uuid_To_Bin(details.quantity_basis_for_billing_uuid),
      delivery_mode_uuid: Uuid_To_Bin(details.delivery_mode_uuid),
      date_entered: 'now()'
    });

    await conn.query(qryPO.text, qryPO.values);
  },
  SetEmptyToNullBeforeSaving: async ({ details }) => {
    ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => details[field] = NullIfEmpty(details[field]));
    return details;
  },
  CleanPurchaseOrderKeys: async ({ details }) => {
    return RemoveObjectKeys(details, ['is_rawmats', 'currency_id', 'currency_symbol', 'unit_price_vat_type_id', 'type_of_order', 'total_pending_approval', 'save_as_draft', 'save_trade_position', 'total_formatted', 'notice_of_awards', 'status_name']);
  },
  GetNoaSignedPdf: async ({ noa_uuid }) => {
    const qry = `
        select archem_signed_pdf_path from purchasing.purchase_order_noa where noa_uuid = uuid_to_bin(?,1);
        `;
    const res = await db.query(qry, [noa_uuid]);
    return res[0].archem_signed_pdf_path
  },
  GetMergedSignedPdf: async ({ purchase_order_id }) => {
    const qry = `
        SELECT po.pdf_merged_path, noa.archem_signed_pdf_path, po.for_notice_of_awards 
        from purchasing.purchase_order po
        inner JOIN purchasing.purchase_order_noa noa ON po.purchase_order_id = noa.purchase_order_id AND noa.sub_order_no = 0
        where po.purchase_order_id = uuid_to_bin(?,1);
        select archem_signed_pdf_path from purchasing.purchase_order_noa noa INNER JOIN purchasing.master_purchase_order_status s on s.status_id = noa.status_id where purchase_order_id = uuid_to_bin(?,1) and archem_signed_pdf_path is NOT NULL AND s.is_signed_pdf_ready = 1;
        select noa_uuid_text as noa_uuid from purchasing.purchase_order_noa where purchase_order_id = uuid_to_bin(?,1) order by sub_order_no limit 1;
                    `;
    const resMergedPath = await db.query(qry, [purchase_order_id, purchase_order_id, purchase_order_id]);
    let mergedPdfFile = resMergedPath[0][0].pdf_merged_path;
    if (!IsTrue(resMergedPath[0][0].for_notice_of_awards)) {
      return resMergedPath[0][0].archem_signed_pdf_path;
    }

    if (IsEmptyNullOrUndefined(mergedPdfFile)) {
      const PDFDocument = require('pdf-lib').PDFDocument;
      const fs = require('fs');

      let pdfsToMerge = [];
      for (let i = 0, t = resMergedPath[1].length; i < t; i++) {
        const pdfPath = resMergedPath[1][i].archem_signed_pdf_path;
        const pdfBuffer = fs.readFileSync(pdfPath);
        pdfsToMerge.push(pdfBuffer);
      }

      const mergedPdf = await PDFDocument.create();
      for (const pdfBytes of pdfsToMerge) {
        const pdf = await PDFDocument.load(pdfBytes);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((page) => {
          mergedPdf.addPage(page);
        });
      }

      const buf = await mergedPdf.save();

      const util = require('./PurchaseOrder');
      const path = require('path');
      const _dir = await util.GetDefaultAttachmentsDirectory(purchase_order_id, '', resMergedPath[2][0].noa_uuid);
      mergedPdfFile = path.join(_dir.mergedPdfDirectory, '/', `${purchase_order_id}_merged.pdf`);
      await fs.writeFileSync(mergedPdfFile, buf);
    }

    return mergedPdfFile;
  },
  GetEmailToSupplierDetails: async ({ purchase_order_id, noa_uuid, isForApprover = false }) => {


    let qryDetails = `  
        SELECT 
            po.purchase_order_id_text,
            noa.noa_uuid_text,
            concat(po.purchase_order_no, case when noa.sub_order_no = 0 then '' else concat('-', noa.sub_order_no) end) 'PURCHASE_ORDER_NO',
            prd.name AS 'PRODUCT',
            mc.currency_symbol AS 'CURRENCY',
            po.ship_to_name AS 'CUSTOMER',
            po.ship_to_representative AS 'CUSTOMER_REPRESENTATIVE',
            po.supplier_name as 'SUPPLIER',
            FORMAT(noa.quantity, 0) AS 'QUANTITY',
            po.representative AS 'SUPPLIER_REPRESENTATIVE',
            FORMAT(noa.quantity_total,2) AS 'TOTAL',
            DATE_FORMAT(noa.purchase_order_date, '%M %e, %Y') AS 'PURCHASE_ORDER_DATE',
            UPPER(u.abbreviation) as 'UOM',
            FORMAT(noa.unit_price,2) AS 'UNIT_PRICE',
            noa.date_range AS 'SHIPPING_DATE_RANGE',
            'Archemicals Corp' AS 'COMPANY_NAME',
            us.full_name AS 'PREPARED_BY',
            app.first_approvers as 'APPROVER_NAME',
            noa.temp_pdf_path,
            noa.attachments_external,
            noa.attachments_internal,
            app.first_approvers,
            app.first_approvers_emails,
            app.purchase_order_approver_id,
            po.ship_to_email as email,
            format(noa.purchase_cost, 0) as 'PURCHASE_COST',
            format(noa.insurance, 0) as 'INSURANCE',
            format(noa.freight, 0) as 'FREIGHT',
            FORMAT( round(noa.quantity * noa.purchase_cost, 2) + coalesce(noa.insurance, 0) + coalesce(noa.freight, 0)  , 0)  as 'TOTAL_CIF',
            noa.shipping_terms_name,
            po.for_notice_of_awards as is_noa,
            case when po.for_notice_of_awards = 0 and noa.sub_order_no = 0 then ' - NEW ORDER'
                 else ''
            end as email_subject_additional,
            case when po.for_notice_of_awards = 1 and noa.sub_order_no = 0 then 'NOA - NEW ORDER'
                 when po.for_notice_of_awards = 1 and noa.sub_order_no > 0 then 'NOA - PRICING'
                 else ''
            end as 'NOA_DETAILS'
        from purchasing.purchase_order po 
        inner JOIN purchasing.purchase_order_noa noa on po.purchase_order_id = noa.purchase_order_id
        INNER JOIN logistics.vw_products_raw_materials prd ON po.product_id = prd.product_id
        INNER JOIN archem_system.master_currency mc ON noa.currency_id = mc.currency_id
        INNER JOIN purchasing.vw_master_uom u ON u.uom_id = po.uom_id
        LEFT JOIN archem_system.users us ON us.user_id = po.entered_by
        LEFT JOIN purchasing.vw_purchase_order_approval_details app ON app.purchase_order_id = po.purchase_order_id
        WHERE noa.noa_uuid = uuid_to_bin(?,1)
        `;

    let qryParams = [noa_uuid];
    const resDetails = await db.query(qryDetails, qryParams);

    let qry = `
            SELECT settings_value as email_body FROM purchasing.settings WHERE settings_name = 'po_mail_supplier_raw_materials_body'; 
            SELECT settings_value as email_cc FROM purchasing.settings WHERE settings_name = 'po_mail_supplier_raw_materials_cc'; 
            SELECT settings_value as email_subject FROM purchasing.settings WHERE settings_name = 'po_mail_supplier_raw_materials_subject';
        `;

    if (isForApprover) {
      qry = `
                SELECT settings_value as email_body FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_body'; 
                SELECT settings_value as email_cc FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_cc'; 
                SELECT settings_value as email_subject FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_subject';
            `;
    }


    if ((resDetails[0].shipping_terms_name || '').toUpperCase() === 'CIF' && isForApprover) {
      qry = `
      SELECT settings_value as email_body FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_cif_body'; 
      SELECT settings_value as email_cc FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_cif_cc'; 
      SELECT settings_value as email_subject FROM purchasing.settings WHERE settings_name = 'po_mail_approver_raw_materials_cif_subject';
      `
    }

    const resEmail = await db.query(qry);

    const handlebars = require('handlebars');
    let email_body = resEmail[0][0].email_body;
    let email_subject = resEmail[2][0].email_subject;
    let emailDetails = resDetails[0];


    const fields = ['APPROVER NAME', 'ACKNOWLEDGE RECEIPT', 'COMPANY NAME', 'CURRENCY', 'CUSTOMER', 'CUSTOMER REPRESENTATIVE', 'PREPARED BY', 'PRODUCT', 'PURCHASE ORDER DATE', 'PURCHASE ORDER NO', 'QUANTITY', 'REVISION NO', 'SHIPPING DATE RANGE', 'SUPPLIER', 'SUPPLIER REPRESENTATIVE', 'TOTAL', 'UNIT PRICE', 'UOM', 'TOTAL CIF', 'PURCHASE COST', 'INSURANCE', 'FREIGHT', 'NOA DETAILS'];

    if (emailDetails.email_subject_additional === ' - NEW ORDER') {
      email_body = email_body.replace(/NOA: {NOA DETAILS}/g, 'NEW ORDER');
      email_body = email_body.replace(/NOA:&nbsp;<\/span>{NOA DETAILS}/g, 'NEW ORDER');
    }

    if (!IsTrue(emailDetails.is_noa)) {
      email_subject = email_subject.replace(/ - {NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/- {NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/-{NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/{NOA DETAILS}/g, '');

      email_body = email_body.replace(/     NOA: {NOA DETAILS}/g, '');
      email_body = email_body.replace(/NOA: {NOA DETAILS}/g, '');
      email_body = email_body.replace(/{NOA DETAILS}/g, '');
      email_body = email_body.replace(/NOA:/g, '');
    }

    email_subject += emailDetails.email_subject_additional;
    // if (emailDetails.email_subject_additional === ' - NEW ORDER') {
    //   email_subject = email_subject.replace(/FOR APPROVAL/g, 'NEW ORDER - FOR APPROVAL')
    // }

    for (let field of fields) {
      let _search = `{${field}}`;
      let _replace = `{{{${field.replace(/ /g, '_')}}}}`;

      email_body = email_body.replace(new RegExp(_search, "g"), _replace);
      email_subject = email_subject.replace(new RegExp(_search, "g"), _replace);
    }
    let template = handlebars.compile(email_body);
    let templateSubject = handlebars.compile(email_subject);

    const config = require('config');

    let hrefUrl = `${config.get('archemurl')}purchaseorder/confirmreceipt/${purchase_order_id.replace(/-/g, '')}`
    if (!IsEmptyNullOrUndefined(noa_uuid)) {
      hrefUrl += `/${noa_uuid.replace(/-/g, '')}`
    }

    emailDetails['ACKNOWLEDGE_RECEIPT'] = `<div style="margin: 32px 0px 32px 0px; text-align: center;">
        <a style="margin-right: 10px; background-color: #288CF4; padding: 8px 16px 8px 16px; text-decoration: none; color: #fff; border-radius: 0px; font-size:13px;" 
            href="${hrefUrl}">
            ACKNOWLEDGE RECEIPT
        </a> 
    </div>`;

    return {
      body: template(emailDetails),
      cc: resEmail[1][0].email_cc,
      purchase_order_no: resDetails[0].PURCHASE_ORDER_NO,
      email: resDetails[0].email,
      ship_to_email: resDetails[0].email,
      subject: templateSubject(resDetails[0]),
      attachments_internal: resDetails[0].attachments_internal,
      attachments_external: resDetails[0].attachments_external,
      archem_signed_pdf_path: resDetails[0].archem_signed_pdf_path,
      temp_pdf_path: resDetails[0].temp_pdf_path,
      first_approvers: resDetails[0].first_approvers,
      first_approvers_emails: resDetails[0].first_approvers_emails,
      purchase_order_approver_id: resDetails[0].purchase_order_approver_id
    }
  },
  ReGenerateNonRawExcelToPdf: async ({ purchase_order_id, is_force = false }) => {
    // const res = await db.query(`SELECT mpos.status_name FROM purchasing.purchase_order po INNER JOIN purchasing.master_purchase_order_status mpos ON po.status_id = mpos.status_id where po.purchase_order_id = uuid_to_bin(?,1)`, [purchase_order_id])
    // if (!is_force && ['For Archem Final Verification', 'For Supplier Acknowledgement', 'Final'].indexOf(res[0].status_name) > -1) {
    //     return false;
    // }

    const util = require('./PurchaseOrder');
    await GenerateNonRawExcelPdf({ poid: purchase_order_id, saveasdraft: false }); //util.GenerateExcelPdf({ poid: purchase_order_id })

    const resApprovedBy = await db.query(`SELECT approved_by from purchasing.purchase_order_approvers poa WHERE poa.purchase_order_id = uuid_to_bin(?,1) and date_approved is NOT NULL ORDER BY poa.date_approved DESC limit 1;`, [purchase_order_id]);
    const approvedBy = resApprovedBy[0].approved_by;
    const signed_path = await util.GetNonRawPurchaseOrderPdfFile({ uuid: purchase_order_id, attach_signature: true, approver_user_id: approvedBy });
    await util.MoveSignedPdfToExternal({ signed_pdf_path: signed_path, uuid: purchase_order_id });
    return true;
  },
  ReGenerateExcelToPdf: async ({ purchase_order_id, is_force = false }) => {
    // const res = await db.query(`SELECT mpos.status_name FROM purchasing.purchase_order po INNER JOIN purchasing.master_purchase_order_status mpos ON po.status_id = mpos.status_id where po.purchase_order_id = uuid_to_bin(?,1)`, [purchase_order_id])
    // if (!is_force && ['For Archem Final Verification', 'For Supplier Acknowledgement', 'Final'].indexOf(res[0].status_name) > -1) {
    //     return false;
    // }

    const util = require('./PurchaseOrder');
    await util.GenerateExcelPdf({ poid: purchase_order_id })

    const resApprovedBy = await db.query(`SELECT approved_by from purchasing.purchase_order_approvers poa WHERE poa.purchase_order_id = uuid_to_bin(?,1) and date_approved is NOT NULL ORDER BY poa.date_approved DESC limit 1;`, [purchase_order_id]);
    const approvedBy = resApprovedBy[0].approved_by;
    const signed_path = await util.GetPurchaseOrderPdfFile({ uuid: purchase_order_id, attach_signature: true, approver_user_id: approvedBy });
    await util.MoveSignedPdfToExternal({ signed_pdf_path: signed_path, uuid: purchase_order_id });
    return true;
  },
  MoveSignedPdfToExternal: async ({ signed_pdf_path, uuid, noa_uuid }) => {
    const path = require('path');
    const fs = require('fs');
    const config = require('config');

    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, '', noa_uuid);

    let _signedPdfMainFolder = '';
    if (fs.existsSync(signed_pdf_path)) {
      _signedPdfMainFolder = path.join(_generatedDefaultDirectory.pofiles, '/external/', `${IsEmptyNullOrUndefined(noa_uuid) ? uuid : noa_uuid}.pdf`);
      await fs.copyFileSync(signed_pdf_path, _signedPdfMainFolder);
    } else {
      throw new Error('The signed PDF could not be found and regenerated. Please refresh the page to regenerate the signed PDF.');
    }

    return _signedPdfMainFolder;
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
  AttachDigitalSignature: async (worksheet, workbook, userid, settingstype) => {
    const path = require('path');
    const qry = `select digital_signature_id , b.top_cell, b.bottom_cell, b.is_stretch
            from archem_system.users a
            left join archem_system.user_signature_settings b on a.user_id = b.user_id
            where a.user_id = ? and app_name = ?`;
    const res = await db.query(qry, [userid, settingstype]);

    // await attach(res[0]);
    if (res.length === 0) { return; }
    const settings = res[0];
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

    const _topcell = worksheet.getCell(settings.top_cell);
    if (settings.is_stretch) {
      // _bottomcell = worksheet.getCell(settings.bottom_cell);
      worksheet.addImage(imageId1, `${settings.top_cell}:${settings.bottom_cell}`);
    } else {
      worksheet.addImage(imageId1, {
        tl: { col: (_topcell.col - 1), row: _topcell.row - 1 },
        ext: { width: dimensions.width, height: dimensions.height },
        editAs: 'absolute'
      });
    }

  },
  GetNonRawPdfFile: async ({ uuid, noa_uuid, attach_signature = false, approver_user_id }) => {
    const config = require('config');
    const path = require('path');
    // const extension = isExcel ? '.xlsx' : '.pdf'; 
    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, '', noa_uuid);

    const qryApprover = `
            select full_name from archem_system.users where user_id = ?;
            select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype 
            from purchasing.purchase_order_non_raw 
            where purchase_order_id = uuid_to_bin(?,1);
        `;
    const resApp = await db.query(qryApprover, [approver_user_id, uuid]);


    let workbook = new Excel.Workbook();
    const _pagetype = resApp[1][0].pagetype;
    let _worksheet = 'Purchase Order';

    const file = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.xlsx`);
    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet(_worksheet);
    worksheet.getCell('D90').value = resApp[0][0].full_name;
    await util.AttachDigitalSignature(worksheet, workbook, approver_user_id, SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER);


    const { v4: uuidv4 } = require('uuid')
    // const _newname = uuidv4();
    const _newFilePreview = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
    const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.pdf'));
    await workbook.xlsx.writeFile(_newFilePreview);
    await util.ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

    return _newFilePreviewPDF;

  },
  GetNonRawPurchaseOrderPdfFile: async ({ uuid, noa_uuid, attach_signature = false, approver_user_id }) => {
    const config = require('config');
    const path = require('path');
    // const extension = isExcel ? '.xlsx' : '.pdf'; 
    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, '', noa_uuid);

    const qryApprover = `
            select full_name from archem_system.users where user_id = ?;
            select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype from purchasing.purchase_order_non_raw where purchase_order_id = uuid_to_bin(?,1);
        `;
    const resApp = await db.query(qryApprover, [approver_user_id, uuid]);
    if (noa_uuid === undefined) {
      // // const qryApprover = `
      // //     select full_name from archem_system.users where user_id = ?;
      // //     select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);
      // // `;
      // // const resApp = await db.query(qryApprover, [approver_user_id, uuid]);

      let workbook = new Excel.Workbook();
      const _pagetype = resApp[1][0].pagetype;
      let _worksheet = 'Purchase Order';

      const file = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.xlsx`);
      workbook = await workbook.xlsx.readFile(file);
      let worksheet = workbook.getWorksheet(_worksheet);
      worksheet.getCell('D90').value = resApp[0][0].full_name;
      await util.AttachDigitalSignature(worksheet, workbook, approver_user_id, SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER);


      const { v4: uuidv4 } = require('uuid')
      // const _newname = uuidv4();
      const _newFilePreview = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
      const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.pdf'));
      await workbook.xlsx.writeFile(_newFilePreview);
      await util.ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

      return _newFilePreviewPDF;
    } else {
      const replaceExt = require('replace-ext');
      const fs = require('fs');

      const resTempPath = await db.query(`select temp_pdf_path from purchasing.purchase_order_noa where noa_uuid = uuid_to_bin(?,1)`, [noa_uuid]);
      let file = resTempPath[0].temp_pdf_path;
      file = replaceExt(file, '.xlsx');
      if (!fs.existsSync(file)) {
        await util.GenerateExcelPdf({ scid: uuid, noa_uuid, with_signature: false });
      }

      let workbook = new Excel.Workbook();

      workbook = await workbook.xlsx.readFile(file);
      let worksheet = workbook.getWorksheet('Purchase Order');
      worksheet.getCell('D90').value = resApp[0][0].full_name;
      await util.AttachDigitalSignature(worksheet, workbook, approver_user_id, SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER);

      const _newFilePreview = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
      const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.pdf'));
      await workbook.xlsx.writeFile(_newFilePreview);
      await util.ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

      return _newFilePreviewPDF;
    }
  },
  GetPurchaseOrderPdfFile: async ({ uuid, noa_uuid, attach_signature = false, approver_user_id }) => {
    const config = require('config');
    const path = require('path');
    // const extension = isExcel ? '.xlsx' : '.pdf'; 
    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, '', noa_uuid);

    const qryApprover = `
            select full_name from archem_system.users where user_id = ?;
            select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);
        `;
    const resApp = await db.query(qryApprover, [approver_user_id, uuid]);
    if (noa_uuid === undefined) {
      // // const qryApprover = `
      // //     select full_name from archem_system.users where user_id = ?;
      // //     select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);
      // // `;
      // // const resApp = await db.query(qryApprover, [approver_user_id, uuid]);

      let workbook = new Excel.Workbook();
      const _pagetype = resApp[1][0].pagetype;
      let _worksheet = 'Purchase Order';

      const file = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.xlsx`);
      workbook = await workbook.xlsx.readFile(file);
      let worksheet = workbook.getWorksheet(_worksheet);
      worksheet.getCell('D90').value = resApp[0][0].full_name;
      await util.AttachDigitalSignature(worksheet, workbook, approver_user_id, SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER);


      const { v4: uuidv4 } = require('uuid')
      // const _newname = uuidv4();
      const _newFilePreview = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
      const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (uuid + approver_user_id.replace(' ', '_') + '.pdf'));
      await workbook.xlsx.writeFile(_newFilePreview);
      await util.ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

      return _newFilePreviewPDF;
    } else {
      const replaceExt = require('replace-ext');
      const fs = require('fs');

      const resTempPath = await db.query(`select temp_pdf_path from purchasing.purchase_order_noa where noa_uuid = uuid_to_bin(?,1)`, [noa_uuid]);
      let file = resTempPath[0].temp_pdf_path;
      file = replaceExt(file, '.xlsx');
      if (!fs.existsSync(file)) {
        await util.GenerateExcelPdf({ scid: uuid, noa_uuid, with_signature: false });
      }

      let workbook = new Excel.Workbook();

      workbook = await workbook.xlsx.readFile(file);
      let worksheet = workbook.getWorksheet('Purchase Order');
      worksheet.getCell('D90').value = resApp[0][0].full_name;
      await util.AttachDigitalSignature(worksheet, workbook, approver_user_id, SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER);

      const _newFilePreview = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
      const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.pdf'));
      await workbook.xlsx.writeFile(_newFilePreview);
      await util.ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

      return _newFilePreviewPDF;
    }
  },
  GetNonRawStatusId: async ({ conn, saveAsDraft }) => {
    let qryStatus = `SELECT bin_to_uuid(status_id, 1) as status_id
                                FROM purchasing.master_purchase_order_status
                                WHERE status_name = 'Draft'`;
    if (!saveAsDraft) {
      qryStatus = `select bin_to_uuid(status_id, 1) as status_id from purchasing.master_purchase_order_status
                         WHERE status_name = 'For Archem Approval'`
    }
    const resStatus = await conn.query(qryStatus);
    return resStatus[0][0].status_id;
  },
  GetStatusId: async ({ conn, saveAsDraft }) => {
    let qryStatus = `SELECT bin_to_uuid(status_id, 1) as status_id
                                FROM purchasing.master_purchase_order_status
                                WHERE status_name = 'Draft'`;
    if (!saveAsDraft) {
      // qryStatus = `SELECT
      //                       bin_to_uuid(status_id, 1) as status_id
      //                   FROM purchasing.master_purchase_order_status
      //                   WHERE status_name <> 'Draft'
      //                   ORDER BY status_order LIMIT 1`;
      qryStatus = `select bin_to_uuid(status_id, 1) as status_id from purchasing.master_purchase_order_status
                         WHERE status_name = 'Archem Initial Verification'`
    }
    const resStatus = await conn.query(qryStatus);
    return resStatus[0][0].status_id;
  },
  GetPurchaseOrderTypeId: async ({ conn, type_of_order }) => {
    const resOrderType = await conn.query(`select bin_to_uuid(purchase_order_type_id,1) as purchase_order_type_id from purchasing.master_purchase_order_type where purchase_order_type_formatted = ?`, [type_of_order]);
    return resOrderType[0][0].purchase_order_type_id;
  },
  GetRecord: async ({ conn, purchase_order_id }) => {
    return {}
  },
  GenerateUuid: async ({ conn }) => {
    const res = await conn.query('select uuid() as uuid');
    return res[0][0].uuid;
  },
  GetDefaultAttachmentsDirectory: async (txnid, order_date = '', noa_uuid = '') => {
    const path = require('path');
    const moment = require('moment');

    let _folderYearMonth = order_date; //!IsEmptyNullOrUndefined(order_date) ? order_date : moment().format("YYYY") + '/' + moment().format("MMYYYY");

    if (!IsEmptyNullOrUndefined(order_date) && order_date.indexOf('/') < 0) {
      _folderYearMonth = moment(order_date, "YYYY-MM-DD").format("YYYY/MMYYYY");
    }
    let noa_folder = '';
    if (!IsEmptyNullOrUndefined(noa_uuid)) {
      const res = await db.query(`select CONCAT(DATE_FORMAT(purchase_order_date, '%Y'), '/', DATE_FORMAT(purchase_order_date, '%m%Y')) as order_date from purchasing.purchase_order_noa where noa_uuid = uuid_to_bin(?,1)`, [noa_uuid]);
      if (res.length > 0) {
        _folderYearMonth = res[0].order_date;
      }
      noa_folder = `/${noa_uuid.replace(/-/g, '')}`;
    } else {
      const res = await db.query(`select CONCAT(DATE_FORMAT(purchase_order_date, '%Y'), '/', DATE_FORMAT(purchase_order_date, '%m%Y')) as order_date from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1)`, [txnid]);
      // let _folderYearMonth = !IsEmptyNullOrUndefined(order_date) ? order_date : moment().format("YYYY") + '/' + moment().format("MMYYYY");
      if (res.length > 0) {
        _folderYearMonth = res[0].order_date;
      } else {
        const resNonRaw = await db.query(`select CONCAT(DATE_FORMAT(purchase_order_date, '%Y'), '/', DATE_FORMAT(purchase_order_date, '%m%Y')) as order_date from purchasing.purchase_order_non_raw where purchase_order_id = uuid_to_bin(?,1)`, [txnid]);
        if (resNonRaw.length > 0) {
          _folderYearMonth = resNonRaw[0].order_date;
        }
      }
    }

    // const fs = require('fs');
    let _newtxnid = txnid.replace(/-/g, '');
    const config = require('config');

    const attachmentsDirectory = path.join(config.get('directory_mails'), `/${_folderYearMonth}/${_newtxnid}${noa_folder}`);
    const poFilesDirectory = path.join(config.get('directory_pofiles'), `/${_folderYearMonth}/${_newtxnid}${noa_folder}`);
    const tempAttachments = path.join(config.get('upload_temp_directory'), `/${_folderYearMonth}`);
    const confirmPoManual = path.join(config.get('directory_confirmpomanual'), `/${_folderYearMonth}`);
    const customerConfirm = path.join(config.get('directory_customer_confirm'), `/${_folderYearMonth}/${_newtxnid}${noa_folder}`);
    const mergedPdfDirectory = path.join(config.get('directory_pofiles'), `/${_folderYearMonth}/${_newtxnid}`);

    return {
      attachments: attachmentsDirectory,
      pofiles: poFilesDirectory,
      tempattachments: tempAttachments,
      confirmpomanual: confirmPoManual,
      customerConfirm: customerConfirm,
      mergedPdfDirectory
    }
  },
  MovePurchaseOrderAttachments: async ({ files, isInternal, txnid, noa_uuid, purchase_order_date = '' }) => {
    const util = require('./PurchaseOrder');
    const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(txnid, purchase_order_date, noa_uuid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');

    const _newDir = path.join(_defaultDirectory.pofiles, (isInternal ? '/internal' : '/external'));

    fs.mkdirSync(_newDir, { recursive: true });

    files.forEach(file => {
      const _newpath = path.join(_newDir, '/', (file.new_file_uid + '.' + file.extension.replace('.', '')));
      const _oldpath = file.hasOwnProperty('tempdirpath') ? file.tempdirpath : file.path;
      // const _oldpath = file.tempdirpath; // path.join(_defaultDirectory.tempattachments, (file.new_file_uid + '.' + file.extension.replace('.','')));
      if (!fs.existsSync(_newpath)) {
        fs.copyFileSync(_oldpath, _newpath);
      }
      let _newfile = JSON.parse(JSON.stringify(file));
      _newfile.path = _newpath;
      _movedFiles.push(_newfile);
    });
    return _movedFiles;
  },
  SaveGridsRawMats: async ({ conn, noa_uuid, gridQuantity, gridQuality, gridComments, gridInstructions, gridRawMatsQualities }) => {
    const qryDelete = `
            delete from purchasing.purchase_order_noa_quantity where noa_uuid = uuid_to_bin(?,1);
            delete from purchasing.purchase_order_noa_quality where noa_uuid = uuid_to_bin(?,1);
            delete from purchasing.purchase_order_noa_comments where noa_uuid = uuid_to_bin(?,1);
            delete from purchasing.purchase_order_noa_instructions where noa_uuid = uuid_to_bin(?,1);
            delete from purchasing.purchase_order_raw_materials_quality where noa_uuid = uuid_to_bin(?,1);
        `;
    await conn.query(qryDelete, [noa_uuid, noa_uuid, noa_uuid, noa_uuid, noa_uuid]);

    const qryQuantity = `insert into purchasing.purchase_order_noa_quantity (noa_uuid, quantity) values (uuid_to_bin(?,1), ?)`;
    for (let i = 0, t = gridQuantity.length; i < t; i++) {
      await conn.query(qryQuantity, [noa_uuid, gridQuantity[i].description]);
    }

    const qryQuality = `insert into purchasing.purchase_order_noa_quality (noa_uuid, quality) values (uuid_to_bin(?,1), ?)`;
    for (let i = 0, t = gridQuality.length; i < t; i++) {
      await conn.query(qryQuality, [noa_uuid, gridQuality[i].description]);
    }

    const qryComments = `insert into purchasing.purchase_order_noa_comments (noa_uuid, comments) values (uuid_to_bin(?,1), ?)`;
    for (let i = 0, t = gridComments.length; i < t; i++) {
      await conn.query(qryComments, [noa_uuid, gridComments[i].description]);
    }

    const qryInstructions = `insert into purchasing.purchase_order_noa_instructions (noa_uuid, instructions) values (uuid_to_bin(?,1), ?)`;
    for (let i = 0, t = gridInstructions.length; i < t; i++) {
      await conn.query(qryInstructions, [noa_uuid, gridInstructions[i].description]);
    }

    const qryRawMatsQuality = `insert into purchasing.purchase_order_raw_materials_quality (purchase_order_raw_materials_quality_id, noa_uuid, unit, test_description, specification) values (purchasing.gen_snowflake_id(), uuid_to_bin(?,1), ?, ?, ?)`;
    for (let i = 0, t = gridRawMatsQualities.length; i < t; i++) {
      await conn.query(qryRawMatsQuality, [noa_uuid, gridRawMatsQualities[i].unit, gridRawMatsQualities[i].test_description, gridRawMatsQualities[i].specification]);
    }
  },
  SaveGrids: async ({ conn, poid, gridProducts, gridQuantity, gridQuality, gridComments, gridInstructions }) => {
    await conn.query(`delete from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1);`, [poid]);
    const qryProducts = `call purchasing.purchase_order_save_products(?,?,?,?,?,?,?,?)`;
    for (let i = 0, t = gridProducts.length; i < t; i++) {
      const product = gridProducts[i];
      const qryProductsParams = [poid, 'PRD', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
      await conn.query(qryProducts, qryProductsParams);
    }

    for (let i = 0, t = gridQuantity.length; i < t; i++) {
      const product = gridQuantity[i];
      const qryProductsParams = [poid, 'QTY', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
      await conn.query(qryProducts, qryProductsParams);
    }
    for (let i = 0, t = gridQuality.length; i < t; i++) {
      const product = gridQuality[i];
      const qryProductsParams = [poid, 'QLY', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
      await conn.query(qryProducts, qryProductsParams);
    }


    await conn.query(`delete from purchasing.purchase_order_comments where purchase_order_id = UUID_TO_BIN(?,1)`, [poid]);
    const qryComments = `call purchasing.purchase_order_save_comments(?,?,?)`;
    for (let i = 0, t = gridComments.length; i < t; i++) {
      const comment = gridComments[i];
      const qryCommentsParams = [-1, poid, comment.comments];
      await conn.query(qryComments, qryCommentsParams);
    }

    await conn.query(`delete from purchasing.purchase_order_instructions where purchase_order_id = UUID_TO_BIN(?,1)`, [poid]);
    const qryInstructions = `call purchasing.purchase_order_save_instructions(?,?,?)`;
    for (let i = 0, t = gridInstructions.length; i < t; i++) {
      const inst = gridInstructions[i];
      const qryInstructionsParams = [-1, poid, inst.other_instructions];
      await conn.query(qryInstructions, qryInstructionsParams);
    }
  },
  SaveApprovers: async ({ conn, poid, approvers }) => {
    await conn.query(`UPDATE purchasing.purchase_order_approvers set date_approved = now(), approved_by = 'system' where purchase_order_id = uuid_to_bin(?,1)`, [poid]);

    let seq = 1;
    for (const { approver_user_id, alternate_approver_user_id, third_approver_user_id } of approvers) {
      const qry = `INSERT INTO purchasing.purchase_order_approvers 
                            (purchase_order_id, approver_user_id, alternate_approver_user_id, third_approver_user_id, approver_sequence)
                         VALUES (uuid_to_bin(?,1), ?, ?, ?, ?)`;
      await conn.query(qry, [poid, approver_user_id, alternate_approver_user_id, third_approver_user_id, seq]);
      seq++;
    }
  },
  SaveApproversRawMats: async ({ conn, poid, approvers, noa_uuid }) => {
    await conn.query(`UPDATE purchasing.purchase_order_approvers set date_approved = now(), approved_by = 'system' where purchase_order_id = uuid_to_bin(?,1)`, [poid]);

    let seq = 1;
    for (const { approver_user_id, alternate_approver_user_id, third_approver_user_id } of approvers) {
      const qry = `INSERT INTO purchasing.purchase_order_approvers 
                            (purchase_order_id, approver_user_id, alternate_approver_user_id, third_approver_user_id, approver_sequence, noa_uuid)
                         VALUES (uuid_to_bin(?,1), ?, ?, ?, ?, uuid_to_bin(?,1))`;
      await conn.query(qry, [poid, approver_user_id, alternate_approver_user_id, third_approver_user_id, seq, noa_uuid]);
      seq++;
    }
  },
  GenerateExcelPdfRawMats: async ({ poid, with_signature = true, noa_uuid }) => {
    // try { 
    const path = require('path');
    const moment = require('moment');
    let workbook = new Excel.Workbook();

    const qryPO = `
                SELECT
                    purchase_order_id,
                    noa_uuid,
                    purchase_order_id_text,
                    noa_uuid_text,
                    purchase_order_date,
                    purchase_order_type_formatted,
                    case when sub_order_no = 0 then purchase_order_no else concat(purchase_order_no, '-', sub_order_no) end as purchase_order_no,
                    booking_note,
                    product,
                    quantity,
                    unit_price,
                    quantity_total,
                    supplier_name,
                    address,
                    tin,
                    representative,
                    phone,
                    email,
                    ship_to_name,
                    ship_to_address,
                    ship_to_tin,
                    ship_to_representative,
                    ship_to_phone,
                    shipping_method_name,
                    shipping_terms_name,
                    date_from,
                    date_to,
                    payment_mode_name,
                    currency_symbol,
                    is_local_currency,
                    account_type_name,
                    unit_price_vat_type_name,
                    account_name,
                    account_number,
                    bank_branch,
                    account_type_others,
                    beneficiary_complete_name,
                    beneficiary_account_number,
                    beneficiary_contact_number,
                    beneficiary_complete_address,
                    beneficiary_bank_name,
                    beneficiary_bank_address_branch,
                    beneficiary_others,
                    untaxed_amount,
                    vat_amount,
                    tax_rate_value,
                    total,
                    attachments_internal,
                    attachments_external,
                    uom_name,
                    for_notice_of_awards,
                    shipping_remarks,
                    noa.terms_quality,
                    noa.terms_quantity,
                    plus_minus_is_percentage,
                    plus_minus_quantity,
                    purchase_cost,
                    insurance,
                    freight,
                    (purchase_cost * quantity) as total_cif,
                    (purchase_cost * quantity) + coalesce(insurance,0) + coalesce(freight, 0) as grand_total_cif,
                    case when coalesce(tax_rate_value, 0) > 0 then
                          ((purchase_cost * quantity) + coalesce(insurance,0) + coalesce(freight, 0)) / (1 + (tax_rate_value/100))
                         else (purchase_cost * quantity) + coalesce(insurance,0) + coalesce(freight, 0)
                    end as net_of_vat_cif,
                    case when coalesce(tax_rate_value, 0) > 0 then
                        (((purchase_cost * quantity) + coalesce(insurance,0) + coalesce(freight, 0)) / (1 + (tax_rate_value/100))) * (tax_rate_value/100)
                        else 0
                    end as vat_amount_cif
                FROM purchasing.vw_purchase_order_noa noa
                WHERE noa.noa_uuid = uuid_to_bin(?, 1); 

                SELECT comments  FROM purchasing.purchase_order_noa_comments WHERE noa_uuid = uuid_to_bin(?,1);
                SELECT instructions  FROM purchasing.purchase_order_noa_instructions WHERE noa_uuid = uuid_to_bin(?,1);
                SELECT quality as description FROM purchasing.purchase_order_noa_quality WHERE noa_uuid = uuid_to_bin(?,1);
                SELECT quantity as description FROM purchasing.purchase_order_noa_quantity WHERE noa_uuid = uuid_to_bin(?,1);

                select unit, test_description, specification from purchasing.purchase_order_raw_materials_quality where noa_uuid = uuid_to_bin(?,1);
            `;
    const resPO = await db.query(qryPO, [noa_uuid, noa_uuid, noa_uuid, noa_uuid, noa_uuid, noa_uuid]);

    // const grid_products = resPO[1].filter(p => p.type_of_data === 'PRD');
    const grid_quality = resPO[3];
    const grid_quantity = resPO[4];

    const grid_comments = resPO[1];
    const grid_instructions = resPO[2];
    const grid_qualities = resPO[5];

    const details = resPO[0][0];
    const attachments_internal = resPO[0][0].attachments_internal;
    const attachments_external = resPO[0][0].attachments_external;

    const _currencySymbol = details.currency_symbol;
    const _isLocalCurrency = details.is_local_currency;
    const _account_type_name = details.account_type_name || '';
    const isRawMats = true;

    const potemplatefile = 'PurchaseOrder.xlsx';
    let _template = potemplatefile
    let _worksheet = 'Purchase Order';
    const file = __dirname + `/templates/${_template}`;
    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet(_worksheet);
    const podate = moment(details.purchase_order_date, 'YYYY-MM-DD').format('MMMM DD, YYYY');

    worksheet.getCell("I4").value = podate;
    // worksheet.getCell("I5").value = details.revision_no;
    worksheet.getCell("I5").value = details.purchase_order_no;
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

    if (IsTrue(details.for_notice_of_awards)) {
      worksheet.getCell("H3").value = "NOA Purchase Order";
    }

    let _rowCounter = 26;
    // worksheet.getCell("C" + _rowCounter).value = details.booking_note || '';
    let unit_price = details.unit_price;
    let total = details.total;
    let vat_amount = details.vat_amount;
    let untaxed_amount = details.untaxed_amount;
    let grand_total = details.total;

    if ((details.shipping_terms_name || '').toUpperCase() === 'CIF') {
      unit_price = details.purchase_cost;
      untaxed_amount = details.net_of_vat_cif;
      total = details.total_cif; // Math.round(strToNumber(details.purchase_cost) * strToNumber(details.quantity), 2);
      grand_total = details.grand_total_cif;
      vat_amount = details.vat_amount_cif;

      worksheet.getCell("H62").value = "Insurance";
      worksheet.getCell("H63").value = "Freight";
      worksheet.getCell("I62").value = +strToNumber(details.insurance)
      worksheet.getCell("I63").value = +strToNumber(details.freight)
    }

    worksheet.getCell("C" + _rowCounter).value = details.product;
    worksheet.getCell("F" + _rowCounter).value = details.uom_name;
    worksheet.getCell("G" + _rowCounter).value = +details.quantity;
    worksheet.getCell("H" + _rowCounter).value = +unit_price;
    worksheet.getCell("I" + _rowCounter).value = +total;

    worksheet.getCell("G" + _rowCounter).numFmt = '_(* #,##0.0000_);_(* (#,##0.0000);_(* "-"??_);_(@_)';
    worksheet.getCell("H" + _rowCounter).numFmt = `_-${_currencySymbol}* #,##0.0000_-;-${_currencySymbol}* #,##0.0000_-;_-${_currencySymbol}* "-"??_-;_-@_-`; // '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
    worksheet.getCell("I" + _rowCounter).numFmt = `_-${_currencySymbol}* #,##0.00_-;-${_currencySymbol}* #,##0.00_-;_-${_currencySymbol}* "-"??_-;_-@_-`;//'_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';

    worksheet.getCell("H27").value = details.unit_price_vat_type_name;
    // let _rowQualityHeader = 32;


    worksheet.getCell('C38').value = 'UNIT';
    worksheet.getCell('D38').value = 'TEST DESCRIPTION';
    worksheet.getCell('E38').value = 'SPECIFICATION';

    const utilEx = require('./PurchaseOrder');
    await utilEx.setCellAllBorder({ worksheet, cellAddress: `C38` });
    await utilEx.setCellAllBorder({ worksheet, cellAddress: `D38` });
    await utilEx.setCellAllBorder({ worksheet, cellAddress: `E38` });
    await utilEx.setCellToBold({ worksheet: worksheet, cellAddress: (`C38`) });
    await utilEx.setCellToBold({ worksheet: worksheet, cellAddress: (`D38`) });
    await utilEx.setCellToBold({ worksheet: worksheet, cellAddress: (`E38`) });
    await utilEx.setCellAlignment({ worksheet: worksheet, cellAddress: `C38`, horizontal: 'center' });
    await utilEx.setCellAlignment({ worksheet: worksheet, cellAddress: `D38`, horizontal: 'center' });
    await utilEx.setCellAlignment({ worksheet: worksheet, cellAddress: `E38`, horizontal: 'center' });

    _rowCounter = 39;
    for (let i = 0, t = grid_qualities.length; i < t; i++) {
      const _quality = grid_qualities[i];
      worksheet.getCell(`C${_rowCounter}`).value = _quality.unit;
      worksheet.getCell(`D${_rowCounter}`).value = _quality.test_description;
      worksheet.getCell(`E${_rowCounter}`).value = _quality.specification;


      let _heights = {
        C: {
          maxChars: 20,
          property: 'unit'
        },
        D: {
          maxChars: 27,
          property: 'test_description'
        },
        E: {
          maxChars: 49,
          property: 'specification'
        }
      }
      let maxHeight = 13;
      Object.keys(_heights).forEach(k => {
        const _propName = _heights[k].property;

        const _height = (_quality[_propName]?.length || 0) > _heights[k].maxChars ? Math.ceil(_quality[_propName].length / _heights[k].maxChars) * 13 : 13;
        maxHeight = maxHeight < _height ? _height : maxHeight;
      })
      const _row = worksheet.getRow(_rowCounter);
      _row.height = maxHeight; // _quality.test_description?.length > maxChars ? Math.ceil(_quality.test_description.length / maxChars) * 13 : 13;

      await utilEx.setCellAllBorder({ worksheet, cellAddress: `C${_rowCounter}` });
      await utilEx.setCellAllBorder({ worksheet, cellAddress: `D${_rowCounter}` });
      await utilEx.setCellAllBorder({ worksheet, cellAddress: `E${_rowCounter}` });
      _rowCounter++;
      if (_rowCounter > 56) break;
    }

    if (_rowCounter <= 56) {
      worksheet.getCell(`C${_rowCounter}`).value = `Terms Quality:`;
      worksheet.getCell(`D${_rowCounter}`).value = details.terms_quality;
    }

    worksheet.getCell("C58").value = details.terms_quantity; // _quantity.description;
    worksheet.getCell("C59").value = IsTrue(details.plus_minus_is_percentage) && details.plus_minus_quantity ? `+/- ${strToNumber(details.plus_minus_quantity).toFixed()}% Operational Tolerance` : ''; // _quantity.description;

    // _rowCounter = 50
    // for (let i = 0, t = grid_quantity.length; i < t; i++) {
    //   const _quantity = grid_quantity[i];
    //   worksheet.getCell("C" + _rowCounter).value = _quantity.description;
    //   _rowCounter++;
    //   if (_rowCounter > 60) break;
    // }


    // if (_isLocalCurrency === 1 || _isLocalCurrency === true) {
    worksheet.getCell("C62").value = "Account Name:";
    worksheet.getCell("C63").value = "Account Number:";
    worksheet.getCell("C64").value = "Bank Name:";
    worksheet.getCell("C65").value = "Bank Address:";
    worksheet.getCell("C66").value = "Others:";

    worksheet.getCell("D62").value = details.account_name;
    worksheet.getCell("D63").value = details.account_number;
    worksheet.getCell("D64").value = details.bank_branch;
    worksheet.getCell("D65").value = details.bank_branch; // details.account_type_code;
    worksheet.getCell("D66").value = details.account_type_others;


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

    worksheet.getCell("I70").value = +untaxed_amount; // details.untaxed_amount; // /  +_net_of_vat;
    worksheet.getCell("I71").value = +_tax;
    worksheet.getCell("I72").value = +vat_amount; // +details.vat_amount; // +_vat_amount;  
    worksheet.getCell("I74").value = +grand_total //details.total; // +(+(_net_of_vat) + +(_vat_amount));

    let _accountingFormula = `_-"${_currencySymbol}"* #,##0.00_-;-"${_currencySymbol}"* #,##0.00_-;_-"${_currencySymbol}"* "-"??_-;_-@_-`;

    for (let i = 70; i < 75; i++) {
      if (i === 71) continue;
      worksheet.getCell("I" + i).numFmt = _accountingFormula; //`_-[$${_currencySymbol}-en-PH]* #,##0.00_-;-[$${_currencySymbol}-en-PH]* #,##0.00_-;_-[$${_currencySymbol}-en-PH]* "-"??_-;_-@_-`;// '_-[$₱-en-PH]* #,##0.00_-;-[$₱-en-PH]* #,##0.00_-;_-[$₱-en-PH]* "-"??_-;_-@_-';                
    }

    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(poid, details.purchase_order_date, noa_uuid);

    const fs = require('fs');

    const _dirToMake = path.join(path.join(_generatedDefaultDirectory.pofiles, `/external`));

    fs.mkdirSync(_dirToMake, { recursive: true });

    const noSigFilename = IsTrue(with_signature) ? '' : '_nosign'
    const newFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${noa_uuid}${noSigFilename}.xlsx`);
    const newPdfFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${noa_uuid}${noSigFilename}.pdf`);
    const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);

    // add image to workbook by filename
    const imageId1 = workbook.addImage({
      filename: archemLogo,
      extension: 'png',
    });
    // insert an image over part of B2:D6
    worksheet.addImage(imageId1, {
      tl: { col: 1.4, row: 2.5 },
      // br: { col: 2.5, row: 5.5 },
      ext: { width: 109, height: 103 },
      editAs: 'absolute'
    });

    await workbook.xlsx.writeFile(newFileName);
    await ConvertToExcel(newFileName, newPdfFileName);
    return ({
      newFileName,
      newPdfFileName
    })
  },
  setCellToBold: async ({ worksheet, cellAddress }) => {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, font: { ...cellPrice.font, bold: true } };
  },
  setCellAllBorder: async ({ worksheet, cellAddress }) => {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, top: { style: 'thin' } } };
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, right: { style: 'thin' } } };
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, bottom: { style: 'thin' } } };
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, left: { style: 'thin' } } };
  },
  setCellBottomBorder: async ({ worksheet, cellAddress }) => {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, border: { ...cellPrice.border, bottom: { style: 'thin' } } };
  },
  setCellAlignment: async ({ worksheet, cellAddress, horizontal = 'left', vertical = 'top', wrapText = true }) => {
    const cellPrice = worksheet.getCell(cellAddress);
    cellPrice.style = { ...cellPrice.style, alignment: { ...cellPrice.alignment, horizontal, vertical, wrapText } };
  },
  GenerateExcelPdf: async ({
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
                    po.ship_to_representative, po.ship_to_phone, po.shipping_method_name, po.shipping_terms_name, 
                    purchasing.fn_short_date(po.date_from) AS date_from, 
                    purchasing.fn_short_date(po.date_to) AS date_to, po.payment_mode_name,
                    mc.currency_symbol, mc.is_local_currency, mat.account_type_name,
                    vt.vat_type_name AS unit_price_vat_type_name,
                    po.account_name, po.account_number, po.bank_branch, po.account_type_others, 
                    po.beneficiary_complete_name, po.beneficiary_account_number, po.beneficiary_contact_number,
                    po.beneficiary_complete_address, po.beneficiary_bank_name, po.beneficiary_bank_address_branch, po.beneficiary_others,
                    po.untaxed_amount, po.vat_amount, po.tax_rate_value, po.total,
                    po.attachments_internal, po.attachments_external,
                    ap.plant_name
                FROM purchasing.purchase_order po
                INNER JOIN purchasing.master_purchase_order_type mpot on po.purchase_order_type_id = mpot.purchase_order_type_id
                LEFT JOIN archem_system.master_currency mc ON po.currency_id = mc.currency_id
                LEFT JOIN logistics.master_account_type mat ON po.account_type_code = mat.account_type_code
                LEFT JOIN purchasing.master_unit_price_vat_types vt ON po.unit_price_vat_type_id = vt.vat_types_id 
                left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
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

        if (product.unit_price && product.unit_price.toString().trim() !== '') {
          if (isNaN(product.unit_price)) {
            worksheet.getCell("H" + _rowCounter).value = product.unit_price;
          } else {
            worksheet.getCell("H" + _rowCounter).value = +product.unit_price;
          }
        }

        if (product.total && product.total.toString().trim() !== '') {
          worksheet.getCell("I" + _rowCounter).value = +product.total;
        }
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

    worksheet.getCell("I70").value = details.untaxed_amount; // /  +_net_of_vat;
    worksheet.getCell("I71").value = +_tax;
    worksheet.getCell("I72").value = +details.vat_amount; // +_vat_amount;  
    worksheet.getCell("I74").value = details.total; // +(+(_net_of_vat) + +(_vat_amount));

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

    const util = require('./PurchaseOrder');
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
  SendMail: async ({ txnId, poNo, to, cc, subject, content, sentBy, fileAttachments, approverUserId, pageType, isConfirmPO = false, poApproverUuId, messageId, conn = null }) => {
    // try {
    const fs = require('fs');
    const files = fileAttachments;
    let attachments = [];
    const path = require('path');
    const { v4: uuidv4 } = require('uuid')
    const token = uuidv4();
    const tokenNormalized = token.replace(/-/g, '');
    // const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    const util = require('./PurchaseOrder');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(txnId);

    const attachmentsDirectory = _generatedDefaultDirectory.attachments;
    const poFilesDirectory = _generatedDefaultDirectory.pofiles;

    if (files.length > 0) {
      fs.mkdirSync(attachmentsDirectory, { recursive: true });
      fs.mkdirSync(poFilesDirectory, { recursive: true });
    }

    files.forEach(file => {
      const descriptiveFileName = file.filename + '.' + file.extension;
      attachments.push({ filename: descriptiveFileName, path: file.path });

    });

    const SendEmail = require('./purchaseorder.email');
    // console.log('send mail purchase order');
    const _messageId = await SendEmail.PurchaseOrder('', to, cc, subject, content, attachments, poNo, tokenNormalized, (approverUserId !== ''), ((pageType === 'purchaseorder' || pageType === 'Purchase Order') ? 'Purchase Order' : 'Sales Order'), isConfirmPO, messageId);
    const qry = `call purchasing.sp_purchase_order_send_mail(?,?,?,?,?,?,?,?,?,?,?)`;
    const _msgid = _messageId.hasOwnProperty('messageId') ? _messageId.messageId : null;
    const qryParams = [token, txnId, to, cc, subject, content, JSON.stringify(attachments), sentBy, approverUserId, poApproverUuId, _msgid];

    if (conn) {
      await conn.query(qry, qryParams);
    } else {
      await db.query(qry, qryParams);
    }
    return _messageId;
    // } catch (err) {
    //     console.log(err)
    //     return err.message;
    // }

  },
  SendEmailToApproverForRawMats: async ({ poid, noa_uuid, entered_by = '' }) => {
    const path = require('path');
    const util = require('./PurchaseOrder');
    const emailBody = await util.GetEmailToSupplierDetails({ purchase_order_id: poid, noa_uuid, isForApprover: true });

    const internalAttachments = emailBody.attachments_internal || [];
    let externalAttachments = emailBody.attachments_external || [];
    const _newFileName = `${emailBody.purchase_order_no}`;
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(poid, '', noa_uuid);

    const _fileAttachments = {
      new_file_uid: noa_uuid,
      extension: 'pdf',
      filename: _newFileName,
      name: `PO_${emailBody.purchase_order_no}.pdf`,
      path: path.join(_generatedDefaultDirectory.pofiles, `/external/${noa_uuid}.pdf`)
    };
    externalAttachments.push(_fileAttachments);

    const fileAttachments = (internalAttachments || []).concat(externalAttachments);
    // console.log("Send Mail To Approver - SendMail"); 
    await util.SendMail({
      txnId: poid,
      poNo: emailBody.purchase_order_no,
      to: emailBody.first_approvers_emails,
      cc: emailBody.cc, //  _approverMailDefaults[0][0].for_approval_cc,
      subject: emailBody.subject, // _approverMailDefaults[0][0].for_approval_subject,
      content: emailBody.body, // _approverBody,
      sentBy: entered_by || 'System',
      fileAttachments,
      approverUserId: emailBody.first_approvers, // approvers.approver_user_id,
      pageType: 'Purchase Order',
      isConfirmPO: false,
      poApproverUuId: emailBody.purchase_order_approver_id
    });

  },
  SendEmailToApprover: async ({ poid }) => {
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
                FROM purchasing.purchase_order po
                INNER JOIN purchasing.master_purchase_order_type mpot on po.purchase_order_type_id = mpot.purchase_order_type_id                
                WHERE po.purchase_order_id = uuid_to_bin(?, 1);
            `

    const resApprovers = await db.query(qryApprovers, [poid, poid]);
    const approvers = resApprovers[0][0];
    const details = resApprovers[1][0];
    let attachments_internal = details.attachments_internal;
    let attachments_external = details.attachments_external;

    const _qryApproverMail = `call purchasing.sp_purchase_order_get_default_email_content(?)`;
    const _approverMailDefaults = await db.query(_qryApproverMail, [poid]);
    const path = require('path');
    // console.log(_approverMailDefaults);

    let _approverBody = _approverMailDefaults[0][0].for_approval_body;
    _approverBody = _approverBody.replace(/{APPROVER NAME}/g, approvers.full_name);

    let _fileprefix = 'PO';
    const util = require('./PurchaseOrder');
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
  UpdateNonRawStatusIfFinalOrForAcknowledge: async ({ db, poid, approved_by, noa_uuid }) => {
    const qry = `select po.require_vendor_confirmation FROM purchasing.purchase_order_non_raw po where po.purchase_order_id = uuid_to_bin(?,1)`;
    const resRequire = await db.query(qry, [poid]);
    const nextStatus = (IsTrue(resRequire[0][0].require_vendor_confirmation)) ? 'For Supplier Acknowledgement' : 'Final';
    let qryStatusParams = [nextStatus];
    let qryStatus = `
            select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
            update purchasing.purchase_order_non_raw set status_id = @statusid where purchase_order_id = uuid_to_bin(?,1);
            `;

    // if (!IsEmptyNullOrUndefined(noa_uuid)) {
    //   qryStatus = `
    //         select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
    //         update purchasing.purchase_order_noa set status_id = @statusid where noa_uuid = uuid_to_bin(?,1);
    //         `;
    //   qryStatusParams.push(noa_uuid);
    // } else {
    qryStatusParams.push(poid);
    // }

    await db.query(qryStatus, qryStatusParams);

    const qryApprove = `call purchasing.sp_approve_non_raw_and_send(?,?)`;
    await db.query(qryApprove, [poid, approved_by]);

    if (nextStatus === 'Final') {
      // const qry = `call purchasing.sp_purchase_order_confirm_on_behalf(?,?)`;
      const qry = `call purchasing.sp_non_raw_attachment_verified(?,?)`;
      await db.query(qry, [poid, approved_by]);
    }
    //  else if (nextStatus === 'Final' && !IsEmptyNullOrUndefined(noa_uuid)) {
    //   const qry = `call purchasing.sp_attachment_verified_rawmats(?,?,?)`;
    //   const res = await db.query(qry, [poid, noa_uuid, approved_by]);
    // }
  },
  UpdateStatusIfFinalOrForAcknowledge: async ({ db, poid, approved_by, noa_uuid }) => {
    const qry = `select po.require_vendor_confirmation FROM purchasing.purchase_order po where po.purchase_order_id = uuid_to_bin(?,1)`;
    const resRequire = await db.query(qry, [poid]);
    const nextStatus = (IsTrue(resRequire[0][0].require_vendor_confirmation)) ? 'For Supplier Acknowledgement' : 'Final';
    let qryStatusParams = [nextStatus];
    let qryStatus = `
            select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
            update purchasing.purchase_order set status_id = @statusid where purchase_order_id = uuid_to_bin(?,1);
            `;

    if (!IsEmptyNullOrUndefined(noa_uuid)) {
      qryStatus = `
            select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
            update purchasing.purchase_order_noa set status_id = @statusid where noa_uuid = uuid_to_bin(?,1);
            `;
      qryStatusParams.push(noa_uuid);
    } else {
      qryStatusParams.push(poid);
    }

    await db.query(qryStatus, qryStatusParams);

    const qryApprove = `call purchasing.sp_approve_po_and_send(?,?)`;
    await db.query(qryApprove, [poid, approved_by]);

    if (nextStatus === 'Final' && IsEmptyNullOrUndefined(noa_uuid)) {
      // const qry = `call purchasing.sp_purchase_order_confirm_on_behalf(?,?)`;
      const qry = `call purchasing.sp_attachment_verified(?,?)`;
      const res = await db.query(qry, [poid, approved_by]);
    } else if (nextStatus === 'Final' && !IsEmptyNullOrUndefined(noa_uuid)) {
      const qry = `call purchasing.sp_attachment_verified_rawmats(?,?,?)`;
      const res = await db.query(qry, [poid, noa_uuid, approved_by]);
    }
  }
}