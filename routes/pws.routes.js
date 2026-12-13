const express = require('express');
const router = express.Router();

const {
  GetAllDropDownSource,
  SavePWS,
  GetAllPMS,
  GetPwsDetails,
  ExportPMSToExcel,
  ExportPMS
} = require('../controllers/pws.controller');
const authenticate = require('../jwt-authentication-middleware');

router.get('/exportpms', ExportPMS);
router.get('/getalldropdownsource', authenticate, GetAllDropDownSource);
router.post('/savepws', SavePWS);
router.get('/getallpms', authenticate, GetAllPMS);
router.get('/getpwsdetails', GetPwsDetails);
router.get('/exportpmstoexcel', ExportPMSToExcel);
module.exports = router;
