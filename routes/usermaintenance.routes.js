const express = require('express');
const router = express.Router();

const {
        GetAllUsers,
        SaveUser,
        GetUserDetails,
        MakeUserInactive,
} = require('../controllers/usermaintenance');

router.post('/makeuserinactive', MakeUserInactive);
router.get('/getuserdetails', GetUserDetails);
router.get('/getallusers', GetAllUsers);  
router.post('/saveuser', SaveUser);
module.exports = router;