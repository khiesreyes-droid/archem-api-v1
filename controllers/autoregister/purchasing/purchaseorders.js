const db = require('../../../database');
const { IsTrue, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { NullIfEmpty, strToNumber } = require('../../../utils');
const { RemoveObjectKeys, Uuid_To_Bin, GenerateUUUID } = require('../../../utils/utils');
const { SaveApproversRawMats, SendEmailToApproverForRawMats, GetStatusId, GetPurchaseOrderTypeId, GenerateUuid, MovePurchaseOrderAttachments, SaveGrids, SaveGridsRawMats, SaveApprovers, GenerateExcelPdf, GenerateExcelPdfRawMats, SendEmailToApprover } = require('../../_functions/PurchaseOrder');

module.exports = {
  SavePurchaseOrderConfirmedBySupplier: async (request, response, next) => {
    try {
      const fs = require('fs');
      const { attachments, message, noa_uuid, purchase_order_id } = request.body;

      // const params = request.body;
      // const files = params.attachments;
      // let attachments = [];
      const config = require('config')
      const path = require('path');
      // const { v4: uuidv4 } = require('uuid')
      // const tokenNormalized = token.replace(/-/g, '');
      const util = require('../../_functions/PurchaseOrder');
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(purchase_order_id, '', noa_uuid);

      const tempAttachments = config.get('directory_temporary');
      const attachmentsDirectory = _defaultDirectory.customerConfirm;
      if (attachments.length > 0) {
        fs.mkdirSync(attachmentsDirectory, { recursive: true });
      }
      let _movedAttachments = [];
      let fileAttachments = [];

      attachments.forEach(file => {
        const old = path.join(tempAttachments, `/${file.new_file_uid}.${file.extension}`);
        const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
        const descriptiveFileName = file.filename + '.' + file.extension;

        fs.copyFileSync(old, newPath);
        fileAttachments.push({ filename: descriptiveFileName, path: newPath });
        let _newFile = JSON.parse(JSON.stringify(file));
        _newFile.path = newPath;
        _movedAttachments.push(_newFile);
      });

      const qryConfirm = `call purchasing.sp_purchase_order_acknowledged_by_supplier(?,?)`;
      const resConfirm = await db.query(qryConfirm, [purchase_order_id, noa_uuid]);
      const _txnid = purchase_order_id;
      const _to = resConfirm[0][0].confirm_order_recipients;
      const _cc = resConfirm[0][0].confirm_order_cc;
      const _pagetype = 'PO';

      const qry = `insert into purchasing.purchase_order_customer_message 
                    set purchase_order_id = uuid_to_bin(?,1), 
                        noa_uuid = uuid_to_bin(?,1), 
                        message = ?, 
                        attachments = ?`;
      const qryParams = [purchase_order_id, noa_uuid, message, JSON.stringify(fileAttachments)];
      await db.query(qry, qryParams);
      let purchaseOrderNo = '';

      if (!IsEmptyNullOrUndefined(noa_uuid)) {
        await db.query(`update purchasing.purchase_order_noa set supplier_uploaded_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`, [JSON.stringify(fileAttachments), noa_uuid]);
        const resDetails = await db.query(`select purchase_order_no from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1)`, [purchase_order_id]);

        purchaseOrderNo = resDetails[0].purchase_order_no;
      }
      // const token = res[0][0].token; 

      const email = require('../../_functions/purchaseorder.email');
      const subject = 'Customer Message - ' + purchaseOrderNo;
      // const error = await SendEmail.CustomerMessage('', 'reyes_michael_s@yahoo.com', '', subject, params.message, attachments, '', '');

      const _content = `Customer Message: ${message.trim().length === 0 ? "No message was entered by the vendor." : message}`;
      // console.log('send mail purchase order');
      await email.PurchaseOrder('', _to, _cc, subject, _content, fileAttachments, purchaseOrderNo, purchaseOrderNo, false, 'Purchase Order', true, '');

      response.json({ emailsent: true });

    } catch (error) {
      next(error);
      // if (error != null) response.status(500).json({ error: error.message });
    }
  },
  GetPurchaseOrderDetailsForSupplierConfirmation: async (request, response, next) => {
    try {
      const { purchase_order_id, noa_uuid } = request.query;

      const qry = `call purchasing.sp_purchase_order_get_details_for_supplier_confirmation(?,?)`; // `call purchasing.sp_sales_contract_get_details_for_acknowledgement(?)`;
      const res = await db.query(qry, [purchase_order_id, noa_uuid]);
      response.json({ details: res[0][0] });
    } catch (err) {
      next(err);
    }
  },
  ApproveRawMatsTemporaryContract: async (req, response, next) => {
    let conn = null;
    try {
      const { purchase_order_id, noa_uuid, approved_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      // const qry = `select require_vendor_confirmation FROM purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1)`;
      // const resRequire = await db.query(qry, [scid]);
      const nextStatus = 'Temporary Contract';
      const qryStatus = `
                select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
                update purchasing.purchase_order_noa 
                    set status_id = @statusid 
                where noa_uuid = uuid_to_bin(?,1);

                select purchase_order_no from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);
                `;

      const resTemp = await conn.query(qryStatus, [nextStatus, noa_uuid, purchase_order_id]);
      await conn.query(`call purchasing.sp_approve_po_and_send(?,?)`, [purchase_order_id, approved_by]);
      // await conn.query('call purchasing.sp_sales_contract_approve_and_send(?,?,?)', [purchase_order_id, noa_uuid, approved_by]);

      const qryPush = `call purchasing.sp_purchase_order_rawmats_push_to_logistics(?,?)`;
      const qryAuditApprove = `insert into purchasing.purchase_order_history (purchase_order_id, transaction_date, transaction_by, transaction_description, noa_uuid)
                         values (uuid_to_bin(?,1), now(), ?, 'Approve Temporary Contract', uuid_to_bin(?,1))
                        `;
      await conn.query(qryAuditApprove, [purchase_order_id, approved_by, noa_uuid]);
      await conn.query(qryPush, [purchase_order_id, noa_uuid]);

      await conn.commit();
      await conn.release();
      return response.json({ contract_no: resTemp[0][2][0].purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SavePurchaseOrderToCancel: async (req, response, next) => {
    let conn = null;
    try {
      const { purchase_order_id, cancelled_by, comments } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const qryATL = `
            SELECT po.po_number, COUNT(DISTINCT atl.authority_to_load_id) total_atl
            FROM  logistics.purchase_order po
            LEFT JOIN logistics.authority_to_load atl ON po.purchase_order_id = atl.purchase_order_id AND atl.is_cancelled = FALSE
            WHERE po.purchasing_purchase_order_id = uuid_to_bin(?,1)
            GROUP BY po.po_number;
            `;
      const resAtl = await conn.query(qryATL, [purchase_order_id]);
      if (resAtl[0].length > 0 && strToNumber(resAtl[0][0].total_atl) > 0) {
        throw new Error(`${resAtl[0][0].total_atl} ATL was already created for purchase order number ${resAtl[0][0].po_number}. This purchase order is no longer allowed to be cancelled.`);
      }

      const qryApprove = `insert into purchasing.purchase_order_history
                    (purchase_order_id, purchase_order_sent_mail_id, transaction_date, transaction_by, transaction_description, transaction_details)
                values (uuid_to_bin(?,1),null,now(),?,'Transaction Cancelled',?);`;

      await conn.query(qryApprove, [purchase_order_id, cancelled_by, comments]);

      const qry = `update purchasing.purchase_order set is_cancelled = 1 where purchase_order_id = uuid_to_bin(?,1);
            update purchasing.purchase_order_noa set status_id = 
              (SELECT status_id from purchasing.master_purchase_order_status where status_name = 'Cancelled')
            WHERE  purchase_order_id = uuid_to_bin(?,1);
            select purchase_order_no from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);
                        `;
      const resCancel = await conn.query(qry, [purchase_order_id, purchase_order_id, purchase_order_id]);

      await conn.query(`update logistics.purchase_order set is_cancelled = 1 where purchasing_purchase_order_id = uuid_to_bin(?,1)`, [purchase_order_id])

      await conn.commit();
      await conn.release();
      return response.json({ purchase_order_no: resCancel[0][2][0].purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  DownloadActivityLogsAttachment: async (request, response, next) => {
    try {
      const { path } = request.query;


      const fs = require('fs');
      if (fs.existsSync(path)) {
        return response.download(path, function (err) { if (err) { console.log(err); } });
      } else {
        throw new Error(`File could not be found ${path}.`);
      }
    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderActivityLogs: async (request, response, next) => {
    try {
      const { uuid } = request.query;
      const qry = `
            select date_format(po.transaction_date, '%d-%b-%Y %r') as trans_date , coalesce(u.full_name, po.transaction_by) as full_name, po.transaction_description,
                case when po.purchase_order_sent_mail_id is null then po.transaction_details
                else concat('Recipient: ', sm.recipients, '\n', 'Cc: ', sm.cc, '\nSubject: ', sm.subject, '\n\n', sm.content)  end as transaction_details,
                sm.attachments as emailattachments
            from purchasing.purchase_order_history po
            left join purchasing.purchase_order_sent_mails sm on po.purchase_order_sent_mail_id = sm.purchase_order_sent_mail_id
            left join archem_system.users u on po.transaction_by = u.user_id
            where po.purchase_order_id = UUID_TO_BIN(?,1)
            order by transaction_date desc, purchase_order_history_id desc ;
            `;

      const res = await db.query(qry, [uuid]);
      return response.json({ logs: res });
    } catch (err) {
      next(err);
    }
  },
  RegeneratePurchaseOrderExcelPdf: async (request, response, next) => {
    try {
      const { purchase_order_id, extension, is_force } = request.query;
      const path = require('path');
      const util = require('../../_functions/PurchaseOrder');
      // const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(purchase_order_id);
      const file = path.join(_defaultDirectory.pofiles, `/external/${purchase_order_id + '.' + extension}`);
      const fs = require('fs');
      const isFileCreated = await util.ReGenerateExcelToPdf({ purchase_order_id, is_force: true });
      if (isFileCreated === false) {
        throw new Error('PDF file could not be regenerated due to the transaction status.');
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
  DownloadPurchaseOrderExcelPdf: async (request, response, next) => {
    try {
      const { purchase_order_id, extension, with_signature } = request.query;
      const path = require('path');
      const util = require('../../_functions/PurchaseOrder');

      const res = await db.query(`SELECT DATE_FORMAT(po.purchase_order_date, '%Y/%m%Y') as order_date FROM purchasing.purchase_order po where po.purchase_order_id = uuid_to_bin(?,1);`, [purchase_order_id]);

      // const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(purchase_order_id, res[0].order_date);
      const _isWithSignature = IsTrue(with_signature);
      const noSigFilename = _isWithSignature ? '' : '_nosign'

      const file = path.join(_defaultDirectory.pofiles, `/external/${purchase_order_id + noSigFilename + '.' + extension}`);
      const fs = require('fs');

      if (!_isWithSignature) {
        await util.GenerateExcelPdf({ poid: purchase_order_id, with_signature: _isWithSignature })
      }

      if (_isWithSignature && !fs.existsSync(file)) {
        const isFileCreated = await util.ReGenerateExcelToPdf({ purchase_order_id });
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
  GenerateExcelPdf: async (request, response, next) => {
    try {
      await GenerateExcelPdf({ poid: 'f7aea121-56b2-11ee-9c86-c01803d06c53', saveasdraft: false });

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SavePurchaseOrderToReject: async (req, response, next) => {
    try {
      const { uuid, noa_uuid, disapproved_by, comments } = req.body;

      const qry = `
                insert into purchasing.purchase_order_history
                SET purchase_order_id=uuid_to_bin(?,1),noa_uuid = uuid_to_bin('${noa_uuid}',1), transaction_date=now(), transaction_by=?, transaction_description='Rejected', transaction_details=?;
                update purchasing.purchase_order_noa SET 
                    status_id = (select status_id from purchasing.master_purchase_order_status where status_name = 'Rejected - for Revision')
                where purchase_order_id = uuid_to_bin(?, 1)
                  and noa_uuid = uuid_to_bin('${noa_uuid}',1)
                  ;
            `

      await db.query(qry, [uuid, disapproved_by, `Remarks: ${comments}`, uuid]);
      response.json(true);
    } catch (err) {
      next(err);
    }
  },
  ApproveAndSendToNextApprover: async (req, response, next) => {
    try {
      const { uuid, approved_by } = req.body;

      const qry = `call purchasing.sp_approve_po_and_send(?,?)`;
      await db.query(qry, [uuid, approved_by]);

      await SendEmailToApprover({ poid: uuid });
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  ApproveAndMakeFinal: async (req, response, next) => {
    let conn = null;
    try {
      const { uuid, approved_by, require_vendor_confirmation } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      let qry = ` 
            SELECT status_id INTO @status_id FROM purchasing.master_purchase_order_status WHERE status_name = 'Final';
            UPDATE purchasing.purchase_order set require_vendor_confirmation = ?, status_id = @status_id where purchase_order_id = uuid_to_bin(?,1);
            `;
      await conn.query(qry, [require_vendor_confirmation, uuid]);

      qry = `
                SELECT purchase_order_approver_id INTO @purchase_order_approver_id FROM purchasing.purchase_order_approvers WHERE purchase_order_id = uuid_to_bin(?,1) and date_approved is null ORDER BY approver_sequence LIMIT 1;
                update purchasing.purchase_order_approvers set date_approved = now(), approved_by = ? where purchase_order_approver_id = @purchase_order_approver_id;
                select purchase_order_no from purchasing.purchase_order WHERE purchase_order_id = uuid_to_bin(?,1);
            `;
      const res = await conn.query(qry, [uuid, approved_by, uuid]);

      await conn.commit();
      await conn.release();
      return response.json({ purchase_order_no: res[0][2][0].purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveResendToVendor: async (req, response, next) => {
    try {
      const { purchase_order_id, noa_uuid, sent_by } = req.body;

      const util = require('../../_functions/PurchaseOrder');
      let qry = '', qryParams = [], po_no_or_contract_no = '';
      if (IsEmptyNullOrUndefined(noa_uuid)) {
        qry = `
                    SELECT
                        m.recipients,
                        m.cc,
                        m.subject,
                        m.content,
                        m.attachments,
                        po.purchase_order_no,
                        bin_to_uuid(m.purchase_order_approver_id,1) as purchase_order_approver_id 
                    FROM purchasing.purchase_order_sent_mails m 
                    INNER JOIN purchasing.purchase_order po ON m.purchase_order_id = po.purchase_order_id
                    WHERE m.purchase_order_id = uuid_to_bin(?,1)
                        AND m.is_for_approval = 0
                    ORDER BY m.date_email_sent desc
                    limit 1
                `;

        qryParams.push(purchase_order_id);
      } else {
        qry = `
                SELECT
                    m.email_to as recipients,
                    m.email_cc as cc,
                    m.email_subject as subject,
                    m.email_content as content,
                    m.external_attachments as attachments,
                    m.purchase_order_no,
                    bin_to_uuid(m.purchase_order_send_mail_uuid,1) as purchase_order_approver_id 
                FROM purchasing.purchase_order_send_email_to_customers m  
                WHERE m.noa_uuid = uuid_to_bin(?,1) 
                ORDER BY m.date_approved_to_send desc
                limit 1
                `;
        qryParams.push(noa_uuid)
      }

      const res = await db.query(qry, qryParams);


      util.SendMail({
        txnId: purchase_order_id,
        poNo: res[0].purchase_order_no,
        to: res[0].recipients,
        cc: res[0].cc,
        subject: res[0].subject,
        content: res[0].content,
        sentBy: sent_by,
        fileAttachments: res[0].attachments,
        approverUserId: '', // set empty to signal as not for approval
        pageType: 'Purchase Order',
        isConfirmPO: false,
        poApproverUuId: res[0].purchase_order_approver_id,
      });

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  ApproveAndSendToVendor: async (req, response, next) => {
    let conn = null;
    try {
      const { uuid, noa_uuid, signed_pdf_path, approved_by, po_no_or_contract_no, to, cc, subject, content, attachments, internal_attachments } = req.body;
      conn = await db.connection();
      await conn.beginTransaction();

      const util = require('../../_functions/PurchaseOrder');
      const signedPdfPath = await util.MoveSignedPdfToExternal({ signed_pdf_path, uuid, noa_uuid });

      await util.UpdateStatusIfFinalOrForAcknowledge({ db: conn, poid: uuid, approved_by, noa_uuid });

      if (IsEmptyNullOrUndefined(noa_uuid)) {
        await conn.query(`update purchasing.purchase_order set archem_signed_pdf_path = ? where purchase_order_id = uuid_to_bin(?,1)`, [signedPdfPath, uuid]);
      } else {
        await conn.query(`update purchasing.purchase_order_noa set archem_signed_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`, [signedPdfPath, noa_uuid])
      }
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


      // const qryNonRaw = `
      // select a.purchase_order_id_text, a.purchase_order_no, b.purchase_order_type, a.ship_to_email
      // FROM purchasing.purchase_order a
      // inner JOIN purchasing.master_purchase_order_type b on a.purchase_order_type_id = b.purchase_order_type_id
      // WHERE purchase_order_id = uuid_to_bin(?,1);
      // `
      // const resNonRaw = await conn.query(qryNonRaw, [uuid]);
      // const detailsNonRaw = resNonRaw[0];
      // let additionalCC = '';
      // if (detailsNonRaw.purchase_order_type === 'Non-Raw Materials') {
      //     additionalCC = detailsNonRaw.ship_to_email;
      // }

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
  DownloadSignedPdfFile: async (request, response, next) => {
    try {
      const { path } = request.query;

      return response.sendFile(path);
    } catch (err) {
      next(err);
    }
  },
  GenereteSignedPdfFile: async (request, response, next) => {
    try {
      const { uuid, approver_user_id, noa_uuid } = request.query;

      const util = require('../../_functions/PurchaseOrder');
      const pdfFile = await util.GetPurchaseOrderPdfFile({ uuid: uuid, noa_uuid, attach_signature: true, approver_user_id })

      return response.json({ signed_pdf_path: pdfFile });
      //  return response.sendFile(pdfFile);

    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderPdfFile: async (request, response, next) => {
    try {
      const { uuid, approver_user_id, noa_uuid } = request.query;

      const util = require('../../_functions/PurchaseOrder');
      const pdfFile = await util.GetPurchaseOrderPdfFile({ uuid: uuid, noa_uuid, attach_signature: true, approver_user_id })

      return response.json({ signed_pdf_path: pdfFile });
      //  return response.sendFile(pdfFile);

    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderEmailContentNonRawJo: async (request, response, next) => {
    try {
      const { uuid } = request.query;

      const qry = `call purchasing.sp_purchase_order_get_default_email_content(?);`;
      const fs = require('fs');
      const res = await db.query(qry, [uuid]);
      const path = require('path');

      const util = require('../../_functions/PurchaseOrder');
      const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid);
      const pathToPdf = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.pdf`);
      let pdfAttachment = '';
      const details = res[0][0];

      const _transtype = details.transaction_type;

      if (fs.existsSync(pathToPdf)) {
        pdfAttachment = `${_transtype.toUpperCase()}_${details.purchase_order_no}.pdf`;
      }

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
  GetPurchaseOrderEmailContent: async (request, response, next) => {
    try {
      const { uuid, noa_uuid, approver_user_id } = request.query;

      // // const qry = `call purchasing.sp_purchase_order_get_default_email_content(?);`;
      // // const res = await db.query(qry, [uuid]);

      const fs = require('fs');
      const path = require('path');

      const util = require('../../_functions/PurchaseOrder');
      // const salesContractToApprove = await util.GetSalesContractToApprove({ sales_contract_id: uuid, approver_user_id });
      const emailBody = await util.GetEmailToSupplierDetails({ purchase_order_id: uuid, noa_uuid: noa_uuid, approver_user_id });

      // const _transtype = details.transaction_type; 

      const internalAttachments = emailBody.attachments_internal || [];
      let externalAttachments = emailBody.attachments_external || [];
      const _newFileName = `${emailBody.purchase_order_no}`;
      const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, '', noa_uuid);
      // // const pathToPdf = path.join(_generatedDefaultDirectory.pofiles, `/external/${uuid}.pdf`);
      // // let pdfAttachment = '';
      // // const details = res[0][0];

      // // const _transtype = details.transaction_type;

      // // if (fs.existsSync(pathToPdf)) {
      // //     pdfAttachment = `${_transtype.toUpperCase()}_${details.purchase_order_no}.pdf`;
      // // }

      // // const internalAttachments = details.attachments_internal;
      // // let externalAttachments = details.attachments_external;
      // // const _newFileName = `${_transtype.toUpperCase()}_${details.purchase_order_no}`;

      const _fileAttachments = {
        new_file_uid: uuid,
        extension: 'pdf',
        filename: _newFileName,
        name: `PO_${emailBody.purchase_order_no}.pdf`,
        path: path.join(_generatedDefaultDirectory.pofiles, `/external/${noa_uuid}.pdf`),
        percent: 0,
        main_signed_pdf: true,
      };
      externalAttachments.push(_fileAttachments);

      return response.json({
        content: emailBody.body,
        po_no_or_contract_no: emailBody.purchase_order_no,
        email: emailBody.email,
        ship_to_email: emailBody.ship_to_email,
        emailsubject: emailBody.subject,
        cc: emailBody.cc,
        attachments_internal: internalAttachments,
        attachments_external: externalAttachments
      });
    } catch (err) {
      next(err);
    }
  },
  GetApproversDefaultApproversAndMasterTable: async (request, response, next) => {
    try {
      const { type_of_order, entered_by } = request.query;
      const qry = `
            SELECT a.approver_user_id, a.alternate_approver_user_id, a.third_approver_user_id from purchasing.master_purchase_order_approvers a inner join purchasing.master_purchase_order_type b on a.purchase_order_type_id = b.purchase_order_type_id WHERE b.purchase_order_type_formatted = ? and a.is_purchase = TRUE AND user_id IS NULL order by approver_order;
            SELECT a.approver_user_id, a.alternate_approver_user_id, a.third_approver_user_id from purchasing.master_purchase_order_approvers a inner join purchasing.master_purchase_order_type b on a.purchase_order_type_id = b.purchase_order_type_id WHERE b.purchase_order_type_formatted = ? and a.is_purchase = TRUE AND user_id = ? order by approver_order;
            select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_approver = true and is_cancelled = false order by full_name;
            `;

      const res = await db.query(qry, [type_of_order, type_of_order, entered_by]);

      return response.json({ approvers: res[2], default_approvers: res[1].length > 0 ? res[1] : res[0] });
    } catch (err) {
      next(err);
    }
  },
  GetSelectedSupplierMasterTables: async (request, response, next) => {
    try {
      const { supplier_id } = request.query;

      const qryLists = `
          select BIN_TO_UUID(a.shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms_mappings a inner join purchasing.master_shipping_terms b on a.shipping_terms_id = b.shipping_terms_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;
          select BIN_TO_UUID(a.shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms_mappings a inner join purchasing.master_shipping_payment_terms b on a.shipping_payment_terms_id = b.shipping_payment_terms_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;
          select BIN_TO_UUID(a.shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method_mappings a inner join purchasing.master_shipping_method b on a.shipping_method_id = b.shipping_method_id where a.transaction_type = 'PO' and a.supplier_customer_id = ${supplier_id} and b.is_cancelled = false;`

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

      const res = await db.query(qryLists + qryGrids + qryOtherTerms + qryTaxCurrency);
      return response.json({
        list_shipping_terms: res[0],
        list_shipping_payment_terms: res[1],
        list_shipping_method: res[2],
        grid_qty: res[3],
        grid_qly: res[4],
        grid_com: res[5],
        grid_ins: res[6],
        products: res[7],
        otherterms: res[8].length > 0 ? res[8][0].other_terms : '',
        documentsrequired: res[9].length > 0 ? res[9][0].documents_required : '',
        currencymapping: res[10],
        taxmapping: res[11]
      });

    } catch (err) {
      next(err);
    }
  },
  GetMasterTablesForFilter: async (request, response, next) => {
    try {
      const qry = `
            select  supplier_id, business_name
            from logistics.suppliers where is_cancelled = false 
            union all
            select supplier_id, supplier_name as business_name
            from purchasing.suppliers_nonraw where is_cancelled = false 
            order by business_name; 

                select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method order by shipping_method;
                select BIN_TO_UUID(status_id,1) as status_id, status_name from purchasing.master_purchase_order_status where is_cancelled = false order by status_name;
                `;

      const res = await db.query(qry);
      return response.json({
        suppliersfilter: res[0],
        shippingmethod: res[1],
        status: res[2]
      });

    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const { type_of_order } = request.query;
      // const _potype = request.query.potype;
      // let supplier_customer = `select customer_id as supplier_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, '' as email from archem_master.customers where is_cancelled = false order by business_name;`;
      // if (_transtype === 'PO') {
      // supplier_customer = `select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email from suppliers where is_cancelled = false order by business_name;`;
      let supplier_customer = `select supplier_id, business_name, 
                                        address, 
                                        representative, 
                                        contact_no as phone, 
                                        tin_number as tin, 
                                        '' as email,
                                        address as ship_to_address, 
                                        representative as ship_to_representative, 
                                        contact_no as ship_to_phone, 
                                        tin_number as ship_to_tin, 
                                        '' as ship_to_email,
                                         account_name,
                                        account_number, bank_branch, account_type_code, account_type_others, beneficiary_complete_name, beneficiary_account_number, beneficiary_contact_number, beneficiary_complete_address,
                                        beneficiary_bank_name, beneficiary_bank_address_branch, beneficiary_others, false as is_no_email 
                                    from logistics.suppliers where is_cancelled = false 
                                    order by business_name`;
      // }

      if (type_of_order !== 'rawmaterials') {
        supplier_customer = `
                    select supplier_id, supplier_name as business_name, 
                            address, representative, phone, tin, email,
                            address as ship_to_address, representative as ship_to_representative, phone as ship_to_phone, tin as ship_to_tin, email as ship_to_email,
                            is_no_email 
                    from purchasing.suppliers_nonraw where is_cancelled = false 
                    UNION ALL
                    select supplier_id, business_name, 
                        address, representative, contact_no as phone, tin_number as tin, '' as email, 
                        address as ship_to_address, representative as ship_to_representative, contact_no as ship_to_phone, tin_number as ship_to_tin, '' as ship_to_email,
                        false as is_no_email 
                    from logistics.suppliers where is_cancelled = false and business_name = 'Archemicals Corp.' order by business_name`;
      }

      const qry = `
                ${supplier_customer};
                select uom_id, uom_name, purchasing_sc_price_uom_id, convert_to_uom_id from purchasing.vw_master_uom order by uom_name;
                select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
                select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
                select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
                select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;
                select uom_id, upper(abbreviation) as uom_name, purchasing_sc_price_uom_id, convert_to_uom_id from purchasing.vw_master_uom order by uom_name;
                select account_type_code, account_type_name from logistics.master_account_type;
                select bin_to_uuid(vat_types_id,1) as vat_types_id, vat_type_name, compute_vat from purchasing.master_unit_price_vat_types where is_cancelled = false order by vat_type_name;
                select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_cancelled = false order by full_name;

                ${supplier_customer};
                select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method order by shipping_method;
                select BIN_TO_UUID(status_id,1) as status_id, status_name from purchasing.master_purchase_order_status where is_cancelled = false order by status_name;
                SELECT plant_uuid_text AS plant_uuid, plant_name, 0 is_default, map_to_supplier_id, address1 as address FROM archem_system.archem_plants  order by plant_name;

                select mpt.purchase_type_uuid_text AS purchase_type_uuid, mpt.purchase_type_name from purchasing.master_purchase_types mpt;
                SELECT fields_in_atl_uuid_text as fields_in_atl_uuid, fields_in_atl_name, fields_in_atl_id FROM purchasing.master_purchase_contract_fields_in_atl WHERE is_for_final_billing = 1;
                select transaction_type_uuid_text as transaction_type_uuid, transaction_type_name FROM purchasing.master_sales_conract_transaction_type;
                SELECT 
                    a.atl_rules_uuid_text AS atl_rules_uuid,
                    mst.purchase_type_name,
                    b.fields_in_atl_name,
                    a.purchase_type_uuid_text AS condition_purchase_type_uuid,
                    a.qty_basis_for_billing_uuid_text AS condition_qty_basis_for_billing_uuid,
                    a.condition_uom_id,
                    a.condition_supplier_id,
                    a.condition_delivery_mode_uuid_text as condition_delivery_mode_uuid,
                    a.priority_order, 
                    u.abbreviation,
                    supp.business_name,
                    mt.transaction_type_name as delivery_mode,
                    CONCAT(mst.purchase_type_name, ' - ', b.fields_in_atl_name,  
                            IFNULL(CONCAT(' - and ', u.abbreviation, ' '), ''), 
                            IFNULL(CONCAT(' - and ', supp.business_name, ' '), ''), 
                            IFNULL(CONCAT(' - and ', mt.transaction_type_name, ' '), '') 
                    ) as rule_name  
                FROM purchasing.master_purchase_contract_fields_in_atl_rules a
                inner join purchasing.master_purchase_types mst ON a.purchase_type_uuid = mst.purchase_type_uuid
                INNER JOIN purchasing.master_purchase_contract_fields_in_atl b ON a.qty_basis_for_billing_uuid = b.fields_in_atl_uuid 
                LEFT JOIN logistics.uom u ON a.condition_uom_id = u.uom_id
                LEFT JOIN logistics.suppliers supp ON a.condition_supplier_id = supp.supplier_id
                LEFT JOIN purchasing.master_sales_conract_transaction_type mt ON a.condition_delivery_mode_uuid = mt.transaction_type_uuid
                ;
                select hauling_rate_uuid_text AS hauling_rate_uuid, hauling_rate_name FROM purchasing.master_hauling_rates;
                select percent, concat(percent, '%') as name from purchasing.master_ewt_percentages where is_cancelled = 0;

                select company_id as supplier_id, company_name as business_name, tin as ship_to_tin FROM archem_master.companies limit 1;
                SELECT fields_in_atl_id, fields_in_atl_name FROM purchasing.master_purchase_contract_fields_in_atl WHERE is_for_final_billing = 1 order by fields_in_atl_name;
                select rtpc.report_category_id, rtpc.report_name FROM trade_summary.trading_dashboard_categories rtpc order by report_name;
                `;

      const res = await db.query(qry);
      return response.json({
        suppliers: res[0],
        uom: res[1],
        packaging: res[2],
        freighttype: res[3], tenderofdelivery: res[4], haulers: res[5], uom: res[6], accounttype: res[7], vat_types: res[8],
        approvers: res[9],
        suppliersfilter: res[10],
        shippingmethod: res[11],
        status: res[12],
        archem_plants: res[13],
        purchase_types: res[14],
        quantity_basis_for_billing: res[15],
        delivery_modes: res[16],
        atl_rules: res[17],
        hauling_rates: res[18],
        ewt_percentage: res[19],
        archem_companies: res[20],
        terms_quantity: res[21],
        trade_positions: res[22]
      });

    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderRawMatsDetails: async (request, response, next) => {
    try {
      const { purchase_order_id } = request.query;
      const qry = ` 
                SELECT 
                    po.purchase_order_id_text AS purchase_order_id,
                    purchase_order_no,
                    purchase_order_date,
                    supplier_id, 
                    address,
                    tin,
                    representative,
                    phone,
                    email,
                    ship_to_id,
                    ship_to_name,
                    ship_to_address,
                    ship_to_tin,
                    ship_to_representative,
                    ship_to_phone,
                    ship_to_email, 
                    total,   
                    has_no_email, 
                    require_vendor_confirmation,
                    plus_minus_quantity,
                    plus_minus_is_percentage,
                    bin_to_uuid(plant_uuid,1) as plant_uuid,
                    for_notice_of_awards,
                    booking_note,
                    product_id,
                    quantity,
                    unit_price,
                    quantity_total,
                    uom_id,
                    app.first_approver_user_ids,
                    app.total_pending_approval,
                    po.purchase_type_uuid_text as purchase_type_uuid,
                    po.quantity_basis_for_billing_uuid_text as quantity_basis_for_billing_uuid,
                    po.delivery_mode_uuid_text as delivery_mode_uuid,
                    po.atl_rules_uuid_text as atl_rules_uuid,
                    po.sg,
                    case when rm.raw_material_id is null then false else true end as is_rawmats,
                    po.trade_position_id
                FROM purchasing.purchase_order po
                left join purchasing.vw_purchase_order_approval_details app on po.purchase_order_id = app.purchase_order_id           
                left join archem_master.raw_materials rm on rm.raw_material_id = po.product_id
                WHERE po.purchase_order_id = uuid_to_bin(?,1);

                SELECT
                    noa_uuid_text as noa_uuid, 
                    bin_to_uuid(noa.status_id,1) as status_id, 
                    st.status_name,
                    purchase_order_date,
                    quantity,
                    unit_price,
                    quantity_total,
                    uom_id,
                    shipping_method_id, 
                    date_from,
                    date_to,
                    payment_mode_id, 
                    shipping_terms_id,
                    packaging_id,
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
                    account_name,
                    account_number,
                    bank_branch,
                    account_type_code,
                    account_type_others,
                    beneficiary_complete_name,
                    beneficiary_account_number,
                    beneficiary_contact_number,
                    beneficiary_complete_address,
                    beneficiary_bank_name,
                    beneficiary_bank_address_branch,
                    beneficiary_others,
                    attachments_internal,
                    attachments_external,
                    f.total_pending_approval,
                    bin_to_uuid(noa.currency_id,1) as currency_id, 
                    noa.tax_rate_id, 
                    noa.tax_rate_value,
                    noa.untaxed_amount,
                    noa.vat_amount,
                    noa.total,
                    bin_to_uuid(noa.unit_price_vat_type_id,1) as unit_price_vat_type_id,
                    noa.currency_symbol,
                    noa.is_local_currency,
                    noa.cwt,
                    noa.vat_credit,
                    bin_to_uuid(noa.hauling_rate_type_uuid,1) as hauling_rate_type_uuid,
                    noa.hauling_rate_amount,
                    noa.shipping_remarks,
                    noa.terms_quantity_id,
                    noa.terms_quality_id,
                    noa.bank_name,
                    noa.purchase_cost,
                    noa.insurance,
                    noa.freight
                FROM purchasing.purchase_order_noa noa
                LEFT JOIN purchasing.master_purchase_order_status st ON noa.status_id = st.status_id
                LEFT JOIN
                (
                    SELECT a.purchase_order_id, a.noa_uuid, COUNT(*) AS total_pending_approval
                    FROM purchasing.purchase_order_approvers a
                    inner join purchasing.purchase_order_noa b 
                        ON a.purchase_order_id = b.purchase_order_id 
                            AND a.noa_uuid = b.noa_uuid AND a.date_approved IS NULL 
                    GROUP BY a.purchase_order_id, a.noa_uuid
                ) f on noa.noa_uuid = f.noa_uuid and noa.purchase_order_id = f.purchase_order_id
                WHERE noa.purchase_order_id = uuid_to_bin(?,1);

                SELECT 
                    ponc.noa_comments_id_text AS comments_id, ponc.comments as description, ponc.noa_uuid_text as noa_uuid
                FROM purchasing.purchase_order po
                INNER join purchasing.purchase_order_noa noa ON po.purchase_order_id = noa.purchase_order_id
                INNER JOIN purchasing.purchase_order_noa_comments ponc ON ponc.noa_uuid = noa.noa_uuid 
                WHERE po.purchase_order_id = uuid_to_bin(?,1);

                SELECT 
                    poni.noa_instructions_id_text as instructions_id, poni.instructions as description, poni.noa_uuid_text as noa_uuid
                FROM purchasing.purchase_order po
                INNER join purchasing.purchase_order_noa noa ON po.purchase_order_id = noa.purchase_order_id
                INNER JOIN purchasing.purchase_order_noa_instructions poni ON poni.noa_uuid = noa.noa_uuid
                WHERE po.purchase_order_id = uuid_to_bin(?,1);

                select ponq.noa_quality_id_text AS quality_id, ponq.quality as description, ponq.noa_uuid_text AS noa_uuid
                FROM purchasing.purchase_order po
                INNER join purchasing.purchase_order_noa noa ON po.purchase_order_id = noa.purchase_order_id
                INNER JOIN purchasing.purchase_order_noa_quality ponq ON ponq.noa_uuid = noa.noa_uuid
                WHERE po.purchase_order_id = uuid_to_bin(?,1);

                select ponq.noa_quantity_id_text AS quantity_id, ponq.quantity as description, ponq.noa_uuid_text  as noa_uuid 
                FROM purchasing.purchase_order po
                INNER join purchasing.purchase_order_noa noa ON po.purchase_order_id = noa.purchase_order_id
                INNER JOIN purchasing.purchase_order_noa_quantity ponq ON ponq.noa_uuid = noa.noa_uuid
                WHERE po.purchase_order_id = uuid_to_bin(?,1);

                select rowid, purchase_order_id_text as purchase_order_id, noa_uuid_text as noa_uuid,
                    document_type,
                    name, file_path, 0 as allowed_to_delete
                from purchasing.vw_purchase_order_noa_uploaded_files
                where purchase_order_id = uuid_to_bin(?,1);
                
                select c.purchase_order_raw_materials_quality_id, c.noa_uuid_id_text AS noa_uuid, c.unit, c.test_description, c.specification 
                from purchasing.purchase_order a
                inner JOIN purchasing.purchase_order_noa b on a.purchase_order_id = b.purchase_order_id
                inner JOIN purchasing.purchase_order_raw_materials_quality c on b.noa_uuid = c.noa_uuid
                where a.purchase_order_id = uuid_to_bin(?,1);
            `

      const res = await db.query(qry, [purchase_order_id, purchase_order_id, purchase_order_id, purchase_order_id, purchase_order_id, purchase_order_id, purchase_order_id, purchase_order_id]);
      return response.json({
        details: res[0][0],
        notice_of_awards: res[1],
        grid_comments: res[2],
        grid_instructions: res[3],
        grid_quality: res[4],
        grid_quantity: res[5],
        uploaded_files: res[6],
        grid_raw_material_qualities: res[7]
      });
    } catch (err) {
      next(err);
    }
  },
  GetPurchaseOrderToEditDetails: async (request, response, next) => {
    try {
      const { purchase_order_id_uuid } = request.query;

      const qry = `call purchasing.purchase_order_get_details(?);`;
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
  GetAllPurchaseOrders: async (request, response, next) => {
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
                    s.business_name as vendor,
                    sm.shipping_method,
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
                    po.date_entered as date_entered_sort,
                    st.status_abbreviation,
                    st.badge_color
                from purchasing.purchase_order po
                left join purchasing.vw_suppliers_raw_non_raw s on po.supplier_id = s.supplier_id            
                left join purchasing.master_shipping_method sm on po.shipping_method_id = sm.shipping_method_id
                left join archem_system.master_currency cu on po.currency_id = cu.currency_id
                left join purchasing.master_purchase_order_type pot on po.purchase_order_type_id = pot.purchase_order_type_id
                left join archem_system.users u on po.entered_by = u.user_id
                left join purchasing.master_purchase_order_status st on po.status_id = st.status_id
                left join archem_system.archem_plants ap on ap.plant_uuid = po.plant_uuid
                LEFT JOIN purchasing.master_shipping_payment_terms terms ON po.payment_mode_id = terms.shipping_payment_terms_id
                LEFT JOIN purchasing.master_shipping_method method ON po.shipping_method_id = method.shipping_method_id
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
                where po.is_cancelled = 0 and ('1' = ? or po.plant_uuid = uuid_to_bin(?,1) )
                ${filter}
                ${hideRaw} ${hideNonRaw} ${hideJobOrder}  
                order by purchase_order_date_for_sorting desc
            `;

      // UNION ALL

      //     SELECT
      //         bin_to_uuid(poo.purchase_order_id,1) AS purchase_order_id,
      //         bin_to_uuid(po.latest_noa_uuid,1) AS noa_uuid,
      //         'Raw Materials' AS purchase_order_type,
      //         poo.purchase_order_no,
      //         date_format(po.latest_purchase_order_date, '%a, %d-%b-%Y') as purchase_order_date,
      //         s.business_name as vendor,
      //         sm.shipping_method,
      //         u.full_name,
      //         date_format(poo.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
      //         cu.currency_symbol,
      //         poo.total,
      //         CASE WHEN st.status_name = 'For Archem Approval' THEN CONCAT('For Approval of ', coalesce(poa.first_approvers, '')) ELSE st.status_name END AS status_name,
      //         st.status_name as status_name_for_grouping,
      //         st.status_color,
      //         poo.transaction_paid,
      //         poo.transaction_served,
      //         poo.remarks,
      //         coalesce(poa.total_pending_approval,0) as total_pending_approval,
      //         coalesce(poa.first_approver_user_ids, '') as first_approver_user_ids,
      //         coalesce(poa.first_approvers, '') as first_approvers, 
      //         ap.plant_name, 
      //         prd.description as product,
      //         poo.quantity,
      //         poo.unit_price,
      //         uom.uom_name AS uom,
      //         vattypes.vat_type_name AS vat_type_name,
      //         terms.shipping_payment_terms as credit_terms,
      //         poo.date_entered as date_entered_sort
      //     FROM purchasing.purchase_order poo
      //     INNER JOIN purchasing.vw_latest_purchase_order_noa po ON po.purchase_order_id = poo.purchase_order_id
      //     left join purchasing.vw_suppliers_raw_non_raw s on poo.supplier_id = s.supplier_id 
      //     left join archem_system.master_currency cu on poo.currency_id = cu.currency_id 
      //     left join archem_system.users u on poo.entered_by = u.user_id
      //     left join purchasing.master_purchase_order_status st on po.latest_status_id = st.status_id
      //     left join archem_system.archem_plants ap on ap.plant_uuid = poo.plant_uuid
      //     LEFT JOIN purchasing.master_shipping_payment_terms terms ON po.latest_payment_mode_id = terms.shipping_payment_terms_id 
      //     LEFT JOIN logistics.products prd ON poo.product_id = prd.product_id
      //     left JOIN logistics.uom ON poo.uom_id = uom.uom_id
      //     LEFT JOIN purchasing.master_unit_price_vat_types vattypes ON poo.unit_price_vat_type_id = vattypes.vat_types_id
      //     LEFT JOIN purchasing.master_shipping_method sm ON po.latest_shipping_method_id = sm.shipping_method_id
      //     LEFT JOIN purchasing.vw_purchase_order_approval_details poa ON poa.purchase_order_id = poo.purchase_order_id
      //     left join purchasing.master_purchase_order_type pot on poo.purchase_order_type_id = pot.purchase_order_type_id
      //     WHERE poo.is_cancelled = 0 and ('1' = ? or poo.plant_uuid = uuid_to_bin(?,1) )
      //     ${filter}
      //     ${hideRaw}
      //     order by date_entered_sort desc; 
      // call purchasing.sp_purchase_order_get_widget_stats('PO');  and ('1' = ? or po.plant_uuid = uuid_to_bin(?,1))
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
  SaveSupplierAttachmentVerified: async (req, response, next) => {
    try {
      const { purchase_order_id, noa_uuid, verified_by } = req.body;
      let purchase_order_no = '';
      if (IsEmptyNullOrUndefined(noa_uuid)) {
        const qry = `call purchasing.sp_attachment_verified(?,?)`;
        const res = await db.query(qry, [purchase_order_id, verified_by]);
        purchase_order_no = res[0][0].purchase_order_no;
      } else {
        const qry = `call purchasing.sp_attachment_verified_rawmats(?,?,?)`;
        const res = await db.query(qry, [purchase_order_id, noa_uuid, verified_by]);
        purchase_order_no = res[0][0].purchase_order_no;
      }
      return response.json({ purchase_order_no });
    } catch (err) {
      next(err);
    }
  },
  SaveConfirmOnBehalf: async (req, response, next) => {
    try {
      const { purchase_order_id, noa_uuid, confirmed_by } = req.body;

      let res = null;
      if (IsEmptyNullOrUndefined(noa_uuid)) {
        const qry = `call purchasing.sp_purchase_order_confirm_on_behalf(?,?)`;
        res = await db.query(qry, [purchase_order_id, confirmed_by]);
      } else {
        const qry = `call purchasing.sp_purchase_order_confirm_on_behalf_raw_mats(?,?,?)`;
        res = await db.query(qry, [purchase_order_id, noa_uuid, confirmed_by]);
      }

      return response.json({ purchase_order_no: res[0][0].purchase_order_no });
    } catch (err) {
      next(err);
    }
  },
  SavePurchasingPurchaseOrder: async (req, response, next) => {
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
      po_details.status_id = await GetStatusId({ conn, saveAsDraft: details.save_as_draft });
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
                UPDATE purchasing.purchase_order SET purchase_order_no = @purchase_order_no WHERE purchase_order_id = uuid_to_bin(?,1);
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
        await GenerateExcelPdf({ poid: __purchase_order_id, saveasdraft: details.save_as_draft });
        await SendEmailToApprover({ poid: __purchase_order_id });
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
  GetDetailsOfSelectedATL: async (request, response, next) => {
    try {
      const { atl_rules_uuid } = request.query;

      const qry = `
            SELECT 
                a.details_uuid_text AS details_uuid,  
                st.purchase_type_name,  
                b.fields_in_atl_uuid_text AS fields_in_atl_uuid,
                CONCAT(b.fields_in_atl_name, ' in ', IFNULL(UPPER(uf.abbreviation), '' )) as fields_in_atl_name, 
                c.fields_in_atl_uuid_text AS same_value_with_fields_in_atl_uuid,
                CONCAT(c.fields_in_atl_name, ' in ', IFNULL(UPPER(us.abbreviation),'')) AS same_value_with_field_name,
                m.condition_uom_id,
                m.condition_supplier_id,
                m.condition_delivery_mode_uuid_text , -- condition_transaction_type_uuid_text,
                b.atl_field_name,
                c.atl_field_name AS same_value_with_atl_field_name,
                a.fields_in_atl_uuid_uom_id,
                a.value_same_with_fields_in_atl_uuid_uom_id
            FROM purchasing.master_purchase_contract_fields_in_atl_rules_details a 
            INNER JOIN purchasing.master_purchase_contract_fields_in_atl b ON a.fields_in_atl_uuid = b.fields_in_atl_uuid 
            LEFT JOIN  purchasing.master_purchase_contract_fields_in_atl c ON a.value_same_with_fields_in_atl_uuid = c.fields_in_atl_uuid
            INNER JOIN purchasing.master_purchase_contract_fields_in_atl_rules m ON m.atl_rules_uuid = a.atl_rules_uuid
            INNER JOIN purchasing.master_purchase_types st ON m.purchase_type_uuid = st.purchase_type_uuid
            LEFT JOIN logistics.uom uf ON uf.uom_id = a.fields_in_atl_uuid_uom_id
            left JOIN logistics.uom us ON us.uom_id = a.value_same_with_fields_in_atl_uuid_uom_id 
            WHERE a.atl_rules_uuid_text = ?
            `
      const res = await db.query(qry, [atl_rules_uuid]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SavePurchasingPurchaseOrderRawMats: async (req, response, next) => {
    let conn = null;
    try {
      const { details, approvers } = req.body;

      const uuid = require('uuid');
      conn = await db.connection();
      await conn.beginTransaction();
      // const sql = require('../../../sql-query-generator');
      const utilPO = require('../../_functions/PurchaseOrder');
      const isEditing = uuid.validate(details.purchase_order_id);

      if (details.save_trade_position) {
        await conn.query(`update purchasing.purchase_order set trade_position_id = ? where purchase_order_id = uuid_to_bin(?,1)`, [details.trade_position_id, details.purchase_order_id])
        await conn.commit();
        await conn.release();

        return response.json({ purchase_order_no: details.purchase_order_no });
      }


      const __purchase_order_id = isEditing ? details.purchase_order_id : await GenerateUuid({ conn });

      let po_details = await utilPO.CleanPurchaseOrderKeys({ details }); // RemoveObjectKeys(details, ['currency_id', 'currency_symbol', 'unit_price_vat_type_id', 'type_of_order', 'total_pending_approval', 'save_as_draft', 'total_formatted', 'notice_of_awards', 'status_name']);

      po_details.date_entered = '';
      po_details.purchase_order_type_id = await utilPO.GetPurchaseOrderTypeId({ conn, type_of_order: details.type_of_order });
      po_details.transaction_type = 'PO';

      po_details = await utilPO.SetEmptyToNullBeforeSaving({ details: po_details });
      let __purchase_order_no = await utilPO.GenerateNewPurchaseOrderNo({ conn, details: po_details, isEditing });
      po_details.purchase_order_no = __purchase_order_no;
      await utilPO.SavePurchaseContract({ conn, detailsParam: details, details: po_details, purchase_order_id: __purchase_order_id });
      await utilPO.SavePurchaseContractAtlFields({ conn, purchase_order_id: __purchase_order_id, atl_rules_uuid: po_details.atl_rules_uuid })

      // let __purchase_order_no = await utilPO.UpdatePurchaseOrderNo({ conn, details: po_details, isEditing, purchase_order_id: __purchase_order_id });

      let notice_of_awards = details.notice_of_awards;
      const lastNoa = await utilPO.SavePurchaseContractNOA({ conn, details: po_details, notice_of_awards, purchase_order_id: __purchase_order_id, saveAsDraft: details.save_as_draft });


      // const moment = require('moment')
      // const last = notice_of_awards.reduce((a, b) => (moment(a.purchase_order_date).isAfter(moment(b.purchase_order_date)) ? a : b));
      if (!IsTrue(details.save_as_draft)) {
        await SaveApproversRawMats({ conn, poid: __purchase_order_id, approvers: (approvers || []), noa_uuid: lastNoa.noa_uuid });
      }
      await conn.commit();
      await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        const generatedFiles = await GenerateExcelPdfRawMats({ poid: __purchase_order_id, saveasdraft: details.save_as_draft, noa_uuid: lastNoa.noa_uuid });
        const qryUpdatePdf = `update purchasing.purchase_order_noa set temp_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`;
        await conn.query(qryUpdatePdf, [generatedFiles.newPdfFileName, lastNoa.noa_uuid])
        // await SendEmailToApproverForRawMats({ poid: __purchase_order_id, noa_uuid: lastNoa.noa_uuid, entered_by: po_details.entered_by });
      }

      // await conn.commit();
      // await conn.release();
      return response.json({ purchase_order_no: __purchase_order_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SavePurchasingPurchaseOrderRawMats_OLD: async (req, response, next) => {
    let conn = null;
    try {
      const { details, approvers } = req.body;

      const uuid = require('uuid');
      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const isEditing = uuid.validate(details.purchase_order_id);

      let po_details = RemoveObjectKeys(details, ['currency_id', 'currency_symbol', 'unit_price_vat_type_id', 'type_of_order', 'total_pending_approval', 'save_as_draft', 'total_formatted', 'notice_of_awards', 'status_name']);

      // CHECK IF RECORD IS ALREADY LOCKED
      po_details.date_entered = '';
      // po_details.status_id = await GetStatusId({ conn, saveAsDraft: details.save_as_draft });
      po_details.purchase_order_type_id = await GetPurchaseOrderTypeId({ conn, type_of_order: details.type_of_order });
      po_details.transaction_type = 'PO';

      // GENERATE PO ID
      const __purchase_order_id = isEditing ? details.purchase_order_id : await GenerateUuid({ conn });

      ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => po_details[field] = NullIfEmpty(po_details[field]));
      const qryPO = sql.replaceInto('purchasing.purchase_order', po_details, {
        purchase_order_id: Uuid_To_Bin(__purchase_order_id), // `uuid_to_bin('${__purchase_order_id}',1)`,
        shipping_method_id: Uuid_To_Bin(details.shipping_method_id),// `UUID_TO_BIN('${NullIfEmpty(details.shipping_method_id)}', 1)`,
        shipping_terms_id: Uuid_To_Bin(details.shipping_terms_id), //`UUID_TO_BIN('${NullIfEmpty(details.shipping_terms_id)}', 1)`,
        payment_mode_id: Uuid_To_Bin(details.payment_mode_id), //`UUID_TO_BIN('${NullIfEmpty(details.payment_mode_id)}', 1)`,
        // currency_id: Uuid_To_Bin(details.currency_id), //`UUID_TO_BIN('${NullIfEmpty(details.currency_id)}', 1)`,
        // unit_price_vat_type_id: Uuid_To_Bin(details.unit_price_vat_type_id), //`UUID_TO_BIN('${NullIfEmpty(details.unit_price_vat_type_id)}', 1)`,
        // status_id: Uuid_To_Bin(), //`UUID_TO_BIN('${NullIfEmpty(po_details.status_id)}', 1)`,
        purchase_order_type_id: Uuid_To_Bin(po_details.purchase_order_type_id), //`UUID_TO_BIN('${NullIfEmpty(po_details.purchase_order_type_id)}', 1)`,
        plant_uuid: Uuid_To_Bin(po_details.plant_uuid), //`UUID_TO_BIN('${NullIfEmpty(po_details.plant_uuid)}', 1)`,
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
                UPDATE purchasing.purchase_order SET purchase_order_no = @purchase_order_no WHERE purchase_order_id = uuid_to_bin(?,1);
                SELECT @purchase_order_no as purchase_order_no;
                SELECT @purchase_order_no := null;`;

        const resPurchaseOrder = await conn.query(qry, [__purchase_order_id]);
        __purchase_order_no = resPurchaseOrder[0][3][0].purchase_order_no
      }

      let notice_of_awards = details.notice_of_awards;

      for (let i = 0, t = details.notice_of_awards.length; i < t; i++) {
        let noa = details.notice_of_awards[i];

        let noa_details = RemoveObjectKeys(noa, ['attachments', 'status_name', 'total_pending_approval', 'grid_comments', 'grid_instructions', 'grid_quality', 'grid_quantity']);
        const __noa_uuid = uuid.validate(noa_details.noa_uuid) ? noa_details.noa_uuid : await GenerateUuid({ conn });
        const _internalAttachments = await MovePurchaseOrderAttachments({ files: noa.attachments.internal, isInternal: true, txnid: __purchase_order_id, noa_uuid: __noa_uuid, purchase_order_date: noa_details.purchase_order_date });
        const _externalAttachments = await MovePurchaseOrderAttachments({ files: noa.attachments.external, isInternal: false, txnid: __purchase_order_id, noa_uuid: __noa_uuid, purchase_order_date: noa_details.purchase_order_date });

        details.notice_of_awards[i].noa_uuid = __noa_uuid;
        noa_details.attachments_internal = JSON.stringify(_internalAttachments);
        noa_details.attachments_external = JSON.stringify(_externalAttachments);

        // SET TO NULL IF EMPTY
        ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => po_details[field] = NullIfEmpty(po_details[field]));

        if (!IsEmptyNullOrUndefined(noa_details.hauler_company_id)) {
          noa_details.hauler_company_id = JSON.stringify(!Array.isArray(noa_details.hauler_company_id) ? noa_details.hauler_company_id.split(',') : po_details.hauler_company_id);
        }

        noa_details.purchase_order_id = '';
        noa_details.noa_uuid = __noa_uuid;
        if (noa?.status_name !== 'Temporary Contract') {
          noa_details.status_id = await GetStatusId({ conn, saveAsDraft: details.save_as_draft });
        }

        let skipNoa = false;
        // TODO: ONLY SAVE NOA IF STATUS IS DRAFT OTHERWISE SKIP
        skipNoa = (['Final'].indexOf(noa?.status_name || '') > -1);
        if (!skipNoa) {
          const qryNOA = sql.replaceInto('purchasing.purchase_order_noa', noa_details, {
            noa_uuid: `uuid_to_bin('${__noa_uuid}',1)`,
            purchase_order_id: `uuid_to_bin('${__purchase_order_id}',1)`,
            status_id: `UUID_TO_BIN('${NullIfEmpty(noa_details.status_id)}', 1)`,
            shipping_method_id: Uuid_To_Bin(noa_details.shipping_method_id),// `UUID_TO_BIN('${NullIfEmpty(details.shipping_method_id)}', 1)`,
            shipping_terms_id: Uuid_To_Bin(noa_details.shipping_terms_id), //`UUID_TO_BIN('${NullIfEmpty(details.shipping_terms_id)}', 1)`,
            payment_mode_id: Uuid_To_Bin(noa_details.payment_mode_id), //`UUID_TO_BIN('${NullIfEmpty(details.payment_mode_id)}', 1)`
            currency_id: Uuid_To_Bin(noa_details.currency_id), //`UUID_TO_BIN('${NullIfEmpty(details.currency_id)}', 1)`,
            unit_price_vat_type_id: Uuid_To_Bin(noa_details.unit_price_vat_type_id), //`UUID_TO_BIN('${NullIfEmpty(details.unit_price_vat_type_id)}', 1)`,
          });

          await conn.query(qryNOA.text, qryNOA.values);

          await SaveGridsRawMats({
            conn,
            noa_uuid: __noa_uuid,
            gridQuantity: noa.grid_quantity || [],
            gridQuality: noa.grid_quality || [],
            gridComments: noa.grid_comments || [],
            gridInstructions: noa.grid_instructions || []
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

      await conn.query(qryUpdateOrderNumber, [__purchase_order_id]);

      const moment = require('moment')
      const last = notice_of_awards.reduce((a, b) => (moment(a.purchase_order_date).isAfter(moment(b.purchase_order_date)) ? a : b));
      if (!IsTrue(details.save_as_draft)) {
        await SaveApproversRawMats({ conn, poid: __purchase_order_id, approvers: (approvers || []), noa_uuid: last.noa_uuid });
      }
      await conn.commit();
      await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        const moment = require('moment');

        const generatedFiles = await GenerateExcelPdfRawMats({ poid: __purchase_order_id, saveasdraft: details.save_as_draft, noa_uuid: last.noa_uuid });
        const qryUpdatePdf = `update purchasing.purchase_order_noa set temp_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`;
        await conn.query(qryUpdatePdf, [generatedFiles.newPdfFileName, last.noa_uuid])
        await SendEmailToApproverForRawMats({ poid: __purchase_order_id, noa_uuid: last.noa_uuid, entered_by: po_details.entered_by });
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
  GetGenerateExcelPdfAndSendToApprover: async (request, response, next) => {
    try {
      const { poid, saveasdraft } = request.query;

      await GenerateExcelPdf({ poid, saveasdraft })

      // const res = await db.query(qry);
      return response.json({});
    } catch (err) {
      next(err);
    }
  },
  SendNotificationEmailToApprover: async (request, response, next) => {
    try {
      const { poid } = request.query;

      await SendEmailToApprover({ poid });

      // const res = await db.query(qry);
      return response.json({});
    } catch (err) {
      next(err);
    }
  },
}