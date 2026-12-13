function replaceInto(table, fields, functions) {
    let columns = Object.keys(fields).map((v) => `${v} = ${functions?.[v] || '?' }`);
    let values = Object.values(fields);
    let statement = {};
    statement.operation = 'REPLACE INTO';
    statement.table = table;
    statement.values =  Object.values(fields);
    statement.text = `REPLACE INTO ${table} SET ${columns.join(", ")}`;
    return statement;
}

function insert(table, fields, functions) {
    let columns = Object.keys(fields);
    let values = Object.keys(fields).map((v) => `${v} = ${functions?.[v] || '?' }`);
    let statement = {};
    statement.operation = 'INSERT';
    statement.table = table;
    statement.values =  Object.values(fields);
    statement.text = `INSERT INTO ${table} (${columns.join(",  ")}) values ${values.join(", ")}`;
    return statement;
}

module.exports = { replaceInto, insert };