const express = require('express');
const router = express.Router();

const { 
        SendMessageForContactUs
} = require('../controllers/landingpage.controller');

router.post('/sendmessageforcontactus', SendMessageForContactUs);

module.exports = router;
