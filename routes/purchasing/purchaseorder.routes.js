const express = require('express');
const router = express.Router();
const multer = require('multer');

const po = require('../../controllers/purchasing/purchaseorder.controller');

const {
        GetAllDropDownSources,
        SavePurchaseOrder,
        GetAllPurchaseOrder,
        GetPurchaseOrderDetails,
        ConvertToExcel,
        DownloadPurchaseOrder,
        UploadFile,
        GetPurchaseOrderDefaultEmailContent,
} = require('../../controllers/purchasing/purchaseorder.controller');

const storage = multer.diskStorage({
    //specify destination
    destination: function (req, file, cb) {
        // console.log(req.body);
        const config = require('config');
        const fs = require('fs');
        
        if (file.fieldname === 'signature') {
            fs.mkdirSync(config.get('digital'), { recursive: true });
            cb(null, config.get('digital'));
        } else {
            fs.mkdirSync(config.get('directory_temporary'), { recursive: true });
            cb(null, config.get('directory_temporary'));
        }
        // if (file.fieldname === 'composemail') {
        //     cb(null, './controllers/purchasing/tempattachments/sendtocustomer');
        // } else if (file.fieldname === 'confirmreceipt') {
        //     cb(null, './controllers/purchasing/tempattachments/confirmreceipt');
        // } else if (file.fieldname === 'signature') {
        //     cb(null, './controllers/purchasing/purchaseorders/digital');
        // } else {
        //     cb(null, './controllers/purchasing/tempattachments/customermessage');
        // }
        
    },

    //specify the filename to be unique
    filename: function (req, file, cb) {
            console.log(file);
        console.log(file.originalname);
        cb(null, file.originalname);

    }
})

const multerConfig = {
        //specify diskStorage (another option is memory)
        storage: multer.diskStorage({
            //specify destination
            destination: function (req, file, next) {
                // console.log(req.body);
                next(null, './controllers/purchasing/purchaseorders/pofiles');
            },
    
            //specify the filename to be unique
            filename: function (req, file, next) {
                    console.log(file);
                console.log(file.originalname);
                next(null, file.originalname);
    
            }
        }),
    
        // filter out and prevent non-image files.
        fileFilter: function (req, file, next) {
            next(null, true);
        }
};

// const multerTempUploadConfig = {
//     //specify diskStorage (another option is memory)
//     storage: multer.diskStorage({ 
//         destination: function (req, file, next) { 
//             next(null, './controllers/purchasing/tempemailattachments');
//         },

//         //specify the filename to be unique
//         filename: function (req, file, next) {
//                 console.log(file);
//                 console.log(req);
//             console.log(file.originalname);
//             next(null, file.originalname);

//         }
//     }),

//     // filter out and prevent non-image files.
//     fileFilter: function (req, file, next) {
//         next(null, true);
//     }
// };

const upload = multer({ storage: storage, limits: { fileSize: 1000000 * 25 } });
const newPo = require('../../controllers/autoregister/purchasing/purchaseorders')

router.post('/cancelpurchaseorder', po.CancelPurchaseOrder);
router.post('/confirmpurchaseordermanually', po.ConfirmPurchaseOrderManually);
router.post('/approvepurchaseorder', po.ApprovePurchaseOrder);
router.get('/getidfrommailid', po.GetIdFromMailId);
router.get('/downloadactivitylogattachment', po.DownloadActivityLogAttachment);
router.get('/getlogshistory', po.GetLogsHistory);
router.get('/downloadattachment', po.DownloadAttachment);
router.get('/purchaseordergetgriddefaults', po.PurchaseOrderGetGridDefaults);
router.get('/poconfirmgetpdf', po.POConfirmGetPdf);
router.get('/purchaseorderconfirmgetdetails', po.PurchaseOrderConfirmGetDetails);
router.post('/sendcustomermessage', po.SendCustomerMessage);
router.post('/sendemailforpurchaseorder', po.SendEmailForPurchaseOrder);
// router.post('/uploademailattachment', multer(multerTempUploadConfig).any('emailattachment'), po.UploadEmailAttachment);
router.post('/uploademailattachment', upload.any(), po.UploadEmailAttachment);
router.get('/getpurchaseorderdefaultemailcontent', po.GetPurchaseOrderDefaultEmailContent);
router.post('/uploadfile', multer(multerConfig).any('uploadFiles'), UploadFile);
router.get('/downloadpurchaseorder', DownloadPurchaseOrder);
router.get('/converttoexcel', ConvertToExcel);
router.get('/getpurchaseorderdetails', GetPurchaseOrderDetails);
router.get('/getallpurchaseorder', GetAllPurchaseOrder);
router.get('/getalldropdownsources',GetAllDropDownSources);  
router.post('/savepurchaseorder', SavePurchaseOrder);
router.get('/getwidgetstats', po.GetWidgetStats);
router.post('/savepurchaseorderfields', po.SavePurchaseOrderFields);
router.get('/getsettings', po.GetSettings);
router.get('/getfieldmappings', po.GetFieldMappings);
router.get('/getnonrawjoborderapprovers', po.GetNonRawJobOrderApprovers);
router.get('/maintenancegetgriddefaults', po.MaintenanceGetGridDefaults);
router.post('/savemaintenance', po.SaveMaintenance);
router.get('/getlisttables', po.GetListTables);
router.post('/disapproveposo', po.DisapprovePOSO);
router.post('/approvepoandsend', po.ApprovePoAndSend);
router.post('/attachmentverified', po.AttachmentVerified);
router.get('/maintenancegetalldropdownsources', po.MaintenanceGetAllDropDownSources);
router.get('/getsettingsforsupplier', po.GetSettingsForSupplier);
router.get('/getsupplierslist', po.GetSuppliersList);
router.get('/getsettingsforsupplierforpo', po.GetSettingsForSupplierForPO);
router.get('/getsignature', po.GetSignature);
router.post('/savedigitalsettings', po.SaveDigitalSettings);
router.get('/previewdigitalsignature', po.PreviewDigitalSignature);
router.get('/getdigitalsignaturesettings', po.GetDigitalSignatureSettings);
router.post('/resendemailtoapprover', po.ReSendEmailToApprover);
router.get('/getmainlisttables', po.GetMainListTables);
router.post('/savemaintenancelists', po.SaveMaintenanceLists);
router.post('/savemaintenanceapprovers', po.SaveMaintenanceApprovers);
router.get('/getmailsettings', po.GetMailSettings);
router.post('/savemailsettings', po.SaveMailSettings);
router.post('/savesuppliersettingsrawmats', po.SaveSupplierSettingsRawMats);
router.post('/savesuppliernonrawmats', po.SaveSupplierNonRawMats);
router.get('/getallsuppliersfornonrawmats', po.GetAllSuppliersForNonRawMats);
router.get('/getsuppliersfornonrawmatsdetails', po.GetSuppliersForNonRawMatsDetails);
router.get('/getallunitpricevattypes', po.GetAllUnitPriceVatTypes);
router.get('/getmaintenanceapproversforuserlist', po.GetMaintenanceApproversForUserList);

module.exports = router;