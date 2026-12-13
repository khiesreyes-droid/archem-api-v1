const { NullIfEmpty } = require('../utils');

module.exports = { 
    GenerateQueryFieldsAndParameters: ({params, excludeFields = [], fieldFunctions = [], fieldToDbColName =[]}) => {
        let sql = [], sqlParamValues = [];

        for(const key in params) {
            let _excludeFields = Array.isArray(excludeFields) ? excludeFields : Array(excludeFields);
            let fieldToPush = `${key} = ?`;

            //check if field is to be excluded
            if (_excludeFields && _excludeFields.indexOf(key) > -1) {
                continue;
            }

            // check if function needs to be used for the field
            if (fieldFunctions.length > 0) {
                const _functionToUse = fieldFunctions.find(f => f.name === key);
                if (_functionToUse) {
                    fieldToPush = _functionToUse.function;
                }
            }

            // check if field is different from the database table column name 
            if (fieldToDbColName.length > 0) {
                const _toColName = fieldToDbColName.find(f => f.name === key);
                if (_toColName) {
                    fieldToPush = `${_toColName.dbcolname} = ?`;
                }
            } 
                
            sql.push(fieldToPush);
            sqlParamValues.push(NullIfEmpty(params[key]));
        }

        return {sql, sqlParamValues}
    },
    GenerateSqlScriptAndValuesFromParams: ({params, excludeFields, fieldFunctions, fieldToDbColName}) => {
        let sql = [], sqlParamValues = [];
        for(const key in params) {
            let _isReplaceByFunction = false, _isFieldToDbColName = false;
            if (excludeFields && Array.isArray(excludeFields) && excludeFields.indexOf(key) > -1) {
                continue;
            } else if (excludeFields && excludeFields === key) {
                continue;
            } else if (fieldFunctions && Array.isArray(fieldFunctions) ) {
                const _func = fieldFunctions.find(f => f.fieldname === key);
                if (_func) {
                    _isReplaceByFunction = true;
                    sql.push(_func.function);
                }
            } else if (fieldToDbColName && Array.isArray(fieldToDbColName)) {
                const _toColName = fieldToDbColName.find(f => f.fieldname === key);
                if (_toColName) {
                    _isFieldToDbColName = true;
                    sql.push(`${_toColName.dbcolname} = ?`)
                }
            }

            if (!_isReplaceByFunction && !_isFieldToDbColName) {
                sql.push(`${key} = ?`);
            }
            sqlParamValues.push(params[key]);
        }

        return {sql, sqlParamValues}
    },
    SaveTableList: async (conn, listTables, next) => {
    try {
        
        for (let ctr = 0, total = listTables.length; ctr < total; ctr++) {
            const table = listTables[ctr];
            const grid = table.grid;
            const additionalFieldValues = table.additionalFieldValues;
            

            if (table.hasOwnProperty('oldrecords') && table.oldrecords.delete) {
                const _qryDelete = `delete from ${table.tableName + (table.oldrecords.hasOwnProperty('criteria') ? ` where ${table.oldrecords.criteria}` : '')}`;
                await conn.query(_qryDelete);
            }
            // if (table.cancelallrecords) {
            //     await conn.query(`update ${table.tableName} set is_cancelled = true where transaction_type=?;`, [_transactiontype]);
            // }s

            for (let i = 0, j = grid.length; i < j; i++) {
                let fields = [], fieldValues = [];
                if (additionalFieldValues) {
                    for (let x = 0, y = additionalFieldValues.length; x < y; x++) {
                        fields.push(additionalFieldValues[x].fieldName + ' = ?');
                        fieldValues.push(additionalFieldValues[x].fieldValue);
                    }
                }

                for (const key in grid[i]) {
                    const _keyIsAutoIncrement = table.hasOwnProperty('autoIncrementField') && table.autoIncrementField === key;
                    if (table.hasOwnProperty('uuidField') && table.uuidField === key) {
                        fields.push(key + ' = ?');
                        const { validate: uuidValidate } = require('uuid');
                        if (uuidValidate(grid[i][key])) {
                            fieldValues.push(null);
                        } else {
                            fieldValues.push(grid[i][key]);
                        }
                    } else if (_keyIsAutoIncrement && isNaN(grid[i][key])) {
                        fields.push(key + ' = ?');
                        fieldValues.push(null);

                    } else if ((table.hasOwnProperty('excludeFields') === false || (table.hasOwnProperty('excludeFields') && table.excludeFields.indexOf(key) === -1)) && grid[i].hasOwnProperty(key)) {
                        const _dbfunc = table.dbfunction ? table.dbfunction.find(f => f.field === key) : undefined;
                        if (_dbfunc && _dbfunc.function === 'uuid_to_bin') {
                            fields.push(key + ' = uuid_to_bin(?,1)');
                        } else {
                            fields.push(key + ' = ?');

                        }
                        fieldValues.push(grid[i][key]);
                    }
                }

                const qry = `replace into ${table.tableName} SET ` + fields.filter(Boolean).join(', ') + ';';
                await conn.query(qry, fieldValues);
            }

            if (table.hasOwnProperty('canceloldrecords') && table.canceloldrecords.cancel) {
                await conn.query(`update ${table.tableName} set is_cancelled = true where ${table.canceloldrecords.criteriaField} <> ?;`, [table.canceloldrecords.criteriaValue]);
            }
        }
        return true;
    } catch (err) {
        if (conn) {
            await conn.rollback();
            await conn.release();
        }
        // await db.ReleaseConnectionForTransaction();
        next(err);
        return false;
    }
}
}