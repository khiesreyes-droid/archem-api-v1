const db = require('../db');

const GetAllTanks = async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry = `select tank_id, cast(tank_no as char) as tank_no, tank_no as tank_num, content, tank_code, item_group from tanks where deleted = 0 order by tank_num;
                             select courses_id from courses where deleted = 0 order by order_shown;
                        `;
                const res = await db.query(qry);
                response.json({ success: true, tanks: res[0], courses: res[1] });
        }catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const GetAllFractional= async(request, response) => {
        try {
                db.SetDbName('archem');
                const qry =`call sp_Fractional_GetAll(?)`

                const res = await db.query(qry, [request.query.tankid]);
                response.json({ success: true, list: res[0], fractionlist: res[1] });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const SaveFractional = async(request, response) => {
        try {
                db.SetDbName('archem');
                const tankid = request.body.data.tankid;
                const changes = request.body.data.changes;
                const changesDaily = request.body.data.changesdaily;
                const deletedrows = request.body.data.deletedrows;
                // const deletedrowsdaily = request.body.data.deletedrowsdaily;
                // const modifiedby = request.body.modifiedby;

                let changedRows = [];
                let errorRows = [];
                for (let change of changes) {
                        const coursesid = change.tankid.replace('t_','');
                        const qry = `
                        set @fractionalpertankid = null;

                        select fractional_per_tank_id into @fractionalpertankid from fractional_per_tank where fraction_m = ${change.fraction_m} and courses_id = '${coursesid}' and tank_id=${tankid} and deleted = false;
                        REPLACE INTO fractional_per_tank SET fractional = ${change.value}, fractional_per_tank_id = @fractionalpertankid, fraction_m = ${change.fraction_m},  courses_id = '${coursesid}', tank_id = ${tankid}; 
                        `;

                        try {
                                await db.query(qry);
                                changedRows.push({row: change.row, col: change.col});
                        } catch (error){
                                errorRows.push({row: change.row, col: change.col, error: error });
                        }
                }

                let changedRowsDaily = [];
                let errorRowsDaily = [];
                for (let change of changesDaily) {
                        const coursesid = change.tankid.replace('t_','');
                        const qry = `
                        set @fractionaldailysourceid = null;
                        set @fractionalpertankdaily = null;

                        select fractional_daily_source_id into @fractionaldailysourceid from fractional_daily_source where fractional_daily_source_name = '${change.fractional_daily_source_name}' and deleted = 0;
                        select fractional_per_tank_daily into @fractionalpertankdaily from fractional_per_tank_daily where fractional_daily_source_id = @fractionaldailysourceid and courses_id = '${coursesid}' and tank_id=${tankid} and deleted = false;
                        REPLACE INTO fractional_per_tank_daily SET fractional = ${change.value}, fractional_per_tank_daily = @fractionalpertankdaily, fractional_daily_source_id = @fractionaldailysourceid,  courses_id = '${coursesid}', tank_id = ${tankid}; 
                        `;

                        try {
                                await db.query(qry);
                                changedRowsDaily.push({row: change.row, col: change.col});
                        } catch (error){
                                errorRowsDaily.push({row: change.row, col: change.col, error: error });
                        }
                }

                for (let row of deletedrows) {
                        const qry = `update fractional_per_tank set deleted = 1 where tank_id = ${tankid} and fraction_m=${row}`;
                        await db.query(qry);
                } 

                response.json({success: true, changedrows: changedRows, errorrows: errorRows });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}
 
const Fractional = { 
        GetAllTanks,
        GetAllFractional,
        SaveFractional
        // SaveAllSG
}

module.exports = Fractional;