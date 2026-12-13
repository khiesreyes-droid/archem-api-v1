const db = require('../../database');
const Excel = require('exceljs');
const moment = require('moment');
const compare = require('crud-object-diff');
const Diff = require('diff');
const { ErrorHandler } = require('../../helpers/error');
const _ = require('lodash');

const SIGNATURE_SETTINGS_TYPE = {
    PURCHASE_ORDER: 'purchasing_po',
    SALES_ORDER: 'purchasing_so'
}

const MaintenanceGetAllDropDownSources = async (request, response, next) => {
    try {
        const params = request.query;
        const _transtype = params.type === 'purchaseorder' ? 'PO' : 'SO';
        let _qryCustomerSupplier = `select customer_id, business_name, address, contact_person, mobile_no, tin_number from archem_master.customers where is_cancelled = false order by business_name;`;

        if (params.type === 'purchaseorder') {
            _qryCustomerSupplier = `select supplier_id as customer_id, business_name, address, representative as contact_person, contact_no as mobile_no, tin_number from logistics.suppliers where is_cancelled = false order by business_name;`
        }
        const qry = `${_qryCustomerSupplier}
                    select product_id, name, description from logistics.products where is_cancelled = false order by description;
                    select tax_rate_id, tax_rate_name, tax_rate_value from archem_system.tax_rates order by tax_rate_name;
                    select bin_to_uuid(currency_id,1) as currency_id, currency_symbol, currency_symbol_description from archem_system.master_currency order by currency_symbol_description;
                    select bin_to_uuid(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = '${_transtype}' and is_cancelled = false;
                    select bin_to_uuid(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = '${_transtype}' and is_cancelled = false;
                    select bin_to_uuid(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = '${_transtype}' and is_cancelled = false;
                    select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_tax_rates where transaction_type = '${_transtype}' and is_cancelled = false;
                    select settings_value from purchasing.settings where settings_name = 'purchase_order_prefix';
                    select settings_value from purchasing.settings where settings_name = 'sales_order_prefix';
            `;

        const res = await db.query(qry);
        response.json({
            customers: res[0], products: res[1], taxrates: res[2], currency: res[3],
            shipping_method: res[4],
            shipping_terms: res[5],
            shipping_payment_terms: res[6],
            tax_rates: res[7],
            purchase_order_prefix: res[8][0].settings_value,
            sales_order_prefix: res[9][0].settings_value,
        });
    } catch (err) {
        next(err);
    }
}

const GetSuppliersList = async (request, response, next) => {
    try {
        const _transtype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
        const _potype = request.query.potype;
        let supplier_customer = `select customer_id as supplier_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, '' as email from archem_master.customers where is_cancelled = false order by business_name;`;
        if (_transtype === 'PO') {
            // supplier_customer = `select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email from suppliers where is_cancelled = false order by business_name;`;
            supplier_customer = `select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email from logistics.suppliers where is_cancelled = false order by business_name;`;
        }

        if (_potype !== 'Raw Materials') {
            supplier_customer = `select supplier_id, supplier_name as business_name, address, representative, phone as contact_no, tin as tin_number, email, is_no_email from purchasing.suppliers_nonraw where is_cancelled = false 
                                UNION ALL
                                select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email, false as is_no_email from logistics.suppliers where is_cancelled = false and business_name = 'Archemicals Corp.' order by business_name;`;
        }
        const qry = `
            ${supplier_customer}
            select uom_id, upper(abbreviation) as uom_name from logistics.uom  where is_cancelled = 0 order by uom_name;
            select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
            select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
            select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
            select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;
            select uom_id, upper(abbreviation) as uom_name from logistics.uom  where is_cancelled = 0 order by uom_name;
            `;

        const res = await db.query(qry);
        response.json({ supplier: res[0], uom: res[1], packaging: res[2], freighttype: res[3], tenderofdelivery: res[4], haulers: res[5], uom: res[6] });
    } catch (err) {
        next(err);
    }
}

const GetAllDropDownSources = async (request, response) => {
    try {
        const _transtype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
        let supplier_customer = `select customer_id as supplier_id, business_name, address, contact_person as representative, mobile_no as contact_no, tin_number, '' as email from archem_master.customers where is_cancelled = false order by business_name;`;
        if (_transtype === 'PO') {
            // supplier_customer = `select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email from suppliers where is_cancelled = false order by business_name;`;
            supplier_customer = `select supplier_id, business_name, address, representative, contact_no, tin_number, '' as email from logistics.suppliers where is_cancelled = false order by business_name;`;
        }
        const qry = `
            ${supplier_customer}
            select product_id, description from products where is_cancelled = false order by description;
            select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = '${_transtype}';
            select uom_id, upper(abbreviation) as uom_name from uom  where is_cancelled = 0 order by uom_name;
            select BIN_TO_UUID(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = '${_transtype}';
            select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = '${_transtype}';
            select name, customer_id, business_name from customers where is_cancelled = false order by business_name;
            select BIN_TO_UUID(currency_id,1) as currency_id, concat(currency_symbol, ' - ', currency_symbol_description) as currency_description, currency_symbol from purchasing.master_currency;
            select '-1' as purchase_order_type_id, 'All Transactions' as purchase_order_type, 0 as sortorder
            union all
            select concat('UUID_TO_BIN(''', BIN_TO_UUID(purchase_order_type_id,1), ''',1)')  as purchase_order_type_id, purchase_order_type, row_number() over(order by purchase_order_type) as sortorder from purchasing.master_purchase_order_type where is_cancelled = 0 order by sortorder;
            select BIN_TO_UUID(status_id,1) as status_id, status_name from purchasing.master_purchase_order_status where is_cancelled = false order by status_name;
            select tax_rate_id, tax_rate_name, tax_rate_value from archem_system.tax_rates order by tax_rate_name;
            select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_cancelled = false order by full_name;
            select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
            select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
            select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
            select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;

            `;

        db.SetDbName('logistics');
        const res = await db.query(qry);

        response.json({
            customersforfilter: res[6], suppliers: res[0], products: res[1], shippingmethod: res[2], uom: res[3],
            shippingterms: res[4], shippingpayment: res[5], error: '', currency: res[7], potype: res[8], status: res[9], taxrates: res[10], approvers: res[11],
            packaging: res[12], freighttype: res[13], tenderofdelivery: res[14], haulers: res[15]
        });
    } catch (error) {
        if (error != null) response.json({ customers: [], error: error.message });
    }
}


function StringIsANumber(val) {
    let v = val === undefined || val == null || val === '' ? 0 : val;
    v = v.toString().replace(",", "");
    if (isNaN(Number(v))) {
        return false;
    } else {
        return true;
    }
}

function difference(object, base) {
    return _.transform(object, (result, value, key) => {
        if (!_.isEqual(value, base[key])) {
            result[key] = (_.isObject(value) && _.isObject(base[key])) ? difference(value, base[key]) : value;
        }
    });
}

const IsNullOrEmptyOrUndefined = (v) => {
    return (v === undefined || v === null || (v || '').toString().trim() === '');
}

const FormatObjectToHuman = (_obj, excludeFields) => {
    let _out = [];
    Object.keys(_obj).map(key => {
        let _next = false;
        if (excludeFields && excludeFields.indexOf(key) !== -1) {
            _next = true;
        }

        if (!_next) {
            if (!IsNullOrEmptyOrUndefined(_obj[key])) {
                _out.push(key + ': ' + _obj[key]);
            }
        }
    });
    return _out;
}

const DeepDiffTable = (oldTable, newTable, primaryKey, excludeFields) => {
    const { createdVals, updatedVals, deletedVals } = compare.compareObjectVals([oldTable, newTable], primaryKey);
    // const diff = Diff.diffArrays(prevProductsData, newProductsData);

    const HumanDiff = require('human-object-diff');
    const { diff } = new HumanDiff({ prefilter: excludeFields, templates: { N: 'FIELD: NEWVALUE &#10140; was added', D: 'FIELD: OLDVALUE &#10140; was deleted', E: 'FIELD: OLDVALUE &#10140; NEWVALUE' } });

    let updatedDiff = [];
    // let createdVals =
    let _changes = '';
    if (updatedVals) {
        updatedVals.forEach((updated) => {
            const prev = oldTable.find(f => f[primaryKey] === updated[primaryKey]);

            // const _diff = Diff.diffJson(prev, updated);
            const _edited = diff(prev, updated);

            if (_edited.length > 0) {
                updatedDiff.push(_edited.join('\r\n'));
            }

            // // const _newval = difference(updated, prev);
            // // const _oldval = difference(prev, updated);

            // // Object.keys(_newval).map(key => {
            // //     let changes = key + ': ' + _oldval[key] + ' -> ' + _newval[key];
            // //     updatedDiff.push(changes);
            // // });
        });

        if (updatedDiff.length > 0) {
            _changes += '<em>Updated Values:</em>\r\n' + updatedDiff.join('\r\n') + '\r\n';
        }
    }

    let _new = [];
    if (createdVals) {
        (createdVals || []).forEach(created => {
            _new.push(FormatObjectToHuman(created, excludeFields).join('\r\n'));
        });

        if (_new.length > 0) {
            _changes += '<em>Add Record:</em>\r\n' + _new.join('\r\n') + '\r\n';
        }
    }

    let _del = [];
    if (deletedVals) {
        (deletedVals || []).forEach(deleted => {
            _del.push(FormatObjectToHuman(deleted, excludeFields));
        });

        if (_del.length > 0) {
            _changes += '<em>Deleted Record:</em>\r\n' + _del.join('\r\n') + '\r\n';
        }
    }
    return _changes;
}

const GenerateExcelPdf = async (file) => {
    const XLSX = require('xlsx');
    let workbook = XLSX.readFile(file);
    let ws = workbook.Sheets['Purchase Order'];
    ws['']
}

const CancelPurchaseOrder = async (request, response, next) => {
    try {
        const params = request.body;

        const qryApprove = `insert into purchasing.purchase_order_history
                    (purchase_order_id, purchase_order_sent_mail_id, transaction_date, transaction_by, transaction_description, transaction_details)
                values (uuid_to_bin(?,1),null,now(),?,'Transaction Cancelled',?);`;

        await db.query(qryApprove, [params.txnid, params.cancelledby, params.comments]);

        const qry = `update purchasing.purchase_order set is_cancelled = 1 where purchase_order_id = uuid_to_bin(?,1)`;
        await db.query(qry, [params.txnid]);
        response.json(true);
    } catch (error) {
        next(error);
    }
}

