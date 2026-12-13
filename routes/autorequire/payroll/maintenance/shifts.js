// const express = require('express');
// const router = express.Router();

const shift = require('../../../controllers/payroll/maintenance/shifts.controller');
const url = '/api/payroll/maintenance';

// router.post(url + '/saveshift', shift.SaveShift);

module.exports = function(app) {
    app.post(url + '/saveshift', shift.SaveShift);
}