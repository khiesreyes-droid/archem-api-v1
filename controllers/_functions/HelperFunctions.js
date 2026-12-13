
module.exports = {
    GetNewSequenceNo: async ({ db, sequence_name, prefix = '', padZeroLength = 0 }) => {
        const qry = `
        UPDATE logistics.sequence_table SET sequence_no = LAST_INSERT_ID(sequence_no) + 1 WHERE sequence_name = ?;
        SELECT LAST_INSERT_ID() + 1 as sequence_no;
        `;
        const res = await db.query(qry, [sequence_name]);
        let seqNo = res[0][1][0].sequence_no;
        if (padZeroLength > 0) {
            seqNo = `${prefix}${seqNo.toString().padStart(padZeroLength, '0')}`
        }
        return seqNo;
    }
}