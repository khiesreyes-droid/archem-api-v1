// const db = require('../../db');
const db = require('../../database');
// const puppeteer = require('puppeteer');
const fs = require('fs');
const { GenerateHTMLPurchaseOrder } = require('./templates/GenerateHTMLPurchaseOrder');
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

const POGetAllDropDownSources = async(request, response) => {
        try {
                const qry = `
                select supplier_id, business_name, address, representative, contact_no, tin_number from logistics.suppliers where is_cancelled = false order by business_name;
                select product_id, description from logistics.products where is_cancelled = false order by description;
                select packaging_id, packaging_name from logistics.packaging where is_cancelled =false order by packaging_name;
                select uom_id, uom_name from logistics.uom where is_cancelled = false order by uom_name;
                select freight_type_id, freight_type_name from logistics.freight_type where is_cancelled = false order by freight_type_name;
                select tender_of_delivery_id, tender_of_delivery_name from logistics.tender_of_delivery where is_cancelled = false order by tender_of_delivery_name;
                select hauler_id, name, representative, contact_no from logistics.haulers where is_cancelled = false order by name;
                `;

                // db.SetDbName(request.headers.modulename);
                const res = await db.query(qry);

                const qrySettings = `select settings_name, settings_value from logistics.settings;`
                
                const rows = await db.query(qrySettings);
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
                
                response.json({ suppliers: res[0], products: res[1], packaging: res[2], uom: res[3], freighttype: res[4], tenderdelivery: res[5], haulers: res[6], otherterms, documentsrequired });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const POSave = async(request, response) => {
        try {
                const p = request.body;
                const qry = `call logistics.sp_PurchaseOrder_Save(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, null)`;
                const qryParams = [p.purchaseorderid === -1 ? null : p.purchaseorderid, p.supplier_id, p.po_number, p.representative, p.order_date, p.tin,
                        p.contact_no, p.address, p.product_id, p.packaging_id, p.quantity, p.uom_id, p.quantity_remarks, p.quality, p.freight_type_id, 
                        p.shipping_terms, p.tender_of_pickup_id, p.pickup_dates, JSON.stringify(p.hauler_company_id), p.hauler_representative, p.hauler_contact_no,
                        p.allowable_lead_time, p.p_o_company_id, p.p_o_address, p.p_o_representative, p.p_o_contact_no, 
                        p.p_d_company_id, p.p_d_address, p.p_d_representative, p.p_d_contact_no, p.other_terms, p.documents_required, p.entered_by, p.freight_type_others
                        ];

                // db.SetDbName(request.headers.modulename);
                const res = await db.query(qry, qryParams);

                response.json({ bookingnoteno: res[0][0].purchase_order_no });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const POSaveAdjustment = async(request, response) => {
        try {
                const p = request.body;
                const qry = `call logistics.sp_PurchaseOrder_Save_Adjustments(?,?,?,?)`;
                const qryParams = [p.purchase_order_id, p.manualadjustment, p.reason, p.adjustedby];
                // db.SetDbName('logistics');
                await db.query(qry, qryParams);

                response.json({ purchase_order_no: p.purchase_order_no });
        } catch(error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const POCancel = async(request, response) => {
        try {
                const p = request.body;
                const qry = `update logistics.purchase_order set is_cancelled = 1, date_cancelled = now(), cancelled_by =?, cancelled_reason =? where purchase_order_id = ?`;
                const qryParams = [p.username, p.reason,p.purchaseorderid ];

                // db.SetDbName(request.headers.modulename);
                await db.query(qry, qryParams);

                response.json({ success: true });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }

}

const POGetAll = async(request, response) => {
        try {
                // db.SetDbName('logistics');
                let filter = '';
                if (request.query.filter) {                        
                        filter = ` and ${request.query.filter}`;
                        filter = filter.replace(/"/g,'');
                        // filter = filter.replace(/order date/g,'s')
                }

                const qry = `
                select 
                        po.purchase_order_id, purchase_order_no, supplier, po_number, date_format(order_date, '%a, %d-%b-%Y') as order_date, 
                        product, packaging_name, quantity, uom_name, quantity_remarks, quality, freight_type, 
                        round(sum(case when po.uom_id = sm.quantity_uom_id then coalesce(sm.quantity_delivered,0) else coalesce(sm.quantity_conversion,0) end)) as total_delivered,
                        po.quantity - coalesce(po.adjustments, 0) - coalesce(sum(case when sm.balance_to_deduct > 0 then sm.balance_to_deduct else case when po.uom_id = sm.quantity_uom_id then sm.quantity_delivered else sm.quantity_conversion end end), 0) as balance,
                        adjustments, po.entered_by, po.date_entered
                from logistics.vw_purchase_order  po
                left join logistics.vw_supplier_monitoring_quantity_delivered sm on sm.purchase_order_id = po.purchase_order_id and sm.is_cancelled = false and sm.atl_is_cancelled = false
                where po.is_cancelled = false ${filter}
                group by po.purchase_order_id, purchase_order_no, supplier, po_number, order_date,
                        product, packaging_name, quantity, uom_name, quantity_remarks, quality, freight_type, po.quantity, po.adjustments            
                `;

                // const rows = await db.query(`select purchase_order_id, purchase_order_no, supplier, po_number, date_format(order_date, '%Y-%m-%d') as order_date, 
                //                         product, packaging_name, quantity, uom_name, quantity_remarks, quality, freight_type, adjustments 
                //                         from vw_purchase_order 
                //                         where is_cancelled = false ${filter}`);

                const rows = await db.query(qry);
                response.json({rows});
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const POExportList = async(request, response) => {   

        try {
                // db.SetDbName(request.headers.modulename);
                let filter = '';
                if (request.query.filter) {                        
                        filter = ` and ${request.query.filter}`;
                        filter = filter.replace(/"/g,'');
                        // filter = filter.replace(/order date/g,'s')
                }
                const res = await db.query(`select  purchase_order_no as 'Purchase Order No', 
                        supplier as 'Supplier', po_number as 'Contract', date_format(order_date, '%Y-%m-%d') as 'Order Date', product as 'Product', 
                        packaging_name as 'Packaging Name', quantity as Quantity, uom_name as Units, 
                        freight_type as 'Freight Type' from logistics.vw_purchase_order where is_cancelled = false ${filter}`); 
                 
                let workbook = utils.ExportRowsToExcel(res); 
 
                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=supplier_monitoring.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })
                // const streamFile = await ExportToExcel.ExportRowsToExcel(res[11]);
                
                // response.setHeader("Content-disposition", `attachment;`); 
                // response.contentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                // streamFile.pipe(response);
        }  catch (error){
                response.status(500).send({ error: error.message });
        } 
}

const POGetDtails = async(request, response) => {
        try {
                const qry = `SELECT purchase_order_id,
                purchase_order_no, supplier_id, representative, tin, po_number, date_format(order_date, '%Y-%m-%d') as order_date,
                contact_no, address, product_id, packaging_id, quantity, uom_id, quantity_remarks,
                quality, freight_type_id, shipping_terms, tender_of_delivery_id, pick_up_dates, hauler_company_id, hauler_representative,
                hauler_contact_no, allowable_lead_time, p_o_company_id, p_o_address, p_o_representative, p_o_contact_no,
                p_d_company_id, p_d_address, p_d_representative, p_d_contact_no, other_terms, documents_required, freight_type_others 
            FROM logistics.purchase_order
            where purchase_order_id = ?`;

        //     db.SetDbName('logistics');
            const rows = await db.query(qry, [request.query.purchaseorderid]);
            response.json({ details: rows[0] });
        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message }); 
        }
}

const ExportPurchaseOrderToExcel = async(request, response) => {
        try {
                const params = request.query;
                // db.SetDbName(request.headers.modulename);
                const qry = `select po.purchase_order_no,
                                suppliers.business_name as supplier,
                                coalesce(po.representative, '') as representative,
                                coalesce(suppliers.tin_number, '') as tin_number,
                                coalesce(suppliers.address, '') as address,
                                coalesce(po.po_number, '') as po_number,
                                date_format(po.order_date, '%m/%d/%Y') as order_date,
                                coalesce(suppliers.contact_no, '') as contact_no,
                                coalesce(prod.description, '') as  product,
                                coalesce(pack.packaging_name, '')  as packaging,
                                concat(format(po.quantity, 0), ' ', uom.uom_name) as quantity,
                                coalesce(po.quality, '') as quality,
                                concat(coalesce(ft.freight_type_name, ''), coalesce(concat(', ', po.freight_type_others), ',')) as freight_type,
                                coalesce(po.shipping_terms, '') as shipping_terms,
                                coalesce(tod.tender_of_delivery_name, '') as tender_of_pickup,
                                coalesce(po.pick_up_dates, '') as pick_up_dates,
                                group_concat(h.name separator ' / ') as hauler,
                                coalesce(po.hauler_representative, '') as hauler_representative,
                                coalesce(po.hauler_contact_no, '') as hauler_contact_no,
                                coalesce(po.allowable_lead_time, '') as allowable_lead_time,
                                coalesce(po_c.company_name, '') as po_company,
                                coalesce(po.p_o_address, '') as p_o_address,
                                coalesce(po.p_o_representative, '') as p_o_representative,
                                coalesce(po.p_o_contact_no, '') as p_o_contact_no,
                                coalesce(po_d.company_name, '') as pd_company,
                                coalesce(po.p_d_address, '') as p_d_address,
                                coalesce(po.p_d_representative, '') as p_d_representative,
                                coalesce(po.p_d_contact_no, '') as p_d_contact_no,
                                coalesce(po.other_terms, '') as other_terms,
                                coalesce(po.documents_required, '') as documents_required,
                                po.freight_type_others
                        from logistics.purchase_order po
                        inner join logistics.suppliers on po.supplier_id = suppliers.supplier_id
                        inner join logistics.products prod on po.product_id = prod.product_id
                        inner join logistics.packaging pack on po.packaging_id = pack.packaging_id
                        inner join logistics.uom on po.uom_id = uom.uom_id
                        left join logistics.freight_type ft on po.freight_type_id = ft.freight_type_id
                        left join logistics.tender_of_delivery tod on po.tender_of_delivery_id = tod.tender_of_delivery_id
                        left join logistics.companies po_c on po.p_o_company_id = po_c.company_id
                        left join logistics.companies po_d on po.p_d_company_id = po_d.company_id,
                        json_table(IFNULL(po.hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
                        left join logistics.haulers h on t.id = h.hauler_id 
                        where po.purchase_order_id = ?;`;

                const res = await db.query(qry, [params.purchaseorderid]);
                // const guidForClient = uuid.v1();
                // const pathNameWithGuid = `${guidForClient}_result.xlsx`;
                let workbook = new Excel.Workbook();
                // const path = __dirname;
                const filename = `sales_order_${res[0].sales_order_no}.xlsx`;
                const file = __dirname + `/templates/purchaseorder.xlsx`;

                const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true});

                workbook.xlsx.readFile(file) 
                .then(function() {
                        let worksheet = workbook.getWorksheet("purchaseorder");
                        worksheet.getCell("G5").value = 'No. ' + res[0].purchase_order_no;
                        worksheet.getCell("B8").value = res[0].supplier;
                        worksheet.getCell("B9").value = res[0].representative;
                        worksheet.getCell("B10").value = res[0].tin_number;
                        worksheet.getCell("B11").value = res[0].address;
                        worksheet.getCell("G8").value = res[0].po_number;
                        worksheet.getCell("G9").value = res[0].order_date;
                        worksheet.getCell("G10").value = res[0].contact_no;
                        worksheet.getCell("A15").value = res[0].product;
                        worksheet.getCell("C15").value = res[0].packaging;
                        worksheet.getCell("A18").value = res[0].quantity;
                        worksheet.getCell("A23").value = res[0].quality;
                        worksheet.getCell("F15").value = res[0].freight_type;
                        worksheet.getCell("F16").value = res[0].shipping_terms;
                        worksheet.getCell("F17").value = res[0].tender_of_pickup;
                        worksheet.getCell("F18").value = res[0].pick_up_dates;
                        worksheet.getCell("F23").value = res[0].hauler;
                        worksheet.getCell("F24").value = res[0].hauler_representative;
                        worksheet.getCell("F25").value = res[0].hauler_contact_no;
                        worksheet.getCell("F26").value = res[0].allowable_lead_time;
                        worksheet.getCell("F29").value = res[0].po_company;
                        worksheet.getCell("F30").value = res[0].p_o_address;
                        worksheet.getCell("F32").value = res[0].p_o_representative;
                        worksheet.getCell("F33").value = res[0].p_o_contact_no;
                        worksheet.getCell("F35").value = res[0].pd_company;
                        worksheet.getCell("F36").value = res[0].p_d_address;
                        worksheet.getCell("F38").value = res[0].p_d_representative;
                        worksheet.getCell("F39").value = res[0].p_d_contact_no;
                        worksheet.getCell("A36").value = otherterms;
                })
                .then(function() {
                        response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                        response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                        return workbook.xlsx.write(response).then(function() { response.end(); })
                });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message, details: null });
        }
}


const GeneratePurchaseOrderPdf = async(request, response) => {
        // (async () => {
                // // // launch a new chrome instance
                // // const purchaseorderid = request.query.purchaseorderid;
                // // const browser = await puppeteer.launch({
                // //   headless: true
                // // })
              
                // // // create a new page
                // // const page = await browser.newPage()
              
                // // // set your html as the pages content
                // // // const html = fs.readFileSync(`${__dirname}/templates/salesorder/salesordertemplate.html`, 'utf8')
                // // const dyn = await GenerateHTMLPurchaseOrder(purchaseorderid);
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

                // // const filename = `PurchaseOrder.pdf`;
                // // response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                // // response.setHeader('Content-Type', 'application/pdf');
                // // response.setHeader("Content-Disposition", "attachment; filename=" + filename);
                // // response.end(pdfBuffer);
        //       })()
}

const PurchaseOrder = {
        POExportList,
        POGetAllDropDownSources, 
        POSave,
        POGetAll,
        POGetDtails,
        GeneratePurchaseOrderPdf,
        POCancel,
        ExportPurchaseOrderToExcel,
        POSaveAdjustment
}
module.exports = PurchaseOrder;