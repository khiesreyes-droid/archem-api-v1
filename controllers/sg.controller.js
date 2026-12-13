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

const ExportSG = async(request, response) => {
        try {
                db.SetDbName('archem');
                // const params = request.query;
                const qrySP = `call sp_SG_GetAll()`;
                const res = await db.query(qrySP);

                const qryTanks = 'select tank_id, tank_no, tank_code from tanks where deleted = 0;'
                const resTanks = await db.query(qryTanks);

                let workbook = new Excel.Workbook();
                let ws = workbook.addWorksheet('Report')
                
                // const guidForClient = uuid.v1();
                // const pathNameWithGuid = `${guidForClient}_result.xlsx`;

                const rows = res[0]; 
                let sheetColumns = []; 
                sheetColumns.push({ key: `temp_degc`});

                ws.getCell("A1").value = "Tank No";
                ws.getCell("A2").value = "Temp, degC"; 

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
                        ws.getColumn(i).numFmt = '#,##0.0000;[Red](#,##0.0000)';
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

const SaveAllSG = async(request, response) => {
        try {  
                db.SetDbName('archem');
                const changes = request.body.changes;
                const deletedrows = request.body.deletedrows;

                let changedRows = [];
                let errorRows = [];
                for (let change of changes) {
                        const tankid = change.tankid.replace('t_','');
                        const qry = `
                        set @sgid = null;

                        select sg_id into @sgid from sg where temp_degc = ${change.temp_degc} and tank_id = ${tankid} and deleted = false;
                        REPLACE INTO sg SET gravity = ${change.value}, sg_id = @sgid, temp_degc = ${change.temp_degc}, tank_id = ${tankid}; 
                        `;

                        try {
                                await db.query(qry);
                                changedRows.push({row: change.row, col: change.col});
                        } catch (error){
                                errorRows.push({row: change.row, col: change.col, error: error });
                        }
                }

                for (let row of deletedrows) {
                        const qry = `update sg set deleted = 1 where temp_degc = ${row}`;
                        await db.query(qry);
                }

                response.json({success: true, changedrows: changedRows, errorrows: errorRows });
        }catch (error) {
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

const GetAllSG = async(request, response) => {
        try {
                db.SetDbName('archem');
                let qry =`set @sql = '';

                SELECT
                  GROUP_CONCAT(DISTINCT
                               CONCAT('MAX(IF(sg.tank_id = ', tank_id,',sg.gravity,null)) AS t_',tank_id,'') 
                              ) INTO @sql
                FROM tanks
                where deleted = 0;
                
                set @sql = CONCAT('select td.temp_degc,', @sql, '
                                      from temp_degc td
                                      left join sg on td.temp_degc = sg.temp_degc
                                      group by td.temp_degc
                                      order by td.temp_degc;');
                #select @sql;
                
                PREPARE stmt from @sql;
                execute stmt;
                deallocate prepare stmt;`

                qry = 'call sp_SG_GetAll()';

                const res = await db.query(qry);
                response.json({ success: true, list: res[0] });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}
 
const SG = { 
        GetAllTanks,
        GetAllSG,
        SaveAllSG,
        ExportSG
}

module.exports = SG;