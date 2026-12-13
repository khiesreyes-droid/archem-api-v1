const db = require('../../../database');
const { IsTrue, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { NullIfEmpty, strToNumber } = require('../../../utils');
const { RemoveObjectKeys, Uuid_To_Bin, SelectObjectKeys } = require('../../../utils/utils');
const { MoveSalesContractAttachments, SaveGrids, SaveApprovers, GenerateUuid, IsValidUuid, GetStatusId, GenerateExcelPdf, SendSalesContractEmailToApprovers } = require('../../_functions/SalesContract');

const AddDashesToUuid = (i) => {
  return i.substr(0, 8) + "-" + i.substr(8, 4) + "-" + i.substr(12, 4) + "-" + i.substr(16, 4) + "-" + i.substr(20)
}
module.exports = {
  SaveMoveToLogistics: async (req, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, entered_by } = req.body;

      const qry = `call purchasing.sp_sales_contract_push_to_logistics(?,?,?)`;

      const res = await db.query(qry, [sales_contract_id, noa_uuid, entered_by]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveSalesContractConfirmation: async (request, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, attachments: files, message } = request.body;
      const fs = require('fs');
      const util = require('../../_functions/SalesContract');
      // const files = params.attachments;
      let attachments = [];
      const path = require('path');
      // const { v4: uuidv4 } = require('uuid')
      // const token = params.token;
      let __sales_contract_id = AddDashesToUuid(sales_contract_id);
      let __noa_uuid = AddDashesToUuid(noa_uuid);
      // const tokenNormalized = sales_contract_id; /// token.replace(/-/g, '');
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(__sales_contract_id, __noa_uuid); // GetDefaultAttachmentsDirectory(token)

      const attachmentsDirectory = _defaultDirectory.customerConfirm;
      if (files.length > 0) {
        fs.mkdirSync(attachmentsDirectory, { recursive: true });
      }
      let _movedAttachments = [];

      files.forEach(file => {
        // const old = path.join(_defaultDirectory.tempattachments, `/${file.new_file_uid}.${file.extension}`);
        const old = path.join(_defaultDirectory.tempconfirmattachments, `/${file.new_file_uid}.${file.extension}`);
        const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
        const descriptiveFileName = file.filename + '.' + file.extension;

        fs.copyFileSync(old, newPath);
        attachments.push({ filename: descriptiveFileName, path: newPath });
        let _newFile = JSON.parse(JSON.stringify(file));
        _newFile.path = newPath;
        _movedAttachments.push(_newFile);
      });

      const qryConfirm = `call purchasing.sp_sales_contract_acknowledge_by_supplier(?,?)`;
      const resConfirm = await db.query(qryConfirm, [__sales_contract_id, __noa_uuid]);
      const _sales_contract_id = resConfirm[0][0].sales_contract_id;
      const _to = resConfirm[0][0].confirm_order_recipients;
      const _cc = resConfirm[0][0].confirm_order_cc;

      const qry = `insert into purchasing.sales_contract_customer_message (sales_contract_id, noa_uuid, message, attachments) 
                    values (uuid_to_bin(?,1), uuid_to_bin(?,1),?,?)`;
      const qryParams = [__sales_contract_id, __noa_uuid, message, JSON.stringify(attachments)];
      await db.query(qry, qryParams);
      // const token = res[0][0].token;


      const qry2 = `
            select b.contract_number
            from  purchasing.sales_contract b
            where b.sales_contract_id = uuid_to_bin(?,1)`;
      const resDetails = await db.query(qry2, [__sales_contract_id])

      const SendEmail = require('../../purchasing/purchaseorder.email');
      const subject = 'Customer Message - ' + resDetails[0].contract_number;
      // const error = await SendEmail.CustomerMessage('', 'reyes_michael_s@yahoo.com', '', subject, params.message, attachments, '', '');

      const _content = `Customer Message: ${message.trim().length === 0 ? "No message was entered by the vendor." : message}`;


      const error = await util.SendMail({
        txnId: __sales_contract_id, sales_contract_number: resDetails[0].contract_number,
        to: _to, cc: _cc, subject: `Receipt Acknowledged - ${resDetails[0].contract_number}`,
        content: _content, approverUserId: 'System', fileAttachments: _movedAttachments, isForApproval: false, noa_uuid: __noa_uuid,
        sentBy: 'System', isConfirmPO: true, conn: db

      })
      // SendMail(_sales_contract_id, resDetails[0].contract_number, _to, _cc, `Receipt Acknowledged - ${resDetails[0].contract_number}`, _content, 
      // 'System', _movedAttachments, '', true);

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
  GetProductSg: async (request, response, next) => {
    try {
      const { product_id } = request.query;

      const qry = `
            select settings_value into @defaultsg FROM logistics.settings WHERE settings_id = 6;
            select ifnull(sg_conversion, @defaultsg) as sg_conversion from logistics.products where product_id = ?`;
      const res = await db.query(qry, [product_id]);
      return response.json(res[1][0].sg_conversion);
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
  TestEmailBody: async (request, response, next) => {
    try {
      const { uuid, approve_by } = request.query;
      const util = require('../../_functions/SalesContract');
      const body = await util.GetSalesContractEmailToCustomerDetails({ sales_contract_id: uuid, approver_user_id: approve_by });


      return response.json(body);
    } catch (err) {
      next(err);
    }
  },
  DownloadActivityLogsAttachment: async (request, response, next) => {
    try {
      const path = request.query.path;

      const fs = require('fs');
      if (fs.existsSync(path)) {
        return response.download(path, function (err) {
          if (err) {
            console.log(err);
          }
        });
      } else {
        throw new Error(`File could not be found ${path}.`);
      }
    } catch (err) {
      next(err);
    }
  },
  GetActivityLogsHistory: async (request, response, next) => {
    try {
      const { uuid } = request.query;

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
      const res = await db.query(qry, [uuid])
      return response.json({ logs: res });
    } catch (err) {
      next(err);
    }
  },
  RegenerateSalesContractExcelPdf: async (request, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, extension } = request.query;
      const path = require('path');
      const util = require('../../_functions/SalesContract');
      // const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
      const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(sales_contract_id, noa_uuid);
      const file = path.join(_defaultDirectory.scfiles, `/external/${sales_contract_id + '.' + extension}`);
      const fs = require('fs');
      const isFileCreated = await util.ReGenerateSalesContractPdf({ sales_contract_id });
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
        throw new Error(`file_not_found: ${sales_contract_id}.${extension}`);
      }

    } catch (err) {
      next(err);
    }
  },
  DownloadSalesContractExcelPdf: async (request, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, extension, with_signature } = request.query;
      const path = require('path');
      const util = require('../../_functions/SalesContract');
      const _isWithSignature = IsTrue(with_signature);
      let file = '';
      const fs = require('fs');

      const pdfPath = await util.GetLatestSignedUnsignedPdf({ scid: sales_contract_id, noa_uuid });
      const signedFile = pdfPath.archem_signed_pdf_path;
      if (!IsEmptyNullOrUndefined(signedFile) && fs.existsSync(signedFile)) {
        file = signedFile;
      }

      if (IsEmptyNullOrUndefined(file)) {
        // const _defaultDirectory = GetDefaultAttachmentsDirectory(params.sales_contract_id);
        const _defaultDirectory = await util.GetDefaultAttachmentsDirectory(sales_contract_id, noa_uuid);

        const noSigFilename = _isWithSignature ? '' : '_nosign'

        file = path.join(_defaultDirectory.scfiles, `/external/${noa_uuid + noSigFilename + '.' + extension}`);

        if (!_isWithSignature) {
          await util.GenerateExcelPdf({ scid: sales_contract_id, noa_uuid, with_signature: _isWithSignature })
        }

        if (_isWithSignature && !fs.existsSync(file)) {
          const isFileCreated = await util.ReGenerateSalesContractPdf({ sales_contract_id, noa_uuid: IsEmptyNullOrUndefined(noa_uuid) ? _defaultDirectory.noa_uuid : noa_uuid });
          if (isFileCreated === false) {
            throw new Error('PDF file could not be regenerated due to the transaction status.');
          }
        }
      }

      if (fs.existsSync(file)) {
        return response.sendFile(file, function (err) {
          if (err) {
            console.log(err);
          }
        })
      } else {
        throw new Error(`file_not_found: ${sales_contract_id}.${extension}`);
      }

    } catch (err) {
      next(err);
    }
  },
  GenerateExcelPdfTest: async (request, response, next) => {
    try {
      await GenerateExcelPdf({ scid: 'a535e3f2-5620-11ee-bc35-c01803d06c53' });

      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveCancelSalesContractRecord: async (request, response, next) => {
    let conn = null;
    try {
      const { sales_contract_id, noa_uuid, cancelled_by, comments } = request.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const qryATW = `
                SELECT so.contract, COUNT(DISTINCT cd.customer_delivery_id) as total_atw
                FROM logistics.sales_order so
                LEFT JOIN logistics.customer_delivery cd ON cd.sales_order_id = so.sales_order_id AND cd.is_cancelled = 0 
                WHERE so.purchasing_purchase_order_id = uuid_to_bin(?,1)
                GROUP BY so.contract;`
      const resAtw = await conn.query(qryATW, [sales_contract_id]);
      if (resAtw[0].length > 0 && strToNumber(resAtw[0][0].total_atw) > 0) {
        throw new Error(`${resAtw[0][0].total_atw} ATW was already created for sales contract number ${resAtw[0][0].contract}. This sales contract is no longer allowed to be cancelled.`);
      }

      const qry = `
                        select status_id into @status_id_of_cancelled from purchasing.master_sales_contract_status where status_name = 'Cancelled';
                        select contract_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1);

                        insert into purchasing.sales_contract_history set
                            sales_contract_id = uuid_to_bin(?,1),
                            noa_uuid = uuid_to_bin(?,1),
                            sales_contract_sent_mail_id = null,
                            transaction_date = now(),
                            transaction_by = ?,
                            transaction_description = 'Sales contract cancelled',
                            transaction_details = ?;

                        update purchasing.sales_contract_noa set is_cancelled = true, status_id = @status_id_of_cancelled,
                            cancelled_by =?, date_cancelled = now(), cancelled_remarks = ?
                        where sales_contract_id = uuid_to_bin(?,1)
                            and noa_uuid = uuid_to_bin(?,1);

                        select count(*) into @total_remaining_noa 
                        from purchasing.sales_contract_noa 
                        where sales_contract_id = uuid_to_bin(?,1) and is_cancelled = false;
                        update purchasing.sales_contract set is_cancelled = case when ifnull(@total_remaining_noa, 0) = 0 then 1 else 0 end,
                            status_id = case when ifnull(@total_remaining_noa, 0) = 0 then @status_id_of_cancelled
                                             else status_id
                                        end
                        where sales_contract_id = uuid_to_bin(?,1);

                        update logistics.sales_order set is_cancelled = case when ifnull(@total_remaining_noa, 0) = 0 then 1 else is_cancelled end
                        where purchasing_purchase_order_id = uuid_to_bin(?,1);
                         
                        `;
      const qryParams = [sales_contract_id, sales_contract_id, noa_uuid, cancelled_by, comments, cancelled_by, comments, sales_contract_id, noa_uuid, sales_contract_id, noa_uuid, sales_contract_id, sales_contract_id];
      const res = await conn.query(qry, qryParams);

      await conn.commit();
      await conn.release();
      return response.json({ contract_number: res[0][1][0].contract_number });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveManualAdjustment: async (req, response, next) => {
    let conn = null;

    try {
      const { quantity_to_adjust, remarks, entered_by, sales_contract_id, noa_uuid } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const qry = `
            update purchasing.sales_contract_noa set manual_adjustment = ?, manual_adjustment_by = ?, manual_adjustment_remarks =? 
            where noa_uuid = uuid_to_bin(?,1);

            select sum(manual_adjustment) into @total_adjustments from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1);

            update logistics.sales_order set adjustments = @total_adjustments where purchasing_purchase_order_id = uuid_to_bin(?,1);
            `;

      const res = await conn.query(qry, [quantity_to_adjust, entered_by, remarks, noa_uuid, sales_contract_id, sales_contract_id]);

      await conn.commit();
      await conn.release();
      return response.json(true);
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveRejectedSalesContract: async (request, response, next) => {
    let conn = null;
    try {
      const { sales_contract_id, noa_uuid, rejected_by, remarks } = request.body;

      conn = await db.connection();
      await conn.beginTransaction();
      const util = require('../../_functions/SalesContract');
      await util.ChangeStatus({ conn, noa_uuid, status_name: 'Rejected - for Revision' });
      await util.LogToHistory({ conn, noa_uuid, sales_contract_id, transaction_by: rejected_by, transaction_description: `Rejected`, transaction_details: `Remarks: ${remarks}` });

      await conn.commit();
      await conn.release();
      return response.json(true);
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveRejectedSalesContractOLD: async (request, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, rejected_by, remarks } = request.body;
      const qry = `
                    insert into purchasing.sales_contract_history
                    SET sales_contract_id=uuid_to_bin(?,1), transaction_date=now(), transaction_by=?, transaction_description='Rejected', transaction_details=?;

                    update purchasing.sales_contract_noa SET 
                        status_id = (select status_id from purchasing.master_sales_contract_status where status_name = 'Rejected - for Revision')
                    where sales_contract_id = uuid_to_bin(?, 1)
                        and noa_uuid = uuid_to_bin(?,1)
                        ;
        `
      const qryParams = [sales_contract_id, rejected_by, 'Remarks: ' + remarks, sales_contract_id, noa_uuid];
      await db.query(qry, qryParams);
      return response.json(true);

    } catch (err) {
      next(err);
    }
  },
  SaveCustomerAttachmentVerified: async (req, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, verified_by } = req.body;
      const qry = `call purchasing.sp_sales_contract_attachment_verified(?,?,?)`;
      const res = await db.query(qry, [sales_contract_id, noa_uuid, verified_by]);

      const resSalesOrder = await db.query('select contract_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1)', [sales_contract_id]);
      return response.json({ sales_contract_no: resSalesOrder[0].contract_number });
    } catch (err) {
      next(err);
    }
  },
  SaveConfirmOnBehalf: async (req, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, confirmed_by } = req.body;

      const qry = `call purchasing.sp_sales_contract_confirm_receipt_manual(?,?,?,?);
                        select contract_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1);
                        `;

      const res = await db.query(qry, [sales_contract_id, noa_uuid, confirmed_by, '', sales_contract_id]);
      return response.json({ contract_number: res[1][0].contract_number });
    } catch (err) {
      next(err);
    }
  },
  ApproveAndSendToNextApprover: async (req, response, next) => {
    try {
      const { uuid, approved_by } = req.body;

      await db.query('call purchasing.sp_sales_contract_approve_and_send(?,?)', [uuid, approved_by]);

      await SendSalesContractEmailToApprovers({ scid: uuid });
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  ApproveTemporaryContract: async (req, response, next) => {
    let conn = null;
    try {
      const { sales_contract_id, noa_uuid, approved_by } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();
      // const qry = `select require_vendor_confirmation FROM purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1)`;
      // const resRequire = await db.query(qry, [scid]);
      const nextStatus = 'Temporary Contract';
      const qryStatus = `
                select status_id into @statusid from purchasing.master_sales_contract_status where lower(status_name) = lower(?);
                update purchasing.sales_contract_noa 
                    set status_id = @statusid,
                        is_approved = 1
                where sales_contract_id = uuid_to_bin(?,1) 
                    and noa_uuid = uuid_to_bin(?,1);

                select contract_number from purchasing.sales_contract where sales_contract_id = uuid_to_bin(?,1);
                `;

      const resTemp = await conn.query(qryStatus, [nextStatus, sales_contract_id, noa_uuid, sales_contract_id]);

      await conn.query('call purchasing.sp_sales_contract_approve_and_send(?,?,?)', [sales_contract_id, noa_uuid, approved_by]);

      const qryPush = `call purchasing.sp_sales_contract_push_to_logistics(?,?,?)`;
      const qryAuditApprove = `insert into purchasing.sales_contract_history (sales_contract_id, transaction_date, transaction_by, transaction_description)
                         values (uuid_to_bin(?,1), now(), ?, 'Approve Temporary Contract')
                        `;
      await conn.query(qryAuditApprove, [sales_contract_id, approved_by]);
      await conn.query(qryPush, [sales_contract_id, noa_uuid, approved_by]);

      await conn.commit();
      await conn.release();
      return response.json({ contract_no: resTemp[0][2][0].contract_number });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  ApproveAndSendToCustomer: async (req, response, next) => {
    let conn = null;
    try {
      const { uuid, noa_uuid, signed_pdf_path, approved_by, po_no_or_contract_no, to, cc, subject, content, attachments, internal_attachments } = req.body;
      conn = await db.connection();
      await conn.beginTransaction();

      const util = require('../../_functions/SalesContract');
      const signed_final_path = await util.MoveSignedPdfToExternal({ signed_pdf_path, uuid, noa_uuid });
      await util.UpdateStatusIfFinalOrForAcknowledge({ db: conn, scid: uuid, noa_uuid, approved_by });

      await conn.query(`update purchasing.sales_contract_noa set archem_signed_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`, [signed_final_path, noa_uuid]);

      const qryEmail = `
                INSERT INTO purchasing.sales_contract_send_mail_to_customer SET
                    sales_contract_id = uuid_to_bin(?,1),
                    noa_uuid = uuid_to_bin(?,1),
                    approved_by = ?,
                    email_to = ?,
                    email_cc = ?,
                    email_subject = ?,
                    email_content = ?,
                    external_attachments = ?,
                    internal_attachments = ?,
                    sales_contract_no = ?,
                    signed_pdf_path = ?;
            `;

      await conn.query(qryEmail, [uuid, noa_uuid, approved_by, to, cc, subject, content, JSON.stringify(attachments), JSON.stringify(internal_attachments), po_no_or_contract_no, signed_final_path]);

      const idx = attachments.findIndex(a => a.hasOwnProperty('main_signed_pdf') && IsTrue(a.main_signed_pdf));
      if (idx > -1) {
        attachments[idx].path = signed_final_path;
      }
      const sendTo = to.replace(/,/g, ';');
      const sendCc = cc.replace(/,/g, ';');

      await conn.commit();
      await conn.release();

      const _mailError = await util.SendMail({
        txnId: uuid,
        noa_uuid,
        sales_contract_number: po_no_or_contract_no,
        to: sendTo,
        cc: sendCc,
        subject,
        content,
        sentBy: approved_by,
        approverUserId: '',
        fileAttachments: attachments,
        isForApproval: false,
        isConfirmPO: false,
        poApproverUuId: noa_uuid,
      });

      // if (err.hasOwnProperty('error') === true) {
      //     throw new Error(err.error);
      //     // response.status(500).json(err.error);
      // } else {
      //     emailSent = true;
      //     nextStatus = 'For Supplier Acknowledgement';
      // }

      return response.json({ po_no_or_contract_no });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveResendToCustomer: async (req, response, next) => {
    try {
      const { sales_contract_id, noa_uuid, sent_by } = req.body;

      const util = require('../../_functions/SalesContract');
      // let qry = '', qryParams = [], po_no_or_contract_no = '';

      const qry = `
            SELECT 
                m.email_to as recipients,
                m.email_cc as cc,
                m.email_subject as subject,
                m.email_content as content,
                m.external_attachments as attachments,
                m.sales_contract_no
            FROM purchasing.sales_contract_send_mail_to_customer m
            WHERE m.noa_uuid = uuid_to_bin(?,1)
            ORDER BY m.date_approved_to_send desc
            limit 1; 
                `;


      const res = await db.query(qry, [noa_uuid]);


      await util.SendMail({
        txnId: sales_contract_id,
        noa_uuid,
        sales_contract_number: res[0].sales_contract_no,
        to: res[0].recipients,
        cc: res[0].cc,
        subject: res[0].subject,
        content: res[0].content,
        sentBy: sent_by,
        approverUserId: '',
        fileAttachments: res[0].attachments,
        isForApproval: false,
        isConfirmPO: false,
        poApproverUuId: noa_uuid,
      });

      return response.json(true);
    } catch (err) {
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
  GetSalesContractPdfFile: async (request, response, next) => {
    try {
      const { uuid, noa_uuid, approver_user_id } = request.query;

      const util = require('../../_functions/SalesContract');
      const pdfFile = await util.GetSalesContractPdfFile({ uuid, approver_user_id, noa_uuid })

      return response.json({ signed_pdf_path: pdfFile });
      //  return response.sendFile(pdfFile);

    } catch (err) {
      next(err);
    }
  },
  GenerateExcelPdf: async (request, response, next) => {
    try {
      const { sales_contract_id } = request.query;
      const util = require('../../_functions/SalesContract');
      const exc = await util.GenerateExcelPdf({ scid: sales_contract_id });

      return response.json(exc);
    } catch (err) {
      next(err);
    }
  },
  GetFinishedProductQualities: async (request, response, next) => {
    try {
      const { product_id } = request.query;

      const qry = `
            select finished_products_quality_id, unit, test_description, specification FROM archem_master.finished_products_qualities WHERE finished_product_id = ?;`
      const res = await db.query(qry, [product_id]);
      return response.json(res);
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
        currency: res[0], products: res[1], method: res[2], payments: res[3], taxrates: res[4], quality: res[5], terms_qualities: res[6]
      });
    } catch (err) {
      next(err);
    }
  },
  GetDetailsOfSelectedATW: async (request, response, next) => {
    try {
      const { atw_rules_uuid } = request.query;

      const qry = `
            SELECT 
                a.details_uuid_text AS details_uuid,  
                st.sales_type_name,  
                b.fields_in_atw_uuid_text AS fields_in_atw_uuid,
                CONCAT(b.fields_in_atw_name, ' in ', IFNULL(UPPER(uf.abbreviation), '' )) as fields_in_atw_name, 
                c.fields_in_atw_uuid_text AS same_value_with_fields_in_atw_uuid,
                CONCAT(c.fields_in_atw_name, ' in ', IFNULL(UPPER(us.abbreviation),'')) AS same_value_with_field_name,
                m.condition_uom_id,
                m.condition_customer_id,
                m.condition_transaction_type_uuid_text,
                b.atw_field_name,
                c.atw_field_name AS same_value_with_atw_field_name,
                a.fields_in_atw_uuid_uom_id,
                a.value_same_with_fields_in_atw_uuid_uom_id
            FROM purchasing.master_sales_contract_fields_in_atw_rules_details a 
            INNER JOIN purchasing.master_sales_contract_fields_in_atw b ON a.fields_in_atw_uuid = b.fields_in_atw_uuid 
            LEFT JOIN  purchasing.master_sales_contract_fields_in_atw c ON a.value_same_with_fields_in_atw_uuid = c.fields_in_atw_uuid
            INNER JOIN purchasing.master_sales_contract_fields_in_atw_rules m ON m.atw_rules_uuid = a.atw_rules_uuid
            INNER JOIN purchasing.master_sales_types st ON m.sales_type_uuid = st.sales_type_uuid 
            LEFT JOIN logistics.uom uf ON uf.uom_id = a.fields_in_atw_uuid_uom_id
            left JOIN logistics.uom us ON us.uom_id = a.value_same_with_fields_in_atw_uuid_uom_id
            WHERE a.atw_rules_uuid_text = ?
            `
      const res = await db.query(qry, [atw_rules_uuid]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetCustomerSiteLocations: async (request, response, next) => {
    try {
      const { customer_id, sales_contract_id } = request.query;

      const qry = `
          select csl.site_location_uuid_text, customer_id, site_location  
          from archem_master.customer_site_locations csl
          where customer_id = ? and site_location <> '' and site_location is not null;
          `

      const res = await db.query(qry, [customer_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetMasterTables: async (request, response, next) => {
    try {
      const qry = `
                select customer_id, display_name as business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, buyer_email as email, buyer_signatory as buyer_signatory_name from archem_master.customers where is_cancelled = false order by business_name;
                select tax_rate_id, tax_rate_name, tax_rate_value from archem_system.tax_rates order by tax_rate_name;  
                select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
                select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
                select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
                select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;  
                select uom_id, uom_name, purchasing_sc_price_uom_id, convert_to_uom_id from purchasing.vw_master_uom order by uom_name;
                select BIN_TO_UUID(currency_id,1) as currency_id, concat(currency_symbol, ' - ', currency_symbol_description) as currency_description, currency_symbol, currency_name, currency_name_plural, fractional_name, fractional_plural from archem_system.master_currency;
                select product_id, description from logistics.products where is_cancelled = false order by description;
                select method_id, method_name from purchasing.master_sc_method where is_cancelled = false order by method_name;
                select delivery_id, delivery_name from purchasing.master_sc_delivery where is_cancelled = false order by delivery_name;
                select quality_id, quality_name from purchasing.master_sc_quality where is_cancelled = false order by quality_name;
                select payment_id, payment_name from purchasing.master_sc_payment where is_cancelled = false order by payment_name;
                select price_uom_id, price_uom_name from purchasing.master_sc_price_uom where is_cancelled = false order by price_uom_name;
                select BIN_TO_UUID(status_id,1) as status_id, status_name from purchasing.master_sales_contract_status order by status_name;
                SELECT plant_uuid_text AS plant_uuid, plant_name, 0 is_default FROM archem_system.archem_plants  order by plant_name;
                select fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name from purchasing.master_sales_contract_fields_in_atw where is_for_final_billing = 1 order by fields_in_atw_name;
                select quality_uuid_text as quality_uuid, quality_name from purchasing.master_sales_contract_quality order by quality_name;
                select sales_type_uuid_text as sales_type_uuid, sales_type_name FROM purchasing.master_sales_types mst;
                select transaction_type_uuid_text as transaction_type_uuid, transaction_type_name FROM purchasing.master_sales_conract_transaction_type;
                SELECT a.atw_rules_uuid_text AS atw_rules_uuid,
                    mst.sales_type_name,
                    b.fields_in_atw_name,
                    a.sales_type_uuid_text AS condition_sales_type_uuid,
                    bin_to_uuid(a.fields_in_atw_uuid,1) AS condition_fields_in_atw_uuid,
                    a.condition_uom_id,
                    a.condition_customer_id,
                    bin_to_uuid(a.condition_transaction_type_uuid,1) as condition_transaction_type_uuid,
                    a.priority_order,
                    CASE WHEN a.is_priority = 1 THEN 1 ELSE 0 end as is_priority,
                    u.abbreviation,
                    cust.business_name,
                    mt.transaction_type_name,
                    CONCAT(mst.sales_type_name, ' - ', b.fields_in_atw_name,  
                            IFNULL(CONCAT(' - and ', u.abbreviation, ' '), ''), 
                            IFNULL(CONCAT(' - and ', cust.business_name, ' '), ''), 
                            IFNULL(CONCAT(' - and ', mt.transaction_type_name, ' '), '') 
                    ) as rule_name  
                FROM purchasing.master_sales_contract_fields_in_atw_rules a
                inner join purchasing.master_sales_types mst ON a.sales_type_uuid = mst.sales_type_uuid
                INNER JOIN purchasing.master_sales_contract_fields_in_atw b on a.fields_in_atw_uuid = b.fields_in_atw_uuid
                LEFT JOIN logistics.uom u ON a.condition_uom_id = u.uom_id
                LEFT JOIN archem_master.customers cust ON a.condition_customer_id = cust.customer_id
                LEFT JOIN purchasing.master_sales_conract_transaction_type mt ON a.condition_transaction_type_uuid = mt.transaction_type_uuid
                ;
                select fields_in_atw_uuid_text as fields_in_atw_uuid, fields_in_atw_name, atw_field_name FROM purchasing.master_sales_contract_fields_in_atw order by fields_in_atw_name;
                SELECT terms_quantity_uuid_text AS terms_quantity_uuid, terms_quantity_name FROM purchasing.master_sales_contract_terms_quantity ORDER BY terms_quantity_name;
                select hauling_rate_uuid_text AS hauling_rate_uuid, hauling_rate_name FROM purchasing.master_hauling_rates;
                SELECT bin_to_uuid(business_uuid,1) AS business_uuid, business_name, is_default FROM logistics.business_names;
                select aba.archem_bank_account_id, aba.account_number, aba.account_name, aba.bank_name, aba.bank_address_or_branch, c.currency_name_with_symbol as currency from archem_master.archem_bank_accounts aba left join archem_system.master_currency c on aba.currency_id = c.currency_id where aba.is_cancelled = 0 order by account_name;
                select distinct status_abbreviation as status_name from purchasing.master_sales_contract_status order by status_name;
                select csl.site_location_uuid_text, customer_id, site_location  from archem_master.customer_site_locations csl;
                select rtpc.report_category_id, rtpc.report_name FROM trade_summary.trading_dashboard_categories rtpc order by report_name;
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
        status: res[14],
        archem_plants: res[15],
        quantity_basis_for_billing: res[16],
        terms_quality: res[17],
        sales_type: res[18],
        transaction_type: res[19],
        atw_rules: res[20],
        atw_fieds: res[21],
        terms_quantity: res[22],
        hauling_rates: res[23],
        businesses: res[24],
        archem_bank_accounts: res[25],
        status_abbreviation: res[26],
        customer_site_locations: res[27],
        trade_positions: res[28]
      });
    } catch (err) {
      next(err);
    }
  },
  getSalesOrderSalesContractFieldsToShow: async (request, response, next) => {
    try {
      const { sales_order_id } = request.query;
      const qry = ` 
            SELECT atwf.atw_field_name
            FROM logistics.sales_order so
            INNER JOIN purchasing.sales_contract sc on so.purchasing_purchase_order_id = sc.sales_contract_id
            inner join purchasing.sales_contract_noa noa ON sc.sales_contract_id = noa.sales_contract_id AND noa.sub_order_no = 0
            inner JOIN purchasing.sales_contract_noa_atw_fields atwf ON noa.noa_uuid = atwf.noa_uuid
            WHERE so.sales_order_id = ?
            `;

      const res = await db.query(qry, [sales_order_id]);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetSalesContractDetailsToEdit: async (request, response, next) => {
    try {
      const { sales_contract_id } = request.query;
      const qry = `
            SELECT 
                bin_to_uuid(a.sales_contract_id,1) AS sales_contract_id,
                a.contract_number,
                bin_to_uuid(a.seller_id,1) as seller_id,
                a.customer_id,
                a.buyers_name,
                a.email,
                a.tin,
                a.address,
                a.buyer_signatory_name,
                a.product_id,
                a.quantity,
                a.quantity_uom_id,
                a.plant_uuid_text AS plant_uuid,
                a.for_notice_of_awards,
                a.require_vendor_confirmation,
                a.plus_minus_quantity,
                a.plus_minus_is_percentage,
                bin_to_uuid(a.sales_type_uuid,1) as sales_type_uuid,
                bin_to_uuid(a.quantity_basis_for_billing_uuid,1) as quantity_basis_for_billing_uuid,
                bin_to_uuid(a.transaction_type_uuid,1) as transaction_type_uuid,
                bin_to_uuid(a.atw_rules_uuid,1) as atw_rules_uuid,
                a.sg,
                c.total_pending_approval,
                c.first_approver_user_ids,
                c.first_approver_full_name,
                a.show_product_name_in_pdf,
                a.hs_code,
                a.is_finished_product,
                a.trade_position_id
            FROM purchasing.sales_contract a
            left join purchasing.vw_sales_contract_approval_details c on a.sales_contract_id = c.sales_contract_id 
            WHERE a.sales_contract_id = uuid_to_bin(?,1);

            SELECT 
                noa.noa_uuid_text as noa_uuid, 
                noa.status_id, 
                sales_date, 
                quantity, 
                quantity_uom_id, 
                quantity_in_words, 
                quantity_comments, 
                bin_to_uuid(currency_id,1) as currency_id, 
                price, 
                price_uom_id, 
                price_in_words, 
                tax_rate_id, 
                packaging_id, 
                method_id, 
                shipping_remarks,
                delivery_id, period, terms, others,  
                freight_type_id, freight_type_others, payment_id,
                shipping_terms, tender_of_pickup_id, pickup_dates, hauler_company_id, hauler_representative, hauler_contact_no, allowable_lead_time, 
                p_o_company_id, p_o_address, p_o_representative, p_o_contact_no, 
                p_d_company_id, p_d_address, p_d_representative, p_d_contact_no, 
                attachments_internal, attachments_external, 
                order_acknowledged,  
                DATE_FORMAT(order_acknowledged_date, '%Y-%m-%d %H:%i') as order_acknowledged_date,
                order_acknowledged_by,
                stat.status_name,
                f.total_pending_approval,
                noa.is_approved,
                noa.sub_order_no,
                noa.currency_symbol,
                noa.currency_name_plural, 
                noa.fractional_name,
                noa.fractional_plural,
                noa.currency_name,
                noa.terms_quantity_uuid_text as terms_quantity_uuid,
                noa.terms_quality_uuid_text as terms_quality_uuid,
                noa.sg,
                bin_to_uuid(noa.hauling_rate_type_uuid,1) as hauling_rate_type_uuid,
                hauling_rate_amount,
                cwt,
                vat_credit,
                archem_bank_account_id,
                remit_payment_account_number,
                remit_payment_account_name,
                remit_payment_bank_name,
                remit_payment_bank_address_or_branch,
                remit_payment_currency,
                p_d_address_id
            FROM purchasing.sales_contract_noa noa
            LEFT JOIN purchasing.master_sales_contract_status stat on noa.status_id = stat.status_id
            LEFT JOIN
            (
                SELECT a.sales_contract_id, a.noa_uuid, COUNT(*) AS total_pending_approval
                FROM purchasing.sales_contract_approvers a
                inner join purchasing.sales_contract_noa b ON a.sales_contract_id = b.sales_contract_id AND a.noa_uuid = b.noa_uuid AND a.date_approved IS NULL 
                GROUP BY a.sales_contract_id, a.noa_uuid
            ) f on noa.noa_uuid = f.noa_uuid and noa.sales_contract_id = f.sales_contract_id
            WHERE noa.sales_contract_id = uuid_to_bin(?,1);
            
            select bin_to_uuid(sales_contract_quality_id,1) as sales_contract_quality_id, noa_uuid_text as noa_uuid, quality_name as description
            from purchasing.sales_contract_quality scq 
            where sales_contract_id = uuid_to_bin(?,1)
            union all 
            select uuid(), null, '';

            select noa_uuid_text as noa_uuid, count(*) as approval_count 
            FROM purchasing.sales_contract_approvers sca 
            WHERE sales_contract_id = uuid_to_bin(?,1) 
                and date_approved is not null and approved_by <> 'system'
            GROUP by noa_uuid_text;

            select rowid, sales_contract_id_text as sales_contract_id, noa_uuid_text as noa_uuid,
                document_type,
                name, file_path, 0 as allowed_to_delete
            from purchasing.vw_sales_contract_noa_uploaded_files
            where sales_contract_id = uuid_to_bin(?,1);
 
            SELECT bin_to_uuid(a.atw_fields_uuid,1) AS details_uuid, bin_to_uuid(a.atw_fields_uuid,1) AS atw_fields_uuid, bin_to_uuid(a.same_value_with_fields_in_atw_uuid,1) AS same_value_with_fields_in_atw_uuid, 
                b.fields_in_atw_name, c.fields_in_atw_name AS same_value_with_field_name
            FROM purchasing.sales_contract_atw_fields a 
            LEFT JOIN purchasing.master_sales_contract_fields_in_atw b ON a.fields_in_atw_uuid = b.fields_in_atw_uuid
            left join purchasing.master_sales_contract_fields_in_atw c ON a.same_value_with_fields_in_atw_uuid = c.fields_in_atw_uuid
            WHERE a.sales_contract_id = uuid_to_bin(?,1);

            select 
              sales_contract_finished_product_quality_id AS finished_products_quality_id,
                unit,
                test_description,
                specification,
                noa_uuid_text AS noa_uuid
            from purchasing.sales_contract_finished_product_quality a
            WHERE a.sales_contract_id = uuid_to_bin(?,1);
            `

      const res = await db.query(qry, [sales_contract_id, sales_contract_id, sales_contract_id, sales_contract_id, sales_contract_id, sales_contract_id, sales_contract_id]);
      // let _details = res[0][0];
      // _details.notice_of_awards = res[2];

      let notice_of_awards = res[1];

      // for (let idx = 0, t = notice_of_awards.length; idx < t; idx++) {
      //     const noa = notice_of_awards[idx];
      //     const qryAtwFields = `
      //     SELECT 
      //         fields_in_atw_uuid_text AS fields_in_atw_uuid,  
      //         scn.same_value_with_fields_in_atw_uuid_text AS same_value_with_fields_in_atw_uuid
      //     from purchasing.sales_contract_noa_atw_fields scn 
      //     where scn.noa_uuid = uuid_to_bin(?,1);
      //     `;

      //     const resAtw = await db.query(qryAtwFields, [noa.noa_uuid]);
      //     notice_of_awards[idx].atw_fields_to_show = resAtw;
      // }
      const approval_count = res[3].length > 0 ? res[3][0].approval_count : 0;
      return response.json({
        details: res[0][0],
        quality: res[2],
        notice_of_awards,
        approval_count,
        uploaded_files: res[4],
        atw_fields: res[5],
        finished_product_quality: res[6]
      });
    } catch (err) {
      next(err);
    }
  },
  GetSalesContractDetailsToEditOLD: async (request, response, next) => {
    try {
      const { sales_contract_id } = request.query;
      const qry = `
            SELECT 
                bin_to_uuid(a.status_id, 1) as status_id,
                b.status_name,
                contract_number,
                temp_contract_number,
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
                bin_to_uuid(temp_currency_id,1) as temp_currency_id,
                currency_symbol,
                price,
                price_uom_id,
                price_in_words,
                temp_price,
                temp_price_uom_id,
                temp_price_in_words,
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
                a.buyer_signatory_name,
                a.plant_uuid_text as plant_uuid,
                a.require_vendor_confirmation 
            FROM purchasing.sales_contract a
            left join purchasing.master_sales_contract_status b on a.status_id = b.status_id
            left join purchasing.vw_sales_contract_approval_details c on a.sales_contract_id = c.sales_contract_id 
            WHERE a.sales_contract_id = uuid_to_bin(?,1);

            select bin_to_uuid(sales_contract_quality_id,1) as sales_contract_quality_id, quality_name as description
            from purchasing.sales_contract_quality scq
            -- inner join purchasing.master_sc_quality q on scq.quality_id = q.quality_id
            where sales_contract_id = uuid_to_bin(?,1)
            union all 
            select uuid(), '';

            select quantity, quantity_in_words, price, price_in_words, price_from, is_customer_acknowledged
            from purchasing.sales_contract_noa
            where sales_contract_id = uuid_to_bin(?,1);

            select count(*) as approval_count FROM purchasing.sales_contract_approvers sca WHERE sales_contract_id = uuid_to_bin(?,1) and date_approved is not null and approved_by <> 'system';
            `;

      const res = await db.query(qry, [sales_contract_id, sales_contract_id, sales_contract_id, sales_contract_id]);
      let _details = res[0][0];
      _details.notice_of_awards = res[2];
      response.json({ details: res[0][0], quality: res[1], notice_of_awards: res[2], approval_count: res[3][0].approval_count });
    } catch (err) {
      next(err);
    }
  },
  GetSalesContractEmailContent: async (request, response, next) => {
    try {
      const { uuid, noa_uuid, approver_user_id } = request.query;

      const qry = `call purchasing.sp_sales_contract_get_email_defaults(?);`;
      const fs = require('fs');
      const res = await db.query(qry, [uuid]);
      const path = require('path');

      const util = require('../../_functions/SalesContract');
      const _generatedDefaultDirectory = await util.GetDefaultAttachmentsDirectory(uuid, noa_uuid);
      const pathToPdf = path.join(_generatedDefaultDirectory.scfiles, `/external/${uuid}.pdf`);
      const details = res[0][0];

      // const salesContractToApprove = await util.GetSalesContractToApprove({ sales_contract_id: uuid, approver_user_id });
      const emailBody = await util.GetSalesContractEmailToCustomerDetails({ sales_contract_id: uuid, noa_uuid: noa_uuid, approver_user_id });

      // const _transtype = details.transaction_type; 

      const internalAttachments = emailBody.attachments_internal || [];
      let externalAttachments = emailBody.attachments_external || [];
      const _newFileName = `${emailBody.contract_number}`;

      const _fileAttachments = {
        new_file_uid: uuid,
        extension: 'pdf',
        filename: _newFileName,
        name: `${emailBody.contract_number}.pdf`,
        path: path.join(_generatedDefaultDirectory.scfiles, `/external/${noa_uuid}.pdf`),
        main_signed_pdf: true,
        percent: 0
      };
      externalAttachments.push(_fileAttachments);

      return response.json({
        content: emailBody.body,
        po_no_or_contract_no: emailBody.contract_number,
        email: emailBody.email,
        ship_to_email: '', // details.ship_to_email, 
        emailsubject: details.emailsubject,
        cc: emailBody.cc,
        attachments_internal: internalAttachments,
        attachments_external: externalAttachments
      });
    } catch (err) {
      next(err);
    }
  },
  GetAllSalesContract: async (request, response, next) => {
    try {
      let { filter, plant_uuid } = request.query;

      // let _filter = (params.filter ? " and " : "") + params.filter ;
      // _filter = _filter.replace(/"/g, '');

      if (filter) {
        filter = filter.replace(/pot.purchase_order_type = \'All Transactions\'/g, '-1 = -1');
      }
      filter = filter.replace(/\"/g, '');

      if (filter.trim().length > 0) {
        filter = ' AND (' + filter + ')';
      }

      const qry = `            
            select
                bin_to_uuid(sc.sales_contract_id, 1) as sales_contract_id, 
                latest_status.noa_uuid,
                CASE WHEN st.status_name  = 'Archem Approval' THEN CONCAT('For Approval of ', coalesce(coalesce(app.first_approver_full_name,''), '')) 
                     WHEN st.status_name  = 'Temp Contract - Archem Approval' THEN CONCAT('Temp Contract - For Approval of ', coalesce(coalesce(app.first_approver_full_name,''), '')) 
                ELSE st.status_name  END AS status_name,
                coalesce(st.status_abbreviation, st.status_name) AS status_abbreviation,
                st.badge_color,
                case when trim(ifnull(sc.contract_number,'')) = '' then sc.temp_contract_number else sc.contract_number end as contract_number,
                cust.business_name as company_seller,
                sc.buyers_name as seller,
                date_format(ifnull(sc.sales_date, latest_status.latest_sales_date), '%a, %d-%b-%Y') as sales_date,
                prod.description as product,
                user.full_name,
                date_format(sc.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
                app.total_pending_approval, 
                coalesce(app.first_approver_user_ids,'') as first_approver_user_ids,
                coalesce(app.first_approver_full_name,'') as first_approvers,
                seller.display_name as buyers_name,
                st.status_abbreviation as status_name_for_grouping,
                ap.plant_name,
                uom.abbreviation AS uom,
                sc.quantity,
                tax.tax_rate_name AS vat_type,
                curr.currency_symbol,
                latest_status.latest_price as price,
                pay.payment_name AS credit_terms,
                met.method_name as mode_of_transport,
                case when trim(ifnull(sc.contract_number,'')) = '' then 0 else 1 end as is_final_contract_number ,
                tdc.report_name as trade_position
            from purchasing.sales_contract sc 
            left join 
            ( 
                select so1.sales_contract_id, so1.noa_uuid_text AS noa_uuid, so1.status_id as latest_status_id, so1.sales_date as latest_sales_date, so1.price as latest_price, so1.currency_id AS latest_currency,
                    so1.tax_rate_id AS latest_tax_rate_id, so1.payment_id AS latest_payment_id, so1.method_id AS latest_method_id
                from purchasing.sales_contract_noa so1
                left join purchasing.sales_contract_noa so2 on so1.sales_contract_id = so2.sales_contract_id and so1.sales_date < so2.sales_date
                WHERE so2.sales_contract_id is null 
            ) as latest_status on sc.sales_contract_id = latest_status.sales_contract_id
            left join purchasing.master_sales_contract_status st on  latest_status.latest_status_id = st.status_id
            inner join logistics.business_names cust on sc.seller_id = cust.business_uuid
            left join archem_master.customers seller on sc.customer_id = seller.customer_id
            inner join logistics.vw_products_and_finished_products prod on sc.product_id = prod.product_id
            left join archem_system.users user on sc.entered_by = user.user_id
            left join purchasing.vw_sales_contract_approval_details app on sc.sales_contract_id = app.sales_contract_id
            left join archem_system.archem_plants ap on ap.plant_uuid = sc.plant_uuid
            LEFT JOIN archem_system.master_currency curr ON latest_status.latest_currency = curr.currency_id
            LEFT JOIN (
                SELECT u1.uom_id, u1.uom_name, u1.abbreviation
                FROM logistics.uom u1 
                UNION ALL
                SELECT u2.uom_id, u2.uom_name, u2.uom_name AS abbreviation
                FROM purchasing.master_additional_uom u2
            ) uom ON sc.quantity_uom_id = uom.uom_id
            LEFT JOIN purchasing.master_sc_tax_rates tax ON latest_status.latest_tax_rate_id = tax.tax_rate_id
            left JOIN purchasing.master_sc_payment pay ON latest_status.latest_payment_id = pay.payment_id
            LEFT JOIN purchasing.master_sc_method met ON latest_status.latest_method_id = met.method_id 
            LEFT JOIN purchasing.sales_contract_noa scn0 ON scn0.sales_contract_id = sc.sales_contract_id AND scn0.sub_order_no = 0
            LEFT JOIN logistics.sales_order so on so.purchasing_purchase_order_id = sc.sales_contract_id and so.is_cancelled = 0
            left join trade_summary.trading_dashboard_categories tdc on tdc.report_category_id = sc.trade_position_id
            where -- sc.is_cancelled = FALSE and
                 ('1' = ? or sc.plant_uuid = uuid_to_bin(?,1) )
                ${filter}
            order by  contract_number desc
            `;
      // ifnull(sc.sales_date, latest_status.latest_sales_date) desc

      const uuid = require('uuid');
      const _tempuuid = (plant_uuid === '1' ? uuid.v4() : plant_uuid)
      const res = await db.query(qry, [plant_uuid, _tempuuid]);

      const util = require('../../../utils/utils');
      const groupByStatus = util.groupBy(['status_name_for_grouping']);

      let stats = {};
      for (let [groupName, values] of Object.entries(groupByStatus(res))) {
        stats[groupName] = values.length;
      }

      response.json({ table: res, stats });
    } catch (err) {
      next(err);
    }
  },
  GetApproversDefaultApproversAndMasterTable: async (request, response, next) => {
    try {
      const { entered_by } = request.query;
      const qry = `
            select lower(a.approver_user_id) approver_user_id, lower(a.alternate_approver_user_id) alternate_approver_user_id, lower(a.third_approver_user_id) third_approver_user_id, a.approver_order from purchasing.master_sc_approvers a WHERE user_id IS NULL  order by approver_order;
            select lower(a.approver_user_id) approver_user_id, lower(a.alternate_approver_user_id) alternate_approver_user_id, lower(a.third_approver_user_id) third_approver_user_id, a.approver_order from purchasing.master_sc_approvers a WHERE user_id = ? order by approver_order;
            select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_approver = true and is_cancelled = false order by full_name;
            `;

      const res = await db.query(qry, [entered_by]);

      return response.json({ approvers: res[2], default_approvers: res[1].length > 0 ? res[1] : res[0] });
    } catch (err) {
      next(err);
    }
  },
  SaveSyncAtwRules: async (req, response, next) => {
    try {
      const { sales_contract_id } = req.body;

      const qry = `CALL purchasing.sp_sales_contract_sync_atw_rules(?)`;

      const res = await db.query(qry, [sales_contract_id]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  SaveSalesContractVerified: async (req, response, next) => {
    let conn = null;
    try {
      const { sales_contract_id, noa_uuid, verified_by, is_noa } = req.body;
      const util = require('../../_functions/SalesContract');

      conn = await db.connection();
      await conn.beginTransaction();

      await util.ChangeStatus({ conn, noa_uuid, status_name: IsTrue(is_noa) ? "Temp Contract - Archem Approval" : "Archem Approval" });
      await util.SendSalesContractEmailToApprovers({ scid: sales_contract_id, noa_uuid });
      await util.LogToHistory({ conn, sales_contract_id, noa_uuid, transaction_by: verified_by, transaction_description: 'Sales contract verified and sent to Archem approvers' });

      await conn.commit();
      await conn.release();
      return response.json(true);
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveSalesContractSalesOrder: async (req, response, next) => {
    let conn = null;
    try {
      const { details, approvers } = req.body;
      const uuid = require('uuid');

      conn = await db.connection();
      await conn.beginTransaction();
      // const isEditing = uuid.val idate(details.sales_contract_id);

      // const regexExp = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/gi;
      // const isEditing = regexExp.test(details.sales_contract_id);
      const util = require('../../_functions/SalesContract');
      if (details.save_trade_position) {
        await conn.query(`update purchasing.sales_contract set trade_position_id = ? where sales_contract_id = uuid_to_bin(?,1)`, [details.trade_position_id, details.sales_contract_id])
        await conn.commit();
        await conn.release();
        return response.json({ contract_no: details.contract_number });
      }

      const isEditing = IsTrue(await IsValidUuid({ conn, uuid: details.sales_contract_id }));

      const __sales_contract_id = isEditing ? details.sales_contract_id : await GenerateUuid({ conn });
      let sc_details = await util.GetKeysForDetailsOnlyAndSetToNull({ details });
      const auditOldRecords = await util.StartAudit({ conn, entered_by: details.entered_by, isEditing, sales_contract_id: __sales_contract_id });
      sc_details.contract_number = await util.GenerateNewSalesContractNo({ conn, details: sc_details, isEditing });

      await util.SaveSalesContract({ conn, details: sc_details, sales_contract_id: __sales_contract_id });
      await util.SaveSalesContractAtwFields({ conn, sales_contract_id: __sales_contract_id, atw_rules_uuid: sc_details.atw_rules_uuid })
      const lastNoaUuid = await util.SaveSalesContractNoa({ conn, details, sales_contract_id: __sales_contract_id });

      await util.AuditSalesContractDetailsAndNoa({ sales_contract_id: __sales_contract_id, isEditing, entered_by: details.entered_by, conn, oldRecord: auditOldRecords });

      if (!IsTrue(details.save_as_draft)) {
        await SaveApprovers({ conn, scid: __sales_contract_id, approvers: (approvers || []) });
      }

      // await conn.commit();
      // await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        const generatedFiles = await GenerateExcelPdf({ scid: __sales_contract_id, noa_uuid: lastNoaUuid, conn });
        const qryUpdatePdf = `update purchasing.sales_contract_noa set temp_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`;
        await conn.query(qryUpdatePdf, [generatedFiles.newPdfFileName, lastNoaUuid])
        // DO NOT SEND TO APPROVERS YET, NEED TO VERIFY FIRST BEFORE SENDING TO APPROVERS - 01062024
        // await SendSalesContractEmailToApprovers({ scid: __sales_contract_id, noa_uuid: lastNoaUuid });
      }

      await conn.commit();
      await conn.release();
      return response.json({ contract_no: sc_details.contract_number });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveSalesContractSalesOrder01072024: async (req, response, next) => {
    let conn = null;
    try {
      const { details, approvers } = req.body;

      const uuid = require('uuid');
      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const isEditing = false;//  uuid.va lidate(details.sales_contract_id);

      let sc_details = RemoveObjectKeys(details, ['atw_fields_to_show', 'type_of_order', 'save_as_draft', 'total_formatted', 'notice_of_awards', 'temp_currency_id', 'temp_price', 'temp_price_in_words', 'temp_price_uom_id']);
      ['plus_minus_quantity'].forEach(field => sc_details[field] = NullIfEmpty(sc_details[field]));

      const __sales_contract_id = isEditing ? details.sales_contract_id : await GenerateUuid({ conn });

      const util = require('../../_functions/SalesContract');
      const auditOldRecords = await util.StartAudit({ conn, entered_by: details.entered_by, isEditing, sales_contract_id: __sales_contract_id });

      if (!isEditing) {
        const qryContractNo = `
                    UPDATE purchasing.sales_contract_master_sequence SET sequence_id = LAST_INSERT_ID(sequence_id) + 1 WHERE prefix = 'SC';
                    SELECT CONCAT('SC', LPAD((LAST_INSERT_ID() + 1), 4, 0)) INTO @sales_contract_no;
                    SELECT @sales_contract_no as sales_contract_no;
                    SELECT @sales_contract_no := null;
                `;
        const resContractNo = await conn.query(qryContractNo);
        sc_details.contract_number = resContractNo[0][2][0].sales_contract_no;
      }

      const qrySC = sql.replaceInto('purchasing.sales_contract', sc_details, {
        sales_contract_id: `uuid_to_bin('${__sales_contract_id}',1)`,
        plant_uuid: Uuid_To_Bin(sc_details.plant_uuid), // `UUID_TO_BIN('${NullIfEmpty(sc_details.plant_uuid)}', 1)`,
        sales_type_uuid: Uuid_To_Bin(sc_details.sales_type_uuid),
        quantity_basis_for_billing_uuid: Uuid_To_Bin(sc_details.quantity_basis_for_billing_uuid),
        transaction_type_uuid: Uuid_To_Bin(sc_details.transaction_type_uuid),
        atw_rules_uuid: Uuid_To_Bin(sc_details.atw_rules_uuid),
        date_entered: 'now()'
      });
      await conn.query(qrySC.text, qrySC.values);

      await conn.query(`delete from purchasing.sales_contract_atw_fields where sales_contract_id = uuid_to_bin(?,1)`, [__sales_contract_id]);
      for (let atw_field of details.atw_fields_to_show) {
        if (IsEmptyNullOrUndefined(atw_field?.fields_in_atw_uuid)) continue;

        let atwFields = SelectObjectKeys(atw_field, ['fields_in_atw_uuid', 'same_value_with_fields_in_atw_uuid']);
        atwFields.sales_contract_id = __sales_contract_id;
        const qryAtwFields = sql.replaceInto('purchasing.sales_contract_atw_fields', atwFields, {
          sales_contract_id: Uuid_To_Bin(__sales_contract_id),
          fields_in_atw_uuid: Uuid_To_Bin(atw_field.fields_in_atw_uuid),
          same_value_with_fields_in_atw_uuid: Uuid_To_Bin(atw_field.same_value_with_fields_in_atw_uuid)

        });

        await conn.query(qryAtwFields.text, qryAtwFields.values);
      }

      const qryUpdateAtwFieldNames = `
                    UPDATE purchasing.sales_contract_atw_fields a 
                    INNER JOIN purchasing.master_sales_contract_fields_in_atw f ON a.fields_in_atw_uuid = f.fields_in_atw_uuid
                    LEFT JOIN purchasing.master_sales_contract_fields_in_atw f2 ON a.same_value_with_fields_in_atw_uuid = f2.fields_in_atw_uuid
                    set a.atw_field_name = f.atw_field_name,
                        a.same_value_with_atw_field_name = f2.atw_field_name
                    WHERE a.sales_contract_id =  uuid_to_bin(?,1);
                    `;

      await conn.query(qryUpdateAtwFieldNames, __sales_contract_id);

      const notice_of_awards = details.notice_of_awards;
      let lastNoaUuid = '';
      for (let noa of notice_of_awards) {
        const grid_quality = noa.grid_quality;

        let noa_details = RemoveObjectKeys(noa, ['cwt_amount', 'attachments', 'grid_quality', 'status_name', 'price_from', 'total_pending_approval', 'is_approved', 'sub_order_no', 'atw_fields_to_show'])
        // const __noa_uuid = uuid. v alidate(noa_details.noa_uuid) ? noa_details.noa_uuid : await GenerateUuid({ conn });

        const _internalAttachments = await MoveSalesContractAttachments({ files: noa.attachments_internal, isInternal: true, txnid: __sales_contract_id, noa_uuid: __noa_uuid });
        const _externalAttachments = await MoveSalesContractAttachments({ files: noa.attachments_external, isInternal: false, txnid: __sales_contract_id, noa_uuid: __noa_uuid });

        noa_details.attachments_internal = JSON.stringify(_internalAttachments);
        noa_details.attachments_external = JSON.stringify(_externalAttachments);

        ['cwt_amount', 'sg', 'p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'price'].forEach(field => noa_details[field] = NullIfEmpty(noa_details[field]));
        if (!IsEmptyNullOrUndefined(noa_details.hauler_company_id)) {
          noa_details.hauler_company_id = JSON.stringify(!Array.isArray(noa_details.hauler_company_id) ? noa_details.hauler_company_id.split(',') : noa_details.hauler_company_id);
        }

        lastNoaUuid = __noa_uuid;
        noa_details.sales_contract_id = '';
        noa_details.noa_uuid = __noa_uuid;
        noa_details.status_id = await GetStatusId({ conn, saveAsDraft: details.save_as_draft, isTemporaryContract: false });

        let skipNoa = false;
        // TODO: ONLY SAVE NOA IF STATUS IS DRAFT OTHERWISE SKIP
        skipNoa = (['Temporary Contract', 'Final'].indexOf(noa?.status_name || '') > -1);
        if (!skipNoa) {
          const qryNOA = sql.replaceInto('purchasing.sales_contract_noa', noa_details, {
            noa_uuid: `uuid_to_bin('${__noa_uuid}',1)`,
            sales_contract_id: Uuid_To_Bin(__sales_contract_id), // `uuid_to_bin('${__sales_contract_id}',1)`,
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

          await SaveGrids({ conn, scid: __sales_contract_id, gridQuality: grid_quality || [], noaUuid: __noa_uuid });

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

      await conn.query(qryUpdateOrderNumber, [__sales_contract_id]);
      await util.AuditSalesContractDetailsAndNoa({ sales_contract_id: __sales_contract_id, isEditing, entered_by: details.entered_by, conn, oldRecord: auditOldRecords });

      if (!IsTrue(details.save_as_draft)) {
        await SaveApprovers({ conn, scid: __sales_contract_id, approvers: (approvers || []) });
      }

      await conn.commit();
      await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        const generatedFiles = await GenerateExcelPdf({ scid: __sales_contract_id, noa_uuid: lastNoaUuid });
        const qryUpdatePdf = `update purchasing.sales_contract_noa set temp_pdf_path = ? where noa_uuid = uuid_to_bin(?,1)`;
        await conn.query(qryUpdatePdf, [generatedFiles.newPdfFileName, lastNoaUuid])
        // DO NOT SEND TO APPROVERS YET, NEED TO VERIFY FIRST BEFORE SENDING TO APPROVERS - 01062024
        // await SendSalesContractEmailToApprovers({ scid: __sales_contract_id, noa_uuid: lastNoaUuid });
      }

      // await conn.commit();
      // await conn.release(); 

      return response.json({ contract_no: sc_details.contract_number });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
  SaveSalesContractOLD: async (req, response, next) => {
    let conn = null;
    try {
      const { details, grid_quality, attachments, approvers } = req.body;

      const uuid = require('uuid');
      conn = await db.connection();
      await conn.beginTransaction();
      const sql = require('../../../sql-query-generator');
      const isEditing = uuid.validate(details.sales_contract_id);

      let sc_details = RemoveObjectKeys(details, ['type_of_order', 'save_as_draft', 'total_formatted', 'notice_of_awards']);
      ['p_d_company_id', 'p_o_company_id', 'freight_type_id', 'tender_of_pickup_id', 'hauler_company_id', 'plus_minus_quantity'].forEach(field => sc_details[field] = NullIfEmpty(sc_details[field]));

      // GENERATE PO ID
      const __sales_contract_id = isEditing ? details.sales_contract_id : await GenerateUuid({ conn });

      if (!IsEmptyNullOrUndefined(sc_details.hauler_company_id)) {
        sc_details.hauler_company_id = JSON.stringify(!Array.isArray(sc_details.hauler_company_id) ? sc_details.hauler_company_id.split(',') : sc_details.hauler_company_id);
      }

      ['temp_price', 'price'].forEach(f => sc_details[f] = NullIfEmpty(sc_details[f]));

      const __temp_currency_id = NullIfEmpty(details.temp_currency_id);
      const __currency_id = NullIfEmpty(details.currency_id);
      sc_details.status_id = await GetStatusId({ conn, saveAsDraft: details.save_as_draft, isTemporaryContract: !IsEmptyNullOrUndefined(sc_details.temp_contract_number) });
      const qrySC = sql.replaceInto('purchasing.sales_contract', sc_details, {
        sales_contract_id: `uuid_to_bin('${__sales_contract_id}',1)`,
        temp_currency_id: `UUID_TO_BIN(${__temp_currency_id === null ? null : `'${__temp_currency_id}'`}, 1)`,
        currency_id: `UUID_TO_BIN(${__currency_id === null ? null : `'${__currency_id}'`}, 1)`,
        status_id: `UUID_TO_BIN('${NullIfEmpty(sc_details.status_id)}', 1)`,
        plant_uuid: `UUID_TO_BIN('${NullIfEmpty(sc_details.plant_uuid)}', 1)`,
        date_entered: 'now()'
      });

      await conn.query(qrySC.text, qrySC.values);
      const qryNOA = `
                    INSERT INTO purchasing.sales_contract_noa 
                        (sales_contract_id, quantity, quantity_in_words, price, price_in_words, price_from )
                    VALUES (uuid_to_bin(?,1), ?, ?, ?, ?, ?);
                `;
      if (!isEditing && !IsEmptyNullOrUndefined(sc_details.temp_contract_number)) {
        await conn.query(qryNOA, [__sales_contract_id, sc_details.quantity, sc_details.quantity_in_words, sc_details.temp_price, sc_details.temp_price_in_words, sc_details.sales_date]);
      } else {
        await conn.query(`delete from purchasing.sales_contract_noa where sales_contract_id = uuid_to_bin(?,1) and is_customer_acknowledged = false`, [__sales_contract_id]);
        for (let noa of details.notice_of_awards) {
          if (!IsTrue(noa.is_customer_acknowledged)) {
            await conn.query(qryNOA, [__sales_contract_id, noa.quantity, noa.quantity_in_words, noa.price, noa.price_in_words, noa.price_from]);
          }
        }
        await conn.query(`
                UPDATE purchasing.sales_contract_noa a
                INNER JOIN (
                    SELECT noa_uuid, noa_uuid_text, sub_order_no, price_from, ROW_NUMBER() OVER(ORDER BY price_from) AS new_sub_order_no 
                    FROM purchasing.sales_contract_noa 
                    WHERE sales_contract_id = uuid_to_bin(?,1)
                ) b ON a.noa_uuid = b.noa_uuid
                set a.sub_order_no = b.new_sub_order_no;`, [__sales_contract_id])
      }

      await SaveGrids({ conn, scid: __sales_contract_id, gridQuality: grid_quality || [] });

      if (!IsTrue(details.save_as_draft)) {
        await SaveApprovers({ conn, scid: __sales_contract_id, approvers: (approvers || []) });
      }

      await conn.commit();
      await conn.release();

      if (!IsTrue(details.save_as_draft)) {
        const generatedFiles = await GenerateExcelPdf({ scid: __sales_contract_id });
        await SendSalesContractEmailToApprovers({ scid: __sales_contract_id });
      }
      return response.json({ contract_no: IsEmptyNullOrUndefined(details.contract_number) ? details.temp_contract_number : details.contract_number });
    } catch (err) {
      if (conn) {
        await conn.rollback();
        await conn.release();
      }
      next(err);
    }
  },
}