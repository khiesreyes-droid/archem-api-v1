const express = require('express');
const router = express.Router();

const {
  GetTankSoundingReport,
  GetAllTanks,
  ExportReport,
  GetDropDownOptions,
  SaveAdjustmentEntry,
  GetReportLedger
} = require('../controllers/reports.controller');
const authenticate = require('../jwt-authentication-middleware');

router.get('/gettanksoundingreport', authenticate, GetTankSoundingReport);
router.get('/getalltanks', authenticate, GetAllTanks);
router.get('/exportreport', ExportReport);
router.get('/getdropdownoptions', authenticate, GetDropDownOptions);
router.post('/saveadjustmententry', SaveAdjustmentEntry);
router.get('/getreportledger', authenticate, GetReportLedger);

module.exports = router;
