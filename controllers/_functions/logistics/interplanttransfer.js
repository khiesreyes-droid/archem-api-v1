const { P } = require('pino');
const db = require('../../../database');
const { NullIfEmpty, IsEmptyNullOrUndefined } = require('../../../helpers/utils');
const { escapeSpecialChars, RemoveObjectKeys, Uuid_To_Bin } = require('../../../utils/utils');

module.exports = {
  SetToNullEmptyFields: ({ details }) => {
    const paramsToNullIfEmpty = [
      'main_contract_quantity', 'excess_contract_quantity', 'estimated_qty_to_load',
      'tagoloan_scale', 'tablon_scale', 'weight_diff', 'qty_delivered', 'balance'
    ];

    paramsToNullIfEmpty.forEach(p => details[p] = NullIfEmpty(details[p]));
    return details;
  },
  DeletePreviousExcessDetails: async ({ conn, interplant_transfer_transaction_uuid }) => {
    await conn.query(`
    select @excess_on_interplant_transfer_transaction_uuid = excess_on_interplant_transfer_transaction_uuid
    from interplant.interplant_transfer_transactions
    where interplant_transfer_transaction_uuid = uuid_to_bin(?,1);

    delete from interplant.interplant_transfer_transactions where interplant_transfer_transaction_uuid = @excess_on_interplant_transfer_transaction_uuid;`,
      [interplant_transfer_transaction_uuid]);

  },
  RemoveExtraFields: ({ details }) => {
    return RemoveObjectKeys(details, [
      'interplant_transfer_no', 'is_verified', 'is_for_verification', 'verified_by', 'is_cancelled'
    ]);
  },
  GetNewTransactionNo: async ({ conn, interplant_transfer_no, inter_plant_transfer_uuid, main_interplant_transfer_uuid }) => {
    const qry = `
    select interplant_no into @interplant_no from interplant.interplant_transfer where interplant_transfer_uuid = uuid_to_bin(?,1);

    select concat(@interplant_no, '-', LPAD((coalesce(MAX(auto_gen_transaction_no),0) + 1), 3, 0)) as new_interplant_transfer
    from interplant.interplant_transfer_transactions 
    where main_interplant_transfer_uuid = uuid_to_bin(?,1) 
    `
    const res = await conn.query(qry, [main_interplant_transfer_uuid, main_interplant_transfer_uuid]);


    return res[0][1][0].new_interplant_transfer;
  },
  SaveInterplantTransfer: async ({ conn, details }) => {
    const sql = require('../../../sql-query-generator');
    details.date_entered = null;

    const resDesignations = await conn.query(`
      SELECT accounting_supervisor, logistics_supervisor, plant_manager, terminal_head
      FROM archem_master.vw_job_designations;`)

    details.accounting_supervisor = resDesignations[0][0].accounting_supervisor
    details.logistics_supervisor = resDesignations[0][0].logistics_supervisor
    details.plant_manager = resDesignations[0][0].plant_manager
    details.terminal_head = resDesignations[0][0].terminal_head

    const qryAtw = sql.insertOnDuplicateUpdate('interplant.interplant_transfer_transactions',
      details,
      {
        interplant_transfer_transaction_uuid: Uuid_To_Bin(details.interplant_transfer_transaction_uuid),
        date_entered: 'now()',
        main_interplant_transfer_uuid: Uuid_To_Bin(details.main_interplant_transfer_uuid),
        excess_interplant_transfer_uuid: Uuid_To_Bin(details.excess_interplant_transfer_uuid),
        main_on_interplant_transfer_transaction_uuid: Uuid_To_Bin(details.main_on_interplant_transfer_transaction_uuid),
        excess_on_interplant_transfer_transaction_uuid: Uuid_To_Bin(details.excess_on_interplant_transfer_transaction_uuid)
      });

    await conn.query(qryAtw.text, qryAtw.values);

    const qryUpdateClose = ` 
            update interplant.interplant_transfer_transactions set 
                date_closed = case when date_closed is not null then date_closed  
                                   when status_id = 2 and date_closed is null then now()
                                   else date_closed
                              end,
                closed_by   = case when closed_by is not null then closed_by  
                                    when status_id = 2 and closed_by is null then entered_by
                                    else closed_by
                               end
            where interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
            `;
    await conn.query(qryUpdateClose, [details.interplant_transfer_transaction_uuid]);
  },
  SaveInterplantSeals: async ({ conn, seals, interplant_transfer_transaction_uuid }) => {
    await conn.query(`
    UPDATE logistics.seals a 
    inner JOIN interplant.interplant_seal_usage b on a.seal_id = b.seal_id
    set a.is_used = 0
    WHERE b.interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
    `, [interplant_transfer_transaction_uuid])

    await conn.query('delete from interplant.interplant_seal_usage where interplant_transfer_transaction_uuid = uuid_to_bin(?,1)', [interplant_transfer_transaction_uuid])
    let vals = [];
    for (let i = 0, t = (seals || []).length; i < t; i++) {
      vals.push(`(uuid_to_bin('${interplant_transfer_transaction_uuid}',1), ${seals[i]} )`);
    }
    if (vals.length > 0) {
      await conn.query(`insert into interplant.interplant_seal_usage (interplant_transfer_transaction_uuid, seal_id) values ${vals.join(',')}`);

      await conn.query(`
    UPDATE logistics.seals a 
    inner JOIN interplant.interplant_seal_usage b on a.seal_id = b.seal_id
    set a.is_used = 1
    WHERE b.interplant_transfer_transaction_uuid = uuid_to_bin(?,1);
    `, [interplant_transfer_transaction_uuid])
    }
  },
  UpdateInterplantBalance: async ({ conn, main_interplant_transfer_uuid }) => {
    await conn.query(`call interplant.sp_interplant_update_balance(?)`, [main_interplant_transfer_uuid])
  }
}