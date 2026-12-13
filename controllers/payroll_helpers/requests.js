const { SelectObjectKeys } = require('../../utils/utils');

 function GetEmployeeApproversFieldForRequest({request_type=''}) {
    let approver_set_field = '';
    switch (request_type.toLowerCase()) {
        case 'ot':
            approver_set_field = 'overtime_approver_set_uuid';
            break;
        case 'ob':
            approver_set_field = 'official_business_trip_approver_set_uuid';
            break;
        case 'sc':
            approver_set_field = 'shift_change_approver_set_uuid';
            break;
        case 'loa':
            approver_set_field = 'leaves_approver_set_uuid';
            break;
        case 'out':
            approver_set_field = 'undertime_approver_set_uuid';
            break;
        case 'tc':
            approver_set_field = 'time_correction_approver_set_uuid';
            break;
        case 'fts':
            approver_set_field = 'fts_approver_set_uuid';
            break;
        default:
            break;
    }
    return approver_set_field;
}

async function SaveRequestsAndApprovers({ conn, params }) {
    const sql = require('../../sql-query-generator');
    const requests = SelectObjectKeys(params, ['request_uuid', 'employee_uuid', 'request_type_code', 'request_status_code', 'remarks', 'requested_by']);
    const qryRequests = sql.replaceInto('payroll.requests', requests,
                            { request_uuid: `uuid_to_bin('${params.request_uuid}',1)`,
                                employee_uuid: `uuid_to_bin('${params.employee_uuid}',1)`
                            }
                        );

    await conn.query(qryRequests.text, qryRequests.values); 
    await InsertUpdateApprovers({ conn, request_type_code: params.request_type_code, request_uuid: params.request_uuid, employee_uuid: params.employee_uuid });
}

async function InsertUpdateApprovers({ conn, request_type_code, request_uuid, employee_uuid }) {
    const approver_set_field = GetEmployeeApproversFieldForRequest({ request_type: request_type_code });
    
    await conn.query(`delete from payroll.requests_approvers where request_uuid = uuid_to_bin(?,1)`, [request_uuid]);

    const qryApprovers = `
    insert into payroll.requests_approvers (request_uuid, approver_employee_uuid, alternate_approver_employee_uuid, approver_sequence_no)
    select uuid_to_bin(?,1), a.approver_employee_uuid, a.alternate_approver_employee_uuid, a.approver_sequence_no
    from payroll.employee_requests_approval_set a
    where a.employee_uuid = uuid_to_bin(?,1);
    `;

    const res = await conn.query(qryApprovers, [request_uuid, employee_uuid]);
    if (res[0].affectedRows === 0) {
        const qryApprovers = `
        insert into payroll.requests_approvers (request_uuid, approver_employee_uuid, alternate_approver_employee_uuid, approver_sequence_no)
        select uuid_to_bin(?,1), a.approver_employee_uuid, a.alternate_approver_employee_uuid, a.approver_sequence_no
        from payroll.master_approver_set_details a ;
        `;

        const res = await conn.query(qryApprovers, [request_uuid]);
    }
}

module.exports = { GetEmployeeApproversFieldForRequest, InsertUpdateApprovers, SaveRequestsAndApprovers}