const Excel = require('exceljs');
const db = require('../../database');
const { ConvertToExcel, IsTrue, IsEmptyNullOrUndefined } = require('../../helpers/utils');
const { strToNumber, NullIfEmpty } = require('../../utils');
const { isEmptyNullOrUndefined, SelectObjectKeys, Uuid_To_Bin, RemoveObjectKeys } = require('../../utils/utils');

module.exports = {
  SaveSalesContractNoa: async ({ conn, details, sales_contract_id }) => {
    const notice_of_awards = details.notice_of_awards;
    const isFinishedProduct = details.is_finished_product;
    let lastNoaUuid = '';
    const util = require('./SalesContract');
    const uuid = require('uuid');
    const sql = require('../../sql-query-generator');

    for (let noa of notice_of_awards) {
      const grid_quality = noa.grid_quality;
      const grid_finished_product_quality = noa.finished_produt_quality;

      let noa_details = RemoveObjectKeys(noa, ['cwt_amount', 'attachments', 'grid_quality', 'finished_produt_quality', 'status_name', 'price_from', 'total_pending_approval', 'is_approved', 'sub_order_no', 'atw_fields_to_show', 'portex_weight_scale_ticket_no_uom_id', 'portex_weight_scale_ticket_no_conversion'])
      const __noa_uuid = uuid.validate(noa_details.noa_uuid) ? noa_details.noa_uuid : await util.GenerateUuid({ conn });

      const _internalAttachments = await util.MoveSalesContractAttachments({ files: noa.attachments_internal, isInternal: true, txnid: sales_contract_id, noa_uuid: __noa_uuid });
      const _externalAttachments = await util.MoveSalesContractAttachments({ files: noa.attachments_external, isInternal: false, txnid: sales_contract_id, noa_uuid: __noa_uuid });

      noa_details.attachments_internal = JSON.stringify(_internalAttachments);
      noa_details.attachments_external = JSON.stringify(_externalAttachments);

      ['cwt_amount', 'sg', 'p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'price'].forEach(field => noa_details[field] = NullIfEmpty(noa_details[field]));
      if (!IsEmptyNullOrUndefined(noa_details.hauler_company_id)) {
        noa_details.hauler_company_id = JSON.stringify(!Array.isArray(noa_details.hauler_company_id) ? noa_details.hauler_company_id.split(',') : noa_details.hauler_company_id);
      }

      lastNoaUuid = __noa_uuid;
      noa_details.sales_contract_id = '';
      noa_details.noa_uuid = __noa_uuid;
      noa_details.status_id = await util.GetStatusId({ conn, saveAsDraft: details.save_as_draft, isTemporaryContract: false });

      let skipNoa = false;

      skipNoa = (['Temporary Contract', 'Final'].indexOf(noa?.status_name || '') > -1);
      if (!skipNoa) {
        const qryNOA = sql.replaceInto('purchasing.sales_contract_noa', noa_details, {
          noa_uuid: `uuid_to_bin('${__noa_uuid}',1)`,
          sales_contract_id: Uuid_To_Bin(sales_contract_id), // `uuid_to_bin('${__sales_contract_id}',1)`,
          currency_id: Uuid_To_Bin(noa_details.currency_id), // `UUID_TO_BIN(${noa_details.currency_id === null ? null : `'${noa_details.currency_id}'`}, 1)`,
          status_id: Uuid_To_Bin(noa_details.status_id), // `UUID_TO_BIN('${NullIfEmpty(noa_details.status_id)}', 1)`,
          terms_quantity_uuid: Uuid_To_Bin(noa_details.terms_quantity_uuid), //`UUID_TO_BIN('${NullIfEmpty(noa_details.terms_quantity_uuid)}', 1)`,
          terms_quality_uuid: Uuid_To_Bin(noa_details.terms_quality_uuid), //`UUID_TO_BIN('${NullIfEmpty(noa_details.terms_quality_uuid)}', 1)`,
          sales_type_uuid: Uuid_To_Bin(noa_details.sales_type_uuid), // `UUID_TO_BIN('${NullIfEmpty(noa_details.sales_type_uuid)}', 1)`,
          transaction_type_uuid: Uuid_To_Bin(noa_details.transaction_type_uuid), // `UUID_TO_BIN('${NullIfEmpty(noa_details.transaction_type_uuid)}', 1)`,
          atw_rules_uuid: Uuid_To_Bin(noa_details.atw_rules_uuid), // `UUID_TO_BIN('${NullIfEmpty(noa_details.atw_rules_uuid)}', 1)`
          hauling_rate_type_uuid: Uuid_To_Bin(noa_details.hauling_rate_type_uuid)
        });
        await conn.query(qryNOA.text, qryNOA.values);

        await conn.query(`delete from purchasing.sales_contract_quality where sales_contract_id = UUID_TO_BIN(?,1) and noa_uuid = uuid_to_bin(?,1)`, [sales_contract_id, __noa_uuid]);
        await conn.query(`delete from purchasing.sales_contract_finished_product_quality where sales_contract_id = UUID_TO_BIN(?,1) and noa_uuid = uuid_to_bin(?,1)`, [sales_contract_id, __noa_uuid]);

        if (!isFinishedProduct) {
          await util.SaveGrids({ conn, scid: sales_contract_id, gridQuality: grid_quality || [], noaUuid: __noa_uuid });
        } else {
          await util.SaveFinishedProductQuality({ conn, scid: sales_contract_id, noaUuid: __noa_uuid, gridQuality: grid_finished_product_quality || [] })
        }
      } else if (skipNoa && (noa?.sub_order_no || 0) === 1) {
        const qryUpdateFirstNoa = `update purchasing.sales_contract_noa set quantity = ?, quantity_in_words = ? where noa_uuid = uuid_to_bin(?,1); `;

        await conn.query(qryUpdateFirstNoa, [noa.quantity, noa.quantity_in_words, __noa_uuid]);
      }
    }

    const qryUpdateOrderNumber = `
        UPDATE purchasing.sales_contract_noa a
        INNER JOIN (
            SELECT noa_uuid, noa_uuid_text,  ROW_NUMBER() OVER(ORDER BY sales_date) - 1 AS new_sub_order_no 
            FROM purchasing.sales_contract_noa 
            WHERE sales_contract_id = uuid_to_bin(?,1)
        ) b ON a.noa_uuid = b.noa_uuid
        set a.sub_order_no = b.new_sub_order_no`;

    await conn.query(qryUpdateOrderNumber, [sales_contract_id]);

    return lastNoaUuid;
  },
  SaveFinishedProductQuality: async ({ conn, scid, noaUuid, gridQuality }) => {
    const qryQuality = `insert into purchasing.sales_contract_finished_product_quality (sales_contract_finished_product_quality_id, sales_contract_id, noa_uuid, unit, test_description, specification) 
                          values (archem_master.new_snowflake_id(), uuid_to_bin(?,1), uuid_to_bin(?,1), ?, ?, ?)` ;
    for (let i = 0, t = gridQuality.length; i < t; i++) {
      const inst = gridQuality[i];
      const qryParams = [scid, noaUuid, inst.unit, inst.test_description, inst.specification];
      await conn.query(qryQuality, qryParams);
    }
  },
  SaveGrids: async ({ conn, scid, noaUuid, gridQuality }) => {
    // await conn.query(`delete from purchasing.sales_contract_quality where sales_contract_id = UUID_TO_BIN(?,1) and noa_uuid = uuid_to_bin(?,1)`, [scid, noaUuid]);
    const qryQuality = `insert into purchasing.sales_contract_quality (sales_contract_id, noa_uuid, quality_id, quality_name) 
                          values (uuid_to_bin(?,1), uuid_to_bin(?,1), ?,?)` ;
    for (let i = 0, t = gridQuality.length; i < t; i++) {
      const inst = gridQuality[i];
      const qryParams = [scid, noaUuid, inst.quality_id, inst.description];
      await conn.query(qryQuality, qryParams);
    }
  },
  SaveSalesContractAtwFields: async ({ conn, sales_contract_id, atw_rules_uuid }) => {

    await conn.query(`delete from purchasing.sales_contract_atw_fields where sales_contract_id = uuid_to_bin(?,1)`, [sales_contract_id]);
    const qry = `                
        INSERT INTO purchasing.sales_contract_atw_fields 
            (sales_contract_id, fields_in_atw_uuid, same_value_with_fields_in_atw_uuid, atw_field_name, same_value_with_atw_field_name, atw_field_uom_id, same_value_with_atw_field_uom_id)
        SELECT 
            uuid_to_bin('${sales_contract_id}',1),
            b.fields_in_atw_uuid, 
            b.value_same_with_fields_in_atw_uuid,
            f.atw_field_name,
            f2.atw_field_name AS same,
            b.fields_in_atw_uuid_uom_id,
            b.value_same_with_fields_in_atw_uuid_uom_id
        FROM purchasing.master_sales_contract_fields_in_atw_rules  a 
        inner join purchasing.master_sales_contract_fields_in_atw_rules_details b ON a.atw_rules_uuid = b.atw_rules_uuid
        INNER JOIN purchasing.master_sales_contract_fields_in_atw f ON b.fields_in_atw_uuid = f.fields_in_atw_uuid
        LEFT JOIN purchasing.master_sales_contract_fields_in_atw f2 ON b.value_same_with_fields_in_atw_uuid = f2.fields_in_atw_uuid
        WHERE a.atw_rules_uuid = uuid_to_bin(?,1);
        `;

    await conn.query(qry, [atw_rules_uuid]);
  },
  SaveSalesContract: async ({ conn, details, sales_contract_id }) => {
    const sql = require('../../sql-query-generator');
    details.date_entered = null;
    const qrySC = sql.replaceInto('purchasing.sales_contract', details, {
      sales_contract_id: `uuid_to_bin('${sales_contract_id}',1)`,
      seller_id: Uuid_To_Bin(details.seller_id),
      plant_uuid: Uuid_To_Bin(details.plant_uuid), // `UUID_TO_BIN('${NullIfEmpty(details.plant_uuid)}', 1)`,
      sales_type_uuid: Uuid_To_Bin(details.sales_type_uuid),
      quantity_basis_for_billing_uuid: Uuid_To_Bin(details.quantity_basis_for_billing_uuid),
      transaction_type_uuid: Uuid_To_Bin(details.transaction_type_uuid),
      atw_rules_uuid: Uuid_To_Bin(details.atw_rules_uuid),
      date_entered: 'now()'
    });
    await conn.query(qrySC.text, qrySC.values);
  },
  GenerateNewSalesContractNo: async ({ conn, details, isEditing }) => {
    if (!isEditing) {
      const qryContractNo = `
                UPDATE purchasing.sales_contract_master_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE prefix = 'SC';
                SELECT CONCAT('SC', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @sales_contract_no;
                SELECT @sales_contract_no as sales_contract_no;
                SELECT @sales_contract_no := null;
            `;
      const resContractNo = await conn.query(qryContractNo);
      return resContractNo[0][2][0].sales_contract_no;
    }

    return details.contract_number;
  },
  GetKeysForDetailsOnlyAndSetToNull: async ({ details }) => {
    let _sc_details = RemoveObjectKeys(details, ['atw_fields_to_show', 'type_of_order', 'save_trade_position', 'save_as_draft', 'total_formatted', 'notice_of_awards', 'temp_currency_id', 'temp_price', 'temp_price_in_words', 'temp_price_uom_id']);
    ['plus_minus_quantity'].forEach(field => _sc_details[field] = NullIfEmpty(_sc_details[field]));
    return _sc_details;
  },
  LogToHistory: async ({ conn, sales_contract_id, noa_uuid, sales_contract_sent_mail_id = null, transaction_by, transaction_description, transaction_details = null }) => {
    const qry = `
            insert into purchasing.sales_contract_history 
                (transaction_date, sales_contract_id, noa_uuid, sales_contract_sent_mail_id, 
                transaction_by, transaction_description, transaction_details)
            values (now(), uuid_to_bin(?,1), uuid_to_bin(?,1), ?, ?, ?, ?)
            `;
    await conn.query(qry, [sales_contract_id, noa_uuid, sales_contract_sent_mail_id, transaction_by, transaction_description, transaction_details]);
  },
  ChangeStatus: async ({ conn, noa_uuid, status_name }) => {
    const qry = `
            SELECT NULL INTO @status_id;
            SELECT status_id into @status_id FROM purchasing.master_sales_contract_status WHERE status_name = ?;
            UPDATE purchasing.sales_contract_noa set status_id = @status_id where noa_uuid = uuid_to_bin(?,1);
            `;

    await conn.query(qry, [status_name, noa_uuid]);

  },
  GetAuditRecord: async ({ sales_contract_id, conn }) => {

    const qry = `
                select sales_contract_id_text, contract_number, seller, customer, buyers_name, email,
                    tin, address, product, quantity, quantity_uom, plant_name, for_notice_of_awards 
                from purchasing.vw_sales_contract_details_for_audit where sales_contract_id = uuid_to_bin(?,1);
                select 
                    sales_contract_id_text, noa_uuid_text, sales_date, quantity, quantity_uom_name, quantity_in_words, quantity_comments, currency_symbol, price, price_uom_name, price_in_words, tax_rate_name, packaging_name, method_name, delivery_name, period, terms, others, payment_name, freight_type_name, freight_type_others, shipping_terms, tender_of_delivery_name, pickup_dates, hauler_representative, hauler_contact_no, allowable_lead_time, point_of_origin_company, p_o_address, p_o_representative, p_o_contact_no, point_of_destination_company, p_d_address, p_d_representative, p_d_contact_no, other_terms, documents_required 
                from purchasing.vw_sales_contract_noa_for_audit where sales_contract_id = uuid_to_bin(?,1);
            `;

    const res = await conn.query(qry, [sales_contract_id, sales_contract_id]);
    return {
      sales_contract_details: res[0][0],
      noa_details: res[0][1]
    }
  },
  AuditSalesContractDetailsAndNoa: async ({ sales_contract_id, isEditing, entered_by, conn, oldRecord }) => {
    if (isEditing) {
      const util = require('./SalesContract');
      const newRecord = await util.GetAuditRecord({ sales_contract_id, conn });


      const _diffTable = require('../../helpers/DeepDiffTable');
      let _changesLogs = _diffTable.DeepDiffTable(oldRecord.sales_contract_details, newRecord.sales_contract_details, 'sales_contract_id_text');

      // for (i = 0, t = oldRecord.noa_details.length; i < t; i++) {
      _changesLogs += _diffTable.DeepDiffTable(oldRecord.noa_details, newRecord.noa_details, 'noa_uuid_text');
      // }

      if (!isEmptyNullOrUndefined(_changesLogs)) {
        await conn.query(`insert into purchasing.sales_contract_history set sales_contract_id = uuid_to_bin(?,1),
                         sales_contract_sent_mail_id = null, transaction_date = now(), 
                         transaction_by=?, transaction_description='Updated Values',transaction_details=?;`, [sales_contract_id, entered_by, _changesLogs]);
      }
    }
  },
  StartAudit: async ({ sales_contract_id, isEditing, conn, entered_by }) => {
    if (!isEditing) {
      await conn.query(`insert into purchasing.sales_contract_history set sales_contract_id = uuid_to_bin(?,1),
                             sales_contract_sent_mail_id = null, transaction_date = now(), 
                             transaction_by=?, transaction_description='Created Sales Contract';`, [sales_contract_id, entered_by]);
    }

    const util = require('./SalesContract');
    const oldRecord = await util.GetAuditRecord({ sales_contract_id, conn });
    return {
      sales_contract_details: oldRecord.sales_contract_details,
      noa_details: oldRecord.noa_details
    }
  },
  GetSalesContractToApprove: async ({ sales_contract_id, approver_user_id }) => {
    const qryDetails = `
        SELECT null, null into @sales_contract_id, @noa_uuid;

        select 
            bin_to_uuid(sales_contract_id,1) as sales_contract_id,
            bin_to_uuid(noa_uuid,1) as noa_uuid
        from purchasing.sales_contract_approvers 
        where sales_contract_id = uuid_to_bin(?,1) 
            and (approver_user_id = ? or alternate_approver_user_id = ? or third_approver_user_id = ?) 
            and date_approved is null 
        order by approver_sequence 
        limit 1;`
    const res = await db.query(qryDetails, [sales_contract_id, approver_user_id, approver_user_id, approver_user_id])
    return {
      sales_contract_id: res[1][0].sales_contract_id,
      noa_uuid: res[1][0].noa_uuid
    }
  },
  GetSalesContractEmailToCustomerDetails: async ({ sales_contract_id, noa_uuid, isForApprover = false }) => {
    let qry = `
            SELECT settings_value as email_body FROM purchasing.settings WHERE settings_name = 'sc_mail_customer_body'; 
            SELECT settings_value as email_cc FROM purchasing.settings WHERE settings_name = 'sc_mail_customer_cc'; 
            SELECT settings_value as email_subject FROM purchasing.settings WHERE settings_name = 'sc_mail_customer_subject';
        `;

    if (isForApprover) {
      qry = `
                SELECT settings_value as email_body FROM purchasing.settings WHERE settings_name = 'sc_mail_approver_body'; 
                SELECT settings_value as email_cc FROM purchasing.settings WHERE settings_name = 'sc_mail_approver_cc'; 
                SELECT settings_value as email_subject FROM purchasing.settings WHERE settings_name = 'sc_mail_approver_subject';
            `;
    }
    const resEmail = await db.query(qry);

    let qryDetails = `  
        SELECT 
            a.sales_contract_id_text as sales_contract_id,
            a.sales_contract_id_text,
            a.noa_uuid,
            a.noa_uuid_text,
            a.contract_number as 'CONTRACT_NUMBER',
            a.sales_date AS 'SALES_DATE',
            a.seller_name AS 'SELLER',
            a.customer AS 'CUSTOMER',
            a.buyers_name AS 'BUYERS_NAME',
            a.email,
            a.tin,
            a.address,
            a.product_name AS 'PRODUCT',
            FORMAT(a.noa_quantity,0) AS 'QUANTITY',
            a.qty_uom_name AS 'QUANTITY_UOM',
            a.quantity_in_words,
            a.quantity_comments,
            a.currency_symbol AS 'CURRENCY',
            a.price AS 'PRICE',
            a.price_uom_name as 'PRICE_UOM',
            a.entered_by AS 'PREPARED_BY',
            a.attachments_external,
            a.attachments_internal,
            a.archem_signed_pdf_path,
            a.temp_pdf_path,
            b.first_approver_full_name AS 'APPROVER_NAME',
            a.for_notice_of_awards,
            a.sub_order_no,
            case when a.for_notice_of_awards = 0 and a.sub_order_no = 0 then ' - NEW ORDER'
                 else ''
            end as email_subject_additional,
            case when a.for_notice_of_awards = 1 and a.sub_order_no = 0 then 'NOA - NEW ORDER'
                 when a.for_notice_of_awards = 1 and a.sub_order_no > 0 then 'NOA - PRICING'
                 else ''
            end as 'NOA_DETAILS'
        from purchasing.vw_sales_contract_noa a
        LEFT JOIN purchasing.vw_sales_contract_noa_current_approver b ON a.noa_uuid = b.noa_uuid
        WHERE a.sales_contract_id = uuid_to_bin(?,1) 
            and a.noa_uuid = uuid_to_bin(?,1)
        `;

    let qryParams = [sales_contract_id, noa_uuid];
    const resDetails = await db.query(qryDetails, qryParams);
    const handlebars = require('handlebars');
    let email_body = resEmail[0][0].email_body;
    let email_subject = resEmail[2][0].email_subject;

    const fields = ['ACKNOWLEDGE RECEIPT', 'APPROVER NAME', 'COMPANY NAME', 'BUYERS NAME', 'CONTRACT NUMBER', 'CURRENCY', 'CUSTOMER', 'PREPARED BY', 'PRICE', 'PRICE UOM', 'PRODUCT', 'QUANTITY UOM', 'QUANTITY', 'SALES DATE', 'SELLER', 'NOA DETAILS'];

    if (resDetails[0].email_subject_additional === ' - NEW ORDER') {
      email_body = email_body.replace(/NOA: {NOA DETAILS}/g, 'NEW ORDER');
      email_body = email_body.replace(/NOA:&nbsp;<\/span>{NOA DETAILS}&nbsp;/g, 'NEW ORDER')
    }

    if (!IsTrue(resDetails[0].for_notice_of_awards)) {
      email_subject = email_subject.replace(/ - {NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/- {NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/-{NOA DETAILS}/g, '');
      email_subject = email_subject.replace(/{NOA DETAILS}/g, '');

      email_body = email_body.replace(/     NOA: {NOA DETAILS}/g, '');
      email_body = email_body.replace(/NOA: {NOA DETAILS}/g, '');
      email_body = email_body.replace(/{NOA DETAILS}/g, '');
      email_body = email_body.replace(/NOA:/g, '');

    }

    if (resDetails[0].email_subject_additional === ' - NEW ORDER') {
      email_subject = email_subject.replace(/FOR APPROVAL/g, 'NEW ORDER - FOR APPROVAL')
      email_body = email_body.replace(/NOA: {NOA DETAILS}/g, 'NEW ORDER');
    }

    for (let field of fields) {
      let _search = `{${field}}`;
      let _replace = `{{{${field.replace(/ /g, '_')}}}}`;

      email_body = email_body.replace(new RegExp(_search, "g"), _replace);
      email_subject = email_subject.replace(new RegExp(_search, "g"), _replace);
    }
    let template = handlebars.compile(email_body);
    let templateSubject = handlebars.compile(email_subject);

    const config = require('config');
    let emailDetails = resDetails[0];
    emailDetails['ACKNOWLEDGE_RECEIPT'] = `<div style="margin: 32px 0px 32px 0px; text-align: center;">
        <a style="margin-right: 10px; background-color: #288CF4; padding: 8px 16px 8px 16px; text-decoration: none; color: #fff; border-radius: 0px; font-size:13px;" 
            href="${config.get('archemurl')}salescontract/confirmreceipt/${sales_contract_id.replace(/-/g, '')}/${noa_uuid.replace(/-/g, '')}">
            ACKNOWLEDGE RECEIPT
        </a> 
    </div>`;

    return {
      body: template(emailDetails),
      cc: resEmail[1][0].email_cc,
      contract_number: resDetails[0].CONTRACT_NUMBER,
      email: resDetails[0].email,
      ship_to_email: resDetails[0].email,
      subject: templateSubject(resDetails[0]),
      attachments_internal: resDetails[0].attachments_internal,
      attachments_external: resDetails[0].attachments_external,
      archem_signed_pdf_path: resDetails[0].archem_signed_pdf_path,
      temp_pdf_path: resDetails[0].temp_pdf_path
    }
  },
  ReGenerateSalesContractPdf: async ({ sales_contract_id, noa_uuid }) => {
    // const res = await db.query(`SELECT mpos.status_name FROM purchasing.sales_contract sc INNER JOIN purchasing.master_purchase_order_status mpos ON sc.status_id = mpos.status_id WHERE sc.sales_contract_id = uuid_to_bin(?,1)`, [sales_contract_id])
    const res = await db.query(`
        SELECT mpos.status_name 
        FROM purchasing.sales_contract sc 
        INNER JOIN purchasing.sales_contract_noa noa ON sc.sales_contract_id = noa.sales_contract_id
        INNER JOIN purchasing.master_sales_contract_status mpos ON noa.status_id = mpos.status_id 
        WHERE sc.sales_contract_id = uuid_to_bin(?,1)
            AND noa.noa_uuid = uuid_to_bin(?,1)
        `, [sales_contract_id, noa_uuid])
    if (['For Archem Final Verification', 'For Supplier Acknowledgement', 'Final'].indexOf(res[0].status_name) > -1) {
      return false;
    }

    const util = require('./SalesContract');
    await util.GenerateExcelPdf({ scid: sales_contract_id })
    return true;
  },
  MoveSignedPdfToExternal: async ({ signed_pdf_path, uuid, noa_uuid }) => {
    const path = require('path');
    const fs = require('fs');
    const config = require('config');

    const util = require('./SalesContract');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, noa_uuid);

    let _signedPdfMainFolder = '';
    if (fs.existsSync(signed_pdf_path)) {
      _signedPdfMainFolder = path.join(_generatedDefaultDirectory.scfiles, '/external/', `${noa_uuid}.pdf`);
      fs.mkdirSync(path.dirname(_signedPdfMainFolder), { recursive: true });
      await fs.copyFileSync(signed_pdf_path, _signedPdfMainFolder);
    } else {
      console.log(`the signed sales contract pdf ${signed_pdf_path}`)
      throw new Error('The signed sales contract PDF could not be found. Please refresh the page to regenerate the signed PDF.');
    }
    return _signedPdfMainFolder;
  },
  AttachDigitalSignature: async ({ worksheet, workbook, sales_contract_id, noa_uuid, approver_user_id }) => {
    const path = require('path');
    const qry = `
            select a.full_name, digital_signature_id , b.top_cell, b.bottom_cell, b.is_stretch, coalesce(b.top_cell_row_adjustment,0) as top_cell_row_adjustment
            from archem_system.users a
            left join archem_system.user_signature_settings b on a.user_id = b.user_id
            where a.user_id = ?
              and app_name = 'purchasing_so';
            select signatory_row_number from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1) and noa_uuid = uuid_to_bin(?,1);
            `;
    //(select settings_value from purchasing.settings where settings_name = 'sc_final_approver') 
    const res = await db.query(qry, [approver_user_id, sales_contract_id, noa_uuid]);

    // await attach(res[0]);
    if (res[0].length === 0) { return; }
    const settings = res[0][0];
    const signatureRowStart = res[1][0].signatory_row_number;
    const signatoryName = res[0][0].full_name;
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

    worksheet.getCell("G" + (signatureRowStart - 1)).value = signatoryName;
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

  },
  GetSalesContractPdfFile: async ({ uuid, noa_uuid, approver_user_id }) => {
    const fs = require('fs');
    const replaceExt = require('replace-ext');

    const util = require('./SalesContract');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, noa_uuid);

    const qryApprover = `select full_name from archem_system.users where user_id = ?;`;
    const resApp = await db.query(qryApprover, [approver_user_id]);

    const path = require('path');
    let workbook = new Excel.Workbook();

    const resTempPath = await db.query(`select temp_pdf_path from purchasing.sales_contract_noa where noa_uuid = uuid_to_bin(?,1)`, [noa_uuid]);
    let file = resTempPath[0].temp_pdf_path;
    file = replaceExt(file, '.xlsx');

    if (!fs.existsSync(file)) {
      await util.GenerateExcelPdf({ scid: uuid, noa_uuid, with_signature: false });
    }
    // const file = path.join(_generatedDefaultDirectory.scfiles, `/external/${noa_uuid}.xlsx`);
    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet("SalesContract");
    // worksheet.getCell('D90').value = resApp[0].full_name;
    await util.AttachDigitalSignature({ sales_contract_id: uuid, noa_uuid, worksheet, workbook, approver_user_id });

    const config = require('config');
    const { v4: uuidv4 } = require('uuid')
    // const _newname = uuidv4();
    const _newFilePreview = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.xlsx'));
    const _newFilePreviewPDF = path.join(config.get('directory_temporary'), '/', (noa_uuid + approver_user_id.replace(' ', '_') + '.pdf'));
    await workbook.xlsx.writeFile(_newFilePreview);
    await ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

    return _newFilePreviewPDF;
  },
  GetStatusId: async ({ conn, saveAsDraft, isTemporaryContract }) => {
    let qryStatus = `SELECT bin_to_uuid(status_id, 1) as status_id
                                FROM purchasing.master_sales_contract_status
                                WHERE status_name = 'Draft'`;
    if (!saveAsDraft) {
      // COMMENTED - needs to go for verification first
      // qryStatus = `SELECT
      //                 bin_to_uuid(status_id, 1) as status_id
      //             FROM purchasing.master_sales_contract_status
      //             WHERE status_name = '${isTemporaryContract ? "Temp Contract - For Archem Approval" : "For Archem Approval"}' `;
      qryStatus = `select bin_to_uuid(status_id, 1) as status_id from purchasing.master_sales_contract_status where status_name ='Archem Initial Verification'`;
    }
    const resStatus = await conn.query(qryStatus);
    return resStatus[0][0].status_id;
  },
  GenerateUuid: async ({ conn }) => {
    const res = await conn.query('select uuid() as uuid');
    return res[0][0].uuid;
  },
  IsValidUuid: async ({ conn, uuid }) => {
    const res = await conn.query('select is_uuid(?) as is_valid', [uuid]);
    return res[0][0].is_valid;
  },
  GetDefaultAttachmentsDirectory: async (txnid, noa_uuid) => {
    const path = require('path');
    const moment = require('moment');
    let _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");

    if (IsEmptyNullOrUndefined(noa_uuid)) {
      const res = await db.query(`select CONCAT(DATE_FORMAT(sales_date, '%Y'), '/', DATE_FORMAT(sales_date, '%m%Y')) AS sales_date, noa.noa_uuid_text as noa_uuid, noa.archem_signed_pdf_path FROM purchasing.vw_sales_contract_latest_noa noa where sales_contract_id = uuid_to_bin(?,1)`, [txnid]);
      if (res.length > 0) {
        _folderYearMonth = res[0].sales_date;
        noa_uuid = res[0].noa_uuid;
      }
    } else {
      const res = await db.query(`select CONCAT(DATE_FORMAT(sales_date, '%Y'), '/', DATE_FORMAT(sales_date, '%m%Y')) AS sales_date FROM purchasing.sales_contract_noa noa where sales_contract_id = uuid_to_bin(?,1) and noa_uuid = uuid_to_bin(?,1)`, [txnid, noa_uuid]);
      if (res.length > 0) {
        _folderYearMonth = res[0].sales_date;
      }
    }

    // const fs = require('fs');
    let _newtxnid = txnid.replace(/-/g, '');
    let _new_noa_uuid = noa_uuid.replace(/-/g, '');
    const config = require('config');

    const attachmentsDirectory = path.join(config.get('directory_mails'), `/${_folderYearMonth}/${_newtxnid}/${_new_noa_uuid}`);
    const poFilesDirectory = path.join(config.get('directory_scfiles'), `/${_folderYearMonth}/${_newtxnid}/${_new_noa_uuid}`);
    const tempAttachments = path.join(config.get('upload_temp_directory'), `/${_folderYearMonth}`);
    const confirmPoManual = path.join(config.get('directory_confirmpomanual'), `/${_folderYearMonth}`);
    const customerConfirm = path.join(config.get('directory_customer_confirm'), `/${_folderYearMonth}/${_newtxnid}/${_new_noa_uuid}`);
    const tempConfirmAttachments = path.join(config.get('directory_temporary'));
    const mergedPdfDirectory = path.join(config.get('directory_scfiles'), `/${_folderYearMonth}/${_newtxnid}`);

    return {
      attachments: attachmentsDirectory,
      scfiles: poFilesDirectory,
      tempattachments: tempAttachments,
      confirmpomanual: confirmPoManual,
      customerConfirm: customerConfirm,
      tempconfirmattachments: tempConfirmAttachments,
      mergedPdfDirectory,
      noa_uuid
    }
  },
  MoveSalesContractAttachments: async ({ files, isInternal, txnid, noa_uuid }) => {
    const util = require('./SalesContract');
    const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(txnid, noa_uuid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');

    const _newDir = path.join(_defaultDirectory.scfiles, (isInternal ? '/internal' : '/external'));

    fs.mkdirSync(_newDir, { recursive: true });

    files.forEach(file => {
      let skipFile = false;
      if (file.hasOwnProperty('path') && fs.existsSync(file.path)) {
        skipFile = true;
        _movedFiles.push(file)
      }

      if (!skipFile) {
        const _newpath = path.join(_newDir, '/', (file.new_file_uid + '.' + file.extension.replace('.', '')));
        const _oldpath = file.hasOwnProperty('tempdirpath') ? file.tempdirpath : file.path;
        // const _oldpath = file.tempdirpath; // path.join(_defaultDirectory.tempattachments, (file.new_file_uid + '.' + file.extension.replace('.','')));
        if (!fs.existsSync(_newpath)) {
          fs.copyFileSync(_oldpath, _newpath);
        }
        let _newfile = JSON.parse(JSON.stringify(file));
        _newfile.path = _newpath;
        _movedFiles.push(_newfile);
      }
    });
    return _movedFiles;
  },
  SaveApprovers: async ({ conn, scid, approvers }) => {
    await conn.query(`UPDATE purchasing.sales_contract_approvers set date_approved = now(), approved_by = 'system' where sales_contract_id = uuid_to_bin(?,1) and date_approved is null`, [scid]);

    const res = await conn.query('select noa_uuid_text from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1) order by sales_date desc limit 1', [scid]);
    let noa_uuid = null;
    if (res[0].length > 0) {
      noa_uuid = res[0][0].noa_uuid_text;
    }
    let seq = 1;
    for (const { approver_user_id, alternate_approver_user_id, third_approver_user_id } of approvers) {
      const qry = `INSERT INTO purchasing.sales_contract_approvers 
                            (sales_contract_id, approver_user_id, alternate_approver_user_id, third_approver_user_id, approver_sequence, noa_uuid)
                         VALUES (uuid_to_bin(?,1), ?, ?, ?, ?, uuid_to_bin(?,1))`;
      await conn.query(qry, [scid, approver_user_id, alternate_approver_user_id, third_approver_user_id, seq, noa_uuid]);
      seq++;
    }
  },
  GetLatestSignedUnsignedPdf: async ({ scid, noa_uuid }) => {
    let qry = `
            select  
                noa.archem_signed_pdf_path,
                noa.temp_pdf_path
            FROM purchasing.vw_sales_contract_latest_noa noa 
            where sales_contract_id = uuid_to_bin(?,1);
        `;
    let qryParams = [scid]

    if (!IsEmptyNullOrUndefined(noa_uuid)) {
      qry = `
            select 
                noa.archem_signed_pdf_path,
                noa.temp_pdf_path
            FROM purchasing.sales_contract_noa noa 
            where noa_uuid = uuid_to_bin(?,1)`;
      qryParams = [noa_uuid]
    }

    const res = await db.query(qry, qryParams);
    return {
      archem_signed_pdf_path: res[0].archem_signed_pdf_path,
      temp_pdf_path: res[0].temp_pdf_path
    }
  },
  GenerateExcelPdf: async ({ scid, noa_uuid, with_signature = true, conn }) => {
    const Excel = require('exceljs');
    const moment = require('moment');
    const dbQuery = conn || db;
    const qryDetails = `
            SELECT 
                bin_to_uuid(sc.sales_contract_id,1) AS sales_contract_id,
                purchasing.fn_short_date(sc.sales_date) AS sales_date,
                sc.noa_quantity as quantity,
                sc.qty_uom_name,
                sc.customer_name,
                sc.email,
                sc.tin,
                sc.address, 
                sc.contract_number,
                sc.seller_name,
                sc.product_name, 
                sc.packaging_name,
                sc.method_name,
                sc.quantity_in_words,
                sc.quantity_comments,
                sc.price_uom_name,
                sc.currency_symbol, 
                sc.price,
                sc.price_in_words,
                sc.tax_rate_name,
                sc.delivery_name,
                sc.period,
                sc.payment_name,
                sc.terms,
                sc.others,
                sc.terms_quantity_name,
                sc.terms_quality_name,
                sc.contract_terms,
                sc.plus_minus_is_percentage,
                sc.plus_minus_quantity,
                sc.show_product_name_in_pdf,
                sc.product,
                sc.shipping_remarks,
                sc.is_finished_product,
                sc.hs_code,
                sc.remit_payment_account_number,
                sc.remit_payment_account_name,
                sc.remit_payment_bank_name,
                sc.remit_payment_bank_address_or_branch,
                sc.remit_payment_currency
            from purchasing.vw_sales_contract_noa sc 
            WHERE sc.sales_contract_id = uuid_to_bin(?,1)
                and sc.noa_uuid = uuid_to_bin('${noa_uuid}',1);

            SELECT IFNULL(scq.quality_name, msq.quality_name) AS quality_name
            FROM purchasing.sales_contract_quality scq
            LEFT JOIN purchasing.master_sc_quality msq ON scq.quality_id = msq.quality_id
            WHERE scq.sales_contract_id = uuid_to_bin(?,1) and  scq.noa_uuid = uuid_to_bin('${noa_uuid}',1);
 
            select p.address1 as address
            from purchasing.sales_contract sc
            inner join archem_system.archem_plants p on sc.plant_uuid = p.plant_uuid
            where sc.sales_contract_id = uuid_to_bin(?,1);

            select sales_contract_finished_product_quality_id AS finished_products_quality_id,
              unit,
              test_description,
              specification,
              noa_uuid_text AS noa_uuid
            from purchasing.sales_contract_finished_product_quality
            WHERE sales_contract_id = uuid_to_bin(?,1) and noa_uuid = uuid_to_bin('${noa_uuid}',1);;
            `;

    const resDetails = await dbQuery.query(qryDetails, [scid, scid, scid, scid, scid]);
    const details = conn ? resDetails[0][0][0] : resDetails[0][0];
    const qualities = conn ? resDetails[0][1] : resDetails[1];
    const plant_address = conn ? resDetails[0][2][0].address : resDetails[2][0].address;
    const finish_product_qualities = conn ? resDetails[0][3] : resDetails[3];
    const is_finished_product = IsTrue(details.is_finished_product);
    // const noas = resDetails[2].length > 0 ? resDetails[2][0] : null;


    // console.log('start generating excelpdf');
    const path = require('path');
    let workbook = new Excel.Workbook();

    const isSellerKazel = details.seller_name === 'KAZEL TRADING';
    const util = require('./SalesContract');
    let _template = isSellerKazel ? 'SalesContract_KAZEL.xlsx' : 'SalesContract.xlsx';

    if (!isSellerKazel && is_finished_product) {
      _template = 'SalesContract_FinishedProduct.xlsx'
    }

    let _worksheet = 'SalesContract';
    const file = __dirname + `/templates/${_template}`;
    workbook = await workbook.xlsx.readFile(file);
    let worksheet = workbook.getWorksheet(_worksheet);
    const scdate = moment(details.sales_date, 'YYYY-MM-DD').format('dddd, D MMMM YYYY');

    worksheet.getCell("I11").value = scdate;
    // worksheet.getCell("I5").value = params.details.revision_no;
    const numeral = require('numeral');

    const _contractQty = details.quantity;
    const _contractQtyInWords = details.quantity_in_words;
    const _contractPrice = details.price;
    const _contractPriceInWOrds = details.price_in_words;

    const _qty = numeral(+_contractQty).format('0,0');
    const _qty_with_uom = _qty + ' ' + details.qty_uom_name;
    const isTemporary = IsEmptyNullOrUndefined(details.contract_number);

    // worksheet.getCell("C4").value = `           ${plant_address}`;
    worksheet.getCell("C11").value = details.customer_name;
    worksheet.getCell("C12").value = details.email;
    worksheet.getCell("C13").value = details.tin;
    worksheet.getCell("C14").value = details.address;
    worksheet.getCell("M12").value = details.contract_number;
    worksheet.getCell("C21").value = details.seller_name;

    let product = details.product_name;
    if (IsTrue(details.show_product_name_in_pdf)) {
      product += ` (PRODUCT NAME: ${details.product.toUpperCase()})`;
    }

    worksheet.getCell("C23").value = product;
    // worksheet.getCell("C25").value = details.packaging_name;
    worksheet.getCell("C25").value = details.hs_code;
    worksheet.getCell("C27").value = details.method_name;
    worksheet.getCell("C29").value = _qty_with_uom; //+details.quantity; //worksheet.getCell("C29").value = _qty_with_uom; //+details.quantity;
    worksheet.getCell("C30").value = _contractQtyInWords;
    worksheet.getCell("C31").value = details.quantity_comments;

    let rowCtr = 31;
    if (isEmptyNullOrUndefined(details.quantity_comments)) {
      worksheet.getCell(`C${rowCtr}`).value = details.terms_quantity_name;
      rowCtr++;
    } else {
      rowCtr++;
      worksheet.getCell(`C${rowCtr}`).value = details.terms_quantity_name;
      rowCtr++;
    }

    if (IsTrue(details.plus_minus_is_percentage)) {
      worksheet.getCell(`C${rowCtr}`).value = `With +/- Allowable ${strToNumber(details.plus_minus_quantity).toFixed()}%`;
      rowCtr++;
    }
    rowCtr++;

    // worksheet.getCell("C28").numFmt = '_(* #,##0.000_);_(* (#,##0.000);_(* "-"??_);_(@_)';
    worksheet.getCell(`A${rowCtr}`).value = 'Quality';
    await util.setCellToBold({ worksheet: worksheet, cellAddress: (`A${rowCtr}`) });
    worksheet.getCell(`B${rowCtr}`).value = ':';

    if (!is_finished_product) {
      for (let i = 0, t = qualities.length; i < t; i++) {
        worksheet.getCell("C" + rowCtr).value = qualities[i].quality_name;
        worksheet.mergeCells("C" + rowCtr + ":M" + rowCtr);
        util.setCellAlignment({ worksheet: worksheet, cellAddress: "C" + rowCtr });
        rowCtr++;
      }
      // worksheet.getCell("C" + rowCtr).value = details.terms_quality_name;
      // worksheet.mergeCells(`C${rowCtr}:M${rowCtr}`);
    } else {
      worksheet.getCell(`C${rowCtr}`).value = 'UNIT';
      worksheet.getCell(`E${rowCtr}`).value = 'TEST DESCRIPTION';
      worksheet.getCell(`J${rowCtr}`).value = 'SPECIFICATION';
      await util.setCellAllBorder({ worksheet, cellAddress: `C${rowCtr}` });
      await util.setCellAllBorder({ worksheet, cellAddress: `E${rowCtr}` });
      await util.setCellAllBorder({ worksheet, cellAddress: `J${rowCtr}` });

      worksheet.mergeCells(`C${rowCtr}:D${rowCtr}`);
      worksheet.mergeCells(`E${rowCtr}:I${rowCtr}`);
      worksheet.mergeCells(`J${rowCtr}:M${rowCtr}`);

      await util.setCellToBold({ worksheet: worksheet, cellAddress: (`C${rowCtr}`) });
      await util.setCellToBold({ worksheet: worksheet, cellAddress: (`E${rowCtr}`) });
      await util.setCellToBold({ worksheet: worksheet, cellAddress: (`J${rowCtr}`) });
      await util.setCellAlignment({ worksheet: worksheet, cellAddress: `C${rowCtr}`, horizontal: 'center' });
      await util.setCellAlignment({ worksheet: worksheet, cellAddress: `E${rowCtr}`, horizontal: 'center' });
      await util.setCellAlignment({ worksheet: worksheet, cellAddress: `J${rowCtr}`, horizontal: 'center' });


      rowCtr++;
      for (let i = 0, t = finish_product_qualities.length; i < t; i++) {
        worksheet.getCell(`C${rowCtr}`).value = finish_product_qualities[i].unit;
        worksheet.getCell(`E${rowCtr}`).value = finish_product_qualities[i].test_description;
        worksheet.getCell(`J${rowCtr}`).value = finish_product_qualities[i].specification;

        await util.setCellAllBorder({ worksheet, cellAddress: `C${rowCtr}` });
        await util.setCellAllBorder({ worksheet, cellAddress: `E${rowCtr}` });
        await util.setCellAllBorder({ worksheet, cellAddress: `J${rowCtr}` });

        worksheet.mergeCells(`C${rowCtr}:D${rowCtr}`);
        worksheet.mergeCells(`E${rowCtr}:I${rowCtr}`);
        worksheet.mergeCells(`J${rowCtr}:M${rowCtr}`);

        await util.setCellAlignment({ worksheet: worksheet, cellAddress: `C${rowCtr}`, horizontal: 'center' });
        await util.setCellAlignment({ worksheet: worksheet, cellAddress: `E${rowCtr}`, horizontal: 'center' });
        await util.setCellAlignment({ worksheet: worksheet, cellAddress: `J${rowCtr}` });

        rowCtr++;
      }
    }
    rowCtr += 2;
    worksheet.getCell(`A${rowCtr}`).value = 'Terms Quality';
    await util.setCellToBold({ worksheet: worksheet, cellAddress: (`A${rowCtr}`) });
    worksheet.getCell(`B${rowCtr}`).value = ':';
    worksheet.getCell("C" + rowCtr).value = details.terms_quality_name;
    worksheet.mergeCells(`C${rowCtr}:M${rowCtr}`);
    rowCtr += 2;

    // const cellPrice = worksheet.getCell("A" + rowCtr); 

    // cellPrice.style = { ...cellPrice.style, font: { ...cellPrice.font, bold: true } };
    await util.setCellToBold({ worksheet: worksheet, cellAddress: ("A" + rowCtr) });

    const __price = _contractPrice; //isTemporary ? strToNumber(details.temp_price) : strToNumber(details.price);
    const __price_uom = details.price_uom_name;
    const __currency_symbol = isTemporary ? details.temp_currency_symbol : details.currency_symbol;

    const _price = numeral(__price).format('0,0.00');
    const _price_with_uom = _price + ' ' + __price_uom;
    const _priceRow = rowCtr;
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Price", colBValue: ":", colCValue: ((__currency_symbol || '') + ' ' + _price_with_uom), rowCtr: rowCtr, rowCtrInsertBy: 1 });
    // worksheet.getCell("C"+ _priceRow).style.alignment = { wrapText: false, vertical: 'top' };
    worksheet.mergeCells("C" + _priceRow + ":K" + _priceRow);
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "C" + _priceRow });
    // worksheet.getCell("C" + rowCtr).style.alignment = { horizontal: 'left' };
    const _priceInWordsRow = rowCtr;
    // rowCtr = WriteToCellAndIncreaseRow({ worksheet, colCValue: details.price_in_words, rowCtr: rowCtr, rowCtrInsertBy: 1 });
    worksheet.getCell("C" + rowCtr).value = _contractPriceInWOrds; // details.price_in_words;
    worksheet.mergeCells("C" + _priceInWordsRow + ":K" + _priceInWordsRow);
    rowCtr++;

    if (!IsEmptyNullOrUndefined(details.tax_rate_name) && details.tax_rate_name !== 'Not Applicable') {
      const _taxRow = rowCtr;
      rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colCValue: details.tax_rate_name, rowCtr: rowCtr });
      worksheet.mergeCells("C" + _taxRow + ":K" + _taxRow);
    } else {
      rowCtr++;
    }

    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    const _deliveryRow = rowCtr;
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Shipping Terms", colBValue: ":", colCValue: details.delivery_name, rowCtr: rowCtr });
    worksheet.mergeCells("C" + _deliveryRow + ":K" + _deliveryRow);

    const _shippingRemarksRow = rowCtr;
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Shipping Remarks", colBValue: ":", colCValue: details.shipping_remarks, rowCtr: rowCtr });
    worksheet.mergeCells("C" + _shippingRemarksRow + ":K" + _shippingRemarksRow);

    const _periodRow = rowCtr;
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Period", colBValue: ":", colCValue: details.period, rowCtr: rowCtr });
    worksheet.mergeCells("C" + _periodRow + ":K" + _periodRow);

    // const _paymentRowCtr = rowCtr;
    // worksheet.getCell("C" + rowCtr).style.alignment = { vertical: 'top' };
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    const _paymentRow = rowCtr;
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Payment", colBValue: ":", colCValue: details.payment_name, rowCtr: rowCtr, mergeCells: { fromCol: "C", toCol: "K" } });
    worksheet.getCell("C" + _paymentRow).style.alignment = { wrapText: true, vertical: 'top' };
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });

    if (!IsEmptyNullOrUndefined(details.remit_payment_account_number)) {
      rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: '', colBValue: '', colCValue: 'Please remit payment via bank transfer to the account details provided below:', rowCtr, mergeCells: { fromCol: 'C', toCol: 'M' } });

      rowCtr = await util.WriteToCell({ worksheet, rowCtr, colValues: { "C": "Account Name", 'E': `: ${details.remit_payment_account_name}` }, mergeCells: [{ fromCol: 'C', toCol: 'D' }, { fromCol: 'E', toCol: 'M' }] });
      rowCtr = await util.WriteToCell({ worksheet, rowCtr, colValues: { "C": "Account No.", 'E': `: ${details.remit_payment_account_number}` }, mergeCells: [{ fromCol: 'C', toCol: 'D' }, { fromCol: 'E', toCol: 'M' }] });
      rowCtr = await util.WriteToCell({ worksheet, rowCtr, colValues: { "C": "Bank Name", 'E': `: ${details.remit_payment_bank_name}` }, mergeCells: [{ fromCol: 'C', toCol: 'D' }, { fromCol: 'E', toCol: 'M' }] });
      rowCtr = await util.WriteToCell({ worksheet, rowCtr, colValues: { "C": "Bank Address/Branch", 'E': `: ${details.remit_payment_bank_address_or_branch}` }, mergeCells: [{ fromCol: 'C', toCol: 'D' }, { fromCol: 'E', toCol: 'M' }] });

      // rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: '', colBValue: '', colCValue: `Account Name: ${details.remit_payment_account_name}`, rowCtr, mergeCells: { fromCol: 'C', toCol: 'M' } })
      // rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: '', colBValue: '', colCValue: `Account No.: ${details.remit_payment_account_number}`, rowCtr, mergeCells: { fromCol: 'C', toCol: 'M' } })
      // rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: '', colBValue: '', colCValue: `Bank Name: ${details.remit_payment_bank_name}`, rowCtr, mergeCells: { fromCol: 'C', toCol: 'M' } })
      // rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: '', colBValue: '', colCValue: `Bank Address/Branch: ${details.remit_payment_bank_address_or_branch}`, rowCtr, mergeCells: { fromCol: 'C', toCol: 'M' } })
    }
    rowCtr++;

    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    const _othersRow = rowCtr;
    const othersTotalRow = (details.others || '').split(/\r\n|\r|\n/).length;
    rowCtr = await util.WriteToCellAndIncreaseRow({ worksheet, colAValue: "Others", colBValue: ":", colCValue: details.others, rowCtr: rowCtr, mergeCells: { fromCol: "C", toCol: "K", rowSpan: othersTotalRow < 3 ? 3 : othersTotalRow } });
    worksheet.getCell("C" + _othersRow).style.alignment = { wrapText: true, vertical: 'top' };
    rowCtr++;

    worksheet.getCell("A" + rowCtr).value = "Kindly confirm acceptance of above by signing and returning by e-mail copy of this contract. If do not object to any of its contents within two (2) working days from receipt, this contract shall be deemed binding and conclusive. Buyer to return to Seller signed original copy of this contract immediately.";
    worksheet.mergeCells("A" + rowCtr + ":M" + (rowCtr + 3));
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    // worksheet.getCell("A"+ rowCtr).style.alignment = { wrapText: true, vertical: 'top' };

    rowCtr += 6;
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    await util.setCellToBold({ worksheet: worksheet, cellAddress: "H" + rowCtr });
    worksheet.getCell("A" + rowCtr).value = "Buyer";
    worksheet.getCell("H" + rowCtr).value = "Seller";

    rowCtr += 4;
    worksheet.getCell("A" + rowCtr).value = details.buyer_signatory_name;

    // worksheet.getCell("A" + rowCtr).style.alignment = { horizontal: 'center' };
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr, horizontal: 'center' });
    await util.setCellBottomBorder({ worksheet: worksheet, cellAddress: "A" + rowCtr });
    // worksheet.getCell("A" + rowCtr).style.border = { bottom: { style: 'thin' } };

    // name of the signatory , need to save to the database the row number for the signatory
    const qryFinalApprover = `select settings_value from purchasing.settings where settings_name ='sc_final_approver_full_name'`;

    const resFinalApprover = await dbQuery.query(qryFinalApprover);


    worksheet.getCell("H" + rowCtr).value = resFinalApprover[0].settings_value;
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "H" + rowCtr, horizontal: 'center' });
    await util.setCellBottomBorder({ worksheet: worksheet, cellAddress: "H" + rowCtr });

    worksheet.mergeCells("A" + rowCtr + ":E" + rowCtr);
    worksheet.mergeCells("H" + rowCtr + ":M" + rowCtr);
    rowCtr++;

    worksheet.getCell("A" + rowCtr).value = details.customer_name;
    worksheet.getCell("H" + rowCtr).value = "ARCHEMICALS CORP.";

    const _poid = noa_uuid; // details.sales_contract_id;
    // _cell = "A" + rowCtr;
    // worksheet.getCell(`${_cell}`).style.alignment = { horizontal: 'center' };
    await dbQuery.query(`update purchasing.sales_contract_noa set signatory_row_number=? where noa_uuid = uuid_to_bin(?,1);`, [rowCtr, noa_uuid])
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "H" + rowCtr, horizontal: 'center' });
    worksheet.mergeCells("A" + rowCtr + ":E" + rowCtr);
    await util.setCellAlignment({ worksheet: worksheet, cellAddress: "A" + rowCtr, horizontal: 'center' });

    worksheet.mergeCells("H" + rowCtr + ":M" + rowCtr);
    // _cell = "G" + rowCtr;
    // worksheet.getCell(`${_cell}`).style.alignment = { horizontal: 'center' };

    // worksheet.getCell(`A${_paymentRowCtr}`).style.font = { bold: true };


    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(scid, noa_uuid);
    const fs = require('fs');

    const _dirToCreate = path.join(_generatedDefaultDirectory.scfiles, `/external`);
    fs.mkdirSync(_dirToCreate, { recursive: true });

    const noSigFilename = IsTrue(with_signature) ? '' : '_nosign'
    const newFileName = path.join(_generatedDefaultDirectory.scfiles, `/external/${noa_uuid}${noSigFilename}.xlsx`);
    const newPdfFileName = path.join(_generatedDefaultDirectory.scfiles, `/external/${noa_uuid}${noSigFilename}.pdf`);
    const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);

    // add image to workbook by filename
    if (!isSellerKazel) {
      const imageId1 = workbook.addImage({
        filename: archemLogo,
        extension: 'png',
      });
      // insert an image over part of B2:D6
      worksheet.addImage(imageId1, {
        // tl: { col: 3.5, row: 0 },    
        tl: { col: 0.8, row: 0.3 },
        // br: { col: 2.5, row: 5.5 },
        ext: { width: 109, height: 103 },
        // ext: { width: 190, height: 50 },
        editAs: 'absolute'
      });
    }
    await workbook.xlsx.writeFile(newFileName);
    await ConvertToExcel(newFileName, newPdfFileName);

    return ({
      newFileName,
      newPdfFileName
    })
    // MOVE INTERNAL FILES TO POFILES DIRECTORY

    // // const _fileAttachments = {
    // //     new_file_uid: _poid,
    // //     extension: 'pdf',
    // //     filename: details.contract_number,
    // //     name: `${details.contract_number}.pdf`,
    // //     path: newPdfFileName
    // // };

    // // // console.log(_fileAttachments);
    // // if (attachments_external === undefined || attachments_external === null) {
    // //     attachments_external = [];
    // // }
    // // if (attachments_internal === undefined || attachments_internal === null) {
    // //     attachments_internal = [];
    // // }
    // // attachments_external.push(_fileAttachments);

    // // // console.log(attachments_internal);
    // // // console.log(attachments_external);
    // // const fileAttachments = attachments_internal.concat(attachments_external);

    // // if (!saveasdraft) {
    // //     SendMail(details.sales_contract_id, details.contract_number, email.for_approval_to, email.for_approval_cc, email.for_approval_subject, email.for_approval_body, emailSentBy, fileAttachments, email.for_approval_user_ids, false, '','' );
    // // //     SendEmailToApprover(_poid, _poSaveDetails.approver_user_id, _poSaveDetails.approver_full_name, _poSaveDetails.approver_email, _purchase_order_no, params.pageType, _poSaveDetails.purchase_order_approver_id, attachments_internal, attachments_external);
    // // }
    // console.log('email sent to approver');
    // } catch (err) {
    //     console.log(err);
    // }
  },
  SendSalesContractEmailToApprovers: async ({ scid, noa_uuid }) => {
    const util = require('./SalesContract');
    const path = require('path')
    const email = await util.GetSalesContractEmailToCustomerDetails({ sales_contract_id: scid, noa_uuid, isForApprover: true });
    let attachments_internal = email.attachments_internal || [];
    let attachments_external = email.attachments_external || [];

    const qryApprovers = `select first_approver_user_ids, approver_emails from purchasing.vw_sales_contract_noa_current_approver where noa_uuid = uuid_to_bin(?,1)`;
    const resApprovers = await db.query(qryApprovers, [noa_uuid]);
    const _fileAttachments = {
      new_file_uid: noa_uuid,
      extension: 'pdf',
      filename: email.contract_number,
      name: `${email.contract_number}.pdf`,
      path: email.temp_pdf_path //newPdfFileName
    };

    attachments_external.push(_fileAttachments);

    // console.log(attachments_internal);
    // console.log(attachments_external);
    const fileAttachments = attachments_internal.concat(attachments_external);

    util.SendMail({
      txnId: scid, noa_uuid, poNo: email.contract_number,
      to: resApprovers?.[0]?.approver_emails,
      cc: email.cc, subject: email.subject,
      content: email.body, sentBy: 'System',
      fileAttachments, isForApproval: true, approverUserId: resApprovers?.[0]?.for_approval_user_ids,
      sales_contract_number: email.contract_number,
      conn: db,
      isConfirmPO: false, poApproverUuId: '', messageId: ''
    });

  },
  WriteToCell: async ({ worksheet, colValues, rowCtr, mergeCells, rowCtrInsertBy = 1 }) => {
    const cols = Object.keys(colValues);
    for (let col of cols) {
      worksheet.getCell(`${col}${rowCtr}`).value = colValues[col];
    }

    let increaseBy = rowCtrInsertBy;
    for (let merge of mergeCells) {
      worksheet.mergeCells(merge.fromCol + rowCtr + ':' + merge.toCol + (rowCtr + ((merge?.rowSpan || 1) - 1)))
      increaseBy = (merge?.rowSpan || 0) + 1;
    }
    rowCtr += increaseBy;

    return rowCtr;
  },
  WriteToCellAndIncreaseRow: async ({ worksheet, colAValue, colBValue, colCValue, colDValue, rowCtr, mergeCells, rowCtrInsertBy = 2 }) => {
    if (colAValue) {
      worksheet.getCell("A" + rowCtr).value = colAValue;
      // worksheet.getCell("A" + rowCtr).style.font = { bold: true };

    }
    if (colBValue) worksheet.getCell("B" + rowCtr).value = colBValue;
    if (colCValue) worksheet.getCell("C" + rowCtr).value = colCValue;
    if (colDValue) worksheet.getCell("D" + rowCtr).value = colDValue;

    if (mergeCells) {
      worksheet.mergeCells(mergeCells.fromCol + rowCtr + ':' + mergeCells.toCol + (rowCtr + ((mergeCells?.rowSpan || 1) - 1)));
      // worksheet.getCell((mergeCells.fromCol + rowCtr)).style.alignment = { vertical: 'top' };
      rowCtr += (mergeCells?.rowSpan || 0) + 1;
    } else {
      rowCtr += rowCtrInsertBy;
    }
    return rowCtr;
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
  SendMail: async ({ txnId, noa_uuid, sales_contract_number,
    to, cc, subject, content, sentBy, fileAttachments, isForApproval,
    isConfirmPO = false, poApproverUuId, approverUserId,
    conn = null }) => {
    // try {
    const fs = require('fs');
    const files = fileAttachments;
    let attachments = [];
    const path = require('path');
    const { v4: uuidv4 } = require('uuid')
    const token = uuidv4();
    const tokenNormalized = token.replace(/-/g, '');
    // const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    const util = require('./SalesContract');
    const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(txnId, noa_uuid);

    const attachmentsDirectory = _generatedDefaultDirectory.attachments;
    const poFilesDirectory = _generatedDefaultDirectory.scfiles;

    if (files.length > 0) {
      fs.mkdirSync(attachmentsDirectory, { recursive: true });
      fs.mkdirSync(poFilesDirectory, { recursive: true });
    }

    files.forEach(file => {
      const descriptiveFileName = file.filename + '.' + file.extension;
      attachments.push({ filename: descriptiveFileName, path: file.path });

    });

    const SendEmail = require('./salescontract.email');
    // console.log('send mail purchase order');
    const _messageId = await SendEmail.SalesContract({
      to, cc, subject, content, attachments, noa_uuid, sales_contract_number, isForApproval, isConfirmPO
    });
    const qry = `call purchasing.sp_sales_contract_send_mail(?,?,?,?,?,?,?,?,?,?)`;
    const _msgid = _messageId.hasOwnProperty('messageId') ? _messageId.messageId : null;
    const qryParams = [txnId, to, cc, subject, content, JSON.stringify(attachments), sentBy, approverUserId, poApproverUuId, _msgid];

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
  UpdateStatusIfFinalOrForAcknowledge: async ({ db, scid, noa_uuid, approved_by }) => {
    const qry = `select require_vendor_confirmation FROM purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1)`;
    const resRequire = await db.query(qry, [scid]);
    const nextStatus = (IsTrue(resRequire[0][0].require_vendor_confirmation)) ? 'For Customer Acknowledgement' : 'Final';
    const qryStatus = `
            select status_id into @statusid from purchasing.master_sales_contract_status where lower(status_name) = lower(?);
            update purchasing.sales_contract_noa set status_id = @statusid where sales_contract_id = uuid_to_bin(?,1) and noa_uuid = uuid_to_bin(?,1);
            `;

    await db.query(qryStatus, [nextStatus, scid, noa_uuid]);

    const qryApprove = `call purchasing.sp_sales_contract_approve_and_send(?,?,?)`;
    await db.query(qryApprove, [scid, noa_uuid, approved_by]);

    if (nextStatus === 'Final') {
      const qry = `call purchasing.sp_sales_contract_attachment_verified(?,?,?)`;
      await db.query(qry, [scid, noa_uuid, approved_by]);
    }
  },
  GetNoaSignedPdf: async ({ noa_uuid }) => {
    const qry = `
        select archem_signed_pdf_path from purchasing.sales_contract_noa where noa_uuid = uuid_to_bin(?,1);
        `;
    const res = await db.query(qry, [noa_uuid]);
    return res[0].archem_signed_pdf_path
  },
  GetMergedSignedPdf: async ({ sales_contract_id }) => {
    const qry = `select pdf_merged_path from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1);
                     select archem_signed_pdf_path from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1) and archem_signed_pdf_path is not null;
                     select noa_uuid_text as noa_uuid from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1) order by sub_order_no limit 1;
                    `;
    const resMergedPath = await db.query(qry, [sales_contract_id, sales_contract_id, sales_contract_id]);
    let mergedPdfFile = resMergedPath[0][0].pdf_merged_path;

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

      const util = require('./SalesContract');
      const path = require('path');
      const _dir = await util.GetDefaultAttachmentsDirectory(sales_contract_id, resMergedPath[2][0].noa_uuid);
      mergedPdfFile = path.join(_dir.mergedPdfDirectory, '/', `${sales_contract_id}_merged.pdf`);
      await fs.writeFileSync(mergedPdfFile, buf);
    }

    return mergedPdfFile;
  }
}