function MovePurchaseOrderAttachments(files, isInternal, txnid) {
    const _defaultDirectory = GetDefaultAttachmentsDirectory(txnid);
    let _movedFiles = [];
    const path = require('path');
    const fs = require('fs');

    const _newDir = path.join(_defaultDirectory.pofiles, (isInternal ? '/internal' : '/external'));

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

const SavePurchaseOrder = async (request, response) => {
    let conn = null;
    try {
        const params = request.body;

        conn = await db.GetConnectionForTransaction();
        await conn.beginTransaction();

        let tmpPOID = params.purchase_order_id;
        if (params.purchase_order_id === -1 || params.purchase_order_id === '-1') {
            const { v4: uuidv4 } = require('uuid')
            tmpPOID = uuidv4();
        }

        const resOldData = await conn.query(`select BIN_TO_UUID(purchase_order_products_id,1) as purchase_order_products_id, booking_note,description,unit,quantity,unit_price,total from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1) and type_of_data = 'PRD';
                                            select BIN_TO_UUID(purchase_order_products_id,1) as quantity_id, booking_note,description,unit,quantity,unit_price,total from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1) and type_of_data = 'QTY';
                                            select BIN_TO_UUID(purchase_order_products_id,1) as quality_id,  booking_note,description,unit,quantity,unit_price,total from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1) and type_of_data = 'QLY';
                                            select BIN_TO_UUID(purchase_order_comments_id,1) as commentsid, comments from purchasing.purchase_order_comments where purchase_order_id = UUID_TO_BIN(?,1);
                                             SELECT BIN_TO_UUID(purchase_order_instructions_id,1) as othersid, instructions as other_instructions FROM purchasing.purchase_order_instructions where purchase_order_id = UUID_TO_BIN(?,1)`, [tmpPOID, tmpPOID, tmpPOID, tmpPOID, tmpPOID]);

        const oldQuantityData = resOldData[0][1];
        const newQuantityData = params.quantity;
        const _quantityChangeLogs = DeepDiffTable(oldQuantityData, newQuantityData, 'quantity_id', ['quantity_id', 'type_of_data']);

        const oldQualityData = resOldData[0][2]
        const newQualityData = params.quality;
        const _qualityChangeLogs = DeepDiffTable(oldQualityData, newQualityData, 'quality_id', ['quality_id', 'type_of_data']);

        const oldProductData = resOldData[0][0]
        const newProductData = params.products;
        const _productLogs = DeepDiffTable(oldProductData, newProductData, 'purchase_order_products_id', ['purchase_order_products_id', 'type_of_data']);

        const oldComments = resOldData[0][3];
        const newComments = params.comments;
        const _commentsLogs = DeepDiffTable(oldComments, newComments, 'commentsid', ['purchase_order_comments_id', 'commentsid']);

        const oldInstructions = resOldData[0][4];
        const newInstructions = params.instructions;
        const _instructionsLogs = DeepDiffTable(oldInstructions, newInstructions, 'othersid', ['purchase_order_instructions_id', 'othersid']);

        let _changeLogs = '';
        if (_productLogs) {
            _changeLogs += '<b>Product Changes</b>\r\n' + _productLogs + '\r\n\r\n';
        }
        if (_quantityChangeLogs) {
            _changeLogs += '<b>Quantity Changes</b>\r\n' + _quantityChangeLogs + '\r\n\r\n';
        }
        if (_qualityChangeLogs) {
            _changeLogs += '<b>Quality Changes</b>\r\n' + _qualityChangeLogs + '\r\n\r\n';
        }
        if (_commentsLogs) {
            _changeLogs += '<b>Comments Changes</b>\r\n' + _commentsLogs + '\r\n\r\n';
        }
        if (_instructionsLogs) {
            _changeLogs += '<b>Instructions Changes</b>\r\n' + _instructionsLogs + '\r\n\r\n';
        }

        const qry = `call purchasing.purchase_order_save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
        const qryParams = [params.purchase_order_id, params.details.purchase_order_date, params.details.revision_no, params.details.supplier_id, params.details.address, params.details.tin,
        params.details.representative, params.details.phone, params.details.email, params.details.ship_to_id,
        params.details.ship_to_address, params.details.ship_to_tin, params.details.ship_to_representative, params.details.ship_to_phone,
        params.details.ship_to_email, params.details.shipping_method_id, params.details.shipping_terms_id,
        params.details.date_from, params.details.date_to, params.details.payment_mode_id, params.details.currency_id, params.details.entered_by, params.details.total,
        params.details.supplier_name, params.details.ship_to_name, params.details.shipping_method_name, params.details.shipping_terms_name, params.details.payment_mode_name, params.details.currency_name,
            _changeLogs, params.potype, params.pageType, params.untaxedAmount, params.vatAmount, params.details.tax_rate_id,
        params.details.packaging_id, params.details.freight_type_id, params.details.freight_type_others, params.details.shipping_terms,
        params.details.tender_of_pickup_id, params.details.pickup_dates,
        JSON.stringify(params.details.hauler_company_id), params.details.hauler_representative, params.details.hauler_contact_no,
        params.details.p_o_company_id, params.details.p_o_address,
        params.details.p_o_representative, params.details.p_o_contact_no, params.details.p_d_company_id, params.details.p_d_address,
        params.details.p_d_representative, params.details.p_d_contact_no,
        params.otherterms, params.documentsrequired, params.details.allowable_lead_time, params.details.email_reminder, (params.details.hours_reminder === '' ? null : params.details.hours_reminder),
        params.details.no_email
        ];

        const res = await conn.query(qry, qryParams);
        const _poid = res[0][0][0].purchase_order_id;
        const _purchase_order_no = res[0][0][0].purchase_order_no;
        const _poSaveDetails = res[0][0][0];

        const _internalAttachments = MovePurchaseOrderAttachments(params.attachments.internal, true, _poid);
        const _externalAttachments = MovePurchaseOrderAttachments(params.attachments.external, false, _poid);

        const qryUpdateAttachments = `update purchasing.purchase_order set attachments_internal=?, attachments_external = ? where purchase_order_id = UUID_TO_BIN(?,1)`;
        await conn.query(qryUpdateAttachments, [JSON.stringify(_internalAttachments), JSON.stringify(_externalAttachments), _poid]);

        // await conn.query('drop temporary table if exists temp_po_new_products;drop temporary table if exists temp_po_old_products;');

        await conn.query(`delete from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1);`, [_poid]);
        const qryProducts = `call purchasing.purchase_order_save_products(?,?,?,?,?,?,?,?)`;
        for (let i = 0, t = params.products.length; i < t; i++) {
            const product = params.products[i];
            const qryProductsParams = [_poid, 'PRD', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
            await conn.query(qryProducts, qryProductsParams);
        }

        for (let i = 0, t = params.quantity.length; i < t; i++) {
            const product = params.quantity[i];
            const qryProductsParams = [_poid, 'QTY', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
            await conn.query(qryProducts, qryProductsParams);
        }
        for (let i = 0, t = params.quality.length; i < t; i++) {
            const product = params.quality[i];
            const qryProductsParams = [_poid, 'QLY', product.booking_note, product.description, product.unit, product.quantity, product.unit_price, product.total];
            await conn.query(qryProducts, qryProductsParams);
        }

        // await conn.query(`create temporary table temp_po_new_products as select purchase_order_products_id, purchase_order_id,type_of_data,booking_note,description,unit,quantity,unit_price,total,row_number() over(order by purchase_order_products_id) as rowid from purchasing.purchase_order_products where purchase_order_id = UUID_TO_BIN(?,1);`, [_poid]);
        // await conn.query(`create table purchasing.t_po_old_products as select * from temp_po_old_products; create table purchasing.t_po_new_products as select * from temp_po_new_products;`)

        // await conn.query('drop temporary table if exists temp_po_new_products;drop temporary table if exists temp_po_old_products;');

        await conn.query(`delete from purchasing.purchase_order_comments where purchase_order_id = UUID_TO_BIN(?,1)`, [_poid]);
        const qryComments = `call purchasing.purchase_order_save_comments(?,?,?)`;
        for (let i = 0, t = params.comments.length; i < t; i++) {
            const comment = params.comments[i];
            const qryCommentsParams = [-1, _poid, comment.comments];
            await conn.query(qryComments, qryCommentsParams);
        }

        await conn.query(`delete from purchasing.purchase_order_instructions where purchase_order_id = UUID_TO_BIN(?,1)`, [_poid]);
        const qryInstructions = `call purchasing.purchase_order_save_instructions(?,?,?)`;
        for (let i = 0, t = params.instructions.length; i < t; i++) {
            const inst = params.instructions[i];
            const qryInstructionsParams = [-1, _poid, inst.other_instructions];
            await conn.query(qryInstructions, qryInstructionsParams);
        }

        await conn.commit();
        await conn.release();
        await db.ReleaseConnectionForTransaction();

        // const path = require('path');
        // let workbook = new Excel.Workbook();

        // let _template = params.pageType === 'purchaseorder' ? 'PurchaseOrder.xlsx' : 'SalesOrder.xlsx';
        // let _worksheet = params.pageType === 'purchaseorder' ? 'Purchase Order' : 'Sales Order';
        // const file = __dirname + `/templates/${_template}`;
        // workbook = await workbook.xlsx.readFile(file);
        // let worksheet = workbook.getWorksheet(_worksheet);
        // const podate = moment(params.details.purchase_order_date, 'YYYY-MM-DD').format('MMMM DD, YYYY');

        // worksheet.getCell("I4").value = podate;
        // // worksheet.getCell("I5").value = params.details.revision_no;
        // worksheet.getCell("I5").value = _purchase_order_no;
        // worksheet.getCell("D12").value = params.details.supplier_name;
        // worksheet.getCell("D13").value = params.details.address;
        // worksheet.getCell("D15").value = params.details.tin;
        // worksheet.getCell("D16").value = params.details.representative;
        // worksheet.getCell("D17").value = params.details.phone;
        // worksheet.getCell("D18").value = params.details.email;
        // worksheet.getCell("G12").value = params.details.ship_to_name;
        // worksheet.getCell("G13").value = params.details.ship_to_address;
        // worksheet.getCell("G15").value = params.details.ship_to_tin;
        // worksheet.getCell("G16").value = params.details.ship_to_representative;
        // worksheet.getCell("G17").value = params.details.ship_to_phone;
        // worksheet.getCell("G18").value = params.details.ship_to_email;
        // worksheet.getCell("C21").value = params.details.shipping_method_name;
        // worksheet.getCell("D21").value = params.details.shipping_terms_name;

        // const _dfrom = moment(params.details.date_from, 'YYYY-MM-DD');
        // const _dto = moment(params.details.date_to, 'YYYY-MM-DD');
        // let _daterange = '';
        // if (_dto.isAfter(_dfrom)) {
        //     if (_dto.format("MMMM") === _dfrom.format("MMMM")) {
        //         _daterange = _dfrom.format("MMMM DD") + '-' + _dto.format("DD, YYYY");
        //     } else {
        //         _daterange = _dfrom.format("MMM DD") + '-' + _dto.format("MMM DD, YYYY");
        //     }
        // } else {
        //     _daterange = _dto.format("MMM DD, YYYY");
        // }

        // worksheet.getCell("F21").value = _daterange;
        // worksheet.getCell("G21").value = params.details.payment_mode_name;

        // let _rowCounter = 26;
        // let _productsRow = 0;
        // if (params.products.length === 1) {
        //     _rowCounter = 26;
        // } else if (params.products.length <= 8) {
        //     _rowCounter = Math.round(((8 - params.products.length) / 2) + 24);
        // } else {
        //     _rowCounter = 24;
        // }

        // for (let i = 0, t = params.products.length; i < t; i++) {
        //     const product = params.products[i];

        //     worksheet.getCell("C" + _rowCounter).value = product.booking_note;
        //     worksheet.getCell("D" + _rowCounter).value = product.description;
        //     worksheet.getCell("F" + _rowCounter).value = product.unit;

        //     if (product.is_details !== 1 && product.is_details !== true) {
        //         if (product.quantity && product.quantity.toString().trim() !== '') {
        //             worksheet.getCell("G" + _rowCounter).value = +product.quantity;
        //             worksheet.getCell("G" + _rowCounter).numFmt = '_(* #,##0_);_(* (#,##0);_(* "-"??_);_(@_)';
        //         }

        //         if (product.unit_price && product.unit_price.toString().trim() !== '') {
        //             worksheet.getCell("H" + _rowCounter).value = +product.unit_price;
        //             worksheet.getCell("H" + _rowCounter).numFmt = '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
        //         }

        //         if (product.total && product.total.toString().trim() !== '') {
        //             worksheet.getCell("I" + _rowCounter).value = +product.total;
        //             worksheet.getCell("I" + _rowCounter).numFmt = '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
        //         }
        //     } else {
        //         worksheet.getCell("G" + _rowCounter).value = product.quantity;
        //         worksheet.getCell("H" + _rowCounter).value = product.unit_price;
        //         worksheet.getCell("I" + _rowCounter).value = product.total;
        //     }

        //     _rowCounter++;
        //     _productsRow++;
        // }

        // let _rowQualityHeader = 32; 

        // _rowCounter = 33;
        // let _additionalRow = 0;
        // for (let i = 0, t = params.quality.length; i < t; i++) {
        //     const _quality = params.quality[i];
        //     worksheet.getCell("C" + _rowCounter).value = _quality.booking_note;
        //     worksheet.getCell("D" + _rowCounter).value = _quality.description;
        //     worksheet.getCell("F" + _rowCounter).value = _quality.unit;
        //     worksheet.getCell("G" + _rowCounter).value = _quality.quantity;
        //     worksheet.getCell("H" + _rowCounter).value = _quality.unit_price;
        //     worksheet.getCell("I" + _rowCounter).value = _quality.total;
        //     _rowCounter++;
        //     _additionalRow++;
        // } 

        // _rowCounter = 46
        // _additionalRow = 0;
        // for (let i = 0, t = params.quantity.length; i < t; i++) {
        //     const _quantity = params.quantity[i];
        //     worksheet.getCell("C" + _rowCounter).value = _quantity.booking_note;
        //     worksheet.getCell("D" + _rowCounter).value = _quantity.description;
        //     worksheet.getCell("F" + _rowCounter).value = _quantity.unit;
        //     worksheet.getCell("G" + _rowCounter).value = _quantity.quantity;
        //     worksheet.getCell("H" + _rowCounter).value = _quantity.unit_price;
        //     worksheet.getCell("I" + _rowCounter).value = _quantity.total;
        //     _rowCounter++;
        //     _additionalRow++;
        // }

        // if (_additionalRow <= 9) {
        //     _rowCounter += 9 - _additionalRow;
        // }

        // _rowCounter = 57;
        // for (let i = 0, t = params.comments.length; i < t; i++) {
        //     const comment = params.comments[i];
        //     worksheet.getCell("C" + _rowCounter).value = comment.comments;
        //     _rowCounter++;
        // }

        // _rowCounter = 64;
        // for (let i = 0, t = params.instructions.length; i < t; i++) {
        //     const inst = params.instructions[i];
        //     worksheet.getCell("C" + _rowCounter).value = inst.other_instructions;
        //     _rowCounter++;
        // }

        // worksheet.getCell("I56").value = params.details.total;
        // worksheet.getCell("I56" + _rowCounter).numFmt = '_-[$₱-en-PH]* #,##0.00_-;-[$₱-en-PH]* #,##0.00_-;_-[$₱-en-PH]* "-"??_-;_-@_-';

        // const newFileName = path.join(__dirname, `/purchaseorders/pofiles/${_poid}.xlsx`);
        // const newPdfFileName = path.join(__dirname, `/purchaseorders/pofiles/${_poid}.pdf`);
        // const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);

        // // add image to workbook by filename
        // const imageId1 = workbook.addImage({
        //     filename: archemLogo,
        //     extension: 'png',
        // });
        // // insert an image over part of B2:D6
        // worksheet.addImage(imageId1, {
        //     tl: { col: 1.3, row: 1.5 },
        //     // br: { col: 2.5, row: 5.5 },
        //     ext: { width: 200, height: 64 },
        //     editAs: 'absolute'
        // });

        // await workbook.xlsx.writeFile(newFileName);        
        // await ConvertToExcel(newFileName, newPdfFileName);

        // SendEmailToApprover(_poid, _poSaveDetails.approver_user_id,_poSaveDetails.approver_full_name,_poSaveDetails.approver_email,_purchase_order_no, params.pageType,  _poSaveDetails.purchase_order_approver_id );
        console.log('GenerateExcelPdfAndSendToApprover');
        GenerateExcelPdfAndSendToApprover(params, _purchase_order_no, _poid, _poSaveDetails, _internalAttachments, _externalAttachments);
        console.log('send response back to app');
        response.json({ purchase_order_no: _purchase_order_no, tranId: _poid });

    } catch (error) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const GenerateExcelPdfAndSendToApprover = async (params, _purchase_order_no, _poid, _poSaveDetails, attachments_internal, attachments_external) => {
    try {
        console.log('start generating excelpdf');
        const path = require('path');
        let workbook = new Excel.Workbook();
        console.log('start generating excel');
        let _template = params.pageType === 'purchaseorder' ? 'PurchaseOrder.xlsx' : 'SalesOrder.xlsx';
        let _worksheet = params.pageType === 'purchaseorder' ? 'Purchase Order' : 'Sales Order';
        const file = __dirname + `/templates/${_template}`;
        workbook = await workbook.xlsx.readFile(file);
        let worksheet = workbook.getWorksheet(_worksheet);
        const podate = moment(params.details.purchase_order_date, 'YYYY-MM-DD').format('MMMM DD, YYYY');

        worksheet.getCell("I4").value = podate;
        // worksheet.getCell("I5").value = params.details.revision_no;
        worksheet.getCell("I5").value = _purchase_order_no;
        worksheet.getCell("D12").value = params.details.supplier_name;
        worksheet.getCell("D13").value = params.details.address;
        worksheet.getCell("D15").value = params.details.tin;
        worksheet.getCell("D16").value = params.details.representative;
        worksheet.getCell("D17").value = params.details.phone;
        worksheet.getCell("D18").value = params.details.email;
        worksheet.getCell("G12").value = params.details.ship_to_name;
        worksheet.getCell("G13").value = params.details.ship_to_address;
        worksheet.getCell("G15").value = params.details.ship_to_tin;
        worksheet.getCell("G16").value = params.details.ship_to_representative;
        worksheet.getCell("G17").value = params.details.ship_to_phone;
        worksheet.getCell("G18").value = params.details.ship_to_email;
        worksheet.getCell("C21").value = params.details.shipping_method_name;
        worksheet.getCell("D21").value = params.details.shipping_terms_name;

        const _dfrom = moment(params.details.date_from, 'YYYY-MM-DD');
        const _dto = moment(params.details.date_to, 'YYYY-MM-DD');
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
        worksheet.getCell("G21").value = params.details.payment_mode_name;

        let _rowCounter = 26;
        let _productsRow = 0;
        if (params.products.length === 1) {
            _rowCounter = 26;
        } else if (params.products.length <= 8) {
            _rowCounter = Math.round(((8 - params.products.length) / 2) + 24);
        } else {
            _rowCounter = 24;
        }

        for (let i = 0, t = params.products.length; i < t; i++) {
            const product = params.products[i];

            worksheet.getCell("C" + _rowCounter).value = product.booking_note;
            worksheet.getCell("D" + _rowCounter).value = product.description;
            worksheet.getCell("F" + _rowCounter).value = product.unit;

            if (product.is_details !== 1 && product.is_details !== true) {
                if (product.quantity && product.quantity.toString().trim() !== '') {
                    worksheet.getCell("G" + _rowCounter).value = +product.quantity;
                    worksheet.getCell("G" + _rowCounter).numFmt = '_(* #,##0_);_(* (#,##0);_(* "-"??_);_(@_)';
                }

                if (product.unit_price && product.unit_price.toString().trim() !== '') {
                    worksheet.getCell("H" + _rowCounter).value = +product.unit_price;
                    worksheet.getCell("H" + _rowCounter).numFmt = '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
                }

                if (product.total && product.total.toString().trim() !== '') {
                    worksheet.getCell("I" + _rowCounter).value = +product.total;
                    worksheet.getCell("I" + _rowCounter).numFmt = '_-₱* #,##0.00_-;-₱* #,##0.00_-;_-₱* "-"??_-;_-@_-';
                }
            } else {
                worksheet.getCell("G" + _rowCounter).value = product.quantity;
                worksheet.getCell("H" + _rowCounter).value = product.unit_price;
                worksheet.getCell("I" + _rowCounter).value = product.total;
            }

            _rowCounter++;
            _productsRow++;
        }

        let _rowQualityHeader = 32;

        _rowCounter = 33;
        let _additionalRow = 0;
        for (let i = 0, t = params.quality.length; i < t; i++) {
            const _quality = params.quality[i];
            worksheet.getCell("C" + _rowCounter).value = _quality.booking_note;
            worksheet.getCell("D" + _rowCounter).value = _quality.description;
            worksheet.getCell("F" + _rowCounter).value = _quality.unit;
            worksheet.getCell("G" + _rowCounter).value = _quality.quantity;
            worksheet.getCell("H" + _rowCounter).value = _quality.unit_price;
            worksheet.getCell("I" + _rowCounter).value = _quality.total;
            _rowCounter++;
            _additionalRow++;
        }

        _rowCounter = 46
        _additionalRow = 0;
        for (let i = 0, t = params.quantity.length; i < t; i++) {
            const _quantity = params.quantity[i];
            worksheet.getCell("C" + _rowCounter).value = _quantity.booking_note;
            worksheet.getCell("D" + _rowCounter).value = _quantity.description;
            worksheet.getCell("F" + _rowCounter).value = _quantity.unit;
            worksheet.getCell("G" + _rowCounter).value = _quantity.quantity;
            worksheet.getCell("H" + _rowCounter).value = _quantity.unit_price;
            worksheet.getCell("I" + _rowCounter).value = _quantity.total;
            _rowCounter++;
            _additionalRow++;
        }

        if (_additionalRow <= 9) {
            _rowCounter += 9 - _additionalRow;
        }

        _rowCounter = 57;
        for (let i = 0, t = params.comments.length; i < t; i++) {
            const comment = params.comments[i];
            worksheet.getCell("C" + _rowCounter).value = comment.comments;
            _rowCounter++;
        }

        _rowCounter = 64;
        for (let i = 0, t = params.instructions.length; i < t; i++) {
            const inst = params.instructions[i];
            worksheet.getCell("C" + _rowCounter).value = inst.other_instructions;
            _rowCounter++;
        }

        worksheet.getCell("I56").value = params.details.total;
        worksheet.getCell("I56" + _rowCounter).numFmt = '_-[$₱-en-PH]* #,##0.00_-;-[$₱-en-PH]* #,##0.00_-;_-[$₱-en-PH]* "-"??_-;_-@_-';

        const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(_poid);

        const newFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${_poid}.xlsx`);
        const newPdfFileName = path.join(_generatedDefaultDirectory.pofiles, `/external/${_poid}.pdf`);
        const archemLogo = path.join(__dirname, `/templates/archemlogoforexcel.png`);

        // add image to workbook by filename
        const imageId1 = workbook.addImage({
            filename: archemLogo,
            extension: 'png',
        });
        // insert an image over part of B2:D6
        worksheet.addImage(imageId1, {
            tl: { col: 1.3, row: 1.5 },
            // br: { col: 2.5, row: 5.5 },
            ext: { width: 200, height: 64 },
            editAs: 'absolute'
        });

        await workbook.xlsx.writeFile(newFileName);
        await ConvertToExcel(newFileName, newPdfFileName);
        // MOVE INTERNAL FILES TO POFILES DIRECTORY


        SendEmailToApprover(_poid, _poSaveDetails.approver_user_id, _poSaveDetails.approver_full_name, _poSaveDetails.approver_email, _purchase_order_no, params.pageType, _poSaveDetails.purchase_order_approver_id, attachments_internal, attachments_external);
        console.log('email sent to approver');
    } catch (err) {
        console.log(err);
    }
}

