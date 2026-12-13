const { RemoveObjectKeys, isEmptyNullOrUndefined } = require('../utils/utils');
const Statement = require('./statement');

function ExtractColumnsAndValues(fields, functions) {
  let columns = Object.keys(fields).map((v) => `${v} = ${functions?.[v] === null ? null : isEmptyNullOrUndefined(functions?.[v]) ? '?' : functions?.[v]}`);
  const fieldsForValues = RemoveObjectKeys(fields, Object.keys(functions || {}));
  let values = Object.values(fieldsForValues);
  return { columns, values };
}

function replaceInto(table, fields, functions) {
  // let columns = Object.keys(fields).map((v) => `${v} = ${functions?.[v] || '?' }`);
  // const fieldsForValues = RemoveObjectKeys(fields, Object.keys(functions || {}));
  // let values = Object.values(fields);
  let extract = ExtractColumnsAndValues(fields, functions);

  let statement = new Statement()
  statement.operation = 'REPLACE INTO';
  statement.table = table;
  statement.values = extract.values;
  statement.text = `REPLACE INTO ${table} SET ${extract.columns.join(", ")}`;
  return statement;
}

function insertOnDuplicateUpdate(table, fields, functions) {
  // let extract = ExtractColumnsAndValues(fields, functions);
  let insert = { fields: [], parameters: [], values: [] }, update = { fields: [], values: [] };
  let params = []

  Object.keys(fields).forEach(field => {
    let fieldValue = null, parameter = '?';

    // if function value is null parameter should still be ?
    if (functions?.hasOwnProperty(field) && functions?.[field] === null) {
      insert.values.push(fieldValue);
      update.values.push(fieldValue);
    } else if (functions?.hasOwnProperty(field)) {
      parameter = functions[field];
    } else {
      fieldValue = fields[field];
      insert.values.push(fieldValue);
      update.values.push(fieldValue);
    }

    insert.fields.push(field);
    insert.parameters.push(parameter);
    update.fields.push(`${field} = ${parameter}`);
  })

  // let columnsAndValues = Object.keys(fields).map((v) => {

  //     let col = {
  //         column: v,
  //         value: `${functions?.[v] === null ? null : isEmptyNullOrUndefined(functions?.[v]) ? '?' : functions?.[v]}`,
  //         valueIsFunction: !isEmptyNullOrUndefined(functions?.[v])
  //     }

  //     col.update = `${col.column} = ${col.value}`;

  //     return col;
  // });

  // const columns = columnsAndValues.map(c => c.column);
  // const values = columnsAndValues.filter(c => !c.valueIsFunction).map(c => fields?.[c.column]);
  // const insertValues = columnsAndValues.map(c => c.value);
  // const columnUpdates = columnsAndValues.map(c => `${c.column} = ${c.value}`)


  let statement = new Statement()
  statement.operation = 'INSERT INTO';
  statement.table = table;
  statement.values = [...insert.values, ...update.values]; // values.concat(values);
  statement.text = `INSERT INTO ${table} (${insert.fields.join(", ")}) 
                      VALUES (${insert.parameters.join(",")})
                      ON DUPLICATE KEY UPDATE
                            ${update.fields.join(", ")}
                      `;
  // statement.text = `INSERT INTO ${table} (${columns.join(", ")}) 
  //                   VALUES (${insertValues.join(",")})
  //                   ON DUPLICATE KEY UPDATE
  //                         ${columnUpdates.join(", ")}
  //                   `;
  return statement;
}

function insert(table, fields, functions) {
  let columns = Object.keys(fields);
  let values = Object.keys(fields).map((v) => `${functions?.[v] || '?'}`);
  let statement = new Statement()
  statement.operation = 'INSERT';
  statement.table = table;

  const fieldsForValues = RemoveObjectKeys(fields, Object.keys(functions || {}));

  statement.values = Object.values(fieldsForValues);
  statement.text = `INSERT INTO ${table} (${columns.join(",  ")}) values (${values.join(", ")})`;

  return statement;
}

function update(table, fields, functions) {
  // let columns = Object.keys(fields).map((v) => `${v} = ${functions?.[v] || '?' }`);
  // const fieldsForValues = RemoveObjectKeys(fields, Object.keys(functions || {}));
  // let values = Object.values(fieldsForValues);
  let update = { fields: [], values: [] };
  let extract = ExtractColumnsAndValues(fields, functions);

  let statement = new Statement()
  statement.operation = 'UPDATE';
  statement.table = table;
  statement.values = extract.values; // Object.values(fields);
  statement.text = `UPDATE ${table} SET ${extract.columns.join(", ")}`;


  return statement;
}

module.exports = { replaceInto, insertOnDuplicateUpdate, insert, update }