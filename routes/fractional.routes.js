const express = require('express');
const router = express.Router();

const {
        GetAllTanks,
        GetAllFractional,
        SaveFractional,
        // SaveAllSG
} = require('../controllers/fractional.controller');

router.get('/getalltanks',GetAllTanks);
router.get('/getallfractional', GetAllFractional);
router.post('/savefractional', SaveFractional);
// router.post('/saveallsg', SaveAllSG);

module.exports = router;