const ReSendEmailToApprover = async (request, response, next) => {
    try {
        const qry = `SELECT
                    bin_to_uuid(purchase_order_approver_id,1) as purchase_order_approver_id,
                    concat_ws(',', approver_user_id, poa.alternate_approver_user_id) as approver_user_id,
                    concat_ws(';', u.email, au.email) as email,
                    concat_ws(' / ', u.full_name, coalesce(au.full_name, '')) as full_name,
                    po.purchase_order_no,
                    case when po.transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype 
                FROM purchasing.purchase_order_approvers poa
                INNER JOIN archem_system.users u ON poa.approver_user_id = u.user_id
                INNER JOIN purchasing.purchase_order po on poa.purchase_order_id = po.purchase_order_id
                LEFT JOIN archem_system.users au ON au.user_id = poa.alternate_approver_user_id
                WHERE poa.purchase_order_id = uuid_to_bin(?,1)
                AND date_approved IS NULL
                ORDER BY approver_sequence
                LIMIT 1;`;

        const res = await db.query(qry, [request.body.txnid]);
        const details = res[0];
        await SendEmailToApprover(request.body.txnid, details.approver_user_id, details.full_name, details.email, details.purchase_order_no, details.pagetype, details.purchase_order_approver_id);
        response.json(true);
    } catch (err) {
        next(err);
    }
}

async function SendEmailToApprover(poid, approverUserId, approverFullName, approverEmail, purchaseOrderNo, pageType, purchase_order_approver_id, attachments_internal, attachments_external) {

    const _qryApproverMail = `call purchasing.sp_purchase_order_get_default_email_content(?)`;
    const _approverMailDefaults = await db.query(_qryApproverMail, [poid]);
    const path = require('path');

    let _approverBody = _approverMailDefaults[0][0].for_approval_body;
    _approverBody = _approverBody.replace(/{APPROVER NAME}/g, approverFullName);

    let _fileprefix = pageType === 'purchaseorder' ? 'PO' : 'SO';
    const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(poid);
    const _newFileName = `${_fileprefix}_${purchaseOrderNo}`;

    const _fileAttachments = {
        new_file_uid: poid,
        extension: 'pdf',
        filename: _newFileName,
        name: `${_fileprefix}_${purchaseOrderNo}.pdf`,
        path: path.join(_generatedDefaultDirectory.pofiles, `/external/${poid}.pdf`)
    };

    attachments_external.push(_fileAttachments);

    const fileAttachments = attachments_internal.concat(attachments_external);

    const _mailError = await SendMail(poid, purchaseOrderNo, approverEmail,
        _approverMailDefaults[0][0].for_approval_cc,
        _approverMailDefaults[0][0].for_approval_subject,
        _approverBody, 'System',
        fileAttachments,
        approverUserId,
        (pageType === 'purchaseorder' ? 'Purchase Order' : 'Sales Order'), false, purchase_order_approver_id);

}

