const express = require('express');
const router = express.Router();

const {
        GetDayEntryStats,
        GetTankFarmStats,
        GetPendingPMS,
        GetDashboardDateSummary,
        GetLockedDates,
        SaveLockDate,
} = require('../controllers/dashboard.controller');

router.get('/getdayentrystats',GetDayEntryStats); 
router.get('/gettankfarmstats', GetTankFarmStats);
router.get('/getpendingpms', GetPendingPMS);
router.get('/getdashboarddatesummary', GetDashboardDateSummary);
router.get('/getlockeddates', GetLockedDates);
router.post('/savelockdate', SaveLockDate);
module.exports = router;