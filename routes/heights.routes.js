const express = require('express');
const router = express.Router();

const {
        GetAllTanks,
        GetAllHeights,
        SaveAllHeights,
        ExportHeights
} = require('../controllers/heights.controller');

router.get('/getalltanks',GetAllTanks);
router.get('/getallheights', GetAllHeights);
router.post('/saveallheights',SaveAllHeights);
router.get('/exportheights', ExportHeights);
// router.post('/saveallsg', SaveAllSG);

module.exports = router;