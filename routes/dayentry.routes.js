const express = require('express');
const router = express.Router();

const {
  GetAllDayEntries,
  GetAllTanks,
  GetAllDropDownOptions,
  GetCourses,
  GetSgValueOfTankAndTemp,
  GetTankLiter,
  GetFractional,
  GetMovementSummary,
  SaveEntry,
  GetDayEntryDetails,
  CancelEntry,
  ExportDayEntries,
  GetAdditionalLiters,
} = require('../controllers/dayentry.controller');
const authenticate = require('../jwt-authentication-middleware');


router.get('/getalldayentries', authenticate, GetAllDayEntries);
router.get('/getalltanks', authenticate, GetAllTanks);
router.get('/getalldropdownoptions', authenticate, GetAllDropDownOptions);
router.get('/getcourses', GetCourses);
router.get('/getsgvalueoftankandtemp', GetSgValueOfTankAndTemp);
router.get('/gettankliter', GetTankLiter);
router.get('/getfractional', GetFractional);
router.get('/getmovementsummary', authenticate, GetMovementSummary);
router.post('/saveentry', SaveEntry);
router.get('/getdayentrydetails', authenticate, GetDayEntryDetails);
router.post('/cancelentry', CancelEntry);
router.get('/exportdayentries', ExportDayEntries);
router.get('/getadditionalliters', GetAdditionalLiters);
module.exports = router;
