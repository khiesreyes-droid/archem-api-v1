const { IsEmptyNullOrUndefined } = require('../helpers/utils');

function withoutProperty(obj, property) {
  const { [property]: unused, ...rest } = obj

  return rest
}

function RemoveObjectKeys(obj, keys) {
  let newObj = obj;
  let keysToRemove = keys;
  if (!Array.isArray(keys)) {
    keysToRemove = [keys];
  }

  for (let key of keysToRemove) {
    newObj = withoutProperty(newObj, key)
  }

  return newObj
}

function isEmptyNullOrUndefined(val) {
  return val === undefined || val === null || String(val).trim().length === 0;
}

function SelectObjectKeys(obj, keys) {
  let newObj = {};
  let keysToSelect = keys;
  if (keys === undefined || keys == null) {
    keysToSelect = Object.keys(obj);
  } else if (!Array.isArray(keys)) {
    keysToSelect = [keys];
  }

  for (let key of keysToSelect) {
    newObj[key] = obj[key];
  }

  return newObj;
}

function GenerateUUUID() {
  const uuid = require('uuid');
  return uuid.v1();

}

async function GenerateUuidFromDB({ conn }) {
  const res = await conn.query('select uuid() as uuid');
  return res[0][0].uuid;
}

async function GenerateSnowflakeIdIfNeeded({ conn, id, database }) {
  let newId = id;
  if (IsEmptyNullOrUndefined(id) || id.toString().indexOf('-') > -1) {
    const res = await conn.query(`select ${database}.snowflake_id() as id`);
    newId = res[0][0].id;
  }
  return newId;
}

async function GenerateSnowFlakeFromDB({ conn }) {
  const res = await conn.query('select logistics.snowflake_id() as uuid');
  return res[0][0].uuid;
}

const NullIfEmpty = (val) => {
  if (val === undefined || val === null || val.toString().trim() === '') {
    return null;
  } else {
    return val;
  }
}

function escapeSpecialChars(str) {
  return str.replace(/\\n/g, "\\n")
    .replace(/\\'/g, "\\'")
    .replace(/\\"/g, '\\"')
    .replace(/\\&/g, "\\&")
    .replace(/\\r/g, "\\r")
    .replace(/\\t/g, "\\t")
    .replace(/\\b/g, "\\b")
    .replace(/\\f/g, "\\f")
    .replace(/'/g, "''");
}

/**
 * Deep diff between two object-likes
 * @param  {Object} fromObject the original object
 * @param  {Object} toObject   the updated object
 * @return {Object}            a new object which represents the diff
 */
function deepDiff(fromObject, toObject) {
  const changes = {};

  const buildPath = (path, obj, key) => _.isUndefined(path) ? key : `${path}.${key}`;

  const walk = (fromObject, toObject, path) => {
    for (const key of _.keys(fromObject)) {
      const currentPath = buildPath(path, fromObject, key);
      if (!_.has(toObject, key)) {
        changes[currentPath] = { from: _.get(fromObject, key) };
      }
    }

    for (const [key, to] of _.entries(toObject)) {
      const currentPath = buildPath(path, toObject, key);
      if (!_.has(fromObject, key)) {
        changes[currentPath] = { to };
      } else {
        const from = _.get(fromObject, key);
        if (!_.isEqual(from, to)) {
          if (_.isObjectLike(to) && _.isObjectLike(from)) {
            walk(from, to, currentPath);
          } else {
            changes[currentPath] = { from, to };
          }
        }
      }
    }
  };

  walk(fromObject, toObject);

  return changes;
}

const groupBy = (keys) => (array) =>
  array.reduce((objectsByKeyValue, obj) => {
    const value = keys.map((key) => obj[key]).join("-");
    objectsByKeyValue[value] = (objectsByKeyValue[value] || []).concat(obj);
    return objectsByKeyValue;
  }, {});

const Uuid_To_Bin = (val) => {
  if (IsEmptyNullOrUndefined(val)) {
    return `uuid_to_bin(null, 1)`;
  } else {
    return `uuid_to_bin('${val}',1)`;
  }
}

const ToBitTrueOrFalse = (val) => {
  if (IsEmptyNullOrUndefined(val)) {
    return false;
  } else if (val === true || val === 'true' || val === 1 || val === '1') {
    return true;
  }
  return false;
}

function isNumber(value) {
  return !isNaN(Number(value));
}

module.exports = { GenerateSnowflakeIdIfNeeded, GenerateSnowFlakeFromDB, isNumber, ToBitTrueOrFalse, GenerateUuidFromDB, Uuid_To_Bin, RemoveObjectKeys, isEmptyNullOrUndefined, SelectObjectKeys, GenerateUUUID, NullIfEmpty, escapeSpecialChars, deepDiff, groupBy }