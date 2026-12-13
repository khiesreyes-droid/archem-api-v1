const { nanoid } = require('nanoid')
// import { nanoid } from 'nanoid';
const db = require('../db')

const GenerateUniqueId = async ({ type = 'ATW' }) => {
  let urlId = nanoid(6)
  while (true) {
    let qry = '';

    switch (type) {
      case 'ATW':
        qry = `select customer_delivery_id from logistics.customer_delivery where tiny_url = ?`
        break;
      case 'ATL':
        qry = `select authority_to_load_id from logistics.atl where tiny_url = ?`
        break;

      default:
        break;
    }
    const urlObject = await db.query(qry, [urlId])
    if (urlObject.length === 0) break;
    urlId = nanoid(6)
  }
  return urlId
}

module.exports = { GenerateUniqueId }