const express = require('express');
const router = express.Router();

const { 
        LoginUser,
        VerifyToken,
        LogoutUser,
        GetUserRolesForApp,
        GetUserAllowedApplications,
        GetUserRolesAndAllowedApps
} = require('../controllers/login.controller');

router.post('/loginuser', LoginUser);
router.get('/verifytoken', VerifyToken);
router.get('/GetUserRolesAndAllowedApps', GetUserRolesAndAllowedApps)
router.get('/permissions', (req,res) => {
        console.log('getpermissions');
        res.json([]);
});
router.get('/roles', (req,res) => {
        console.log('getroles');
        res.json([]);
}); 

router.get('/getuserrolesforapp', GetUserRolesForApp);
router.get('/getuserallowedapplications', GetUserAllowedApplications);
router.post('/logoutuser', LogoutUser);
module.exports = router;
