const db = require('../../../database');
const { SaveApproversRawMats, GetStatusId, GetNonRawStatusId, GetPurchaseOrderTypeId, GenerateUuid, MovePurchaseOrderAttachments, SaveGrids, SaveGridsRawMats, SaveApprovers, GenerateExcelPdfRawMats } = require('../../_functions/PurchaseOrder');
const { IsTrue, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { NullIfEmpty, strToNumber } = require('../../../utils');
const { RemoveObjectKeys, Uuid_To_Bin, GenerateUUUID } = require('../../../utils/utils');
const { GenerateNonRawExcelPdf, SendEmailToNonRawApprover } = require('../../_functions/purchase-contract/nonrawmats');

module.exports = {
  GetNonRawSelectedSupplierMasterTables: async (request, response, next) => {
    try {
      const { supplier_id, purchase_order_id_uuid } = request.query;
      let uuid = purchase_order_id_uuid;

      if (purchase_order_id_uuid === undefined || purchase_order_id_uuid === null || purchase_order_id_uuid === '' || purchase_order_id_uuid === 1 || purchase_order_id_uuid === '1') {
        uuid = GenerateUUUID();
      }
      // const qryLists = `
      //     select BIN_TO_UUID(a.shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms_mappings a inner join purchasing.master_shipping_terms b on a.shipping_terms_id = b.shipping_terms_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;
      //     select BIN_TO_UUID(a.shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms_mappings a inner join purchasing.master_shipping_payment_terms b on a.shipping_payment_terms_id = b.shipping_payment_terms_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;
      //     select BIN_TO_UUID(a.shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method_mappings a inner join purchasing.master_shipping_method b on a.shipping_method_id = b.shipping_method_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;`
      const qryLists = `
            SELECT a.method_id, b.method_name
            from purchasing.supplier_shipping_method a
            inner JOIN purchasing.master_sc_method b on a.method_id = b.method_id
            where a.supplier_id = ?
            union
            select a.method_id, a.method_name
            FROM purchasing.master_sc_method a
            inner JOIN purchasing.purchase_order_non_raw b ON a.method_id = b.shipping_method_id
            WHERE b.purchase_order_id = uuid_to_bin('${uuid}',1);
            
            
            SELECT b.shipping_payment_terms_id_text AS shipping_payment_terms_id, a.shipping_payment_terms 
            FROM purchasing.master_shipping_payment_terms a
            inner join purchasing.supplier_shipping_payment_terms b on a.shipping_payment_terms_id = b.shipping_payment_terms_id
            where b.supplier_id = ?
            ;

            select bin_to_uuid(a.currency_id,1) as currency_id, b.currency_symbol, b.currency_symbol_description, concat_ws(' - ', b.currency_symbol, b.currency_symbol_description) as currency_description, is_local_currency 
            from purchasing.supplier_currency a 
            inner join archem_system.master_currency b on a.currency_id = b.currency_id 
            where a.supplier_id = ?;

            select a.tax_rate_id, b.tax_rate_name, b.tax_rate_value 
            from purchasing.supplier_tax_rate a 
            inner join purchasing.master_tax_rates b on a.tax_rate_id = b.tax_rate_id 
            where supplier_id = ?;

            SELECT a.shipping_terms_id, b.delivery_name AS shipping_terms
            FROM purchasing.supplier_shipping_terms a 
            inner JOIN purchasing.master_sc_delivery b on a.shipping_terms_id = b.delivery_id
            where a.supplier_id = ?
            union
            SELECT a.delivery_id, a.delivery_name AS shipping_terms
            FROM purchasing.master_sc_delivery a
            inner JOIN purchasing.purchase_order_non_raw b ON a.delivery_id = b.shipping_terms_id
            WHERE b.purchase_order_id = uuid_to_bin('${uuid}',1);

            select percent, concat(percent, '%') as name from purchasing.master_ewt_percentages where is_cancelled = 0;
            `

      const qryGrids = `
                select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as comments_id, booking_note, description as comments, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select bin_to_uuid(grid_defaults_id, 1) as instructions_id, booking_note, description as other_instructions, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                
                select prod.product_id, prod.name, prod.description, IFNULL(prod.sg_conversion, s.settings_value) AS sg
                from purchasing.master_product_mappings map 
                inner join logistics.products prod on map.product_id = prod.product_id 
                CROSS JOIN logistics.settings s ON s.settings_id = 6
            where map.transaction_type = 'PO' and map.supplier_customer_id = ${supplier_id} and prod.is_cancelled= false order by description;
                `;

      const qryOtherTerms = `
                select other_terms from purchasing.master_other_terms where transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select documents_required from purchasing.master_documents_required where transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
            `;

      const qryTaxCurrency = `
                select bin_to_uuid(a.currency_id,1) as currency_id, b.currency_symbol, b.currency_symbol_description, concat_ws(' - ', b.currency_symbol, b.currency_symbol_description) as currency_description, is_local_currency from purchasing.master_currency_mappings a inner join archem_system.master_currency b on a.currency_id = b.currency_id where transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                select a.tax_rate_id, b.tax_rate_name, b.tax_rate_value from purchasing.master_tax_rates_mappings a inner join purchasing.master_tax_rates b on a.tax_rate_id = b.tax_rate_id where a.transaction_type = 'PO' and supplier_customer_id = ${supplier_id};
                
            `;

      const res = await db.query(qryLists, [supplier_id, supplier_id, supplier_id, supplier_id, supplier_id]);
      return response.json({
        list_shipping_terms: res[4],
        list_shipping_payment_terms: res[1],
        list_shipping_method: res[0],
        grid_qty: [],
        grid_qly: [],
        grid_com: [],
        grid_ins: [],
        products: [],
        otherterms: '',
        documentsrequired: '',
        currencymapping: res[2],
        taxmapping: res[3],
        ewt_percentage: res[5]
      });

    } catch (err) {
      next(err);
    }
  },
  DownloadNonRawOrderExcelPdf: async (request, response, next) => {
    try {
      const { purchase_order_id, extension, with_signature } = request.query;
      const path = require('path');
      const util = require('../../_functions/PurchaseOrder');

      const res = await db.query(`SELECT DATE_FORMAT(po.purchase_order_date, '%Y/%m%Y') as order_date FROM purchasing.purchase_order_non_raw po where po.purchase_order_id = uuid_to_bin(?,1);`, [purchase_order_id]);

      // const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(purchase_order_id, res[0].order_date);
      const _isWithSignature = IsTrue(with_signature);
      const noSigFilename = _isWithSignature ? '' : '_nosign'

      const file = path.join(_defaultDirectory.pofiles, `/external/${purchase_order_id + noSigFilename + '.' + extension}`);
      const fs = require('fs');

      if (!_isWithSignature) {
        await GenerateNonRawExcelPdf({ poid: purchase_order_id, with_signature: _isWithSignature })
      }

      if (_isWithSignature && !fs.existsSync(file)) {
        const isFileCreated = await util.ReGenerateNonRawExcelToPdf({ purchase_order_id });
        if (isFileCreated === false) {
          console.log(file)
          throw new Error(`PDF file could not be regenerated due to the transaction status.`);
        }
      }

      if (fs.existsSync(file)) {
        return response.sendFile(file, function (err) {
          if (err) {
            console.log(err);
          }
        })
      } else {
        throw new Error(`file_not_found: ${purchase_order_id}.${extension}`);
        // return response.json({ file_not_found: `${purchase_order_id}.${extension}` })
      }


    } catch (err) {
      next(err);
    }
  },
  SaveCancelNonRaw: async (req, response, next) => {
    let conn = null;
    try {
      const { purchase_order_id, cancelled_by, comments } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      // const qryATL = `
      //       SELECT po.po_number, COUNT(DISTINCT atl.authority_to_load_id) total_atl
      //       FROM  logistics.purchase_order_non_raw po
      //       LEFT JOIN logistics.authority_to_load atl ON po.purchase_order_id = atl.purchase_order_id AND atl.is_cancelled = FALSE
      //       WHERE po.purchasing_purchase_order_id = uuid_to_bin(?,1)
      //       GROUP BY po.po_number;
      //       `;
      // const resAtl = await conn.query(qryATL, [purchase_order_id]);
      // if (resAtl[0].length > 0 && strToNumber(resAtl[0][0].total_atl) > 0) {
      //   throw new Error(`${resAtl[0][0].total_atl} ATL was already created for purchase order number ${resAtl[0][0].po_number}. This purchase order is no longer allowed to be cancelled.`);
      // }

      const qryApprove = `insert into purchasing.purchase_order_history
                    (purchase_order_id, purchase_order_sent_mail_id, transaction_date, transaction_by, transaction_description, transaction_details)
                values (uuid_to_bin(?,1),null,now(),?,'Transaction Cancelled',?);`;

      await conn.query(qryApprove, [purchase_order_id, cancelled_by, comments]);

      const qry = `update purchasing.purchase_order_non_raw set is_cancelled = 1 where purchase_order_id = uuid_to_bin(?,1);
            select purchase_order_no from purchasing.purchase_order_non_raw where purchase_order_id = uuid_to_bin(?,1);
                        `;
      const resCancel = await conn.query(qry, [purchase_order_id, purchase_order_id]);

      await conn.commit();
      await conn.release();
      return response.json({ purchase_order_no: resCancel[0][1][0].purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveNonRawSupplierAttachmentVerified: async (req, response, next) => {
    try {
      const { purchase_order_id, noa_uuid, verified_by } = req.body;
      let purchase_order_no = '';
      // // if (IsEmptyNullOrUndefined(noa_uuid)) {
      const qry = `call purchasing.sp_attachment_verified_non_raw(?,?)`;
      const res = await db.query(qry, [purchase_order_id, verified_by]);
      purchase_order_no = res[0][0].purchase_order_no;
      // // } else {
      // //   const qry = `call purchasing.sp_attachment_verified_rawmats(?,?,?)`;
      // //   const res = await db.query(qry, [purchase_order_id, noa_uuid, verified_by]);
      // //   purchase_order_no = res[0][0].purchase_order_no;
      // // }
      return response.json({ purchase_order_no });
    } catch (err) {
      next(err);
    }
  },
  SaveConfirmNonRawOnBehalf: async (req, response, next) => {
    try {
      const { purchase_order_id, confirmed_by } = req.body;

      let res = null;
      const qry = `call purchasing.sp_purchase_order_confirm_non_raw_on_behalf(?,?)`;
      res = await db.query(qry, [purchase_order_id, confirmed_by]);

      return response.json({ purchase_order_no: res[0][0].purchase_order_no });
    } catch (err) {
      next(err);
    }
  },
  ApproveNonRawAndSendToVendor: async (req, response, next) => {
    let conn = null;
    try {
      const { uuid, noa_uuid, signed_pdf_path, approved_by, po_no_or_contract_no, to, cc, subject, content, attachments, internal_attachments } = req.body;
      conn = await db.connection();
      await conn.beginTransaction();

      const util = require('../../_functions/PurchaseOrder');
      const signedPdfPath = await util.MoveSignedPdfToExternal({ signed_pdf_path, uuid, noa_uuid });

      await util.UpdateNonRawStatusIfFinalOrForAcknowledge({ db: conn, poid: uuid, approved_by, noa_uuid });

      // if (IsEmptyNullOrUndefined(noa_uuid)) {
      await conn.query(`update purchasing.purchase_order_non_raw set archem_signed_pdf_path = ? where purchase_order_id = uuid_to_bin(?,1)`, [signedPdfPath, uuid]);
      // } else {
      //   await conn.query(`update purchasing.purchase_order_noa set archem_signed_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`, [signedPdfPath, noa_uuid])
      // }
      const idx = attachments.findIndex(a => a.hasOwnProperty('main_signed_pdf') && IsTrue(a.main_signed_pdf));
      if (idx > -1) {
        attachments[idx].path = signedPdfPath;
      }

      const sendTo = to.replace(/,/g, ';');
      const sendCc = cc.replace(/,/g, ';');

      const qryScheduleMail = `
            INSERT INTO purchasing.purchase_order_send_email_to_customers
                (purchase_order_id, noa_uuid, approved_by, signed_pdf_path, email_to, email_cc, email_subject, email_content, external_attachments, internal_attachments, purchase_order_no )
            VALUES 
                (uuid_to_bin(?,1), uuid_to_bin(?,1), ?, ?, ?, ?, ?,?,?,?,?)
            `;
      await conn.query(qryScheduleMail, [uuid, (IsEmptyNullOrUndefined(noa_uuid) ? null : noa_uuid), approved_by, signedPdfPath, sendTo, sendCc, subject, content, JSON.stringify(attachments), JSON.stringify(internal_attachments), po_no_or_contract_no]);


      await conn.commit();
      await conn.release();

      util.SendMail({
        txnId: uuid,
        poNo: po_no_or_contract_no,
        to: sendTo,
        cc: sendCc,
        subject,
        content,
        sentBy: approved_by,
        fileAttachments: attachments,
        approverUserId: '', // set empty to signal as not for approval
        pageType: 'Purchase Order',
        isConfirmPO: false,
        poApproverUuId: uuid,
      });


      return response.json({ po_no_or_contract_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveNonRawToReject: async (req, response, next) => {
    try {
      const { uuid, disapproved_by, comments } = req.body;

      const qry = `
                insert into purchasing.purchase_order_history
                SET purchase_order_id=uuid_to_bin(?,1), transaction_date=now(), transaction_by=?, transaction_description='Rejected', transaction_details=?;
                update purchasing.purchase_order_non_raw SET 
                    status_id = (select status_id from purchasing.master_purchase_order_status where status_name = 'Rejected - for Revision')
                where purchase_order_id = uuid_to_bin(?, 1);
            `

      await db.query(qry, [uuid, disapproved_by, `Remarks: ${comments}`, uuid]);
      response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetNonRawPdfFile: async (request, response, next) => {
    try {
      const { uuid, approver_user_id, noa_uuid } = request.query;

      const util = require('../../_functions/PurchaseOrder');
      const pdfFile = await util.GetNonRawPdfFile({ uuid: uuid, noa_uuid, attach_signature: true, approver_user_id })

      return response.json({ signed_pdf_path: pdfFile });
      //  return response.sendFile(pdfFile);

    } catch (err) {
      next(err);
    }
  },
  GetNonRawEmailContent: async (request, response, next) => {
    try {
      const { uuid } = request.query;

      const qry = `call purchasing.sp_nonraw_get_default_email_content(?);`;
      // const fs = require('fs');
      const res = await db.query(qry, [uuid]);
      const path = require('path');

      const util = require('../../_functions/PurchaseOrder');
      const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid);
      // const pathToPdf = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.pdf`);
      // let pdfAttachment = '';
      const details = res[0][0];

      const _transtype = details.transaction_type;

      // if (fs.existsSync(pathToPdf)) {
      //   pdfAttachment = `${_transtype.toUpperCase()}_${details.purchase_order_no}.pdf`;
      // }

      const internalAttachments = details.attachments_internal;
      let externalAttachments = details.attachments_external;
      const _newFileName = `${_transtype.toUpperCase()}_${details.purchase_order_no}`;

      const _fileAttachments = {
        new_file_uid: uuid,
        extension: 'pdf',
        filename: _newFileName,
        name: `${_transtype.toUpperCase()}_${details.purchase_order_no}.pdf`,
        path: path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.pdf`),
        percent: 0
      };
      externalAttachments.push(_fileAttachments);

      return response.json({
        content: details.content,
        po_no_or_contract_no: details.purchase_order_no,
        email: details.email,
        ship_to_email: details.ship_to_email,
        emailsubject: details.emailsubject,
        cc: details.cc,
        attachments_internal: internalAttachments,
        attachments_external: externalAttachments
      });
    } catch (err) {
      next(err);
    }
  },
  GetNonRawJobOrderToEditDetails: async (request, response, next) => {
    try {
      const { purchase_order_id_uuid } = request.query;

      const qry = `call purchasing.sp_non_raw_job_order_get_details(?);`;
      const res = await db.query(qry, [purchase_order_id_uuid]);
      return response.json({
        details: res[0][0],
        products: res[1],
        comments: res[2],
        instructions: res[3],
        quantity: res[4],
        quality: res[5],
        uploaded_files: res[6]
      });
    } catch (err) {
      next(err);
    }
  },
  SaveNonRawPurchaseOrder: async (req, response, next) => {
    let conn = null;
    try {
      const { details, grid_comments, grid_other_instruction, grid_products, grid_quality, grid_quantity, attachments, approvers } = req.body;

      const uuid = require('uuid');
      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const isEditing = uuid.validate(details.purchase_order_id);
      let po_details = RemoveObjectKeys(details, ['type_of_order', 'save_as_draft', 'total_formatted', 'notice_of_awards'])

      // CHECK IF RECORD IS ALREADY LOCKED
      po_details.date_entered = '';
      po_details.status_id = await GetNonRawStatusId({ conn, saveAsDraft: details.save_as_draft });
      po_details.purchase_order_type_id = await GetPurchaseOrderTypeId({ conn, type_of_order: details.type_of_order });
      po_details.transaction_type = 'PO';

      // SET TO NULL IF EMPTY
      ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => po_details[field] = NullIfEmpty(po_details[field]));

      // GENERATE PO ID
      const __purchase_order_id = isEditing ? details.purchase_order_id : await GenerateUuid({ conn });

      const _internalAttachments = await MovePurchaseOrderAttachments({ files: attachments.internal, isInternal: true, txnid: __purchase_order_id });
      const _externalAttachments = await MovePurchaseOrderAttachments({ files: attachments.external, isInternal: false, txnid: __purchase_order_id });

      po_details.attachments_internal = JSON.stringify(_internalAttachments);
      po_details.attachments_external = JSON.stringify(_externalAttachments);
      if (!IsEmptyNullOrUndefined(po_details.hauler_company_id)) {
        po_details.hauler_company_id = JSON.stringify(!Array.isArray(po_details.hauler_company_id) ? po_details.hauler_company_id.split(',') : po_details.hauler_company_id);
      }

      const qryPO = sql.replaceInto('purchasing.purchase_order_non_raw', po_details, {
        purchase_order_id: `uuid_to_bin('${__purchase_order_id}',1)`,
        // shipping_method_id: `UUID_TO_BIN('${NullIfEmpty(details.shipping_method_id)}', 1)`,
        // shipping_terms_id: `UUID_TO_BIN('${NullIfEmpty(details.shipping_terms_id)}', 1)`,
        payment_mode_id: `UUID_TO_BIN('${NullIfEmpty(details.payment_mode_id)}', 1)`,
        currency_id: `UUID_TO_BIN('${NullIfEmpty(details.currency_id)}', 1)`,
        unit_price_vat_type_id: `UUID_TO_BIN('${NullIfEmpty(details.unit_price_vat_type_id)}', 1)`,
        status_id: `UUID_TO_BIN('${NullIfEmpty(po_details.status_id)}', 1)`,
        purchase_order_type_id: `UUID_TO_BIN('${NullIfEmpty(po_details.purchase_order_type_id)}', 1)`,
        plant_uuid: `UUID_TO_BIN('${NullIfEmpty(po_details.plant_uuid)}', 1)`,
        date_entered: 'now()'
      });

      await conn.query(qryPO.text, qryPO.values);

      let __purchase_order_no = po_details.purchase_order_no;

      if (!isEditing) {
        // insert zero as the first sequence of the month, ignore if there is already a record for the month 
        let qry = `INSERT IGNORE INTO purchasing.purchase_order_master_sequence (year, sequence_id) VALUES (date_format(now(), '%Y'), 0);`;
        await conn.query(qry);

        qry = `
                UPDATE purchasing.purchase_order_master_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE year = date_format(now(), '%Y');
                SELECT concat(date_format(now(), '%m%Y'), '-', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @purchase_order_no;
                UPDATE purchasing.purchase_order_non_raw SET purchase_order_no = @purchase_order_no WHERE purchase_order_id = uuid_to_bin(?,1);
                SELECT @purchase_order_no as purchase_order_no;
                SELECT @purchase_order_no := null;`;

        const resPurchaseOrder = await conn.query(qry, [__purchase_order_id]);
        __purchase_order_no = resPurchaseOrder[0][3][0].purchase_order_no
      }

      await SaveGrids({ conn, poid: __purchase_order_id, gridProducts: grid_products || [], gridQuantity: grid_quantity || [], gridQuality: grid_quality || [], gridComments: grid_comments || [], gridInstructions: grid_other_instruction || [] });

      if (!IsTrue(details.save_as_draft)) {
        await SaveApprovers({ conn, poid: __purchase_order_id, approvers: (approvers || []) });
      }
      await conn.commit();
      await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        await GenerateNonRawExcelPdf({ poid: __purchase_order_id, saveasdraft: details.save_as_draft });
        await SendEmailToNonRawApprover({ poid: __purchase_order_id });
      }
      return response.json({ purchase_order_no: __purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  GetAllNonRawPurchaseOrders: async (request, response, next) => {
    try {
      let { filter, plant_uuid, user_name } = request.query;
      // // const transtype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
      if (filter) {
        filter = filter.replace(/pot.purchase_order_type = \'All Transactions\'/g, '-1 = -1');
      }
      filter = filter.replace(/\"/g, '');

      if (filter.trim().length > 0) {
        filter = ' AND (' + filter + ')';
      }

      const qryPermission = `
                SELECT  
                        b.module_permission_name,
                        c.description,
                        m.module_name
                from archem_system.users a
                left join archem_system.user_permissions b on a.user_id = b.user_id
                left join archem_system.module_permissions c on b.module_permission_name = c.module_permission_name
                left join archem_system.modules m on c.module_id = m.module_id
                left join archem_system.applications app on m.application_id = app.application_id
                where lower(a.user_id) = LOWER(?) AND m.module_id = 33  AND b.module_permission_name IN ('raw','nonraw','joborder');
                `;
      const resPermissions = await db.query(qryPermission, [user_name]);
      const _allowRaw = resPermissions.find(p => p.module_permission_name === 'raw') !== undefined;
      const _allowNonRaw = resPermissions.find(p => p.module_permission_name === 'nonraw') !== undefined;
      const _allowJobOrder = resPermissions.find(p => p.module_permission_name === 'joborder') !== undefined;

      // // const _filterTransactionType = _param.filter_transaction_type ? ` ${_param.filter_transaction_type}` : '';
      // // const _filterStatus = _param.filter_status ? ` ${_param.filter_status}` : '';

      // // // PERMISSION RELATED FILTERS
      const hideRaw = ` AND pot.purchase_order_type <> 'Raw Materials' `;  //` AND  pot.purchase_order_type_id <> uuid_to_bin('7d9f9b4a-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
      const hideNonRaw = (_allowNonRaw === false) ? ` AND pot.purchase_order_type <> 'Non-Raw Materials' ` : '';//` AND pot.purchase_order_type_id <> uuid_to_bin('80b9e18d-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
      const hideJobOrder = (_allowJobOrder === false) ? ` AND pot.purchase_order_type <> 'Job Order' ` : ''; ///` AND pot.purchase_order_type_id <> uuid_to_bin('833c3d18-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
      const qry = `
    select
      bin_to_uuid(po.purchase_order_id,1) as purchase_order_id,
      null as noa_uuid,
      pot.purchase_order_type,
      po.purchase_order_no,
      date_format(po.purchase_order_date, '%a, %d-%b-%Y') as purchase_order_date,
      po.purchase_order_date as purchase_order_date_for_sorting,
      s.supplier_name as vendor,
      sm.method_name as shipping_method,
      u.full_name,
      date_format(po.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
      cu.currency_symbol,
      po.total,
      CASE WHEN st.status_name = 'For Archem Approval' THEN CONCAT('For Approval of ', coalesce(poa.first_approvers, '')) ELSE st.status_name END AS status_name,
      st.status_name as status_name_for_grouping,
      st.status_color,
      po.transaction_paid,
      po.transaction_served,
      po.remarks,
      coalesce(poa.total_pending_approval,0) as total_pending_approval,
      coalesce(poa.first_approver_user_ids, '') as first_approver_user_ids,
      coalesce(poa.first_approvers, '') as first_approvers, 
      ap.plant_name,
      prd.product,
      prd.quantity,
      prd.unit_price,
      prd.uom,
      vattypes.vat_type_name AS vat_type_name,
      terms.shipping_payment_terms as credit_terms,
      po.date_entered as date_entered_sort
  from purchasing.purchase_order_non_raw po
  left JOIN purchasing.suppliers_nonraw s ON po.supplier_id = s.supplier_id -- purchasing.vw_suppliers_raw_non_raw s on po.supplier_id = s.supplier_id            
  left join purchasing.master_sc_method sm on po.shipping_method_id = sm.method_id
  left join archem_system.master_currency cu on po.currency_id = cu.currency_id
  left join purchasing.master_purchase_order_type pot on po.purchase_order_type_id = pot.purchase_order_type_id
  left join archem_system.users u on po.entered_by = u.user_id
  left join purchasing.master_purchase_order_status st on po.status_id = st.status_id
  left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
  -- left JOIN purchasing.master_sc_delivery terms ON po.shipping_terms_id = terms.delivery_id
  LEFT JOIN purchasing.master_shipping_payment_terms terms ON po.payment_mode_id = terms.shipping_payment_terms_id
  -- LEFT JOIN purchasing.master_shipping_method method ON po.shipping_method_id = method.shipping_method_id
  LEFT JOIN 
  (
      SELECT pop1.purchase_order_id, pop1.description AS product, pop1.unit AS uom, pop1.quantity, pop1.unit_price
      FROM purchasing.purchase_order_products pop1
      inner join purchasing.purchase_order po1 ON pop1.purchase_order_id = po1.purchase_order_id
      INNER join purchasing.master_purchase_order_type mpot1 ON po1.purchase_order_type_id = mpot1.purchase_order_type_id AND mpot1.prefix_type = 'raw_materials'
      WHERE pop1.type_of_data = 'PRD'
  ) prd ON po.purchase_order_id = prd.purchase_order_id
  LEFT JOIN purchasing.master_unit_price_vat_types vattypes ON po.unit_price_vat_type_id = vattypes.vat_types_id
  left join 
  (select purchase_order_id, group_concat(description separator ', ') as description from purchasing.purchase_order_products where type_of_data = 'PRD' and description is not null) pop on po.purchase_order_id = pop.purchase_order_id -- and pop.type_of_data = 'PRD'
  left join
  (
      select a.purchase_order_id, count(*) as total_pending_approval, b.first_approver_user_ids, b.first_approvers
      from purchasing.purchase_order_approvers a
      inner join
      (
          -- get first approval id
          SELECT
              x.purchase_order_id, concat_ws(';',approver_user_id, alternate_approver_user_id, third_approver_user_id) as first_approver_user_ids, concat_ws(' / ', u.full_name, au.full_name, th.full_name) as first_approvers
          FROM purchasing.purchase_order_approvers x
          INNER JOIN
          (
              select purchase_order_id, min(approver_sequence) as first_approver_sequence
              from purchasing.purchase_order_approvers
              where date_approved is null
              group by purchase_order_id
          ) y on x.purchase_order_id = y.purchase_order_id and x.approver_sequence  = y.first_approver_sequence
          INNER JOIN archem_system.users u on x.approver_user_id = u.user_id
          LEFT JOIN archem_system.users au on x.alternate_approver_user_id = au.user_id
          LEFT JOIN archem_system.users th on x.third_approver_user_id = th.user_id
          WHERE x.date_approved is null
      ) b on a.purchase_order_id = b.purchase_order_id
      where date_approved is null
      group by a.purchase_order_id
  ) poa on po.purchase_order_id = poa.purchase_order_id
  where po.is_cancelled = 0  and ('1' = ? or po.plant_uuid = uuid_to_bin(?,1) )
                    ${filter}
                    ${hideRaw} ${hideNonRaw} ${hideJobOrder}  
                    order by purchase_order_date_for_sorting desc
                `;

      const uuid = require('uuid');
      const _tempuuid = (plant_uuid === '1' ? uuid.v4() : plant_uuid)
      const res = await db.query(qry, [plant_uuid, _tempuuid, plant_uuid, _tempuuid]);

      const util = require('../../../utils/utils');
      const groupByStatus = util.groupBy(['status_name_for_grouping']);

      let stats = {};
      for (let [groupName, values] of Object.entries(groupByStatus(res))) {
        stats[groupName] = values.length;
      }
      return response.json({ table: res, stats });
    } catch (err) {
      next(err);
    }
  },
}