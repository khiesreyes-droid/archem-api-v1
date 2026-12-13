const express = require('express');
const router = express.Router();

const {
        GetAllTanks,
        GetAllSG,
        SaveAllSG,
        ExportSG
} = require('../controllers/sg.controller');

router.get('/getalltanks',GetAllTanks);
router.get('/getallsg', GetAllSG);
router.post('/saveallsg', SaveAllSG);
router.get('/exportsg', ExportSG);
module.exports = router;
