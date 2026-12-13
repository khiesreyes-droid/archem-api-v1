const express = require('express');
const router = express.Router();

const { 
        GetInventorySummaryReport,
        ExportInventorySummaryReport,
        GetAllTanks,SaveAdjustmentEntry,
        GetAdjustmentEntryDetails,
} = require('../controllers/inventorysummary.controller');


router.get('/getinventorysummaryreport', GetInventorySummaryReport);  
router.get('/exportinventorysummaryreport', ExportInventorySummaryReport);
router.get('/getalltanks', GetAllTanks);
router.post('/saveadjustmententry', SaveAdjustmentEntry);
router.get('/getadjustmententrydetails', GetAdjustmentEntryDetails);
module.exports = router;
