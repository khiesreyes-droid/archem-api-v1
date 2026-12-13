const { RemoveObjectKeys } = require("../utils/utils");

module.exports = class Statement {
    constructor(dbtype = 'mysql') {
        this._dbtype = dbtype;
        this.operation = '';
        this.table = '';
        this.text = '';
        this.values = '';
    }

    join(table, fields, type = "INNER") {
        let expression = Object.entries(fields).map((v, k) => `${v[0]} = ${v[1]}`);
        this.text += ` ${type} JOIN ${table} ON ${expression.join(' AND ')}`;
        return this;
    }

    where(fields, operator= '=', separator = 'AND') {
        if (typeof(fields) == "string") {
            this.text += ` WHERE ${fields}`;
            return this;
        }

        let expression = Object.keys(fields).map((v, k) => `${v} ${operator} ?`);
        this.values = this.values.concat(Object.values(fields));
        
        if (expression.length > 1){
            this.text += ` WHERE (${expression.join(` ${separator} `)})`;
        } else {
            this.text += ` WHERE ${expression.join(` ${separator} `)}`;
        }

        return this;
    }

    and(fields, operator = '=', separator = 'AND'){
        if (typeof(fields) == "string") {
            this.text += ` AND ${fields}`;
            return this;
        }

        let expression = Object.keys(fields).map((v, k) => `${v} ${operator} ?`);
        this.values = this.values.concat(Object.values(fields));
        if (expression.length > 1){
            this.text += ` AND (${expression.join(` ${separator} `)})`;
        } else {
            this.text += ` AND ${expression.join(` ${separator} `)}`;
        }

        return this;
    }

    or(fields, operator = '=', separator = 'AND'){
        if (typeof(fields) == "string") {
            this.text += ` OR ${fields}`;
            return this;
        }

        let expression = Object.keys(fields).map((v, k) => `${v} ${operator} ?`);
        this.values = this.values.concat(Object.values(fields));
        if (expression.length > 1){
            this.text += ` OR (${expression.join(` ${separator} `)})`;
        } else {
            this.text += ` OR ${expression.join(` ${separator} `)}`;
        }

        return this;
    }

    groupby(columns) {
        if (!Array.isArray(columns)){
            columns = [columns];
        }

        this.text += ` GROUP BY ${columns.join(', ')}`;
        return this;
    }

    having(fields, operator = '=', separator = 'AND'){
        let expression = Object.keys(fields).map((v, k) => `${v} ${operator} ?`);
        this.values = this.values.concat(Object.values(fields));
        this.text += ` HAVING ${expression.join(` ${separator} `)}`;
        return this;
    }

    onDuplicateKeyUpdate(fields, functions) { 
        let columns = Object.keys(fields).map((v, k) => `${v} = ${functions?.[v] || '?' }`);
        const fieldsForValues = RemoveObjectKeys(fields, Object.keys(functions || {}));
        let values = Object.values(fieldsForValues);
        this.values = this.values.concat(values);
        this.text += ` ON DUPLICATE KEY UPDATE ${columns.join(', ')}`;
        return this;
    }

    orderby(columns) {
        if (!Array.isArray(columns)){
            columns = [columns];
        }

        this.text += ` ORDER BY ${columns.join(', ')}`;
        return this;
    }
    
    limit(limit, offset) {
        if (!Number.isInteger(limit))
            throw new Error("Limit should be a number");
            
        if (offset != undefined && !Number.isInteger(offset))
            throw new Error("Offset should be a number or undefined");


        if (offset){
            this.text += ` LIMIT ${offset}, ${limit}`;
        } else {
            this.text += ` LIMIT ${limit}`;
        }

        return this;
    }
}

 