const express = require('express');
const router = express.Router();
const multer = require('multer');

const storage = multer.diskStorage({ 
    destination: function (req, file, cb) {
        const util = require('../../helpers/utils');
        let configName = '';
        switch (file.fieldname) {
            case 'monitor-export':
                configName = 'monitoring_export_temp_directory';
                break;
            case 'monitor-import':
                configName = 'monitoring_import_temp_directory';
                break;
            default:
                break;
        }
        const _dir = util.GetFormattedAttachmentsDirectory(configName, '');
        const config = require('config');
        const fs = require('fs');
        
        // const _dir = config.get('monitoring_export_temp_directory');
        fs.mkdirSync(_dir.formatteddirectory, { recursive: true });
        cb(null, _dir.formatteddirectory);
    },

    //specify the filename to be unique
    filename: function (req, file, cb) {
        // console.log(file);
        // console.log(file.originalname);
        cb(null, file.originalname);

    }
});

const storageRemove = multer.diskStorage({
    //specify destination
    destination: function (req, file, cb) {
         
        const config = require('config');
        const fs = require('fs');
        
        const _dir = config.get('monitoring_export_temp_directory');
        fs.mkdirSync(_dir, { recursive: true });
        cb(null, _dir);
    },

    //specify the filename to be unique
    filename: function (req, file, cb) { 
        cb(null, file.originalname);

    }
});

const bp = require('../../controllers/logistics/monitoring.controller');

const upload = multer({ storage: storage, limits: { fileSize: 1000000 * 25 } });
 

router.post('/uploadmonitoringdocument', upload.any(), bp.UploadDocument);
router.post('/removemonitoringdocument', upload.any(), bp.RemoveDocument);
router.get('/downloadmonitoringdocument', bp.DownloadDocument);

module.exports = router;