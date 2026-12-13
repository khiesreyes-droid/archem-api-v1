const mysql = require('mysql2/promise')
const config = require('config');
 
// Create the connection pool. The pool-specific settings are the defaults
const pool = mysql.createPool({
        host                    : config.get('host'),
        user                    : config.get('user'),
        password                : config.get('password'),
        database                : config.get('database'),
        multipleStatements      : config.get('multipleStatements'),
        waitForConnections      : true,
        connectionLimit         : 10,
        queueLimit              : 0,
        typeCast: function castField( field, useDefaultTypeCasting ) {

		// We only want to cast bit fields that have a single-bit in them. If the field
		// has more than one bit, then we cannot assume it is supposed to be a Boolean.
		if ( ( field.type === "BIT" ) && ( field.length === 1 ) ) {

			var bytes = field.buffer();

			// A Buffer in Node represents a collection of 8-bit unsigned integers.
			// Therefore, our single "bit field" comes back as the bits '0000 0001',
			// which is equivalent to the number 1.
			return( bytes[ 0 ] === 1 );

		}

		return( useDefaultTypeCasting() );

	}
});

let dbname = config.get('database');

const getConnection = async() => await pool.getConnection();

function SetDbName(name) {
        switch (name.toLowerCase()) {
                case 'logistics':
                        dbname = 'logistics';
                        break;
                case 'tank sounding':
                        dbname = 'archem';
                        break;
                default:
                        dbname= name;
                        break;
        }
}

const query = async(query, params = null) => {
        
        const _pool = mysql.createPool({
                host                    : config.get('host'),
                user                    : config.get('user'),
                password                : config.get('password'),
                database                : dbname,
                // database                : config.get('database'),
                multipleStatements      : config.get('multipleStatements'),
                waitForConnections      : true,
                connectionLimit         : 10,
                queueLimit              : 0,
                typeCast: function castField( field, useDefaultTypeCasting ) { 
                        if ( ( field.type === "BIT" ) && ( field.length === 1 ) ) { 
                                var bytes = field.buffer(); 
                                return( bytes[ 0 ] === 1 ); 
                        }
        
                        return( useDefaultTypeCasting() );
        
                }
        });
        const connection = await _pool.getConnection();

        try { 
                // let rowsResult = [];
                // if (params === null) {
                //         const [rows] = await connection.query(query, params);
                //         rowsResult = rows;
                // } else {
                        const [ rows] = await connection.query(query, params);
                //         rowsResult = rows;
                // }
                
                await connection.release();
                return rows;
        } catch (error) {
                await connection.release();
                // if (error != null) {
                //         throw new Error(error.message);
                // }
                throw error;
        }
}



module.exports = { pool, getConnection, query, SetDbName };