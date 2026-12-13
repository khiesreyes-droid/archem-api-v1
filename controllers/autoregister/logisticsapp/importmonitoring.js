const db = require('../../../database');
const { IsTrue } = require('../../../helpers/utils');
const { escapeSpecialChars, RemoveObjectKeys } = require('../../../utils/utils');

module.exports = {
    SaveClosePONo: async(req, response, next) => {
        let conn = null;
        try {
            const {monitoring_import_uuid, closed_by, reason} = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction();
            
            const qry = `
                        SET @purchase_order_id := null;

                        SELECT purchase_order_id into @purchase_order_id FROM logistics.monitoring_import where monitoring_import_uuid = uuid_to_bin(?,1);

                        update logistics.monitoring_import set is_closed = 1, closed_by = ?, date_closed=  now(), reason_for_closed=?
                        WHERE purchase_order_id = @purchase_order_id;
                        `;
                
            await conn.query(qry, [monitoring_import_uuid, closed_by, reason]);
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
    CancelImportMonitoring: async(req, response, next) => {
        try {
            const { purchase_order_id, port_of_destination, cancelled_by, reason } = req.body;
            
            const qry = `
                update logistics.monitoring_import set 
                    is_cancelled = true, cancelled_by = ?, reason_for_cancellation = ?, date_cancelled = now()
                WHERE purchase_order_id = ? and port_of_destination = ?;
            `; 
            
            const res = await db.query(qry, [cancelled_by, reason, purchase_order_id, port_of_destination]); 
            return response.json(true);
        } catch (err) {
            next(err);
        }
    },
    GetMonitoringImportDetails: async(request, response, next) => {
        try {
            const { monitoring_import_uuid } = request.query;
            const qry = `
            SELECT 
                monitoring_import_uuid_text,
                a.purchase_order_id,
                po.supplier,
                po.purchase_order_no,
                po.product,
                po.quantity as quantity_order,
                container,
                port_of_destination,
                free_time_days_in_pod,
                notice_of_arrival,
                release_order,
                total_no_of_container,
                actual_vessel_arrival_date,
                actual_pullout_of_loaded_containers,
                container_no,
                net_weight_kg,
                actual_plant_unloading,
                target_return_of_empty_containers,
                actual_return_of_empty_containers,
                date_format(a.date_entered, '%Y-%m-%d %H:%i:%s') as date_entered 
            FROM logistics.monitoring_import a
            INNER JOIN logistics.vw_purchase_order po ON a.purchase_order_id = po.purchase_order_id 
            where a.monitoring_import_uuid = uuid_to_bin(?, 1);
            `
    
            const res = await db.query(qry, [monitoring_import_uuid]);
            return response.json(res[0]);
        } catch (err) {
            next(err);
        }
    },
    GetAllPurchaseOrder: async(request, response, next) => {
        try {
            // const {} = request.query;
    
            const qry = `SELECT po.purchase_order_id,
                            po.supplier,
                            po.purchase_order_no,
                            po.product,
                            FORMAT(po.quantity, 0) AS formatted_quantity,
                            po.quantity AS quantity_order,
                            po.uom_name as uom
                        FROM logistics.vw_purchase_order po
                        WHERE po.is_cancelled = FALSE
                        ORDER BY po.supplier, po.purchase_order_no
                        ; `;
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    GetFilterMasterTables: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
            select supplier_id, business_name from logistics.suppliers order by trim(business_name);
            SELECT sales_order_id, sales_order_no, contract FROM logistics.sales_order;
            SELECT p.product_id, name AS product_name FROM logistics.products p order by name;
            `
    
            const res = await db.query(qry);
            return response.json({ suppliers: res[0], sales_order: res[1], products: res[2] });
        } catch (err) {
            next(err);
        }
    },
    GetMonitoringImportList: async(request, response, next) => {
        try {
            const {filter_import} = request.query;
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
            const qry = `
                SELECT
                    monitoring_import_uuid,
                    monitoring_import_uuid_text,
                    a.purchase_order_id,
                    po.supplier,
                    po.purchase_order_no,
                    po.product,
                    po.quantity,
                    container,
                    port_of_destination,
                    free_time_days_in_pod,
                    notice_of_arrival,
                    date_format(notice_of_arrival_last_upload, '%W, %M %e, %Y') as notice_of_arrival_last_upload,
                    date_format(actual_vessel_arrival_date, '%W, %M %e, %Y') as actual_vessel_arrival_date,
                    date_format(release_order_last_upload, '%W, %M %e, %Y') as release_order_last_upload,
                    date_format(actual_pullout_of_loaded_containers, '%m/%d/%Y %h:%i %p') AS actual_pullout_of_loaded_containers,
                    container_no,
                    net_weight_kg,
                    date_format(actual_plant_unloading, '%m/%d/%Y %h:%i %p') AS actual_plant_unloading,
                    date_format(target_return_of_empty_containers, '%W, %M %e, %Y') as target_return_of_empty_containers,
                    date_format(actual_return_of_empty_containers, '%m/%d/%Y %h:%i %p') AS actual_return_of_empty_containers,
                    date_format(a.date_entered, '%m/%d/%Y %h:%i %p') as date_entered,
                    COUNT(*) OVER (PARTITION BY po.po_number, a.port_of_destination) as total_count_per_pod,
                    a.is_closed
                FROM logistics.monitoring_import a
                INNER JOIN logistics.vw_purchase_order po ON a.purchase_order_id = po.purchase_order_id  
                    ${filter_import ? `WHERE ${filter_import}` : ''} 
                order by  a.purchase_order_id, a.monitoring_import_uuid
                        ;`
    
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveImportMonitoring: async(req, response, next) => {
        let conn = null;
        try {
            const params = req.body;
            
            conn = await db.connection();
            await conn.beginTransaction(); 
            const utilFiles = require('../../../helpers/utils');
            const util = require('../../../utils/utils');
            const sql = require('../../../sql-query-generator');
            const moment = require('moment');

            const qryOldPOD = `select port_of_destination from logistics.monitoring_import where monitoring_import_uuid = uuid_to_bin(?,1)`;
            let resOldPOD = await conn.query(qryOldPOD, [params.monitoring_import_uuid]);
            const _old_POD = resOldPOD[0].length > 0 ? resOldPOD[0][0].port_of_destination : '';

            let _params = JSON.parse(JSON.stringify(params)); 
            let docs = {
                notice_of_arrival: await utilFiles.MoveAttachments({ files: _params.notice_of_arrival, txnId: _params.monitoring_import_uuid, application: 'monitoring-import', appTransactionIdName: 'monitoring_import_uuid', transactionRemarks: 'notice_of_arrival', configName: 'monitoring_export_directory' }),
                release_order: await utilFiles.MoveAttachments({ files: _params.release_order, txnId: _params.monitoring_import_uuid, application: 'monitoring-import', appTransactionIdName: 'monitoring_import_uuid', transactionRemarks: 'release_order', configName: 'monitoring_export_directory' }) 
            }
             
            _params.notice_of_arrival = escapeSpecialChars(JSON.stringify(docs.notice_of_arrival.movedFiles));
            _params.release_order = escapeSpecialChars(JSON.stringify(docs.release_order.movedFiles));

            _params.notice_of_arrival_last_upload = docs.notice_of_arrival.lastUploadDate;
            _params.release_order_last_upload = docs.release_order.lastUploadDate;

            if (!_params.hasOwnProperty('date_entered')) {
                _params.date_entered = moment().format("YYYY-MM-DD HH:mm:ss");
            }

            const paramsToNullIfEmpty = ['actual_vessel_arrival_date','actual_plant_unloading','target_return_of_empty_containers',
                                        'actual_return_of_empty_containers','free_time_days_in_pod','net_weight_kg','actual_pullout_of_loaded_containers'
                                    ];
            paramsToNullIfEmpty.forEach(p => _params[p] = util.NullIfEmpty(_params[p]));
            const monitoringParams = RemoveObjectKeys(_params, ['product','supplier','quantity_order','balance_kg','is_editing','container','monitoring_import_uuid_text','purchase_order_no','quantity']);

            const _isEditing = IsTrue(_params.is_editing);
            const totalContainer = _isEditing ? 1 : +(_params.total_no_of_container);

            const qryMon = sql.replaceInto('logistics.monitoring_import', monitoringParams, { 
                monitoring_import_uuid: _isEditing ? `uuid_to_bin('${_params.monitoring_import_uuid}',1)` : 'default'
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

            if (_isEditing) {
                await conn.query(`update logistics.monitoring_import set port_of_destination = ? where purchase_order_id = ? and port_of_destination = ?`, [_params.port_of_destination, _params.purchase_order_id, _old_POD]);
            }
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