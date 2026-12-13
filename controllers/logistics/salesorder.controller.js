// const db = require('../../db');
const db = require('../../database');
// const puppeteer = require('puppeteer')
const fs = require('fs');
const { GenerateHTMLSalesOrder } = require('./templates/GenerateHTMLSalesOrder');
const Excel = require('exceljs');
const uuid = require('uuid');
const { convert } = require('html-to-text');
const utils = require('../../utils');

const NullIfEmpty = (val) => {
        if (val === undefined || val === null || val.toString().trim() === '') {
                return null;
        } else {
                return val;
        }
}

const GetAllDropDownSources = async (request, response) => {
        try {
                const qry = `
                select customer_id, business_name, address, contact_person, mobile_no, tin_number from archem_master.customers where is_cancelled = false order by business_name;
                select product_id, description from logistics.products where is_cancelled = false order by description;
                select packaging_id, packaging_name from logistics.packaging where is_cancelled =false;
                select uom_id, uom_name from logistics.uom where is_cancelled = false;
                select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
                select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
                select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;
                select name, customer_id, business_name from logistics.customers where is_cancelled = false order by business_name;
                `;

                // db.SetDbName(request.headers.modulename);
                const res = await db.query(qry);

                response.json({ customersforfilter: res[7], customers: res[0], products: res[1], packaging: res[2], uom: res[3], freighttype: res[4], tenderdelivery: res[5], haulers: res[6], error: '' });
        } catch (error) {
                if (error != null) response.json({ customers: [], error: error.message });
        }
}

