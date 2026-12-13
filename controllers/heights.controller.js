const db = require('../db');
const Excel = require('exceljs');
const uuid = require('uuid'); 
const moment = require('moment');

function toColumnName(num) {
        for (var ret = '', a = 1, b = 26; (num -= a) >= 0; a = b, b *= 26) {
          ret = String.fromCharCode(parseInt((num % b) / a) + 65) + ret;
        }
        return ret;
}

const ExportHeights = async(request, response) => {
        try {
                db.SetDbName('archem');
                // const params = request.query;
                const qrySP = `call sp_Heights_GetAll()`;
                const res = await db.query(qrySP);

                const qryTanks = 'select tank_id, tank_no, tank_code from tanks where deleted = 0;'
                const resTanks = await db.query(qryTanks);

                let workbook = new Excel.Workbook();
                let ws = workbook.addWorksheet('Report')
                
                // const guidForClient = uuid.v1();
                // const pathNameWithGuid = `${guidForClient}_result.xlsx`;

                const rows = res[0]; 
                let sheetColumns = []; 
                sheetColumns.push({ key: `height_meter`});

                ws.getCell("A1").value = "Tank No";
                ws.getCell("A2").value = "Height, m"; 

                let col = 2; 

                for (let tank of resTanks) {
                        const column = toColumnName(col);
                        ws.getCell(column + '1').value = tank.tank_no;
                        ws.getCell(column + '2').value = tank.tank_code;
                        sheetColumns.push({ key: `t_${tank.tank_id}`});

                        col++;
                } 

                ws.columns = sheetColumns;
                
                rows.forEach((e, index) => {  
                        ws.addRow({
                        ...e 
                        }).commit();
                });

                for (let i=2; i< col; i++) {
                        ws.getColumn(i).numFmt = '#,##0;[Red](#,##0);"-";@';
                }
 

                // ws.getCell("A1").alignment = { vertical: 'middle', horizontal: 'center' };
                // ws.getCell("B1").alignment = { vertical: 'middle', horizontal: 'center' };
                // ws.getCell("C1").alignment = { vertical: 'middle', horizontal: 'center' };
                // ws.getCell("D1").alignment = { vertical: 'middle', horizontal: 'center' }; 

                response.setHeader('Access-Control-Expose-Headers', "Content-Disposition"); //IMPORTANT FOR React.js content-disposition get Name
                response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
                response.setHeader("Content-Disposition", "attachment; filename=inventorysummaryreport.xlsx");
                return workbook.xlsx.write(response).then(function() { response.end(); })

                // return response.json({success: true});
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}


const GetAllTanks = async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry = `select tank_id, tank_no tank_no, tank_code, content from tanks where deleted = 0 order by tank_no`;
                const res = await db.query(qry);
                response.json({ success: true, tanks: res });
        }catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const GetAllHeights= async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry =`call sp_Heights_GetAll()`

                const res = await db.query(qry);
                response.json({ success: true, list: res[0] });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}


const SaveAllHeights = async(request, response) => {
        try {  
                db.SetDbName('archem');
                const changes = request.body.changes;
                const deletedrows = request.body.deletedrows;

                let changedRows = [];
                let errorRows = [];
                for (let change of changes) {
                        const tankid = change.tankid.replace('t_','');
                        const qry = `
                        set @tankheightid = null;

                        select tank_height_id into @tankheightid from tank_heights where height_meter = ${change.height_meter} and tank_id = ${tankid} and deleted = false;
                        REPLACE INTO tank_heights SET volume = ${change.value}, tank_height_id = @tankheightid, height_meter = ${change.height_meter}, tank_id = ${tankid}; 
                        `;

                        try {
                                await db.query(qry);
                                changedRows.push({row: change.row, col: change.col});
                        } catch (error){
                                errorRows.push({row: change.row, col: change.col, error: error });
                        }
                }

                for (let row of deletedrows) {
                        const qry = `update tank_height_id set deleted = 1 where height_meter = ${row}`;
                        await db.query(qry);
                }

                response.json({success: true, changedrows: changedRows, errorrows: errorRows });
        }catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}
 
const Heights = { 
        GetAllTanks,
        GetAllHeights,
        SaveAllHeights,
        ExportHeights
        // SaveAllSG
}

module.exports = Heights;