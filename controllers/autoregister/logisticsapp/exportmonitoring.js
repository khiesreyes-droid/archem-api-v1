const db = require('../../../database');
const { IsTrue } = require('../../../helpers/utils');
const { escapeSpecialChars, RemoveObjectKeys } = require('../../../utils/utils');

module.exports = {
  CancelBookingConfirmationNo: async (req, response, next) => {
    try {
      const { monitoring_export_uuid, booking_confirmation_number, cancelled_by, reason } = req.body;

      const qry = `
            SET @sales_order_id := null;

            SELECT sales_order_id into @sales_order_id 
            FROM logistics.monitoring_export 
            where monitoring_export_uuid = uuid_to_bin(?,1);

            update logistics.monitoring_export set is_cancelled = true, cancelled_by = ?, reason_for_cancellation = ?, date_cancelled = now()
            WHERE sales_order_id = @sales_order_id and booking_confirmation_number = ?;
            `;

      const res = await db.query(qry, [monitoring_export_uuid, cancelled_by, reason, booking_confirmation_number]);
      return response.json(true);
    } catch (err) {
      next(err);
    }
  },
  GetFilterMasterTables: async (request, response, next) => {
    try {
      // const {} = request.query;
      const qry = `
            select customer_id, business_name from archem_master.customers order by trim(business_name);
            SELECT sales_order_id, sales_order_no, contract FROM logistics.sales_order;
            SELECT p.product_id, name AS product_name FROM logistics.vw_products_and_finished_products p order by name;
            `

      const res = await db.query(qry);
      return response.json({ customers: res[0], sales_order: res[1], products: res[2] });
    } catch (err) {
      next(err);
    }
  },
  GetMonitoringExportDetails: async (request, response, next) => {
    try {
      const { monitoring_export_uuid } = request.query;

      const qry = `SELECT 
                            monitoring_export_uuid_text,
                            me.sales_order_id,
                            cust.business_name AS customer,
                            container,
                            source_plant,
                            port_of_loading,
                            prod.name as product,
                            so.quantity as quantity_order,
                            final_port_of_discharge,
                            actual_pullout_of_empty_containers,
                            total_no_of_container,
                            container_no,
                            seal_no,
                            net_weight_kg,
                            balance_kg,
                            actual_plant_loading,
                            target_return_of_loaded_containers,
                            container_hauler_waybill_no,
                            online_booking_creation,
                            online_preadvise_date,
                            actual_return_of_loaded_containers,
                            booking_confirmation_number,
                            bc_receipt_date,
                            vessel_and_voyage,
                            registry_number,
                            shipping_line,
                            si_cutoff_date,
                            vgm_cutoff_date,
                            free_time_days_in_pol,
                            start_of_pullout_of_empty_containers,
                            port_gatein_cutoff_date,
                            departure_date,
                            packing_list,
                            pca_certificate,
                            submission_of_fsi,
                            phytosanitary_certificate,
                            actual_vessel_departure_date,
                            draft_obl,
                            telex_bill_of_lading,
                            original_bill_of_lading,
                            declaration_of_non_wood,
                            survey_reports,
                            date_format(me.date_entered, '%Y-%m-%d %H:%i:%s') as date_entered 
                        FROM logistics.monitoring_export me
                        inner join logistics.sales_order so on me.sales_order_id = so.sales_order_id
                        inner join logistics.vw_products_and_finished_products prod on so.product_id = prod.product_id
                        INNER JOIN archem_master.customers cust on so.customer_id = cust.customer_id
                        WHERE monitoring_export_uuid = uuid_to_bin(?,1);`;

      const res = await db.query(qry, [monitoring_export_uuid]);
      return response.json(res[0]);
    } catch (err) {
      next(err);
    }
  },
  GetMonitoringExportList: async (request, response, next) => {
    try {
      const { filter_export } = request.query;
      // const moment = require('moment');
      // const _filterMonth = moment(filter_month);
      // const _firstDay = _filterMonth.startOf('month').format('YYYY-MM-DD');
      // const _lastDay = _filterMonth.endOf('month').add(1, 'day').format('YYYY-MM-DD');

      // let _filterproduct = '', _filtercustomer = '';
      // if (filter_product && filter_product !== 'all_products') {
      //     _filterproduct = ` and so.product_id = ${filter_product}`;
      // }

      // if (filter_customer && filter_customer !== 'all_customers') {
      //     _filtercustomer = ` and so.customer_id = ${filter_customer}`
      // }
      const qry = `SELECT 
                            monitoring_export_uuid_text AS monitoring_export_uuid_text,
                            a.sales_order_id,
                            cust.business_name AS customer,
                            so.contract,
                            p.name AS product,
                            so.quantity AS quantity_order,
                            container,
                            source_plant,
                            COUNT(a.source_plant) OVER (PARTITION BY sales_order_id, a.source_plant) AS source_plant_count,
                            port_of_loading,
                            final_port_of_discharge,
                            date_format(actual_pullout_of_empty_containers, '%m/%d/%Y %h:%i %p') as actual_pullout_of_empty_containers,
                            total_no_of_container,
                            container_no,
                            seal_no,
                            net_weight_kg,
                            balance_kg,
                            date_format(actual_plant_loading, '%m/%d/%Y %h:%i %p') as actual_plant_loading,
                            date_format(target_return_of_loaded_containers, '%m/%d/%Y %h:%i %p') as target_return_of_loaded_containers,
                            container_hauler_waybill_no,
                            date_format(online_booking_creation, '%W, %M %e, %Y') as online_booking_creation,
                            date_format(online_preadvise_date, '%W, %M %e, %Y') as online_preadvise_date,
                            date_format(actual_return_of_loaded_containers, '%m/%d/%Y %h:%i %p') as actual_return_of_loaded_containers,
                            booking_confirmation_number,
                            date_format(bc_receipt_date, '%c/%e/%Y') as bc_receipt_date,
                            vessel_and_voyage,
                            registry_number,
                            shipping_line,
                            date_format(si_cutoff_date, '%W, %M %e, %Y') as si_cutoff_date,
                            date_format(vgm_cutoff_date, '%W, %M %e, %Y') as vgm_cutoff_date,
                            free_time_days_in_pol,
                            date_format(start_of_pullout_of_empty_containers, '%W, %M %e, %Y') as start_of_pullout_of_empty_containers,
                            date_format(port_gatein_cutoff_date, '%W, %M %e, %Y') as port_gatein_cutoff_date,
                            date_format(departure_date, '%W, %M %e, %Y') as departure_date,
                            date_format(packing_list_last_upload, '%W, %M %e, %Y') as packing_list, 
                            date_format(pca_certificate_last_upload, '%W, %M %e, %Y') as pca_certificate, 
                            date_format(submission_of_fsi_last_upload, '%W, %M %e, %Y') as submission_of_fsi,
                            date_format(phytosanitary_certificate_last_upload, '%W, %M %e, %Y') as phytosanitary_certificate,
                            date_format(actual_vessel_departure_date, '%W, %M %e, %Y') as actual_vessel_departure_date,
                            date_format(draft_obl_last_upload, '%W, %M %e, %Y') as draft_obl,
                            date_format(telex_bill_of_lading_last_upload, '%W, %M %e, %Y') as telex_bill_of_lading,
                            date_format(original_bill_of_lading_last_upload, '%W, %M %e, %Y') as original_bill_of_lading,
                            date_format(declaration_of_non_wood_last_upload, '%W, %M %e, %Y') as declaration_of_non_wood,
                            date_format(survey_reports_last_upload, '%W, %M %e, %Y') as survey_reports,
                            COUNT(*) OVER (PARTITION BY a.sales_order_id, a.booking_confirmation_number) as total_count_per_bcn,
                            date_format(a.date_entered, '%m/%d/%Y %h:%i %p') as date_entered,
                            a.is_closed
                        FROM logistics.monitoring_export a
                        INNER JOIN logistics.sales_order so ON a.sales_order_id = so.sales_order_id
                        inner JOIN logistics.vw_products_and_finished_products p ON so.product_id = p.product_id
                        INNER JOIN archem_master.customers cust on so.customer_id = cust.customer_id
                           
                            ${filter_export ? `WHERE ${filter_export}` : ''} 
                        order by  a.sales_order_id, a.monitoring_export_uuid
                        ;`

      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  GetAllSalesOrder: async (request, response, next) => {
    try {
      // const {} = request.query;

      const qry = `SELECT so.sales_order_id, cust.business_name as customer, so.contract, p.description as product, FORMAT(so.quantity, 0) AS formatted_quantity, so.quantity as quantity_order, uom.uom_name as uom
                        from logistics.sales_order so 
                        INNER JOIN archem_master.customers cust on so.customer_id = cust.customer_id
                        inner join logistics.vw_products_and_finished_products p ON so.product_id = p.product_id
                        inner join logistics.uom on so.uom_id = uom.uom_id
                        WHERE so.is_cancelled = 0
                        ORDER BY cust.business_name, so.contract; `;
      const res = await db.query(qry);
      return response.json(res);
    } catch (err) {
      next(err);
    }
  },
  SaveCloseBookingConfirmationNo: async (req, response, next) => {
    let conn = null;
    try {
      const { monitoring_export_uuid, booking_confirmation_number, closed_by, reason } = req.body;

      conn = await db.connection();
      await conn.beginTransaction();

      const qry = `
                        SET @sales_order_id := null;

                        SELECT sales_order_id into @sales_order_id FROM logistics.monitoring_export where monitoring_export_uuid = uuid_to_bin(?,1);

                        update logistics.monitoring_export set is_closed = 1, closed_by = ?, date_closed=  now(), reason_for_closed=?
                        WHERE sales_order_id = @sales_order_id and booking_confirmation_number = ?;
                        `;

      await conn.query(qry, [monitoring_export_uuid, closed_by, reason, booking_confirmation_number]);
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
  SaveExportMonitoring: async (req, response, next) => {
    let conn = null;
    try {
      const params = req.body;
      conn = await db.connection();
      await conn.beginTransaction();

      const moment = require('moment');
      const utilFiles = require('../../../helpers/utils');
      const util = require('../../../utils/utils');
      const sql = require('../../../sql-query-generator');  // require('../../../../sql-query-generator');
      const qryOldBCN = `select booking_confirmation_number from logistics.monitoring_export where monitoring_export_uuid = uuid_to_bin(?,1)`;
      let resOldBCN = await conn.query(qryOldBCN, [params.monitoring_export_uuid]);
      const _old_BCN = resOldBCN[0].length > 0 ? resOldBCN[0][0].booking_confirmation_number : '';

      let _params = JSON.parse(JSON.stringify(params));
      if (!_params.hasOwnProperty('date_entered')) {
        _params.date_entered = moment().format("YYYY-MM-DD HH:mm:ss");
      }

      const logsQry = {
        packing_list: `insert into logistics.monitoring_export_uploaded_files_log set monitoring_export_uuid = uuid_to_bin(?,1), filename = ?, path=?, tempdirpath =?, file_uuid_name=?, `
      }

      let docs = {
        packing_list: await utilFiles.MoveAttachments({ files: _params.packing_list, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'packing_list', configName: 'monitoring_export_directory' }),
        pca_certificate: await utilFiles.MoveAttachments({ files: _params.pca_certificate, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'pca_certificate', configName: 'monitoring_export_directory' }),
        submission_of_fsi: await utilFiles.MoveAttachments({ files: _params.submission_of_fsi, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'submission_of_fsi', configName: 'monitoring_export_directory' }),
        phytosanitary_certificate: await utilFiles.MoveAttachments({ files: _params.phytosanitary_certificate, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'phytosanitary_certificate', configName: 'monitoring_export_directory' }),
        draft_obl: await utilFiles.MoveAttachments({ files: _params.draft_obl, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'draft_obl', configName: 'monitoring_export_directory' }),
        telex_bill_of_lading: await utilFiles.MoveAttachments({ files: _params.telex_bill_of_lading, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'telex_bill_of_lading', configName: 'monitoring_export_directory' }),
        original_bill_of_lading: await utilFiles.MoveAttachments({ files: _params.original_bill_of_lading, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'original_bill_of_lading', configName: 'monitoring_export_directory' }),
        declaration_of_non_wood: await utilFiles.MoveAttachments({ files: _params.declaration_of_non_wood, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'declaration_of_non_wood', configName: 'monitoring_export_directory' }),
        survey_reports: await utilFiles.MoveAttachments({ files: _params.survey_reports, txnId: _params.monitoring_export_uuid, application: 'monitoring-export', appTransactionIdName: 'monitoring_export_uuid', transactionRemarks: 'survey_reports', configName: 'monitoring_export_directory' }),
      }

      _params.packing_list = escapeSpecialChars(JSON.stringify(docs.packing_list.movedFiles));
      _params.pca_certificate = escapeSpecialChars(JSON.stringify(docs.pca_certificate.movedFiles));
      _params.submission_of_fsi = escapeSpecialChars(JSON.stringify(docs.submission_of_fsi.movedFiles));
      _params.phytosanitary_certificate = escapeSpecialChars(JSON.stringify(docs.phytosanitary_certificate.movedFiles));
      _params.draft_obl = escapeSpecialChars(JSON.stringify(docs.draft_obl.movedFiles));
      _params.telex_bill_of_lading = escapeSpecialChars(JSON.stringify(docs.telex_bill_of_lading.movedFiles));
      _params.original_bill_of_lading = escapeSpecialChars(JSON.stringify(docs.original_bill_of_lading.movedFiles));
      _params.declaration_of_non_wood = escapeSpecialChars(JSON.stringify(docs.declaration_of_non_wood.movedFiles));
      _params.survey_reports = escapeSpecialChars(JSON.stringify(docs.survey_reports.movedFiles));

      _params.packing_list_last_upload = docs.packing_list.lastUploadDate;
      _params.pca_certificate_last_upload = docs.pca_certificate.lastUploadDate;
      _params.submission_of_fsi_last_upload = docs.submission_of_fsi.lastUploadDate;
      _params.phytosanitary_certificate_last_upload = docs.phytosanitary_certificate.lastUploadDate;
      _params.draft_obl_last_upload = docs.draft_obl.lastUploadDate;
      _params.telex_bill_of_lading_last_upload = docs.telex_bill_of_lading.lastUploadDate;
      _params.original_bill_of_lading_last_upload = docs.original_bill_of_lading.lastUploadDate;
      _params.declaration_of_non_wood_last_upload = docs.declaration_of_non_wood.lastUploadDate;
      _params.survey_reports_last_upload = docs.survey_reports.lastUploadDate;

      const paramsToNullIfEmpty = ['actual_pullout_of_empty_containers', 'actual_plant_loading', 'online_booking_creation',
        'online_preadvise_date', 'actual_return_of_loaded_containers', 'bc_receipt_date',
        'si_cutoff_date', 'vgm_cutoff_date', 'port_gatein_cutoff_date',
        'departure_date', 'actual_vessel_departure_date', 'net_weight_kg', 'start_of_pullout_of_empty_containers',
        'free_time_days_in_pol', 'target_return_of_loaded_containers', 'packing_list_last_upload', 'pca_certificate_last_upload',
        'submission_of_fsi_last_upload', 'phytosanitary_certificate_last_upload', 'draft_obl_last_upload', 'telex_bill_of_lading_last_upload',
        'original_bill_of_lading_last_upload', 'declaration_of_non_wood_last_upload', 'survey_reports_last_upload'
      ]
      paramsToNullIfEmpty.forEach(p => _params[p] = util.NullIfEmpty(_params[p]));

      let monitoringParams = RemoveObjectKeys(_params, ['product', 'customer', 'quantity_order', 'balance_kg', 'is_editing', 'container', 'monitoring_export_uuid_text']);

      const _isEditing = IsTrue(_params.is_editing);
      const totalContainer = _isEditing ? 1 : +(_params.total_no_of_container);

      // ['target_return_of_loaded_containers'].forEach(f => monitoringParams[f] = util.NullIfEmpty(monitoringParams[f]));

      const qryMon = sql.replaceInto('logistics.monitoring_export', monitoringParams, {
        monitoring_export_uuid: _isEditing ? `uuid_to_bin('${_params.monitoring_export_uuid}',1)` : 'default'
      });

      for (let i = 0; i < totalContainer; i++) {
        let qry = qryMon.text;
        if (!_isEditing) {
          qry += `, container = '${i + 1} of ${totalContainer}'`
        } else {
          qry += `, container = '${_params.container}'`
        }
        await conn.query(qry, qryMon.values);
      }

      await conn.query('call logistics.sp_monitoring_export_update_balance(?,?,?)', [_params.sales_order_id, _params.monitoring_export_uuid, _old_BCN]);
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
}