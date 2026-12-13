const db = require('../../../../database');

module.exports = {
    GetMasterTables: async(request, response, next) => {
        try {
            // const {} = request.query;
            const qry = `
                select mrt.request_type_code, mrt.request_type_name FROM master_request_types mrt;
                select mrs.request_status_code, mrs.request_status_name from master_requests_status mrs;
            `
    
            const res = await db.query(qry);
            return response.json({ types: res[0], status: res[1] });
        } catch (err) {
            next(err);
        }
    },
}