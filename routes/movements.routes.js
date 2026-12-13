const express = require('express');
const router = express.Router();

const { 
        GetAllDropDownOptions,
        GetSgValueOfTankAndTemp,
        GetTankLiter,
        GetCourse,
        GetFractional,
        SaveMovement,
        GetAllMovementEntries,
        GetMovementEntryDetails,
        CancelMovement,
        ExportMovement,
        GetControlNo,
        SaveNoOperationsDay,
        GetAllNoOperationsDay,
        GetAllTanks,
        SaveNoOperationsDayPerTank,
} = require('../controllers/movements.controller');

router.post('/SaveNoOperationsDayPerTank', SaveNoOperationsDayPerTank);
router.get('/getalldropdownoptions', GetAllDropDownOptions);  
router.get('/getsgvalueoftankandtemp', GetSgValueOfTankAndTemp);  
router.get('/gettankliter', GetTankLiter);
router.get('/getcourse', GetCourse);
router.get('/getfractional', GetFractional);
router.get('/getallmovemententries',GetAllMovementEntries);
router.get('/getmovemententrydetails',GetMovementEntryDetails);
router.post('/savemovement', SaveMovement);
router.post('/cancelmovement', CancelMovement);
router.get('/exportmovement',ExportMovement);
router.post('/savenooperationsday', SaveNoOperationsDay);
router.get('/getallnooperationsday', GetAllNoOperationsDay);
router.get('/getalltanks', GetAllTanks);

router.get('/getcontrolno', GetControlNo);
module.exports = router;
