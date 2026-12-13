const express = require('express');
const router = express.Router();

const _ucap = require('../../controllers/ucap/ucap.controllers');

router.get('/getpriceformonth', _ucap.GetPriceForMonth);
router.get('/getyieldconversion', _ucap.GetYieldConversion);
router.post('/saveucap', _ucap.SaveUCAP);
router.get('/getucapdaycountwithnoentries', _ucap.GetUcapDayCountWithNoEntries);
router.post('/savenotradeday', _ucap.SaveNoTradeDay);
router.get('/getstartdate', _ucap.GetStartDate);
router.post('/cancelnotradeday', _ucap.CancelNoTradeDay);
router.post('/savesettings', _ucap.SaveSettings);
router.get('/getsettings', _ucap.GetSettings);
router.get('/getucapmonthlysummary', _ucap.GetUcapMonthlySummary);
module.exports = router;