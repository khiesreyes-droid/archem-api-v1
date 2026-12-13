const express = require('express');
const router = express.Router();

const { 
        TankSoundingGetSettings
} = require('../controllers/tanksounding.controller');


router.get('/tanksoundinggetsettings', TankSoundingGetSettings); 

module.exports = router;
