const db = require('../../database');
const { RemoveObjectKeys } = require('../../utils/utils');

function ExtractRecords({ record, primaryKey, entered_by }) {
  const uuid = require('uuid');
  record.entered_by = entered_by;
  record.date_entered = '';
  if (uuid.validate(record[primaryKey])) {
    record[primaryKey] = null;
  }
  return record
}

module.exports = {
  SaveList: async ({ conn, table_name, primaryKey, editPrimaryKey, added_records, edited_records, deleted_records, entered_by, field_functions = {} }) => {
    const sql = require('../../sql-query-generator');


    for (let i = 0, t = added_records.length; i < t; i++) {
      const add = ExtractRecords({ record: added_records[i], primaryKey, entered_by });
      const qryAdd = sql.insertOnDuplicateUpdate(table_name, add, { date_entered: 'now()', ...field_functions });
      await conn.query(qryAdd.text, qryAdd.values);
    }

    let pk = editPrimaryKey || primaryKey;
    for (let i = 0, t = edited_records.length; i < t; i++) {
      let editedRecord = edited_records[i];
      if (editPrimaryKey !== '') {
        editedRecord = RemoveObjectKeys(editedRecord, [primaryKey, editPrimaryKey])
      }

      const edit = ExtractRecords({ record: editedRecord, primaryKey: pk, entered_by }); //ExtractRecords({ record: edited_records[i], primaryKey, entered_by });
      const qryEdit = sql.update(table_name, edit, { date_entered: 'now()' }).where({ [pk]: edited_records[i][primaryKey] })
      await conn.query(qryEdit.text, qryEdit.values);
    }

    for (let i = 0, t = deleted_records.length; i < t; i++) {
      const qryDelete = `update ${table_name} set is_cancelled = 1, cancelled_by = ?, date_cancelled = now() where ${pk} = ?`;
      await conn.query(qryDelete, [entered_by, deleted_records[i][primaryKey]]);
    }
  }
}