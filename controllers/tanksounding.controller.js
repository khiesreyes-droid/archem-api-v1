// const db = require('../db');
const db = require('../database')
const moment = require('moment');

const TankSoundingGetSettings = async (request, response) => {
        try {
                // db.SetDbName('archem');
                // db.SetDbName(request.headers.modulename);
                const qry = `select settings_value as lockdatesuntil from archem.settings where settings_name = 'lock_dates_until';
                 `;

                const rows = await db.query(qry);
                const lockdatesuntil = moment(rows[0].lockdatesuntil, "YYYY-MM-DD").add(1, 'd');
                response.json({ lockdatesuntil })

        } catch (error) {
                if (error != null) response.status(400).send({ error: error.message });
        }
}

const Settings = {
        TankSoundingGetSettings
}

module.exports = Settings;