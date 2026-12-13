const express = require('express');
const router = express.Router();

const {
  GetAllTanksinFarm,
  ExportTankFarm
} = require('../controllers/tankfarm.controller');
const authenticate = require('../jwt-authentication-middleware');


router.get('/getalltanksinfarm', authenticate, GetAllTanksinFarm);
router.get('/exporttankfarm', authenticate, ExportTankFarm);

module.exports = router;
