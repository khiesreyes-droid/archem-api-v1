let pool;

function createPool() {
  try {
    const mysql = require('mysql2/promise')
    const config = require('config');
    if (pool) {
      return pool;
    }

    console.log('creating new pool');
    pool = mysql.createPool({
      host: config.get('host'),
      user: config.get('user'),
      password: config.get('password'),
      database: config.get('database'),
      multipleStatements: config.get('multipleStatements'),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      supportBigNumbers: true,
      typeCast: function castField(field, useDefaultTypeCasting) {
        // We only want to cast bit fields that have a single-bit in them. If the field
        // has more than one bit, then we cannot assume it is supposed to be a Boolean.
        if ((field.type === "BIT") && (field.length === 1)) {
          var bytes = field.buffer();
          // A Buffer in Node represents a collection of 8-bit unsigned integers.
          // Therefore, our single "bit field" comes back as the bits '0000 0001',
          // which is equivalent to the number 1.
          return (bytes[0] === 1);

        }
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return (useDefaultTypeCasting());

      }
    });

    return pool;
  } catch (error) {
    return console.log(`Could not connect - ${error}`);
  }
}

createPool();

// Listen to the connection event, executed when each new connection is created
pool.on('connection', function (connection) {
  // Remove ONLY_FULL_GROUP_BY from the current connection
  const sql = "SET SESSION sql_mode = REPLACE(@@SESSION.sql_mode, 'ONLY_FULL_GROUP_BY,', '')";
  connection.query(sql, function (err) {
    if (err) {
      console.error('Failed to set sql_mode on new connection:', err);
    }
  });
});

module.exports = {
  connection: async () => await pool.getConnection(),
  query: async (...params) => { const [rows] = await pool.query(...params); return rows; },
  execute: async (...params) => { const [rows] = await pool.execute(...params); return rows; }
}