const db = require('../../../database');

module.exports = {
    GetPaymentTerms: async (request, response, next) => {
        try {
            const qry = `
            select BIN_TO_UUID(shipping_payment_terms_id,1) as shipping_payment_terms_id, shipping_payment_terms, entered_by, date_entered
            from purchasing.master_shipping_payment_terms 
            where transaction_type = 'PO' and is_cancelled = FALSE 
            order BY shipping_payment_terms
            `
            const res = await db.query(qry);
            return response.json(res);
        } catch (err) {
            next(err);
        }
    },
    SaveNonRawPaymentTerms: async (req, response, next) => {
        let conn = null;
        try {
            const { added_records, edited_records, deleted_records, entered_by } = req.body;

            conn = await db.connection();
            await conn.beginTransaction();

            for (let add of added_records) {
                const qry = `
                insert into purchasing.master_shipping_payment_terms (transaction_type, shipping_payment_terms_id, shipping_payment_terms, entered_by, date_entered) 
                values ('PO',uuid_to_bin(uuid(),1), ?, ?, now());
                `
                await conn.query(qry, [add.shipping_payment_terms, entered_by]);
            }

            for (let edit of edited_records) {
                const qry = `
                update purchasing.master_shipping_payment_terms set
                    shipping_payment_terms = ?, 
                    entered_by = ?, 
                    date_entered = now()
                where shipping_payment_terms_id = uuid_to_bin(?,1);
                `
                await conn.query(qry, [edit.shipping_payment_terms, entered_by, edit.shipping_payment_terms_id]);
            }

            for (let del of deleted_records) {
                const qry = `
                update purchasing.master_shipping_payment_terms set
                    is_cancelled = 1, 
                    cancelled_by = ?, 
                    date_cancelled = now()
                where shipping_payment_terms_id = uuid_to_bin(?,1);
                `
                await conn.query(qry, [entered_by, del.shipping_payment_terms_id]);
            }


            await conn.commit();
            await conn.release();
            return response.json(true);
        } catch (err) {
            if (conn) {
                await conn.rollback();
                await conn.release();
            }
            next(err);
        }
    },
}