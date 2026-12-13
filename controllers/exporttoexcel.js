const Excel = require('exceljs');
const uuid = require('uuid');
const fs = require('fs');

module.exports = {
      ExportRowsToExcel: async(rows) => {
                let workbook = new Excel.Workbook();
                let worksheet = workbook.addWorksheet('Report')
                
                const guidForClient = uuid.v1();
                const pathNameWithGuid = `${guidForClient}_result.xlsx`;

                const firstRow = rows[0];
                let sheetColumns = [];
                
                for (let key in firstRow) {
                        sheetColumns.push({header: key, key: key});
                }
                worksheet.columns = sheetColumns;

                rows.forEach((e, index) => {  
                        worksheet.addRow({
                        ...e 
                        }).commit();
                });

                const streamExcel = () => new Promise((resolve, reject) => {
                        workbook.xlsx.writeFile(pathNameWithGuid).then(() => {
                                const stream = fs.createReadStream(pathNameWithGuid);
                                stream.on('close', () => {
                                        fs.unlink(pathNameWithGuid, (error) => {
                                                if (error) {
                                                        console.log(error);
                                                }
                                        });
                                });
                
                                resolve(stream);
                        },
                                (err) => {
                                        console.log(err);
                                });
                });
 
                // streamExcel().then((streamfile) => {
                //                 return streamfile;
                //         }).catch((err) => {
                //                 console.log(err);
                //         })
                const streamFile = await streamExcel();
                return streamFile;
                 
        }

}