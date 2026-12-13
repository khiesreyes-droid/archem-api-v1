const db = require('../../../database');

module.exports = {
        DownloadMultipleFilesAsZip: async (request, response) => {
                const AdmZip = require("adm-zip");

        },
        DownloadReceivingReport: async (request, response) => {
                try {
                        const Excel = require('exceljs');
                        let filter = '';
                        if (request.query.filter) {
                                filter = request.query.filter;
                                filter = ' where ' + filter.replace(/"/g, '');
                        }
                        const moment = require('moment')
                        const qry = `call logistics.sp_Receiving_Report(?, '')`;

                        const res = await db.query(qry, [filter]);
                        let workbook = new Excel.Workbook();
                        const filename = `receiving_report_${moment().format('MMDDYYYY')}.xlsx`;
                        const file = __dirname + `/templates/receivingreport.xlsx`;

                        // const otherterms = convert(res[0].other_terms, { wordwrap: false, leadingLineBreaks: 0, singleNewLineParagraphs: true});
                        const utils = require('../../../utils');
                        let rowCtr = 1, rowStart = 2;
                        workbook.xlsx.readFile(file)
                                .then(function () {
                                        let worksheet = workbook.getWorksheet("report");
                                        worksheet.getCell(`B3`).value = moment().format('dddd, D MMMM YYYY');
                                        // worksheet.getCell(`U4`).value = res[1][0].beginning_seal;
                                        for (let report of res[0]) {
                                                rowCtr++;
                                                worksheet.getCell(`B${rowCtr}`).value = report.delivery_date;
                                                worksheet.getCell(`C${rowCtr}`).value = report.supplier;
                                                worksheet.getCell(`D${rowCtr}`).value = report.hauler_atl_no;
                                                worksheet.getCell(`E${rowCtr}`).value = report.ticket_no;
                                                worksheet.getCell(`F${rowCtr}`).value = report.truck_plate_number;
                                                worksheet.getCell(`G${rowCtr}`).value = report.product;
                                                worksheet.getCell(`H${rowCtr}`).value = report.haulers_name;
                                                worksheet.getCell(`I${rowCtr}`).value = utils.tryParseStringToNumber(report.archem_weight_kg);
                                                worksheet.getCell(`J${rowCtr}`).value = utils.tryParseStringToNumber(report.archem_weight_liters);
                                                worksheet.getCell(`K${rowCtr}`).value = utils.tryParseStringToNumber(report.suppliers_weight_kg);
                                                worksheet.getCell(`L${rowCtr}`).value = utils.tryParseStringToNumber(report.suppliers_weight_liters);
                                                worksheet.getCell(`M${rowCtr}`).value = utils.tryParseStringToNumber(report.drain_qty_in_kgs);
                                                worksheet.getCell(`N${rowCtr}`).value = utils.tryParseStringToNumber(report.drain_qty_in_liters);
                                                worksheet.getCell(`O${rowCtr}`).value = utils.tryParseStringToNumber(report.weight_difference);
                                                worksheet.getCell(`P${rowCtr}`).value = report.status;
                                                worksheet.getCell(`Q${rowCtr}`).value = report.remarks;

                                                const colNums = ['I', 'J', 'K', 'L', 'M', 'N', 'O'];
                                                colNums.forEach(col => {
                                                        worksheet.getCell(`${col}${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                                                });
                                        }

                                        rowCtr += 2;

                                        const colSum = ['I', 'J', 'K', 'L', 'M', 'N', 'O'];
                                        worksheet.getCell(`B${rowCtr}`).value = 'TOTAL';
                                        worksheet.getCell(`B${rowCtr}`).font = { bold: true };

                                        colSum.forEach(col => {
                                                worksheet.getCell(`${col}${rowCtr}`).value = { formula: `SUM(${col}${rowStart}:${col}${rowCtr - 1})` };
                                                worksheet.getCell(`${col}${rowCtr}`).numFmt = '_-* #,##0_-;-* #,##0_-;_-* "-"??_-;_-@_-';
                                                worksheet.getCell(`${col}${rowCtr}`).font = { bold: true };
                                        })



                                        for (let rowNumber = rowStart; rowNumber <= rowCtr; rowNumber++) {
                                                for (let i = 2; i <= 18; i++) {
                                                        worksheet.getCell(`${utils.toColumnName(i)}${rowNumber}`).border = {
                                                                top: { style: 'thin' },
                                                                left: { style: 'thin' },
                                                                bottom: { style: 'thin' },
                                                                right: { style: 'none' }
                                                        }
                                                }
                                        }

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
}