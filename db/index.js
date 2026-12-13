const mysql = require('mysql2/promise')
const config = require('config');

// Create the connection pool. The pool-specific settings are the defaults
const poolArchem = mysql.createPool({
  host: config.get('host'),
  user: config.get('user'),
  password: config.get('password'),
  database: config.get('database'),
  multipleStatements: config.get('multipleStatements'),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  supportBigNumbers: true,
  bigNumberStrings: false,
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

const poolLogistics = mysql.createPool({
  host: config.get('host'),
  user: config.get('user'),
  password: config.get('password'),
  database: 'logistics',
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

let dbname = config.get('database');

function SetDbName(name) {
  switch (name.toLowerCase()) {
    case 'logistics':
      dbname = 'logistics';
      break;
    case 'tank sounding':
      dbname = 'archem';
      break;
    default:
      dbname = name;
      break;
  }
}

const getConnection = async () => await poolArchem.getConnection();

const query = async (query, params = null) => {
  let connection = null;
  try {
    // let databasename = '';
    if (dbname.toLowerCase() === 'logistics') {
      connection = await poolLogistics.getConnection();
    } else if (['archem_system', 'tanksounding', 'archem'].indexOf(dbname.toLowerCase()) !== -1) {
      connection = await poolArchem.getConnection();
    }
    // let _params = null;
    // if (params) {
    //         _params = [];
    //         for (let i =0, t=params.length; i < t; i++) {
    //                 _params.push(connection.escape(params[i]));
    //         }
    // }

    const [rows] = await connection.query(query, params);

    await connection.release();
    return rows;
  } catch (error) {
    console.log(error);
    if (connection) await connection.release();
    // if (error != null) {
    //         throw new Error(error.message);
    // }
    throw error;
  }
}

let connTrans = null;

const GetConnectionForTransaction = async () => {
  try {
    connTrans = null;
    switch (dbname) {
      case 'logistics':
        connTrans = await poolLogistics.getConnection();
        break;
      default:
        connTrans = await poolArchem.getConnection();
        break;
    }
    return connTrans;
  } catch (error) {
    if (connTrans) {
      await connTrans.release();
    }
    throw error;
  }
}

const ReleaseConnectionForTransaction = async () => {
  try {
    if (connTrans) await connTrans.release();
    connTrans = null;
  } catch (error) {
    throw error;
  }
}

const startTransaction = async () => {
  connTrans = null;
  switch (dbname) {
    case 'logistics':
      connTrans = await poolLogistics.getConnection();
      break;
    default:
      connTrans = await poolArchem.getConnection();
      break;
  }
  await connTrans.query('START TRANSACTION');
}

const queryInTrasaction = async (query, params) => {
  try {
    const [rows] = await connTrans.query(query, params);
    return rows;
  } catch (error) {
    if (connTrans) {
      await connTrans.query('ROLLBACK');
      await connTrans.release();
    }
    throw error;
  }
}

const commitTransaction = async () => {
  try {
    await connTrans.query('COMMIT');
  } catch (error) {
    if (connTrans) await connTrans.query('ROLLBACK');
    throw error;
  } finally {
    if (connTrans) await connTrans.release();
  }
}

const queryInTransactions = async (queries) => {
  let conn = null;
  try {
    switch (dbname) {
      case 'logistics':
        conn = await poolLogistics.getConnection();
        break;
      default:
        conn = await poolArchem.getConnection();
        break;
    }
    // conn = await pool.getConnection();
    await conn.beginTransaction();
    const [response, meta] = await conn.query("SELECT * FROM tbl_sample");
    console.log(response, meta);
    await conn.query("INSERT INTO tbl_sample SET data = ?",
      ["some_data"]);
    await conn.query("INSERT INTO tbl_another_sample SET data = ?",
      ["some_data"]);
    await conn.commit();
  } catch (error) {
    if (conn) await conn.rollback();
    throw error;
  } finally {
    if (conn) await conn.release();
  }
}



module.exports = {
  poolArchem, getConnection, query, SetDbName,
  startTransaction, queryInTrasaction, commitTransaction, ReleaseConnectionForTransaction, GetConnectionForTransaction
};