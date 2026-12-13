const express = require('express');
const router = express.Router();
const multer = require('multer');

const storage = multer.diskStorage({
    destination: function (req, file, cb) { 
        const config = require('config');
        const fs = require('fs');
        
        const _dir = config.get('upload_temp_directory');
        fs.mkdirSync(_dir, { recursive: true });
        cb(null, _dir);
    },

    //specify the filename to be unique
    filename: function (req, file, cb) { 
        cb(null, file.originalname); 
    }
});

const storageRemove = multer.diskStorage({
    //specify destination
    destination: function (req, file, cb) {
         
        const config = require('config');
        const fs = require('fs');
        
        const _dir = config.get('upload_temp_directory');
        fs.mkdirSync(_dir, { recursive: true });
        cb(null, _dir);
    },

    //specify the filename to be unique
    filename: function (req, file, cb) { 
        cb(null, file.originalname);

    }
});

const bp = require('../controllers/archem.controller');

const upload = multer({ storage: storage, limits: { fileSize: 1000000 * 25 } });
 

router.post('/uploaddocument', upload.any(), bp.UploadDocument);
router.post('/removedocument', upload.any(), bp.RemoveDocument);
router.get('/downloaddocument', bp.DownloadDocument);

module.exports = router;