const SavePurchaseOrderFields = async (request, response, next) => {
    try {
        const params = request.body;
        const qry = `update purchasing.purchase_order set ${params.field} = ? where purchase_order_id = uuid_to_bin(?,1); `;
        await db.query(qry, [params.value, params.txnid]);
        response.json(true);
    } catch (err) {
        next(err);
    }
}
const GetAllPurchaseOrder = async (request, response) => {

    try {
        let params = request.query.filter;
        let _param = request.query;
        const transtype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
        if (params) {
            params = params.replace(/pot.purchase_order_type = \'All Transactions\'/g, '-1 = -1');
        }
        params = params.replace(/\"/g, '');

        if (params.trim().length > 0) {
            params = ' AND ' + params;
        }

        const hideRaw = (_param.raw === 'false' || _param.raw === false) ? ` AND pot.purchase_order_type_id <> uuid_to_bin('7d9f9b4a-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
        const hideNonRaw = (_param.nonraw === 'false' || _param.nonraw === false) ? ` AND pot.purchase_order_type_id <> uuid_to_bin('80b9e18d-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
        const hideJobOrder = (_param.joborder === 'false' || _param.joborder === false) ? ` AND pot.purchase_order_type_id <> uuid_to_bin('833c3d18-7cf4-11ec-8985-00059a3c7a00',1) ` : '';
        const qry = `
            select
                bin_to_uuid(po.purchase_order_id,1) as purchase_order_id,
                pot.purchase_order_type,
                po.purchase_order_no,
                date_format(po.purchase_order_date, '%a, %d-%b-%Y') as purchase_order_date,
                s.business_name as vendor,
                sm.shipping_method,
                u.full_name,
                date_format(po.date_entered,'%a, %d-%b-%Y %H:%i') as date_entered,
                cu.currency_symbol,
                po.total,
                st.status_name,
                st.status_color,
                po.transaction_paid,
                po.transaction_served,
                po.remarks,
                coalesce(poa.total_pending_approval,0) as total_pending_approval,
                coalesce(poa.first_approver_user_ids, '') as first_approver_user_ids,
                coalesce(poa.first_approvers, '') as first_approvers
            from purchasing.purchase_order po
            left join logistics.suppliers s on po.supplier_id = s.supplier_id
            left join purchasing.master_shipping_method sm on po.shipping_method_id = sm.shipping_method_id
            left join purchasing.master_currency cu on po.currency_id = cu.currency_id
            left join purchasing.master_purchase_order_type pot on po.purchase_order_type_id = pot.purchase_order_type_id
            left join archem_system.users u on po.entered_by = u.user_id
            left join purchasing.master_purchase_order_status st on po.status_id = st.status_id
            left join
            (
                select a.purchase_order_id, count(*) as total_pending_approval, b.first_approver_user_ids, b.first_approvers
                from purchasing.purchase_order_approvers a
                inner join
                (
                    -- get first approval id
                    SELECT
                        x.purchase_order_id, concat_ws(';',approver_user_id, alternate_approver_user_id) as first_approver_user_ids, concat_ws(' / ', u.full_name, au.full_name) as first_approvers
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
                    WHERE x.date_approved is null
                ) b on a.purchase_order_id = b.purchase_order_id
                where date_approved is null
                group by a.purchase_order_id
            ) poa on po.purchase_order_id = poa.purchase_order_id
            where po.is_cancelled = false
                and po.transaction_type = '${transtype}'
                ${hideRaw} ${hideNonRaw} ${hideJobOrder}
                ${params};
            call purchasing.sp_purchase_order_get_widget_stats('${transtype}');
`;

        const res = await db.query(qry);
        response.json({ table: res[0], stats: res[1][0] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const GetWidgetStats = async (req, res, next) => {
    try {
        const qry = `select
            sum(case when x.status_name = 'Final' then show_in_stats_widget else 0 end) as 'show_final',
            sum(case when x.status_name = 'For Archem Approval' then show_in_stats_widget else 0 end) as 'show_forarchemapproval',
            sum(case when x.status_name = 'Rejected - For Revision' then show_in_stats_widget else 0 end) as 'show_rejectedforrevision',
            sum(case when x.status_name = 'For Supplier Acknowledgement' then show_in_stats_widget else 0 end) as 'show_forsupplieracknowledgement',
            sum(case when x.status_name = 'Cancelled' then show_in_stats_widget else 0 end) as 'show_cancelled',
            sum(case when x.status_name = 'For Archem Final Verification' then show_in_stats_widget else 0 end) as 'show_archemfinalverification'
        from
        (
            select status_name, show_in_stats_widget
            from purchasing.master_purchase_order_status
        ) x;`

        const tbl = await db.query(qry);
        res.json(tbl[0]);
    } catch (err) {
        next(err);
    }
}

const GetPurchaseOrderDetails = async (request, response) => {
    try {

        const qry = `call purchasing.purchase_order_get_details(?);`;

        const res = await db.query(qry, [request.query.txnid]);

        response.json({ details: res[0][0], products: res[1], comments: res[2], instructions: res[3], quantity: res[4], quality: res[5] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const DownloadPurchaseOrder = async (request, response, next) => {
    try {
        const path = require('path');
        const poid = request.query.txnid;
        const extension = request.query.type === 'excel' ? '.xlsx' : '.pdf';
        const isApproving = request.query.isapproving;
        if (isApproving === 'true') {
            const qryApprover = `select full_name from archem_system.users where user_id = ?;
            select case when transaction_type = 'PO' then 'purchaseorder' else 'salesorder' end as pagetype from purchasing.purchase_order where purchase_order_id = uuid_to_bin(?,1);`;
            const resApp = await db.query(qryApprover, [request.query.userid, poid]);

            const path = require('path');
            let workbook = new Excel.Workbook();
            const _pagetype = resApp[1][0].pagetype;
            let _worksheet = _pagetype === 'purchaseorder' ? 'Purchase Order' : 'Sales Order';
            const _defaultDirectory = GetDefaultAttachmentsDirectory(poid);
            const file = path.join(_defaultDirectory.pofiles, `/external/${poid}.xlsx`) // __dirname + `/purchaseorders/pofiles/${poid}.xlsx`;
            workbook = await workbook.xlsx.readFile(file);
            let worksheet = workbook.getWorksheet(_worksheet);
            worksheet.getCell('E75').value = resApp[0][0].full_name;
            await AttachDigitalSignature(worksheet, workbook, request.query.userid, (_pagetype === 'purchaseorder' ? SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER : SIGNATURE_SETTINGS_TYPE.SALES_ORDER));

            const { v4: uuidv4 } = require('uuid')
            // const _newname = uuidv4();
            const _newFilePreview = path.join(__dirname, '/tempattachments/approveposo/', (poid + request.query.userid.replace(' ', '_') + '.xlsx'));
            const _newFilePreviewPDF = path.join(__dirname, '/tempattachments/approveposo/', (poid + request.query.userid.replace(' ', '_') + '.pdf'));
            await workbook.xlsx.writeFile(_newFilePreview);
            await ConvertToExcel(_newFilePreview, _newFilePreviewPDF);

            response.sendFile(_newFilePreviewPDF, function (err) {
                if (err) { console.log(err); }
            });

        } else {
            const file = path.join(__dirname, `/purchaseorders/pofiles/${poid + extension}`);
            response.sendFile(file, function (err) {
                console.log(err);
            })
        }
    } catch (error) {
        next(error);
        // if (error != null) response.status(500).json({ error: error.message });
    }
}

const ConvertToExcel = async (inputFile, outputFile) => {
    try {
        const libre = require('libreoffice-convert');

        // const path = require('path');
        const fs = require('fs');

        const extend = '.pdf'
        const enterPath = inputFile; //  path.join(__dirname, '/Purchase Order Template (Raw Materials).xlsx');
        const outputPath = outputFile; // path.join(__dirname, `/POExportToPDF${extend}`);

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

const UploadFile = async (request, response) => {
    // console.log(request.body);
    // console.log(request.files)
    try {
        // const uploadFile = require("./upload.middleware");

        // await uploadFile(request, response);
        let originalFilename = '';
        if (request.files === undefined) {
            console.log('no files uploaded');
        } else {
            originalFilename = request.files[0].originalname;
        }
        const params = request.body;
        const path = require('path');
        const fs = require('fs');

        const newFileName = path.join(__dirname, `/purchaseorders/pofiles/${request.body.txnId + '.' + request.body.fileType}`);
        const outputFileName = path.join(__dirname, `/purchaseorders/pofiles/${request.body.txnId + '.pdf'}`);
        fs.rename(path.join(__dirname, `/purchaseorders/pofiles/${originalFilename}`), newFileName, function (err) {
            if (err) {
                console.log(err);
            }
        });

        await ConvertToExcel(newFileName, outputFileName);
        response.json({ uploaded: 'uploaded' });
    } catch (err) {
        console.log(err);
    }
}

const UploadEmailAttachment = async (request, response) => {
    // console.log(request.body);
    // console.log(request.files)
    try {
        // const uploadFile = require("./upload.middleware");

        // await uploadFile(request, response);
        let originalFilename = '';
        if (request.files === undefined) {
            console.log('no files uploaded');
        } else {
            originalFilename = request.files[0].originalname;
        }

        const params = request.body;
        const path = require('path');
        const fs = require('fs');

        let subfolder = 'tempattachments';
        if (params.type === 'signature') {
            subfolder = 'purchaseorders/digital';
        }

        // if (params.type === 'confirmreceipt') {
        //     subfolder = 'tempattachments/confirmreceipt';
        // } else if (params.type === 'signature') {
        //     subfolder = 'purchaseorders/digital';
        // } else if (params.type !== 'composemail') {
        //     subfolder = 'tempattachments/customermessage';
        // }

        if (params.type !== 'signature') {
            const qry = `call purchasing.sp_purchase_order_email_upload_attachment(?,?,?,?,?)`;
            const qryParams = [request.body.new_file_uid, request.body.txnid, request.body.filename, request.body.extension, request.body.uploaded_by];
            await db.query(qry, qryParams);
        }
        const newFileName = path.join(__dirname, `/${subfolder}/${request.body.new_file_uid}.` + request.body.extension);
        await fs.promises.rename(path.join(__dirname, `/${subfolder}/${originalFilename}`), newFileName);
        if (params.type === 'signature') {
            const qry = `update archem_system.users set digital_signature_id = ? where user_id = ?`;
            const _filename = (request.body.new_file_uid + '.' + request.body.extension);
            await db.query(qry, [_filename, request.body.currentuser]);
        }

        response.json({ uploaded: 'uploaded' });
    } catch (err) {
        console.log(err);
    }
}

const GetPurchaseOrderDefaultEmailContent = async (request, response, next) => {
    try {
        const qry = `call purchasing.sp_purchase_order_get_default_email_content(?);`;
        const fs = require('fs');
        const res = await db.query(qry, [request.query.txnid]);
        const path = require('path');
        const _defaultDirectory = GetDefaultAttachmentsDirectory(request.query.txnid);
        const pathToPdf = path.join(_defaultDirectory.pofiles, `/external/${request.query.txnid}.pdf`);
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
            new_file_uid: request.query.txnid,
            extension: 'pdf',
            filename: _newFileName,
            name: `${_transtype.toUpperCase()}_${details.purchase_order_no}.pdf`,
            path: path.join(_defaultDirectory.pofiles, `/external/${request.query.txnid}.pdf`),
            percent: 0
        };
        externalAttachments.push(_fileAttachments);

        response.json({
            content: details.content, po_no: details.purchase_order_no, email: details.email, ship_to_email: details.ship_to_email, emailsubject: details.emailsubject, cc: details.cc,
            attachments_internal: internalAttachments, attachments_external: externalAttachments
        });
    } catch (error) {
        next(error);
        // if (error != null) response.status(500).json({ error: error.message });
    }
}

// const SendEmailToApprover = (txnId) => {
//     try {
//         const qry = `select from purchase_order_approvers`
//     } catch (error) {
//         if (error != null) response.status(500).json({ error: error.message });
//     }
// }

const ConfirmPurchaseOrderManually = async (request, response, next) => {
    try {
        const files = request.body.data.attachments;
        let attachments = [];
        const path = require('path');
        const { v4: uuidv4 } = require('uuid')
        const fs = require('fs');

        const token = uuidv4();
        const attachmentsDirectory = path.join(__dirname, `/purchaseorders/attachments/confirmreceipt/${token}`);
        if (files.length > 0) {
            fs.mkdirSync(attachmentsDirectory, { recursive: true });
        }

        const txnId = request.body.data.txnid;
        files.forEach(file => {
            if (file.new_file_uid !== txnId) {
                const old = path.join(__dirname, `/tempattachments/${file.new_file_uid}.${file.extension}`);
                const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
                const descriptiveFileName = file.filename + '.' + file.extension;

                fs.copyFileSync(old, newPath);
                attachments.push({ filename: descriptiveFileName, path: newPath });
            } else {
                const origPath = path.join(__dirname, `/purchaseorders/pofiles/${txnId}.${file.extension}`);
                const newPath = path.join(`${attachmentsDirectory}/${txnId}.${file.extension}`);
                fs.copyFileSync(origPath, newPath);
                attachments.push({ filename: file.name, path: newPath });
            }
        });

        const qry = `call purchasing.sp_purchase_order_acknowledge_order_manual(?,?,?,?,?)`;
        const res = await db.query(qry, [token, request.body.data.txnid, request.body.data.currentusername, request.body.data.comments, JSON.stringify(attachments)]);

        response.json('success');
    } catch (error) {
        next(error);
    }
}

function GetDefaultAttachmentsDirectory(txnid) {
    const path = require('path');

    const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    // const fs = require('fs');
    let _newtxnid = txnid.replace(/-/g, '');
    const attachmentsDirectory = path.join(__dirname, `/purchaseorders/attachments/sentmails/${_folderYearMonth}/${_newtxnid}`);
    const poFilesDirectory = path.join(__dirname, `/purchaseorders/pofiles/${_folderYearMonth}/${_newtxnid}`);
    const tempAttachments = path.join(__dirname, `/tempattachments`);



    return {
        attachments: attachmentsDirectory,
        pofiles: poFilesDirectory,
        tempattachments: tempAttachments
    }
}

const SendMail = async (txnId, poNo, to, cc, subject, content, sentBy, fileAttachments, approverUserId, pageType, isConfirmPO = false, poApproverId, messageId) => {
    const fs = require('fs');
    const files = fileAttachments;
    let attachments = [];
    const path = require('path');
    const { v4: uuidv4 } = require('uuid')
    const token = uuidv4();
    const tokenNormalized = token.replace(/-/g, '');
    // const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    const _generatedDefaultDirectory = GetDefaultAttachmentsDirectory(txnId);

    const attachmentsDirectory = _generatedDefaultDirectory.attachments; // path.join(__dirname, `/purchaseorders/attachments/sentmails/${_folderYearMonth}/${token}`);
    const poFilesDirectory = _generatedDefaultDirectory.pofiles;// path.join(__dirname, `/purchaseorders/pofiles/${_folderYearMonth + '/' + txnId}`);

    if (files.length > 0) {
        fs.mkdirSync(attachmentsDirectory, { recursive: true });
        fs.mkdirSync(poFilesDirectory, { recursive: true });
    }

    files.forEach(file => {
        const descriptiveFileName = file.filename + '.' + file.extension;
        attachments.push({ filename: descriptiveFileName, path: file.path });
        // let poFilesPath = '', sentMailFilesPath = '';
        // let _blnInTempFolder = true;
        // let old = path.join(__dirname, `/tempattachments/${file.new_file_uid}.${file.extension}`);

        // if (!fs.existsSync(old)) {
        //     old = path.join(__dirname, `${poFilesDirectory}/${file.new_file_uid}.${file.extension}`);
        //     _blnInTempFolder = false;
        // }

        // if (!fs.existsSync(old)) {
        //     throw new Error(`File not found ${file.filename + '.' + file.extension}`);
        // }        
        // // poFilesPath = old;
        // if (_blnInTempFolder) {
        //     const _newPath = path.join(__dirname, `${poFilesDirectory}/${file.new_file_uid}.${file.extension}`);
        //     poFilesPath = _newPath;
        //     fs.renameSync(old, _newPath);
        // }

        // const newPath = path.join(`${attachmentsDirectory}/${txnId}.${file.extension}`);
        // // sentMailFilesPath = newPath;
        // fs.copyFileSync(old, newPath);
        // attachments.push({ filename: file.name, path: newPath });

        // if (file.new_file_uid !== txnId) {
        //     let old = path.join(__dirname, `/tempattachments/${file.new_file_uid}.${file.extension}`);
        //     if (!fs.existsSync(old)) {
        //         old = path.join(__dirname, `/purchaseorders/pofiles/${txnId}/${file.new_file_uid}.${file.extension}`);
        //     }

        //     if (!fs.existsSync(old)) {
        //         throw new Error(`File not found ${file.filename + '.' + file.extension}`);
        //     }

        //     // if (!fs.existsSync(old)) {
        //     //     old = path.join(__dirname, `/tempattachments/confirmreceipt/${file.new_file_uid}.${file.extension}`);
        //     // }
        //     // if (!fs.existsSync(old)) {
        //     //     old = path.join(__dirname, `/tempattachments/customermessage/${file.new_file_uid}.${file.extension}`);
        //     // }
        //     // const old = path.join(__dirname, `/tempattachments/sendtocustomer/${file.new_file_uid}.${file.extension}`);
        //     const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
        //     const descriptiveFileName = file.filename + '.' + file.extension;

        //     fs.renameSync(old, newPath);
        //     attachments.push({ filename: descriptiveFileName, path: newPath });
        // } else {
        //     const origPath = path.join(__dirname, `/purchaseorders/pofiles/${txnId}.${file.extension}`);
        //     const newPath = path.join(`${attachmentsDirectory}/${txnId}.${file.extension}`);
        //     fs.copyFileSync(origPath, newPath);
        //     attachments.push({ filename: file.name, path: newPath });
        // }
    });

    // // const qry = `call purchasing.sp_purchase_order_send_mail(?,?,?,?,?,?,?,?,?)`;
    // // const qryParams = [token, txnId, to, cc, subject, content, JSON.stringify(attachments), sentBy, approverUserId];
    // // await db.query(qry, qryParams);
    // const token = res[0][0].token;

    const SendEmail = require('./purchaseorder.email');
    const _messageId = await SendEmail.PurchaseOrder('', to, cc, subject, content, attachments, poNo, tokenNormalized, (approverUserId !== ''), ((pageType === 'purchaseorder' || pageType === 'Purchase Order') ? 'Purchase Order' : 'Sales Order'), isConfirmPO, messageId);
    const qry = `call purchasing.sp_purchase_order_send_mail(?,?,?,?,?,?,?,?,?,?,?)`;
    const _msgid = _messageId.hasOwnProperty('messageId') ? _messageId.messageId : null;
    const qryParams = [token, txnId, to, cc, subject, content, JSON.stringify(attachments), sentBy, approverUserId, poApproverId, _msgid];
    try {
        await db.query(qry, qryParams);
        return _messageId;
    } catch (err) {
        console.log(err)
        return err.message;
    }

}

const SendEmailForPurchaseOrder = async (request, response) => {
    try {
        const params = request.body.data;
        const error = await SendMail(params.txnid, params.po_no, params.to, params.cc, params.subject, params.content, params.sent_by, params.attachments, '', params.pagetype, false, '', params.txnid);

        if (error !== true) {
            response.status(500).json({ error });
        } else {
            response.json({ emailsent: true });
        }
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const SendCustomerMessage = async (request, response, next) => {
    try {
        const fs = require('fs');
        const params = request.body;
        const files = params.attachments;
        let attachments = [];
        const path = require('path');
        // const { v4: uuidv4 } = require('uuid')
        const token = params.token;
        // const tokenNormalized = token.replace(/-/g, '');

        // const attachmentsDirectory = path.join(__dirname, `/purchaseorders/attachments/customermessage/${token}`);
        // if (files.length > 0) {
        //     fs.mkdirSync(attachmentsDirectory, { recursive: true });
        // }
        // files.forEach(file => {
        //     const old = path.join(__dirname, `/tempattachments/customermessage/${file.new_file_uid}.${file.extension}`);
        //     const newPath = path.join(`${attachmentsDirectory}/${file.new_file_uid}.${file.extension}`);
        //     const descriptiveFileName = file.filename + '.' + file.extension;

        //     fs.renameSync(old, newPath);
        //     attachments.push({filename: descriptiveFileName, path: newPath});

        // });

        const qryConfirm = `call purchasing.sp_purchase_order_confirm_receipt(?)`;
        const resConfirm = await db.query(qryConfirm, [params.txnid]);
        const _txnid = resConfirm[0][0].purchase_order_id;
        const _to = resConfirm[0][0].confirm_order_recipients;
        const _cc = resConfirm[0][0].confirm_order_cc;
        const _pagetype = resConfirm[0][0].pagetype;

        const qry = `insert into purchasing.purchase_order_customer_message (message_id, purchase_order_sent_mail_id, message, attachments) values (uuid_to_bin(?,1), uuid_to_bin(purchasing.uuid_of(?),1),?,?)`;
        const qryParams = [token, params.txnid, params.message, JSON.stringify(attachments)];
        await db.query(qry, qryParams);
        // const token = res[0][0].token;


        const qry2 = `select b.purchase_order_no
        from purchasing.purchase_order_sent_mails a
        inner join purchasing.purchase_order b on a.purchase_order_id = b.purchase_order_id
        where purchase_order_sent_mail_id = uuid_to_bin(purchasing.uuid_of(?),1)`;
        const resDetails = await db.query(qry2, [params.txnid])

        const SendEmail = require('./purchaseorder.email');
        const subject = 'Customer Message - ' + resDetails[0].purchase_order_no;
        // const error = await SendEmail.CustomerMessage('', 'reyes_michael_s@yahoo.com', '', subject, params.message, attachments, '', '');

        const _content = `Customer Message: ${params.message.trim().length === 0 ? "No message was entered by the vendor." : params.message}`;


        const error = await SendMail(_txnid, resDetails[0].purchase_order_no, _to, _cc, `Receipt Acknowledged - ${resDetails[0].purchase_order_no}`, _content, 'System', files, '', (_pagetype === 'purchaseorder' ? 'Purchase Order' : 'Sales order'), true);

        if (error.hasOwnProperty('error') === true) {
            throw new Error(error.error);
            // response.status(500).json(err.error);
        } else {
            response.json({ emailsent: true });
        }
    } catch (error) {
        next(error);
        // if (error != null) response.status(500).json({ error: error.message });
    }
}

const PurchaseOrderConfirmGetDetails = async (request, response) => {
    try {
        // const qry = `select b.purchase_order_no, a.date_confirmed
        // from purchasing.purchase_order_sent_mails a
        // inner join purchasing.purchase_order b on a.purchase_order_id = b.purchase_order_id
        // WHERE a.purchase_order_sent_mail_id = UUID_TO_BIN(purchasing.uuid_of(?),1)
        // `;

        const qry = `call purchasing.sp_purchase_order_acknowledge_order(?)`;
        const res = await db.query(qry, [request.query.token]);
        response.json({ details: res[0][0] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }

}

const POConfirmGetPdf = async (request, response) => {
    try {
        const path = require('path');
        const poid = request.query.txnid;
        const extension = request.query.type === 'excel' ? '.xlsx' : '.pdf';
        // const file = path.join(__dirname, `/purchaseorders/${poid + extension}`);
        const file = path.join(__dirname, '/purchaseorders/faf181fd-47a9-11ec-9bd3-00059a3c7a00.pdf');
        response.download(file, function (err) {
            console.log(err);
        })
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const PurchaseOrderGetGridDefaults = async (request, response) => {
    try {
        const _transactiontype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
        const qry = `select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = '${_transactiontype}';
        select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = '${_transactiontype}';
        select bin_to_uuid(grid_defaults_id, 1) as commentsid, booking_note, description as comments, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = '${_transactiontype}';
        select bin_to_uuid(grid_defaults_id, 1) as othersid, booking_note, description as other_instructions, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = '${_transactiontype}';
        `;
        const res = await db.query(qry);
        response.json({ quantity: res[0], quality: res[1], comments: res[2], instructions: res[3] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const GetLogsHistory = async (request, response) => {
    try {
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

        const res = await db.query(qry, [request.query.txnid]);
        response.json({ logs: res });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const GetIdFromMailId = async (request, response, next) => {
    try {
        const qry = `select BIN_TO_UUID(sm.purchase_order_id,1) as purchase_order_id, po.purchase_order_no, app.first_approver_user_ids, app.total_pending_approval
        from purchasing.purchase_order_sent_mails sm
        inner join purchasing.purchase_order po on sm.purchase_order_id = po.purchase_order_id
        LEFT JOIN
        (
            select a.purchase_order_id, count(*) as total_pending_approval, b.first_approver_user_ids, b.first_approvers
            from purchasing.purchase_order_approvers a
            inner join
            (
                -- get first approval id
                SELECT
                    x.purchase_order_id, concat_ws(';',approver_user_id, alternate_approver_user_id) as first_approver_user_ids, concat_ws(' / ', u.full_name, au.full_name) as first_approvers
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
                WHERE x.date_approved is null
            ) b on a.purchase_order_id = b.purchase_order_id
            where date_approved is null
            group by a.purchase_order_id
        ) app on app.purchase_order_id = sm.purchase_order_id
        where sm.purchase_order_sent_mail_id = UUID_TO_BIN(?,1);
        `;

        const res = await db.query(qry, [request.query.txnid]);
        response.json({ id: res[0].purchase_order_id, approvers: res[0].first_approver_user_ids, pendingapprovals: res[0].total_pending_approval, purchase_order_no: res[0].purchase_order_no });
    } catch (error) {
        // if (error != null) response.status(500).json({ error: error.message });
        next(error);
    }
}


const DownloadAttachment = async (request, response, next) => {
    try {
        const path = require('path');
        const poid = request.query.txnid;
        const extension = request.query.extension;
        const new_file_uid = request.query.new_file_uid;

        const _defaultDirectory = GetDefaultAttachmentsDirectory(poid);
        const internalFolder = path.join(_defaultDirectory.pofiles, `/internal/`);
        const externalFolder = path.join(_defaultDirectory.pofiles, `/external/`);
        const tempApprovePOSO = path.join(_defaultDirectory.tempattachments, '/approveposo/');

        const fileName = `${new_file_uid + '.' + extension}`;

        const fs = require('fs');
        let fileFullPathToDownload = '';
        if (fs.existsSync(path.join(internalFolder, fileName))) {
            fileFullPathToDownload = path.join(internalFolder, fileName);

        } else if (fs.existsSync(path.join(externalFolder, fileName))) {
            fileFullPathToDownload = path.join(externalFolder, fileName);

        } else if (fs.existsSync(path.join(tempApprovePOSO, fileName))) {
            fileFullPathToDownload = path.join(tempApprovePOSO, fileName);

        } else {
            throw new Error('File not found.');
        }

        if (fileFullPathToDownload !== '') {
            response.download(fileFullPathToDownload, function (err) { if (err) { console.log(err); } });
        }

        // if (fs.existsSync(sentAttachmentFile)) {
        //     response.download(sentAttachmentFile, function(err) { if (err) { console.log(err); }});
        // } else if (fs.existsSync(tempAttachmentFile)) {
        //     response.download(tempAttachmentFile, function(err) { if (err) { console.log(err); }});
        // } else if (fs.existsSync(poFiles)) {
        //     response.download(poFiles, function(err) { if (err) { console.log(err); }});
        // } else if (fs.existsSync(tempConfirmAttachmentFolder)) {
        //     response.download(tempConfirmAttachmentFolder, function(err) { if (err) { console.log(err); }});
        // } else {
        //     response.send('file not found');
        // }
    } catch (error) {
        next(error);
        // if (error != null) response.status(500).json({ error: error.message });
    }
}

const DownloadActivityLogAttachment = async (request, response) => {
    try {
        const path = request.query.path;

        const fs = require('fs');
        if (fs.existsSync(path)) {
            response.download(path, function (err) { if (err) { console.log(err); } });
        } else {
            response.send('file not found');
        }
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const ApprovePurchaseOrder = async (request, response, next) => {
    try {
        const params = request.body;
        // const sendmail = request.body.sendmail;
        let nextStatus = 'Approved - To Send Mail';
        let emailSent = false;

        const path = require('path');
        const fs = require('fs');
        const _defaultDirectory = GetDefaultAttachmentsDirectory(params.txnid);
        const _signedPdfInTempFolder = path.join(__dirname, '/tempattachments/approveposo/', (params.txnid + params.approvebyuser.replace(' ', '_') + '.pdf'));
        if (fs.existsSync(_signedPdfInTempFolder)) {
            const _signedPdfMainFolder = path.join(_defaultDirectory.pofiles, '/external/', (params.txnid) + '.pdf');
            await fs.promises.copyFile(_signedPdfInTempFolder, _signedPdfMainFolder);
        } else {
            throw new Error('The signed PDF could not be found. Please refresh the page to regenerate the signed PDF.');
        }

        const qryApprove = `call purchasing.sp_approve_po_and_send(?,?)`;
        await db.query(qryApprove, [params.txnid, params.approvebyuser]);

        if (params.sendmail === true) {
            const messageId = params.txnid;
            const err = await SendMail(params.txnid, params.po_no, params.to, params.cc, params.subject, params.content, params.sent_by, params.attachments, '', (params.pagetype === 'purchaseorder' ? 'Purchase Order' : 'Sales Order'), false, messageId);

            if (err.hasOwnProperty('error') === true) {
                throw new Error(err.error);
                // response.status(500).json(err.error);
            } else {
                emailSent = true;
                nextStatus = 'For Supplier Acknowledgement';
            }
        }

        const qry = `select status_id into @statusid from purchasing.master_purchase_order_status where lower(status_name) = lower(?);
                    update purchasing.purchase_order set status_id = @statusid where purchase_order_id = uuid_to_bin(?,1);
                    `;
        const res = await db.query(qry, [nextStatus, params.txnid]);
        response.json({ emailsent: emailSent });
        // next();
    } catch (error) {
        // if (error != null) response.status(500).json({ error: error.message });
        next(error);
    }
}

const GetSettings = async (request, response, next) => {
    try {
        const qry = `call purchasing.sp_maintenance_get_settings()`;

        const res = await db.query(qry);
        response.json(res[0][0]);
    } catch (error) {
        next(error);
    }
}

const GetFieldMappings = async (request, response, next) => {
    try {

        const qry = `select field_id, upper(field_name) as field_name from purchasing.purchase_order_field_mappings where is_purchase = ? order by field_name`;

        const res = await db.query(qry, [request.query.type === 'purchaseorder']);
        response.json(res);
    } catch (error) {
        next(error);
    }
}

const GetNonRawJobOrderApprovers = async (request, response, next) => {
    try {
        const { type } = request.query;
        const qry = `
        select
            bin_to_uuid(purchase_order_approver_id, 1) as purchase_order_approver_id, approver_user_id, approver_order, u.full_name, u.email,
            altu.full_name as alternative_approver, altu.email as alternative_email
        from purchasing.master_purchase_order_approvers app
        inner join archem_system.users u on app.approver_user_id = u.user_id
        LEFT join archem_system.users altu on app.alternate_approver_user_id = altu.user_id
        inner join purchasing.master_purchase_order_type pot on pot.purchase_order_type_id = app.purchase_order_type_id
        where pot.purchase_order_type = 'Non-Raw Materials' and is_purchase = ${type === 'purchaseorder'}
        union all
        select concat(uuid(), '12'), '', null, '','','','';

        select
            bin_to_uuid(purchase_order_approver_id, 1) as purchase_order_approver_id, approver_user_id, approver_order, u.full_name, u.email,
            altu.full_name as alternative_approver, altu.email as alternative_email
        from purchasing.master_purchase_order_approvers app
        inner join archem_system.users u on app.approver_user_id = u.user_id
        LEFT join archem_system.users altu on app.alternate_approver_user_id = altu.user_id
        inner join purchasing.master_purchase_order_type pot on pot.purchase_order_type_id = app.purchase_order_type_id
        where pot.purchase_order_type = 'Job Order' and is_purchase = ${type === 'purchaseorder'}
        union all
        select concat(uuid(), '12'), '', null, '','','','';

        select
            bin_to_uuid(purchase_order_approver_id, 1) as purchase_order_approver_id, approver_user_id, approver_order, u.full_name, u.email,
            altu.full_name as alternative_approver, altu.email as alternative_email
        from purchasing.master_purchase_order_approvers app
        inner join archem_system.users u on app.approver_user_id = u.user_id
        LEFT join archem_system.users altu on app.alternate_approver_user_id = altu.user_id
        inner join purchasing.master_purchase_order_type pot on pot.purchase_order_type_id = app.purchase_order_type_id
        where pot.purchase_order_type = 'Raw Materials' and is_purchase = ${type === 'purchaseorder'}
        union all
        select concat(uuid(), '12'), '', null, '','','','';
        select user_id, full_name, email from archem_system.users where email is not null and email <>'' and is_cancelled = false order by full_name;`;

        const tbl = await db.query(qry);
        response.json({ nonrawmaterials: tbl[0], joborder: tbl[1], approvers: tbl[3], rawmaterials: tbl[2] });
    } catch (err) {
        next(err);
    }
}

const SaveMaintenanceLists = async (request, response, next) => {
    let conn = null;
    try {
        const params = request.body;
        const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';
        const listTables = [
            { tableName: 'purchasing.master_shipping_terms', grid: params.main_shipping_terms, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_terms_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_shipping_payment_terms', grid: params.main_shipping_payment_terms, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_payment_terms_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_shipping_method', grid: params.main_shipping_method, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_method_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_tax_rates', grid: params.main_tax_rates, is_insert: false, deleteoldrecords: false, cancelallrecords: true, additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }], identityField: 'tax_rate_id' },
        ]

        conn = await db.GetConnectionForTransaction();
        await conn.beginTransaction();

        const _save = await SaveMaintenanceTableList(conn, listTables, next, _transactiontype, -1);
        if (_save) {
            await conn.commit();
            await conn.release();
            await db.ReleaseConnectionForTransaction();
            response.json(true);
        }
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
    }
}

const SaveMaintenanceApprovers = async (request, response, next) => {
    let conn = null;
    try {
        const params = request.body;
        const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';

        conn = await db.GetConnectionForTransaction();
        await conn.beginTransaction();

        await conn.query('delete from purchasing.master_purchase_order_approvers where is_purchase = ?', [_transactiontype === 'PO' ? true : false]);
        for (let i = 0, t = params.job_order_approvers.length; i < t; i++) {
            const _approver = params.job_order_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Job Order', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        for (let i = 0, t = params.non_raw_approvers.length; i < t; i++) {
            const _approver = params.non_raw_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Non-Raw Materials', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        for (let i = 0, t = params.raw_approvers.length; i < t; i++) {
            const _approver = params.raw_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Raw Materials', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        await conn.commit();
        await conn.release();
        await db.ReleaseConnectionForTransaction();
        response.json(true);
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
    }
}

const GetSuppliersForNonRawMatsDetails = async (request, response, next) => {
    try {
        const qry = `SELECT
                    supplier_id,
                    supplier_name,
                    address,
                    tin,
                    representative,
                    phone,
                    email,
                    is_no_email,
                    entered_by,
                    date_entered     
                FROM purchasing.suppliers_nonraw
                WHERE supplier_id = ?`;
        const res = await db.query(qry, [request.query.supplier_id]);
        response.json(res[0]);
    } catch (err) {
        next(err);
    }
}

const GetAllSuppliersForNonRawMats = async (request, response, next) => {
    try {
        const qry = `SELECT
                    supplier_id,
                    supplier_name,
                    address,
                    tin,
                    representative,
                    phone,
                    email,
                    is_no_email,
                    entered_by,
                    date_entered     
                FROM purchasing.suppliers_nonraw
                WHERE is_cancelled = false
                ORDER BY supplier_name`;
        const res = await db.query(qry);
        response.json(res);
    } catch (err) {
        next(err);
    }
}

const SaveSupplierNonRawMats = async (request, response, next) => {
    let conn = null;
    try {
        const params = request.body;
        const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';

        conn = await db.GetConnectionForTransaction();
        const qry = `replace into purchasing.suppliers_nonraw set supplier_id = ?, supplier_name=?, address=?, tin=?, representative=?, phone=?, email=?, is_no_email=?, entered_by=?;`;
        const _supplierid = params.supplier_id;
        const qryParams = [_supplierid === -1 ? null : _supplierid, params.name, params.address, params.tin, params.representative, params.phone, params.email, params.noemail, params.entered_by];
        await conn.query(qry, qryParams);
        // if (_supplierid !== -1) {
        // await conn.query(`delete from purchasing.master_product_mappings where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
        // for (let i =0, t=params.mapping_product.length; i<t; i++) {
        //     const qryProductMap = `insert into purchasing.master_product_mappings SET transaction_type =?, supplier_customer_id=?, product_id=?`;
        //     await conn.query(qryProductMap, [_transactiontype, _supplierid, params.mapping_product[i]]);
        // }

        await conn.query(`delete from purchasing.master_other_terms where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
        await conn.query(`delete from purchasing.master_documents_required where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);

        await conn.query(`INSERT INTO purchasing.master_other_terms SET transaction_type = ?, supplier_customer_id = ?, other_terms = ?`, [_transactiontype, _supplierid, params.other_terms]);
        await conn.query(`INSERT INTO purchasing.master_documents_required SET transaction_type = ?, supplier_customer_id = ?, documents_required = ?`, [_transactiontype, _supplierid, params.documents_required]);

        const listTables = [
            { tableName: 'purchasing.master_currency_mappings', grid: params.mapping_currency, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'currency_id', function: 'uuid_to_bin' }], excludeFields: ['currency_symbol', 'currency_symbol_description'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            { tableName: 'purchasing.master_shipping_method_mappings', grid: params.mapping_shipping_method, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_method_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_method'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            { tableName: 'purchasing.master_shipping_payment_terms_mappings', grid: params.mapping_shipping_payment_terms, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_payment_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_payment_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            { tableName: 'purchasing.master_shipping_terms_mappings', grid: params.mapping_shipping_terms, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            { tableName: 'purchasing.master_tax_rates_mappings', grid: params.mapping_tax_rates, is_insert: true, deleteoldrecords: true, cancelallrecords: false, excludeFields: ['tax_rate_name', 'tax_rate_value'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
        ];

        const _saveList = await SaveMaintenanceTableList(conn, listTables, next, _transactiontype, _supplierid);
        if (_saveList !== true) {
            return;
        }

        const tables = [
            { typeOfData: 'COM', grid: params.comments, excludeFields: ['commentsid'] },
            { typeOfData: 'QLY', grid: params.quality, excludeFields: ['quality_id'] },
            { typeOfData: 'QTY', grid: params.quantity, excludeFields: ['quantity_id'] },
            { typeOfData: 'INS', grid: params.instructions, excludeFields: ['othersid'] },
        ];

        for (let ctr = 0, total = tables.length; ctr < total; ctr++) {
            const table = tables[ctr];
            await conn.query(`delete from purchasing.purchase_order_grid_defaults WHERE transaction_type = ? and type_of_data = ? and supplier_customer_id = ?`, [_transactiontype, table.typeOfData, _supplierid]);
            const grid = table.grid;

            for (let i = 0, j = grid.length; i < j; i++) {
                let fields = [], fieldValues = [];
                fields.push('transaction_type = ?');
                fieldValues.push(_transactiontype);

                fields.push('type_of_data = ?');
                fieldValues.push(table.typeOfData);

                fields.push('supplier_customer_id = ?');
                fieldValues.push(_supplierid);
                for (const key in grid[i]) {
                    if (table.excludeFields.indexOf(key) === -1 && grid[i].hasOwnProperty(key)) {
                        fields.push(key + ' = ?');
                        fieldValues.push(grid[i][key]);
                    }
                }

                //(transaction_type, type_of_data, booking_note, description, unit, quantity, unit_price, total)
                const qryComments = `insert into purchasing.purchase_order_grid_defaults SET ` + fields.filter(Boolean).join(', ') + ';';
                await conn.query(qryComments, fieldValues);
            }
        }
        // }

        await conn.beginTransaction();
        await conn.commit();
        await conn.release();
        await db.ReleaseConnectionForTransaction();
        response.json(true);
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
    }
}

const SaveSupplierSettingsRawMats = async (request, response, next) => {
    let conn = null;
    try {
        const params = request.body;
        const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';

        conn = await db.GetConnectionForTransaction();
        await conn.beginTransaction();

        let qry = `update purchasing.settings set settings_value = ? 
                    where settings_name = '${params.transactiontype === 'purchaseorder' ? 'purchase_order_prefix' : 'sales_order_prefix'}';`;

        await conn.query(qry, [params.prefix]);
        const _supplierid = params.supplier_id;
        if (_supplierid !== -1) {
            await conn.query(`delete from purchasing.master_product_mappings where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
            for (let i = 0, t = params.mapping_product.length; i < t; i++) {
                const qryProductMap = `insert into purchasing.master_product_mappings SET transaction_type =?, supplier_customer_id=?, product_id=?`;
                await conn.query(qryProductMap, [_transactiontype, _supplierid, params.mapping_product[i]]);
            }

            await conn.query(`delete from purchasing.master_other_terms where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
            await conn.query(`delete from purchasing.master_documents_required where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);

            await conn.query(`INSERT INTO purchasing.master_other_terms SET transaction_type = ?, supplier_customer_id = ?, other_terms = ?`, [_transactiontype, _supplierid, params.other_terms]);
            await conn.query(`INSERT INTO purchasing.master_documents_required SET transaction_type = ?, supplier_customer_id = ?, documents_required = ?`, [_transactiontype, _supplierid, params.documents_required]);

            const listTables = [
                { tableName: 'purchasing.master_currency_mappings', grid: params.mapping_currency, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'currency_id', function: 'uuid_to_bin' }], excludeFields: ['currency_symbol', 'currency_symbol_description'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_method_mappings', grid: params.mapping_shipping_method, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_method_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_method'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_payment_terms_mappings', grid: params.mapping_shipping_payment_terms, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_payment_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_payment_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_terms_mappings', grid: params.mapping_shipping_terms, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_tax_rates_mappings', grid: params.mapping_tax_rates, is_insert: true, deleteoldrecords: true, cancelallrecords: false, excludeFields: ['tax_rate_name', 'tax_rate_value'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            ];

            const _saveList = await SaveMaintenanceTableList(conn, listTables, next, _transactiontype, _supplierid);
            if (_saveList !== true) {
                return;
            }

            const tables = [
                { typeOfData: 'COM', grid: params.comments, excludeFields: ['commentsid'] },
                { typeOfData: 'QLY', grid: params.quality, excludeFields: ['quality_id'] },
                { typeOfData: 'QTY', grid: params.quantity, excludeFields: ['quantity_id'] },
                { typeOfData: 'INS', grid: params.instructions, excludeFields: ['othersid'] },
            ];

            for (let ctr = 0, total = tables.length; ctr < total; ctr++) {
                const table = tables[ctr];
                await conn.query(`delete from purchasing.purchase_order_grid_defaults WHERE transaction_type = ? and type_of_data = ? and supplier_customer_id = ?`, [_transactiontype, table.typeOfData, _supplierid]);
                const grid = table.grid;

                for (let i = 0, j = grid.length; i < j; i++) {
                    let fields = [], fieldValues = [];
                    fields.push('transaction_type = ?');
                    fieldValues.push(_transactiontype);

                    fields.push('type_of_data = ?');
                    fieldValues.push(table.typeOfData);

                    fields.push('supplier_customer_id = ?');
                    fieldValues.push(_supplierid);
                    for (const key in grid[i]) {
                        if (table.excludeFields.indexOf(key) === -1 && grid[i].hasOwnProperty(key)) {
                            fields.push(key + ' = ?');
                            fieldValues.push(grid[i][key]);
                        }
                    }

                    //(transaction_type, type_of_data, booking_note, description, unit, quantity, unit_price, total)
                    const qryComments = `insert into purchasing.purchase_order_grid_defaults SET ` + fields.filter(Boolean).join(', ') + ';';
                    await conn.query(qryComments, fieldValues);
                }
            }
        }
        await conn.commit();
        await conn.release();
        await db.ReleaseConnectionForTransaction();
        response.json(true);
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
    }
}

const SaveMaintenance = async (request, response, next) => {
    let conn = null;

    try {
        const params = request.body;
        const _transactiontype = params.transactiontype === 'purchaseorder' ? 'PO' : 'SO';
        conn = await db.GetConnectionForTransaction();
        await conn.beginTransaction();

        const _supplierid = params.settings.supplier_id;
        let qrySettings = '';
        if (params.transactiontype === 'purchaseorder') {
            qrySettings = `
            update purchasing.settings set settings_value = ? where settings_name = 'purchase_order_prefix';
            update purchasing.settings set settings_value = ? where settings_name = 'po_for_approval_mail_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'po_for_approval_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'send_po_by_email_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'send_po_by_email_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'send_po_by_email';
            update purchasing.settings set settings_value = ? where settings_name = 'po_for_approval_body';

            update purchasing.settings set settings_value = ? where settings_name = 'po_email_reminder_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'po_email_reminder_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'po_email_reminder';
            
            `;
            await conn.query(qrySettings, [
                params.settings.purchase_order_prefix,
                params.mailsettings.po_for_approval_mail_cc,
                params.mailsettings.po_for_approval_subject,
                params.mailsettings.send_po_by_email_cc,
                params.mailsettings.send_po_by_email_subject,
                params.supplier_mail_body,
                params.approver_mail_body,
                params.mailsettings.po_email_reminder_cc,
                params.mailsettings.po_email_reminder_subject,
                params.reminder_mail_body,

            ]);
        } else {
            qrySettings = `
            update purchasing.settings set settings_value = ? where settings_name = 'sales_order_prefix';
            update purchasing.settings set settings_value = ? where settings_name = 'so_for_approval_mail_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'so_for_approval_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'send_so_by_email_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'send_so_by_email_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'send_so_by_email';
            update purchasing.settings set settings_value = ? where settings_name = 'so_for_approval_body';
            
            update purchasing.settings set settings_value = ? where settings_name = 'so_email_reminder_cc';
            update purchasing.settings set settings_value = ? where settings_name = 'so_email_reminder_subject';
            update purchasing.settings set settings_value = ? where settings_name = 'so_email_reminder';
            `;

            await conn.query(qrySettings, [
                params.settings.sales_order_prefix,
                params.mailsettings.so_for_approval_mail_cc,
                params.mailsettings.so_for_approval_subject,
                params.mailsettings.send_so_by_email_cc,
                params.mailsettings.send_so_by_email_subject,
                params.supplier_mail_body,
                params.approver_mail_body,
                params.mailsettings.so_email_reminder_cc,
                params.mailsettings.so_email_reminder_subject,
                params.reminder_mail_body,]);
        }

        await conn.query('delete from purchasing.master_purchase_order_approvers where is_purchase = ?', [_transactiontype === 'PO' ? true : false]);
        for (let i = 0, t = params.job_order_approvers.length; i < t; i++) {
            const _approver = params.job_order_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Job Order', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        for (let i = 0, t = params.non_raw_approvers.length; i < t; i++) {
            const _approver = params.non_raw_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Non-Raw Materials', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        for (let i = 0, t = params.raw_approvers.length; i < t; i++) {
            const _approver = params.raw_approvers[i];
            const qryApprover = `call purchasing.sp_maintenance_save_nonraw_jo_approvers(?,?,?,?,?)`;
            await conn.query(qryApprover, ['Raw Materials', _transactiontype, _approver.full_name, _approver.alternative_approver, i + 1]);
        }

        const listTables = [
            { tableName: 'purchasing.master_shipping_terms', grid: params.main_shipping_terms, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_terms_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_shipping_payment_terms', grid: params.main_shipping_payment_terms, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_payment_terms_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_shipping_method', grid: params.main_shipping_method, is_insert: false, deleteoldrecords: false, cancelallrecords: true, dbfunction: [{ field: 'shipping_method_id', function: 'uuid_to_bin' }], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }] },
            { tableName: 'purchasing.master_tax_rates', grid: params.main_tax_rates, is_insert: false, deleteoldrecords: false, cancelallrecords: true, additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }], identityField: 'tax_rate_id' },
        ]

        const _save = await SaveMaintenanceTableList(conn, listTables, next, _transactiontype, -1);
        if (!_save) { return; }
        if (_supplierid !== -1) {
            await conn.query(`delete from purchasing.master_product_mappings where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
            for (let i = 0, t = params.productmapping.length; i < t; i++) {
                const qryProductMap = `insert into purchasing.master_product_mappings SET transaction_type =?, supplier_customer_id=?, product_id=?`;
                await conn.query(qryProductMap, [_transactiontype, _supplierid, params.productmapping[i]]);
            }

            await conn.query(`delete from purchasing.master_other_terms where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);
            await conn.query(`delete from purchasing.master_documents_required where transaction_type = ? and supplier_customer_id = ?`, [_transactiontype, _supplierid]);

            await conn.query(`INSERT INTO purchasing.master_other_terms SET transaction_type = ?, supplier_customer_id = ?, other_terms = ?`, [_transactiontype, _supplierid, params.otherterms]);
            await conn.query(`INSERT INTO purchasing.master_documents_required SET transaction_type = ?, supplier_customer_id = ?, documents_required = ?`, [_transactiontype, _supplierid, params.documentsrequired]);

            const listTables = [
                { tableName: 'purchasing.master_currency_mappings', grid: params.currencymapping, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'currency_id', function: 'uuid_to_bin' }], excludeFields: ['currency_symbol', 'currency_symbol_description'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_method_mappings', grid: params.shipping_method_mapping, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_method_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_method'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_payment_terms_mappings', grid: params.shipping_payment_terms_mapping, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_payment_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_payment_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_shipping_terms_mappings', grid: params.shipping_terms_mapping, is_insert: true, deleteoldrecords: true, cancelallrecords: false, dbfunction: [{ field: 'shipping_terms_id', function: 'uuid_to_bin' }], excludeFields: ['shipping_terms'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
                { tableName: 'purchasing.master_tax_rates_mappings', grid: params.taxmapping, is_insert: true, deleteoldrecords: true, cancelallrecords: false, excludeFields: ['tax_rate_name', 'tax_rate_value'], additionalFieldValues: [{ fieldName: 'transaction_type', fieldValue: _transactiontype }, { fieldName: 'supplier_customer_id', fieldValue: _supplierid }] },
            ];

            const _saveList = await SaveMaintenanceTableList(conn, listTables, next, _transactiontype, _supplierid);
            if (_saveList !== true) {
                return;
            }

            const tables = [
                { typeOfData: 'COM', grid: params.comments, excludeFields: ['commentsid'] },
                { typeOfData: 'QLY', grid: params.quality, excludeFields: ['quality_id'] },
                { typeOfData: 'QTY', grid: params.quantity, excludeFields: ['quantity_id'] },
                { typeOfData: 'INS', grid: params.instructions, excludeFields: ['othersid'] },
            ];

            for (let ctr = 0, total = tables.length; ctr < total; ctr++) {
                const table = tables[ctr];
                await conn.query(`delete from purchasing.purchase_order_grid_defaults WHERE transaction_type = ? and type_of_data = ? and supplier_customer_id = ?`, [_transactiontype, table.typeOfData, _supplierid]);
                const grid = table.grid;

                for (let i = 0, j = grid.length; i < j; i++) {
                    let fields = [], fieldValues = [];
                    fields.push('transaction_type = ?');
                    fieldValues.push(_transactiontype);

                    fields.push('type_of_data = ?');
                    fieldValues.push(table.typeOfData);

                    fields.push('supplier_customer_id = ?');
                    fieldValues.push(_supplierid);
                    for (const key in grid[i]) {
                        if (table.excludeFields.indexOf(key) === -1 && grid[i].hasOwnProperty(key)) {
                            fields.push(key + ' = ?');
                            fieldValues.push(grid[i][key]);
                        }
                    }

                    //(transaction_type, type_of_data, booking_note, description, unit, quantity, unit_price, total)
                    const qryComments = `insert into purchasing.purchase_order_grid_defaults SET ` + fields.filter(Boolean).join(', ') + ';';
                    await conn.query(qryComments, fieldValues);
                }
            }
        }

        await conn.commit();
        await conn.release();
        await db.ReleaseConnectionForTransaction();
        response.json(true);
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
    }
}

const SaveMaintenanceTableList = async (conn, listTables, next, _transactiontype, _supplierid) => {
    try {
        for (let ctr = 0, total = listTables.length; ctr < total; ctr++) {
            const table = listTables[ctr];
            const grid = table.grid;
            const additionalFieldValues = table.additionalFieldValues;

            if (table.deleteoldrecords) {
                await conn.query(`delete from ${table.tableName} where transaction_type = ? and supplier_customer_id = ?;`, [_transactiontype, _supplierid]);
            }
            if (table.cancelallrecords) {
                await conn.query(`update ${table.tableName} set is_cancelled = true where transaction_type=?;`, [_transactiontype]);
            }

            for (let i = 0, j = grid.length; i < j; i++) {
                let fields = [], fieldValues = [];
                if (additionalFieldValues) {
                    for (let x = 0, y = additionalFieldValues.length; x < y; x++) {
                        fields.push(additionalFieldValues[x].fieldName + ' = ?');
                        fieldValues.push(additionalFieldValues[x].fieldValue);
                    }
                }

                for (const key in grid[i]) {
                    if (table.hasOwnProperty('identityField') && table.identityField === key) {
                        fields.push(key + ' = ?');
                        const { validate: uuidValidate } = require('uuid')
                        if (uuidValidate(grid[i][key])) {
                            fieldValues.push(null);
                        } else {
                            fieldValues.push(grid[i][key]);
                        }

                    } else if ((table.hasOwnProperty('excludeFields') === false || (table.hasOwnProperty('excludeFields') && table.excludeFields.indexOf(key) === -1)) && grid[i].hasOwnProperty(key)) {
                        const _dbfunc = table.dbfunction ? table.dbfunction.find(f => f.field === key) : undefined;
                        if (_dbfunc && _dbfunc.function === 'uuid_to_bin') {
                            fields.push(key + ' = uuid_to_bin(?,1)');
                        } else {
                            fields.push(key + ' = ?');

                        }
                        fieldValues.push(grid[i][key]);
                    }
                }

                const qryComments = `${table.is_insert ? 'insert' : 'replace'} into ${table.tableName} SET ` + fields.filter(Boolean).join(', ') + ';';
                await conn.query(qryComments, fieldValues);
            }
        }
        return true;
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        await db.ReleaseConnectionForTransaction();
        next(err);
        return false;
    }
}

const MaintenanceGetGridDefaults = async (request, response) => {

    try {
        let transtype = request.query.transtype === 'purchaseorder' ? 'PO' : 'SO';
        const qry = `select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = '${transtype}';
        select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = '${transtype}';
        select bin_to_uuid(grid_defaults_id, 1) as commentsid, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = '${transtype}';
        select bin_to_uuid(grid_defaults_id, 1) as othersid, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = '${transtype}';
        select product_id, name, description, true as is_mapped from logistics.products where is_cancelled = false order by description;
        `;
        const res = await db.query(qry);
        response.json({ quantity: res[0], quality: res[1], comments: res[2], instructions: res[3], productmapping: res[4] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }

}

const GetListTables = async (request, response) => {
    try {
        const _transactiontype = request.query.transtype === 'purchaseorder' ? 'PO' : 'SO';
        const qry = `select BIN_TO_UUID(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = '${_transactiontype}'  UNION ALL SELECT UUID(), '';
        select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = '${_transactiontype}' UNION ALL SELECT UUID(), '';
        select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = '${_transactiontype}' UNION ALL SELECT UUID(), '';
        `;
        const res = await db.query(qry);
        response.json({ shipping_terms: res[0], shipping_payment_terms: res[1], shipping_method: res[2] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const GetMailSettings = async (request, response, next) => {
    try {
        const { transactiontype, mailtype } = request.query;
        const qry = `call purchasing.sp_get_mail_settings(?,?)`;
        const res = await db.query(qry, [transactiontype, mailtype]);
        response.json(res[0][0]);
    } catch (err) {
        next(err);
    }
}

const SaveMailSettings = async (request, response, next) => {
    try {
        const params = request.body;
        const _type = params.transactiontype === 'purchaseorder' ? "po" : "so";
        const _mailtype = params.mailtype;

        const qry = `update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_raw_materials_cc';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_raw_materials_subject';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_raw_materials_body';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_non_raw_materials_cc';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_non_raw_materials_subject';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_non_raw_materials_body';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_job_order_cc';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_job_order_subject';
        update purchasing.settings set settings_value = ? where settings_name = '${_type}_mail_${_mailtype}_job_order_body';`;

        const qryParams = [
            params.raw_materials_cc,
            params.raw_materials_subject,
            params.raw_materials_body,
            params.non_raw_materials_cc,
            params.non_raw_materials_subject,
            params.non_raw_materials_body,
            params.job_order_cc,
            params.job_order_subject,
            params.job_order_body
        ]

        await db.query(qry, qryParams);
        response.json(true);
    } catch (err) {
        next(err);
    }
}

const GetMainListTables = async (request, response) => {
    try {
        const _transactiontype = request.query.transtype === 'purchaseorder' ? 'PO' : 'SO';
        const qry = `select BIN_TO_UUID(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = '${_transactiontype}' and is_cancelled = false UNION ALL SELECT UUID(), '';
        select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = '${_transactiontype}' and is_cancelled = false UNION ALL SELECT UUID(), '';
        select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = '${_transactiontype}'  and is_cancelled = false UNION ALL SELECT UUID(), '';
        select tax_rate_id, tax_rate_name, tax_rate_value from purchasing.master_tax_rates where transaction_type = '${_transactiontype}' and is_cancelled = false UNION ALL SELECT UUID(), '', null;
        `;
        const res = await db.query(qry);
        response.json({ shipping_terms: res[0], shipping_payment_terms: res[1], shipping_method: res[2], tax_rates: res[3] });
    } catch (error) {
        if (error != null) response.status(500).json({ error: error.message });
    }
}

const DisapprovePOSO = async (request, response, next) => {
    try {
        const params = request.body;
        const qry = `
                    insert into purchasing.purchase_order_history
                    SET purchase_order_id=uuid_to_bin(?,1), transaction_date=now(), transaction_by=?, transaction_description='Rejected', transaction_details=?;
                    update purchasing.purchase_order SET status_id = (select status_id from purchasing.master_purchase_order_status where status_name = 'Rejected - for Revision')
                     where purchase_order_id = uuid_to_bin(?, 1);
        `
        const qryParams = [params.txnid, params.disapproveby, 'Remarks: ' + params.remarks, params.txnid];
        await db.query(qry, qryParams);
        response.json(true);
    } catch (err) {
        next(err);
    }
}

const ApprovePoAndSend = async (request, response, next) => {
    try {
        const params = request.body;
        const qry = `call purchasing.sp_approve_po_and_send(?,?)`;
        const res = await db.query(qry, [params.txnid, params.approveby]);

        SendEmailToApprover(params.txnid, res[0][0].approver_user_id, res[0][0].approver_full_name, res[0][0].approver_email, params.pono, params.pageType, res[0][0].purchase_order_approver_id, JSON.parse(res[0][0].attachments_internal), JSON.parse(res[0][0].attachments_external));
        response.json(true);

    } catch (err) {
        next(err);
    }
}

const AttachmentVerified = async (request, response, next) => {
    try {
        const params = request.body;
        const qry = `call purchasing.sp_attachment_verified(?,?)`;
        const res = await db.query(qry, [params.txnid, params.verifiedby]);

        // SendEmailToApprover(params.txnid, res[0][0].approver_user_id, res[0][0].approver_full_name, res[0][0].approver_email, params.pono, params.pageType, res[0][0].purchase_order_approver_id );
        response.json(true);

    } catch (err) {
        next(err);
    }
}

const GetSettingsForSupplierForPO = async (request, response, next) => {
    try {
        const _transactiontype = request.query.pagetype === 'purchaseorder' ? 'PO' : 'SO';
        let _supplierid = request.query.supplierid;
        if (_supplierid === '' || _supplierid === null || _supplierid === undefined) {
            _supplierid = -1;
        }

        const qryLists = `
            select BIN_TO_UUID(a.shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms_mappings a inner join purchasing.master_shipping_terms b on a.shipping_terms_id = b.shipping_terms_id where a.transaction_type = '${_transactiontype}' and a.supplier_customer_id = ${_supplierid} and b.is_cancelled = false;
            select BIN_TO_UUID(a.shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms_mappings a inner join purchasing.master_shipping_payment_terms b on a.shipping_payment_terms_id = b.shipping_payment_terms_id where a.transaction_type = '${_transactiontype}' and a.supplier_customer_id = ${_supplierid} and b.is_cancelled = false;
            select BIN_TO_UUID(a.shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method_mappings a inner join purchasing.master_shipping_method b on a.shipping_method_id = b.shipping_method_id where a.transaction_type = '${_transactiontype}' and a.supplier_customer_id = ${_supplierid} and b.is_cancelled = false;`

        const qryGrids = `select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select bin_to_uuid(grid_defaults_id, 1) as commentsid, booking_note, description as comments, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select bin_to_uuid(grid_defaults_id, 1) as othersid, booking_note, description as other_instructions, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select prod.product_id, prod.name, prod.description from purchasing.master_product_mappings map inner join logistics.products prod on map.product_id = prod.product_id where map.transaction_type = '${_transactiontype}' and map.supplier_customer_id = ${_supplierid} and prod.is_cancelled= false order by description;
            `;

        const qryOtherTerms = `
            select other_terms from purchasing.master_other_terms where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select documents_required from purchasing.master_documents_required where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        `;

        const qryTaxCurrency = `
            select bin_to_uuid(a.currency_id,1) as currency_id, b.currency_symbol, concat_ws(' - ', b.currency_symbol, b.currency_symbol_description) as currency_description from purchasing.master_currency_mappings a inner join archem_system.master_currency b on a.currency_id = b.currency_id where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select a.tax_rate_id, b.tax_rate_name, b.tax_rate_value from purchasing.master_tax_rates_mappings a inner join purchasing.master_tax_rates b on a.tax_rate_id = b.tax_rate_id where a.transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        `;

        const res = await db.query(qryLists + qryGrids + qryOtherTerms + qryTaxCurrency);
        response.json({
            list_shipping_terms: res[0], list_shipping_payment_terms: res[1], list_shipping_method: res[2],
            grid_qty: res[3], grid_qly: res[4], grid_com: res[5], grid_ins: res[6], products: res[7],
            otherterms: res[8].length > 0 ? res[8][0].other_terms : '', documentsrequired: res[9].length > 0 ? res[9][0].documents_required : '',
            currencymapping: res[10], taxmapping: res[11]
        });
    } catch (err) {
        next(err);
    }
}

const GetSettingsForSupplier = async (request, response, next) => {
    try {
        const _transactiontype = request.query.maintenancetype === 'purchaseorder' ? 'PO' : 'SO';
        let _supplierid = request.query.supplierid;
        if (_supplierid === '' || _supplierid === null || _supplierid === undefined) {
            _supplierid = -1;
        }

        const qryLists = `
            select BIN_TO_UUID(shipping_terms_id,1) as shipping_terms_id, shipping_terms from purchasing.master_shipping_terms where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid} UNION ALL SELECT UUID(), '';
            select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms from purchasing.master_shipping_payment_terms where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid} UNION ALL SELECT UUID(), '';
            select BIN_TO_UUID(shipping_method_id,1) as shipping_method_id, shipping_method from purchasing.master_shipping_method where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid} UNION ALL SELECT UUID(), '';`

        const qryGrids = `
            select bin_to_uuid(grid_defaults_id, 1) as quantity_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QTY' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid}
            UNION ALL  SELECT concat(UUID(),'12'),null, null, null, null, null, null;
            select bin_to_uuid(grid_defaults_id, 1) as quality_id, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'QLY' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid}
            UNION ALL  SELECT concat(UUID(),'12'),null, null, null, null, null, null;
            select bin_to_uuid(grid_defaults_id, 1) as commentsid, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'COM' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid}
            UNION ALL
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            UNION ALL
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            limit 5;
            select bin_to_uuid(grid_defaults_id, 1) as othersid, booking_note, description, unit, quantity, unit_price, total from purchasing.purchase_order_grid_defaults where type_of_data = 'INS' and transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid}
            UNION ALL
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            UNION ALL
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            union all
            SELECT concat(UUID(),'12'),null, null, null, null, null, null 
            limit 6;
            select product_id from purchasing.master_product_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            `;

        const qryOtherTerms = `
            select other_terms from purchasing.master_other_terms where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select documents_required from purchasing.master_documents_required where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        `;

        const qryTaxCurrency = `
            select bin_to_uuid(currency_id,1) as currency_id from purchasing.master_currency_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
            select tax_rate_id from purchasing.master_tax_rates_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        `;

        const qryMappings = `
        select bin_to_uuid(shipping_method_id,1) as shipping_method_id from purchasing.master_shipping_method_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        select bin_to_uuid(shipping_payment_terms_id,1) as shipping_payment_terms_id from purchasing.master_shipping_payment_terms_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        select bin_to_uuid(shipping_terms_id,1) as shipping_terms_id from purchasing.master_shipping_terms_mappings where transaction_type = '${_transactiontype}' and supplier_customer_id = ${_supplierid};
        `;

        const res = await db.query(qryLists + qryGrids + qryOtherTerms + qryTaxCurrency + qryMappings);
        response.json({
            list_shipping_terms: res[0], list_shipping_payment_terms: res[1], list_shipping_method: res[2],
            grid_qty: res[3], grid_qly: res[4], grid_com: res[5], grid_ins: res[6], productmapping: res[7],
            otherterms: res[8].length > 0 ? res[8][0].other_terms : '', documentsrequired: res[9].length > 0 ? res[9][0].documents_required : '',
            currencymapping: res[10], taxratemapping: res[11], map_shippingmethod: res[12], map_shippingpaymentterms: res[13], map_shippingterms: res[14]
        });
    } catch (err) {
        next(err);
    }
}

const GetSignature = async (request, response, next) => {
    try {
        const qry = `select digital_signature_id from archem_system.users where user_id = ?`;
        const res = await db.query(qry, [request.query.user]);
        const path = require('path');
        const filename = path.join(__dirname, 'purchaseorders/digital/', res[0].digital_signature_id);
        response.download(filename, function (err) { if (err) { console.log(err); } });
    } catch (err) {
        next(err);
    }
}

const SaveDigitalSettings = async (request, response, next) => {
    try {
        const params = request.body;
        const qry = `REPLACE INTO archem_system.user_signature_settings SET
                     user_id = ?, app_name = ?, top_cell = ?, bottom_cell =?, is_stretch =?;
                     REPLACE INTO archem_system.user_signature_settings SET
                     user_id = ?, app_name = ?, top_cell = ?, bottom_cell =?, is_stretch =?;`;

        const res = await db.query(qry, [params.user, 'purchasing_po', params.po_top_cell, params.po_bottom_cell, params.po_stretch,
        params.user, 'purchasing_so', params.so_top_cell, params.so_bottom_cell, params.so_stretch]);
        response.json(true);
    } catch (err) {
        next(err);
    }
}

const GetDigitalSignatureSettings = async (request, response, next) => {
    try {
        const params = request.query;
        const qry = `select top_cell, bottom_cell, is_stretch from archem_system.user_signature_settings where user_id = ? and app_name = 'purchasing_po';
                    select top_cell, bottom_cell, is_stretch from archem_system.user_signature_settings where user_id = ? and app_name = 'purchasing_so';
                    `;
        const res = await db.query(qry, [params.userid, params.userid]);
        response.json({ po: res[0][0], so: res[1][0] });
    } catch (err) {
        next(err);
    }
}

const PreviewDigitalSignature = async (request, response, next) => {
    try {
        const params = request.query;
        const path = require('path');
        let workbook = new Excel.Workbook();
        // const qry = `select digital_signature_id , b.top_cell, b.bottom_cell, b.is_stretch
        //             from archem_system.users a
        //             left join archem_system.user_signature_settings b on a.user_id = b.user_id
        //             where a.user_id = ?`;
        // const res = await db.query(qry,[params.userid]);
        // const _signaturefilepath = path.join(__dirname, '/purchaseorders/digital/', res[0].digital_signature_id);

        // const _ext = path.extname(_signaturefilepath).replace('.', '');

        let _worksheet = params.pagetype === 'purchaseorder' ? 'Purchase Order' : 'Sales Order';
        const file = __dirname + `/templates/${_worksheet.replace(' ', '')}.xlsx`;
        workbook = await workbook.xlsx.readFile(file);
        let worksheet = workbook.getWorksheet(_worksheet);
        // const util = require('util');
        // const attachSignature = util.promisify(AttachDigitalSignature);
        await AttachDigitalSignature(worksheet, workbook, params.userid, (params.pagetype === 'purchaseorder' ? SIGNATURE_SETTINGS_TYPE.PURCHASE_ORDER : SIGNATURE_SETTINGS_TYPE.SALES_ORDER));
        // // const imageId1 = workbook.addImage({
        // //     filename: _signaturefilepath,
        // //     extension: _ext,
        // // });

        // // const sizeOf = require('image-size')
        // // const dimensions = sizeOf(_signaturefilepath)

        // // const _topcell = worksheet.getCell(res[0].top_cell); 
        // // if (res[0].is_stretch) {
        // //     // _bottomcell = worksheet.getCell(res[0].bottom_cell);
        // //     worksheet.addImage(imageId1, `${res[0].top_cell}:${res[0].bottom_cell}`);
        // // } else {
        // //     worksheet.addImage(imageId1, {
        // //         tl: { col: _topcell.col-1, row: _topcell.row-1 },
        // //         ext: { width: dimensions.width, height: dimensions.height } 
        // //     });
        // // }

        const { v4: uuidv4 } = require('uuid')
        const _newname = uuidv4();
        const _newFilePreview = path.join(__dirname, '/tempattachments/preview/', (_newname + '.xlsx'));
        const _newFilePreviewPDF = path.join(__dirname, '/tempattachments/preview/', (_newname + '.pdf'));
        await workbook.xlsx.writeFile(_newFilePreview);
        await ConvertToExcel(_newFilePreview, _newFilePreviewPDF);
        response.download(_newFilePreviewPDF, function (err) {
            if (err) { console.log(err); }
        });
    } catch (err) {
        next(err);
    }
}

const SendEmailReminderToSupplier = async () => {
    try {
        const qryReminder = `select bin_to_uuid(po.purchase_order_id,1) as purchase_order_id, po.purchase_order_no, po.transaction_type
                    from purchasing.purchase_order po
                    inner join purchasing.master_purchase_order_status stat on po.status_id = stat.status_id
                    left join
                    (
                        select purchase_order_id, max(date_email_sent) as last_sent_amil_datetime 
                        from purchasing.purchase_order_sent_mails 
                        group by purchase_order_id
                    ) lm on po.purchase_order_id = lm.purchase_order_id
                    where stat.status_name = 'For Supplier Acknowledgement'
                        and send_reminder = true
                        and TIMESTAMPDIFF(hour,lm.last_sent_amil_datetime, now()) >= po.hours_reminder`;

        const resForMailReminder = await db.query(qryReminder);

        if (resForMailReminder.length > 0) {
            resForMailReminder.forEach(async (po) => {
                const qryEmailDefaults = `call purchasing.sp_purchase_order_get_default_email_content(?);`;
                const resEmail = await db.query(qryEmailDefaults, [po.purchase_order_id]);
                const mail = resEmail[0][0];

                const error = await SendMail(po.purchase_order_id, po.purchase_order_no, mail.email, mail.reminder_email_cc, mail.reminder_email_subject, mail.reminder_email_content,
                    'system', [], '', (po.transactiontype === 'PO' ? 'purchaseorder' : 'salesorder'), false, '', po.purchase_order_id);
            });
        }
    } catch (err) {
        console.log(err);
    }


}

const AttachDigitalSignature = async (worksheet, workbook, userid, settingstype) => {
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
    const _signaturefilepath = path.join(__dirname, '/purchaseorders/digital/', settings.digital_signature_id);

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
            tl: { col: _topcell.col - 1, row: _topcell.row - 1 },
            ext: { width: dimensions.width, height: dimensions.height }
        });
    }

}



const PurchaseOrder = {
    GetDigitalSignatureSettings,
    PreviewDigitalSignature,
    SaveDigitalSettings,
    GetSignature,
    GetSettingsForSupplier,
    AttachmentVerified,
    ApprovePoAndSend,
    DisapprovePOSO,
    GetListTables,
    GetNonRawJobOrderApprovers,
    GetFieldMappings,
    GetSettings,
    ApprovePurchaseOrder,
    DownloadActivityLogAttachment,
    GetLogsHistory,
    DownloadAttachment,
    PurchaseOrderGetGridDefaults,
    SendCustomerMessage,
    POConfirmGetPdf,
    PurchaseOrderConfirmGetDetails,
    GetPurchaseOrderDefaultEmailContent,
    UploadFile,
    GetAllDropDownSources,
    SavePurchaseOrder,
    GetAllPurchaseOrder,
    GetPurchaseOrderDetails,
    ConvertToExcel,
    DownloadPurchaseOrder,
    UploadEmailAttachment,
    SendEmailForPurchaseOrder,
    GetIdFromMailId,
    ConfirmPurchaseOrderManually,
    CancelPurchaseOrder,
    GetWidgetStats,
    SavePurchaseOrderFields,
    MaintenanceGetGridDefaults,
    SaveMaintenance,
    MaintenanceGetAllDropDownSources,
    GetSuppliersList,
    GetSettingsForSupplierForPO,
    ReSendEmailToApprover,
    GetMainListTables,
    SendEmailReminderToSupplier,
    SaveMaintenanceLists,
    SaveMaintenanceApprovers,
    GetMailSettings,
    SaveMailSettings,
    SaveSupplierSettingsRawMats,
    SaveSupplierNonRawMats,
    GetAllSuppliersForNonRawMats,
    GetSuppliersForNonRawMatsDetails,
}

module.exports = PurchaseOrder;