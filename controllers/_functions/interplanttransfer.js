const db = require('../../database');
const { IsEmptyNullOrUndefined } = require('../../helpers/utils');

module.exports = {
    GenerateNewUuid: async ({ conn }) => {
        const res = await conn.query('select uuid() as uuid');
        return res[0][0].uuid;
    },
    SaveApprovers: async ({ conn, interplant_transfer_uuid }) => {
        let qry = `update interplant.interplant_transfer_approvers set date_approved = now(), approved_by = 'pre-approved' where interplant_transfer_uuid = uuid_to_bin(?,1)`;
        await conn.query(qry, [interplant_transfer_uuid]);

        qry = `insert into interplant.interplant_transfer_approvers (interplant_transfer_uuid, approver_user_id, alternate_approver_user_id, third_approver_user_id, approver_sequence)
                    values (uuid_to_bin(?,1), 'vijay','charlesceajr', 'mike', 1);
                    `;

        await conn.query(qry, [interplant_transfer_uuid]);
    },
    GenerateInterplantNo: async ({ conn, details }) => {
        let blnForceRegerenateNo = false;
        if (!IsEmptyNullOrUndefined(details.interplant_no)) {
            const qryCheckPrefix = `
                SELECT CONCAT(prefix, '-') as prefix from interplant.interplant_types WHERE interplant_type_uuid = uuid_to_bin(?,1);
            `;
            const resCheck = await conn.query(qryCheckPrefix, [details.interplant_type_uuid]);
            blnForceRegerenateNo = !details.interplant_no.startsWith(resCheck[0][0].prefix);
        }

        if (IsEmptyNullOrUndefined(details.interplant_no) || blnForceRegerenateNo) {
            const qryNewNo = `  
            UPDATE interplant.interplant_types SET sequence_no = LAST_INSERT_ID(sequence_no) + 1;
            SELECT CONCAT_WS('-', prefix, LPAD((LAST_INSERT_ID() + 1), 5, '0')) as sequence_no from interplant.interplant_types WHERE interplant_type_uuid = uuid_to_bin(?,1);
            `;

            const resNewNo = await conn.query(qryNewNo, [details.interplant_type_uuid, details.interplant_type_uuid]);
            details.interplant_no = resNewNo[0][1][0].sequence_no;
        }

        return details.interplant_no;
    }
}