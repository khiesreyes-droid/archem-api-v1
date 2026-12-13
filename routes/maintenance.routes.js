const express = require('express');
const router = express.Router();

const { 
        GetAllHolidays,
        SaveHoliday,
        GetHolidayDetails,
        CancelHoliday,

        GetAllTanks,
        SaveTank,
        GetTankDetails,
        GetAllUsers,
        GetPasswordSettings,
        SaveUser,
        GetUserDetails,
        DisableUser,
        SaveNewPassword,
        SavePasswordSettings,
        CancelTank
} = require('../controllers/maintenance.controller');

router.get('/getallholidays', GetAllHolidays);
router.post('/saveholiday', SaveHoliday);
router.get('/getholidaydetails', GetHolidayDetails);
router.post('/cancelholiday', CancelHoliday);

router.get('/getalltanks', GetAllTanks);
router.post('/savetank', SaveTank);
router.get('/gettankdetails', GetTankDetails);
router.get('/getallusers', GetAllUsers);
router.get('/getpasswordsettings', GetPasswordSettings);
router.post('/saveuser', SaveUser);
router.get('/getuserdetails', GetUserDetails);
router.post('/disableuser', DisableUser);
router.post('/savenewpassword', SaveNewPassword);
router.post('/savepasswordsettings', SavePasswordSettings);
router.post('/canceltank', CancelTank);
module.exports = router;