const db = require('../../../db');
const GenerateHTMLPurchaseOrder = async(purchaseorderid) => {
        
        db.SetDbName("Logistics");
        const qry = `
        
                select po.purchase_order_no,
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
                        coalesce(ft.freight_type_name, '') as freight_type,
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
                        coalesce(po.documents_required, '') as documents_required
                from purchase_order po
                inner join suppliers on po.supplier_id = suppliers.supplier_id
                inner join products prod on po.product_id = prod.product_id
                inner join packaging pack on po.packaging_id = pack.packaging_id
                inner join uom on po.uom_id = uom.uom_id
                left join freight_type ft on po.freight_type_id = ft.freight_type_id
                left join tender_of_delivery tod on po.tender_of_delivery_id = tod.tender_of_delivery_id
                left join companies po_c on po.p_o_company_id = po_c.company_id
                left join companies po_d on po.p_d_company_id = po_d.company_id,
                json_table(IFNULL(po.hauler_company_id, '[0]'), '$[*]' columns(id int path '$')) t
                left join haulers h on t.id = h.hauler_id 
                where po.purchase_order_id = ?;
        `;

        const rows = await db.query(qry, [purchaseorderid]);
        const row = rows[0];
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
                        td.quality-remarks > div { min-height: 55px; }
                        tr.product-cell td { padding-top: 10px; padding-bottom: 10px; }

                        td.bordered-cell { border: 1px solid black; }
                        td.p-no-margin p { margin: 0px; padding: 2px; }
        
                        table.table-sub-table  { border-collapse: collapse;}
                        table.table-sub-table td { border: 0px !important; }
                        table.table-sub-table td:nth-child(1) { width: 110px }
                        .data-space span { white-space: pre !important;}
                        td.text-bold { font-weight: bold; }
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
                                                                        BOOKING NOTE (PURCHASE)<br> 
                                                                </td>
                                                                <td class="so-no">
                                                                        No. ${row.purchase_order_no}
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
                                                                <td class="label">SUPPLIER</td>
                                                                <td>${row.supplier}</td>
                                                                <td class="label">PO NUMBER</td>
                                                                <td>${row.po_number}</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">REPRESENTATIVE</td>
                                                                <td>${row.representative}</td>
                                                                <td class="label">ORDER DATE</td>
                                                                <td>${row.order_date}</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">TIN</td>
                                                                <td>${row.tin_number}</td>
                                                                <td class="label">CONTACT NO.</td>
                                                                <td>${row.contact_no}</td>
                                                        </tr>
                                                        <tr>
                                                                <td class="label">ADDRESS</td>
                                                                <td colspan="3">${row.address}</td> 
                                                        </tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr>
                                        <td class="table-header-info">PRODUCT INFORMATION</td>
                                        <td class="table-header-info text-left" style="padding-left: 15px !important">SHIPPING INSTRUCTIONS</td>
                                </tr>
                                <tr>
                                        <td style="width: 50%;padding:0px; padding-right: 10px;">
                                                <table>
                                                        <tr>
                                                                <td style="padding: 0px">
                                                                        <table style="border-collapse: collapse;" class="bordered product-info">
                                                                                <tr>
                                                                                        <td class="label">DESCRIPTION</td>
                                                                                        <td class="label text-left">PACKAGING</td>
                                                                                </tr>
                                                                                <tr class="product-cell">
                                                                                        <td class="text-center">${row.product}</td>
                                                                                        <td class="text-center">${row.packaging_name}</td>
                                                                                <tr>
                                                                                        <td colspan="2" class="label">QUANTITY</td>
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2" class="text-center">${row.quantity}</td>
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2" class="label">QUALITY</td> 
                                                                                </tr>
                                                                                <tr>
                                                                                        <td colspan="2"> 
                                                                                                ${row.quality} 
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
                                                                        ${row.other_terms}
                                                                </td>
                                                        </tr>
                                                </table>
                                                
                                        </td>
                                        <td style="width: 50%;padding-left: 10px">
                                                <table style="border-collapse: collapse;" class="bordered shipping-info">
                                                        <tr><td class="label" colspan="2">DELIVERY TERMS</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Freight Type:</td><td class="text-left">${row.freight_type}</td></tr>
                                                                        <tr><td>Shipping Terms:</td><td class="text-left">${row.shipping_terms}</td></tr>
                                                                        <tr><td>Tender of Pick-up:</td><td class="text-left">${row.tender_of_pickup}</td></tr>
                                                                        <tr><td>Pick-up Dates:</td><td class="text-left">${row.pick_up_dates}</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">HAULER</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">${row.hauler}</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">${row.hauler_representative}</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">${row.hauler_contact_no}hauler_contact_no</td></tr>
                                                                        <tr><td>Allowable Lead Time:</td><td class="text-left">${row.allowable_lead_time}</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">POINT OF ORIGIN/S</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">${row.po_company}</td></tr>
                                                                        <tr><td>Address:</td><td class="text-left">${row.p_o_address}</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">${row.p_o_representative}</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">${row.p_o_contact_no}</td></tr>
                                                                </table>
                                                        </td></tr>
                                                        <tr><td class="label" colspan="2">POINT OF DESTINATION/S</td> </tr>
                                                        <tr><td colspan="2">
                                                                <table class="table-sub-table">
                                                                        <tr><td>Company Name:</td><td class="text-left">${row.pd_company}</td></tr>
                                                                        <tr><td>Address:</td><td class="text-left">${row.p_d_address}</td></tr>
                                                                        <tr><td>Representative:</td><td class="text-left">${row.p_d_representative}</td></tr>
                                                                        <tr><td>Contact No:</td><td class="text-left">${row.p_d_contact_no}</td></tr>
                                                                </table>
                                                        </td></tr>
                                                </table>
                                        </td>
                                </tr>
        
                                <tr><td colspan="2" class="table-header-info">DOCUMENTS REQUIRED</td></tr>
                                <tr>
                                        <td colspan="2" class="bordered-cell p-no-margin data-space"> 
                                                ${row.documents_required}
                                        </td>
                                </tr>
                                <tr>
                                <td colspan="2">
                                        <table class="table noborder">
                                                <tr>
                                                        <td class="text-bold text-center">Prepared by:</td>
                                                        <td class="text-bold text-center">Approved by:</td>
                                                        <td class="text-bold text-center">Noted by:</td>
                                                        <td class="text-center" rowspan="4">CC: Rommel Yabut<br/>Joemar Claros<br/>Rey Glenn Temario</td>
                                                </tr>
                                                <tr><td colspan="3">&nbsp;</td> </tr>
                                                <tr><td colspan="3">&nbsp;</td> </tr>
                                                <tr><td colspan="3">&nbsp;</td> </tr>
                                                <tr>
                                                        <td class="text-center">Mark Alejandro</td>
                                                        <td class="text-center">Mariano Mc Arnold E. Lim, Jr.</td>
                                                        <td class="text-center">Vijay Rajaindran</td>
                                                        <td></td>
                                                </tr>
                                                <tr>
                                                        <td class="text-center">Accounting Supervisor</td>
                                                        <td class="text-center">President</td>
                                                        <td class="text-center">Plant Manager</td>
                                                        <td></td>
                                                </tr>
                                        </table>
                                </td>
                        </tr>
                        </table>
                </div>
        </body>
        
        </html>`;
}

module.exports =  { GenerateHTMLPurchaseOrder };