const SalesOrderGetDefaults = async (request, response) => {
        try {
                const qry = `select settings_name, settings_value from logistics.settings;`
                // db.SetDbName(request.headers.modulename);
                const rows = await db.query(qry);
                let otherterms = '', documentsrequired = '';
                for (let row of rows) {
                        switch (row.settings_name) {
                                case 'default_other_terms':
                                        otherterms = row.settings_value;
                                        break;
                                case 'default_documents_required':
                                        documentsrequired = row.settings_value;
                                        break;

                                default:
                                        break;
                        }
                }

                response.json({ success: true, error: '', otherterms, documentsrequired });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const SalesOrderSave = async (request, response) => {
        try {
                const params = request.body;
                const qry = `call logistics.sp_SalesOrder_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,null);`;
                const qryParams = [(params.salesorderid === undefined ? null : params.salesorderid), params.customer_id,
                params.representative, params.tin, params.address, params.contract, params.order_date, params.contact_no, params.product_id,
                params.quantity, params.appearance, params.packaging_id, params.uom_id, params.density_at, params.freight_type_id,
                params.tender_of_delivery_id, params.quality_remarks, params.date_period, JSON.stringify(params.hauler_company_id), params.hauler_representative,
                params.hauler_contact_no, params.allowable_lead_time, params.p_o_company_id, params.p_o_address, params.p_o_representative,
                params.p_o_contact_no, params.p_d_company_id, params.p_d_address, params.p_d_representative, params.p_d_contact_no,
                params.other_terms, params.documents_required, (params.entered_by === undefined ? '' : params.entered_by), params.freight_type_others];

                // db.SetDbName(request.headers.modulename);
                const res = await db.query(qry, qryParams);

                response.json({ salesorderno: res[0][0].sales_order_no });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const SalesOrderCancel = async (request, response) => {
        try {
                const p = request.body;
                // db.SetDbName(request.headers.modulename);
                const qry = `update logistics.sales_order set is_cancelled = 1, date_cancelled = now(), cancelled_by =?, cancelled_reason =? where sales_order_id = ?`;
                const qryParams = [p.username, p.reason, p.salesorderid];

                // db.SetDbName(request.headers.modulename);
                await db.query(qry, qryParams);

                response.json({ cancelledsonumber: p.salesorderno });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const SalesOrderSaveAdjustment = async (request, response) => {
        try {
                const p = request.body;
                const qry = `call logistics.sp_SalesOrder_Save_Adjustments(?,?,?,?)`;
                const qryParams = [p.salesorderid, p.manualadjustment, p.reason, p.adjustedby];
                // db.SetDbName('logistics');
                await db.query(qry, qryParams);

                response.json({ salesorderno: p.salesorderno });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const GetAllSalesOrder = async (request, response) => {
        try {
                const p = request.query;
                let filter = '';
                if (p.filter) {
                        filter = ' and ' + p.filter;
                }

                filter = filter.replace(/"/g, '');

                const qry = `
                select so.sales_order_id, sales_order_no, c.business_name, so.contract, date_format(so.order_date, '%a, %d-%b-%Y') as order_date, p.description as product, so.quantity, 
                        td.tender_of_delivery_name, so.date_period,-- h.name as hauler,
                        ft.freight_type_name  as freight_type,
                        --     group_concat(distinct h.name separator ', ') as hauler,
                        round(sum(case when so.uom_id = cd.quantity_uom_id then cd.quantity_delivered else cd.quantity_conversion end)) as total_delivered,
                        so.quantity - coalesce(so.adjustments, 0) - coalesce(sum(case when so.uom_id = cd.quantity_uom_id then cd.quantity_delivered else cd.quantity_conversion end), 0) as balance,
                        so.adjustments, us.full_name as entered_by, date_format(so.date_entered, '%a, %d-%b-%Y %H:%i') as date_entered
                from logistics.sales_order so
                inner join archem_master.customers c on so.customer_id = c.customer_id
                left join logistics.products p on so.product_id = p.product_id
                left join logistics.tender_of_delivery td on td.tender_of_delivery_id = so.tender_of_delivery_id
                left join logistics.packaging pack on so.packaging_id = pack.packaging_id
                left join logistics.vw_customer_delivery_quantity_delivered cd on cd.sales_order_id = so.sales_order_id and cd.is_cancelled = false
                left join logistics.freight_type ft on so.freight_type_id = ft.freight_type_id
                left join archem_system.users us on us.user_id = so.entered_by
                -- json_table(IFNULL(hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
                -- left join haulers h on t.id = h.hauler_id 
                where so.is_cancelled = false ${filter}
                group by sales_order_id, sales_order_no, c.business_name, so.contract, so.order_date, p.description, so.quantity, td.tender_of_delivery_name, so.date_period, ft.freight_type_name, adjustments;
            `;
                // const qry = 'call sp_SalesOrder_GetList(?, 0)';

                //     db.SetDbName(request.headers.modulename);
                const rows = await db.query(qry, [filter]);

                response.json({ success: true, error: '', rows: rows });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const SOExportList = async (request, response) => {

        try {
                // db.SetDbName(request.headers.modulename);
                const p = request.query;
                let filter = '';
                if (p.filter) {
                        filter = ' and ' + p.filter;
                }

                filter = filter.replace(/"/g, '');

                const qry = `select sales_order_no as 'Sales Order No', c.business_name as 'Customer', date_format(so.order_date, '%M %d, %Y') as 'Order Date', so.contract as Contract, 
                                p.description as Product, so.Quantity, ft.freight_type_name  as 'Freight Type',
                                td.tender_of_delivery_name as 'Tender of Delivery', so.date_period as 'Date Period',-- h.name as hauler,
                                group_concat(h.name separator ', ') as Hauler
                        from logistics.sales_order so
                        inner join logistics.customers c on so.customer_id = c.customer_id
                        left join logistics.products p on so.product_id = p.product_id
                        left join logistics.tender_of_delivery td on td.tender_of_delivery_id = so.tender_of_delivery_id
                        left join logistics.packaging pack on so.packaging_id = pack.packaging_id
                        left join logistics.freight_type ft on so.freight_type_id = ft.freight_type_id, 
                        json_table(IFNULL(hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
                        left join logistics.haulers h on t.id = h.hauler_id
                        where so.is_cancelled = false  ${filter}
                        group by sales_order_id, sales_order_no, c.business_name, so.contract, so.order_date, p.description, so.quantity, td.tender_of_delivery_name, so.date_period, ft.freight_type_name;`;

                // db.SetDbName(request.headers.modulename);
                const res = await db.query(qry, [filter]);

                let workbook = utils.ExportRowsToExcel(res);

                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=sales_order.xlsx");
                return workbook.xlsx.write(response).then(function () { response.end(); })
                // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);

                // response.setHeader("Content-disposition", `attachment;`); 
                // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                // streamFile.pipe(response);
        } catch (error) {
                response.status(500).send({ error: error.message });
        }
}

const GetSalesOrderDetails = async (request, response) => {
        try {
                const qry = `SELECT sales_order_id, sales_order_no, customer_id, representative,
                tin, address, contract, date_format(order_date, '%Y-%m-%d')as order_date,
                contact_no, product_id, quantity, appearance, packaging_id,
                uom_id,density_at,freight_type_id,freight_type_others, tender_of_delivery_id,quality_remarks,date_period,hauler_company_id,
                hauler_representative,hauler_contact_no,allowable_lead_time,p_o_company_id,p_o_address,p_o_representative,p_o_contact_no,
                p_d_company_id,p_d_address,p_d_representative,p_d_contact_no,other_terms,documents_required,entered_by,date_entered,is_cancelled,date_cancelled,cancelled_by,cancelled_reason
            FROM logistics.sales_order 
            where sales_order_id = ?`;
                const rows = await db.query(qry, [request.query.salesorderid]);
                response.json({ details: rows[0] });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const ExportSalesOrderToExcel = async (request, response) => {
        try {
                const params = request.query;
                const qry = `select sales_order_id, sales_order_no, c.business_name as customer, 
                        so.contract, so.representative, date_format(so.order_date, '%m/%d/%Y') as order_date, so.tin, so.contact_no, c.address, p.description as product, pk.packaging_name,  
                        concat(format(so.quantity, 0), ' ', uom.uom_name) as quantity, so.appearance, so.density_at, so.quality_remarks, ft.freight_type_name  as freight_type,
                        td.tender_of_delivery_name, so.date_period, group_concat(h.name separator ' / ') as hauler, so.hauler_representative, so.hauler_contact_no, so.allowable_lead_time,
                        po.business_name as p_o_company_name, so.p_o_address, so.p_o_representative, so.p_o_contact_no, 
                        pd.business_name as p_d_company_name, so.p_d_address, so.p_d_representative, so.p_d_contact_no,
                        so.other_terms, so.documents_required, so.freight_type_others
                from logistics.sales_order so
                left join logistics.customers c on so.customer_id = c.customer_id
                left join logistics.products p on so.product_id = p.product_id
                left join logistics.tender_of_delivery td on td.tender_of_delivery_id = so.tender_of_delivery_id
                left join logistics.packaging pk on so.packaging_id = pk.packaging_id
                left join logistics.uom on so.uom_id = uom.uom_id
                left join archem_master.customers po on so.p_o_company_id = po.customer_id
                left join logistics.customers pd on so.p_d_company_id = pd.customer_id
                left join logistics.freight_type ft on so.freight_type_id = ft.freight_type_id,
                json_table(IFNULL(hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
                left join logistics.haulers h on t.id = h.hauler_id 
                where so.sales_order_id = ?`;

                const res = await db.query(qry, [params.salesorderid]);
                // const guidForClient = uuid.v1();
                // const pathNameWithGuid = `${guidForClient}_result.xlsx`;
                let workbook = new Excel.Workbook();
                // const path = __dirname;
                const filename = `sales_order_${res[0].sales_order_no}.xlsx`;
                const file = __dirname + `/templates/salesorder.xlsx`;

                const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true });

                workbook.xlsx.readFile(file)
                        .then(function () {
                                let worksheet = workbook.getWorksheet("salesorder");
                                worksheet.getCell("G5").value = 'No. ' + res[0].sales_order_no;
                                worksheet.getCell("B8").value = res[0].customer;
                                worksheet.getCell("B9").value = res[0].representative;
                                worksheet.getCell("B10").value = res[0].tin;
                                worksheet.getCell("B11").value = res[0].address;
                                worksheet.getCell("G8").value = res[0].contract;
                                worksheet.getCell("G9").value = res[0].order_date;
                                worksheet.getCell("G10").value = res[0].contact_no;
                                worksheet.getCell("A15").value = res[0].product;
                                worksheet.getCell("C15").value = res[0].packaging_name;
                                worksheet.getCell("A18").value = res[0].quantity;
                                worksheet.getCell("A21").value = res[0].quality_remarks;
                                worksheet.getCell("F15").value = res[0].freight_type;
                                worksheet.getCell("F16").value = res[0].freight_type_others;
                                worksheet.getCell("F17").value = res[0].tender_of_delivery_name;
                                worksheet.getCell("F18").value = res[0].date_period;
                                worksheet.getCell("F22").value = res[0].hauler;
                                worksheet.getCell("F23").value = res[0].hauler_representative;
                                worksheet.getCell("F24").value = res[0].hauler_contact_no;
                                worksheet.getCell("F25").value = res[0].allowable_lead_time;
                                worksheet.getCell("F28").value = res[0].p_o_company_name;
                                worksheet.getCell("F29").value = res[0].p_o_address;
                                worksheet.getCell("F31").value = res[0].p_o_representative;
                                worksheet.getCell("F32").value = res[0].p_o_contact_no;
                                worksheet.getCell("F34").value = res[0].p_d_company_name;
                                worksheet.getCell("F35").value = res[0].p_d_address;
                                worksheet.getCell("F37").value = res[0].p_d_representative;
                                worksheet.getCell("F38").value = res[0].p_d_contact_no;
                                worksheet.getCell("A32").value = otherterms;
                        })
                        .then(function () {
                                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                                response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                                return workbook.xlsx.write(response).then(function () { response.end(); })
                        });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message, details: null });
        }
}

const GenerateSalesOrderPdf = async (request, response) => {
        // (async () => {
        // // // launch a new chrome instance
        // // const salesorderid = request.query.salesorderid;
        // // const browser = await puppeteer.launch({
        // //   headless: true
        // // })

        // // // create a new page
        // // const page = await browser.newPage()

        // // // set your html as the pages content
        // // // const html = fs.readFileSync(`${__dirname}/templates/salesorder/salesordertemplate.html`, 'utf8')
        // // const dyn = await GenerateHTMLSalesOrder(salesorderid);
        // // await page.setContent(dyn, {
        // //   waitUntil: 'networkidle0'
        // // })

        // // // create a pdf buffer
        // // const pdfBuffer = await page.pdf({
        // //   format: 'Letter', printBackground: true
        // // })

        // // // or a .pdf file
        // // // await page.pdf({
        // // //   format: 'A4',
        // // //   path: `${__dirname}/my-fance-invoice.pdf`
        // // // })

        // // // close the browser
        // // await browser.close()

        // // const filename = `SalesOrder.pdf`;
        // // response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
        // // response.setHeader('Content-Type', 'application/pdf');
        // // response.setHeader("Content-Disposition", "attachment; filename=" + filename);
        // // response.end(pdfBuffer);
        //       })()
}

const GenerateHtml = () => {
        return `<!doctype html>
        <html>
        
        <head>
                <meta charset="utf-8">
                <title>A simple, clean, and responsive HTML invoice template</title>
        
                <style>
                        .invoice-box {
                                max-width: 650px;
                                margin: auto;
                                padding: 30px;
                                /* border: 1px solid #eee; */
                                /* box-shadow: 0 0 10px rgba(0, 0, 0, .15); */
                                font-size: 11px;
                                line-height: 14px;
                                font-family: 'Open Sans', 'Helvetica', Helvetica, Arial, sans-serif;
                                /* color: #555; */
                        }
        
                        .invoice-box table {
                                width: 100%;
                                line-height: inherit;
                                text-align: left;
                        }
        
                        .invoice-box table td {
                                padding: 1px;
                                vertical-align: top;
                        }
        
                        .invoice-box table tr td:nth-child(2) {
                                text-align: right;
                        }
        
                        .invoice-box table tr.top table td {
                                padding-bottom: 0px;
                        }
        
                        .invoice-box table tr.top table td.title {
                                font-size: 45px;
                                line-height: 45px;
                                color: #333;
                        }
        
                        .invoice-box table tr.information table td {
                                padding-bottom: 3px;
                        }
        
                        .invoice-box table tr.heading td {
                                background: #eee;
                                border-bottom: 1px solid #ddd;
                                font-weight: bold;
                        }
        
                        .invoice-box table tr.details td {
                                padding-bottom: 20px;
                        }
        
                        .invoice-box table tr.item td {
                                border-bottom: 1px solid #eee;
                        }
        
                        .invoice-box table tr.item.last td {
                                border-bottom: none;
                        }
        
                        .invoice-box table tr.total td:nth-child(2) {
                                border-top: 2px solid #eee;
                                font-weight: bold;
                        }
        
                        @media only screen and (max-width: 600px) {
                                .invoice-box table tr.top table td {
                                        width: 100%;
                                        display: block;
                                        text-align: center;
                                }
        
                                .invoice-box table tr.information table td {
                                        width: 100%;
                                        display: block;
                                        text-align: center;
                                }
                        }
        
                        /** RTL **/
                        .rtl {
                                direction: rtl;
                                font-family: Tahoma, 'Helvetica Neue', 'Helvetica', Helvetica, Arial, sans-serif;
                        }
        
                        .rtl table {
                                text-align: right;
                        }
        
                        .rtl table tr td:nth-child(2) {
                                text-align: left;
                        }
        
                        .sales-order-header {
                                font-size: 20px;
                                font-weight: 700;
                        }
                        .so-no {
                                font-weight: bold;
                        }
        
                        .border-bottom td {
                                border-bottom: 3px solid black;
                        } 
                        table.so-table { border-collapse: collapse; }
        
                        td.label {
                                background: #eee;
                                /* border-bottom: 1px solid #ddd; */
                                font-weight: bold;
                        }
                        table.bordered td {
                                padding-left: 4px;
                                border: 1px solid black;
                        }
        
                        table.customer-info td:nth-child(1) {
                                width: 100px;
                        } 
                        table.customer-info td:nth-child(2) {
                                width: 300px !important;
                                text-align: left !important;
                        }
                        table.customer-info td:nth-child(3) {
                                width: 100px !important;
                                text-align: left !important;
                        } 
                        table.customer-info td:nth-child(4) {
                                width: 150px !important;
                                text-align: left !important;
                        } 
        
                        td.table-header-info {
                                padding-left: 5px !important;
                                padding-top: 10px !important;
                                font-size: 13px !important;
                                font-weight: 700 !important;
                        }
        
                        table.product-info td:nth-child(1) { width: 50% !important; }
                        table.product-info td:nth-child(2) { width: 50% !important; }
                        td.text-center { text-align: center !important; }
                        td.text-left { text-align: left !important;}
        
                        table.noborder td { border: 0px !important; }
                        table.quality-table td { border: 0px !important; }
                        table.quality-table td:nth-child(1) { width: 120px !important; }
                        td.quality-remarks { padding-left: 10px !important; padding-bottom: 15px !important; font-style: italic; }
        
                        td.bordered-cell { border: 1px solid black; }
                        td.p-no-margin p { margin: 0px; padding: 2px; }
        
                        table.table-sub-table  { border-collapse: collapse;}
                        table.table-sub-table td { border: 0px !important; }
                        table.table-sub-table td:nth-child(1) { width: 110px }
                </style>
        </head>
        
        <body>
                <div class="invoice-box">
                        <table cellpadding="0" cellspacing="0">
                                <tr class="top">
                                        <td colspan="2">
                                                <table>
                                                        <tr>
                                                                <td class="title">
                                                                        <img src="http://localhost:4000/media/logos/archemwithword.png" style="width:100%; max-width:180px;">
                                                                </td>
        
                                                                <td>
                                                                        <strong>ARCHEMICALS CORP.</strong><br/>
                                                                        Zone 4 Kalye Way Nagmahal Natumolan Tagoloan Misamis Oriental<br/>
                                                                        Tel: (+63) 939 318 5672<br/>
                                                                        VAT REG. TIN 472-922-916-000
                                                                </td>
                                                        </tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr class="information">
                                        <td colspan="2">
                                                <table class="so-table">
                                                        <tr class="border-bottom">
                                                                <td class="sales-order-header">
                                                                        SALES ORDER<br> 
                                                                </td>
                                                                <td class="so-no">
                                                                        No. SO0621-0024
                                                                </td>
                                                        </tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr>
                                        <td colspan="2" class="table-header-info">CUSTOMER INFORMATION</td>
                                </tr>
        
                                <tr>
                                        <td colspan="2">
                                                <table style="border-collapse: collapse;" class="bordered customer-info">
                                                        <tr>
                                                                <td class="label">CUSTOMER</td>
                                                                <td>Pilipinas Shell Petroleum Corp</td>
                                                                <td class="label">CONTRACT</td>
                                                                <td>SC0063</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">REPRESENTATIVE</td>
                                                                <td>Merrie Mariel Veloso</td>
                                                                <td class="label">ORDER DATE</td>
                                                                <td>05/19/2021</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">TIN</td>
                                                                <td>000-164-757-000</td>
                                                                <td class="label">CONTACT NO.</td>
                                                                <td>0917 672 7861</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">ADDRESS</td>
                                                                <td colspan="3">NMIF, 291 Corrales Ext. CDO, Misamis Oriental 9000</td> 
                                                        </tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr>
                                        <td class="table-header-info">PRODUCT INFORMATION</td>
                                        <td class="table-header-info text-left">SHIPPING INSTRUCTIONS</td>
                                </tr>
                                <tr>
                                        <td style="width: 40%;padding:0px; padding-right: 10px;">
                                                <table>
                                                        <tr>
                                                                <td style="padding: 0px">
                                                                        <table style="border-collapse: collapse;" class="bordered product-info">
                                                                                <tr>
                                                                                        <td class="label">DESCRIPTION</td>
                                                                                        <td class="label text-left">PACKAGING</td>
                                                                                </tr>
                                                                                <tr>
                                                                                        <td class="text-center">Coconut Methyl Ester (CME)</td>
                                                                                        <td class="text-center">In Bulk</td>
                                                                                <tr>
                                                                                        <td colspan="2" class="label">QUANTITY</td>
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2" class="text-center">400,000 liters</td>
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2" class="label">QUALITY</td> 
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2">
                                                                                                <table style="border-collapse: collapse;" class="quality-table">
                                                                                                        <tr><td>Appearance</td><td class="text-left">Clear and Bright</td></tr>
                                                                                                        <tr><td>Density @15&deg;C, kg/L:</td><td class="text-left">0.86 - 0.90</td> </tr>
                                                                                                        <tr><td colspan="2" class="quality-remarks">
                                                                                                                For other quality info, please refer to our Philippine National Specifications (PNS) - CME as attached in GTC from PSPC 
                                                                                                        </td></tr>
                                                                                                </table>    
                                                                                        </td>
                                                                                </tr>
                                                                        </table>
                                                                        
                                                                </td>
                                                        </tr>
                                                        <tr>
                                                                <td class="table-header-info">OTHER TERMS</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="bordered-cell p-no-margin"> 
                                                                        <p><span style="font-size: 10px;">1. Incoterms: Delivered at Terminal</span></p>
                                                                        <p><span style="font-size: 10px;">2. Risk/Title Transfer: Transfers to Buyer as soon as product passes the truck’s flange at the delivery point</span></p>
                                                                        <p><span style="font-size: 10px;">3. Quantity: per truck’s DOST calibrated marking in liters (with clause allowing Buyer to reject delivery if undergauge)</span></p>
                                                                        <p><span style="font-size: 10px;">4. Quality: per PNS (with clause allowing Buyer to reject delivery if offspec) </span></p>
                                                                        <p><span style="font-size: 10px;">5. Other Terms: Per GTC </span></p>
        
                                                                </td>
                                                        </tr>
                                                </table>
                                                
                                        </td>
                                        <td style="width: 60%;padding-left: 10px">
                                                <table style="border-collapse: collapse;" class="bordered shipping-info">
                                                        <tr><td class="label" colspan="2">DELIVERY TERMS</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Freight Type:</td><td class="text-left">By Land<br/>Thru Isotank / Lorry Tanks</td></tr>
                                                                        <tr><td>Tender of Delivery:</td><td class="text-left">Piecemeal / Installment</td></tr>
                                                                        <tr><td>Date/Period:</td><td class="text-left">June 1 - 30, 2021</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">HAULER</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">Jas Trucking / Super Soy</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">Ethel Gador / Cleo Mabelle</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">0905 933 7542 / 0926 577 425</td></tr>
                                                                        <tr><td>Allowable Lead Time:</td><td class="text-left">2 days<br/>(1 day loading; 1 day unloading)</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">POINT OF ORIGIN/S</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">Archemicals Corp.</td></tr>
                                                                        <tr><td>Address:</td><td class="text-left">Tagoloan, Misamis Oriental<br/>Tagoloan, Misamis Oriental</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">Joemar Claros</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">0975 526 1418</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">POINT OF DESTINATION/S</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">Pilipinas Shell Petroleum Corp.</td></tr>
                                                                        <tr><td>Address:</td><td class="text-left">NMIF, 291 Corrales Ext. CDO<br/>Misamis Oriental 9000</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">Merrie Mariel Veloso</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">0917 672 7861</td></tr>
                                                                </table>
                                                        </td></tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr><td colspan="2" class="table-header-info">DOCUMENTS REQUIRED</td></tr>
                                <tr>
                                        <td colspan="2" class="bordered-cell p-no-margin"> 
                                                <p><span style="font-size: 10px;"><strong>1. Signed Commercial Sales Invoice (White Copy - Customer; Pink and Yellow Copies - Accounting)</strong></span></p>
                                                <p><span style="font-size: 10px;"><strong>2. Signed Sales Contract between Archemicals and Customer / PO from the Customer</strong></span></p>
                                                <p><span style="font-size: 10px;"><strong>3. If by Land, below documents are required:</strong></span></p>
                                                <p><span style="font-size: 10px;">    a. Weighing Scales from Point of Origin and Destination</span></p>
                                                <p><span style="font-size: 10px;">    b. Signed Certificate of Analysis</span></p>
                                                <p><span style="font-size: 10px;">    c. Signed Delivery Receipts (White Copy - Customer; Pink and Yellow Copies - Accounting; Green Copy - Logistics)</span></p>
                                                <p><span style="font-size: 10px;"><strong>4. If by Sea, below documents from 3rd Party Independent Surveyor are required:</strong></span></p>
                                                <p><span style="font-size: 10px;">    a. Shore Tank Gauging Report      f. Master Statement                   k. Statement of Facts                            p. Valve Sealing Plan</span></p>
                                                <p><span style="font-size: 10px;">    b. Ship Tank Report                         g. Last Three Cargoes Cert.       l. After Loading Tank Data                   q. Tanker Port Log</span></p>
                                                <p><span style="font-size: 10px;">    c. Slopping Cerifictae                     h. Notice of Release                  m. Declaration of Seaworthiness          r. Marine Protest</span></p>
                                                <p><span style="font-size: 10px;">    d. Cargo Note of Protest                  i. Notice of Readiness              n. Empty Cerificate                                  s. Declaration of Security</span></p>
                                                <p><span style="font-size: 10px;">    e. Mates Cargo Receipt                   j. Bill of Lading                            o. Stowage Plan                                        t. Cargo Loading Plan</span></p>
                                                <p><span style="font-size: 10px;"><strong>5. Other documents as may be required by GTC of the customer</strong></span></p>
                                        
                                        </td>
                                </tr>
                        </table>
                </div>
        </body>
        
        </html>`;
}

const SalesOrder = {
        SalesOrderCancel,
        ExportSalesOrderToExcel,
        GetAllDropDownSources,
        SalesOrderSave,
        SalesOrderGetDefaults,
        GetAllSalesOrder,
        GetSalesOrderDetails,
        GenerateSalesOrderPdf,
        SOExportList,
        SalesOrderSaveAdjustment
}

module.exports = SalesOrder;