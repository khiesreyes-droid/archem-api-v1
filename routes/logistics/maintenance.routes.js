const express = require('express');
const router = express.Router();

const {  
        GetAllPlateNumbers,
        GetAllCustomers,
        SaveCustomer,
        GetCustomerDetails,
        GetAllCustomerDeliveryFields,
        CustDeliveryGetAvailableFields,
        GetCustomerDeliveryDropDownSource,
        MaintenanceHaulersGetAll,
        SaveHauler,
        GetHaulerDetails,
        DriversGetAllHaulers,
        DriversGetAll,
        SaveDriver,
        GetDriverDetails,
        ProductsGetAll,
        GetProductDetails,
        SaveProduct,
        SaveCustomerDelivery,
        GetDefaultSettings,
        SourcesGetAll,
        SourcesSave,
        SourcesGetDetails,
        PackagingGetAll,
        PackagingSave,
        PackagingGetDetails,
        TenderOfDeliveryGetAll,
        TenderOfDeliverySave,
        TenderOfDeliveryGetDetails,
        SuppliersGetAll,
        SuppliersSave,
        SuppliersGetDetails,
        SealGetAll ,
        SealSave,
        SealCancel,
        SupplierGetDropDowns,
        MakeCustomerInactive,
        DefaultSettingsUpdate,
        SealRangeSave,
        CustomersGetDropDownSource,
        MakeDriverInactive,
        MakeHaulerInactive,
        MakeProductInactive,
        MakeSourceInactive,
        MakeTenderOfDeliveryInactive,
        MakePackagingInactive,
        MakeSupplierInactive,
        TermsGetAll,
        TermsSave,
        MakeTermsInactive,
        TermsGetDetails,
        PlateNumberGetDetails,
        PlateNumberSave,
        MakePlateNumberInactive,
} = require('../../controllers/logistics/maintenance.controller');

router.post('/platenumbersave', PlateNumberSave);
router.post('/makeplatenumberinactive', MakePlateNumberInactive);
router.get('/platenumbergetdetails', PlateNumberGetDetails);
router.get('/getallplatenumbers', GetAllPlateNumbers);
router.get('/TermsGetAll', TermsGetAll);
router.get('/TermsGetDetails', TermsGetDetails);
router.post('/TermsSave', TermsSave);
router.post('/MakeTermsInactive', MakeTermsInactive);
router.post('/makesupplierinactive', MakeSupplierInactive);
router.post('/makepackaginginactive', MakePackagingInactive);
router.post('/maketenderofdeliveryinactive', MakeTenderOfDeliveryInactive);
router.post('/makesourceinactive', MakeSourceInactive);
router.post('/makeproductinactive', MakeProductInactive);
router.post('/makehaulerinactive', MakeHaulerInactive);
router.post('/makedriverinactive', MakeDriverInactive);
router.get('/customersgetdropdownsource', CustomersGetDropDownSource);
router.post('/sealrangesave', SealRangeSave);
router.post('/defaultsettingsupdate', DefaultSettingsUpdate);
router.post('/makecustomerinactive',MakeCustomerInactive);
router.get('/suppliergetdropdowns', SupplierGetDropDowns);
router.post('/sealcancel', SealCancel);
router.post('/sealsave', SealSave);
router.get('/sealgetall', SealGetAll);
router.get('/suppliersgetall', SuppliersGetAll);
router.post('/supplierssave', SuppliersSave);
router.get('/suppliersgetdetails', SuppliersGetDetails);
router.post('/tenderofdeliverysave', TenderOfDeliverySave);
router.get('/tenderofdeliverygetdetails', TenderOfDeliveryGetDetails);
router.get('/tenderofdeliverygetall', TenderOfDeliveryGetAll);
router.post('/packagingsave', PackagingSave);
router.get('/packaginggetdetails', PackagingGetDetails);
router.get('/packaginggetall', PackagingGetAll);
router.get('/sourcesgetdetails', SourcesGetDetails);
router.post('/sourcessave', SourcesSave);
router.get('/getallcustomers', GetAllCustomers);
router.post('/savecustomer', SaveCustomer);
router.get('/getcustomerdetails', GetCustomerDetails);
router.get('/getallcustomerdeliveryfields', GetAllCustomerDeliveryFields);
router.get('/custdeliverygetavailablefields', CustDeliveryGetAvailableFields);
router.get('/getcustomerdeliverydropdownsource', GetCustomerDeliveryDropDownSource);
router.get('/maintenancehaulersgetall', MaintenanceHaulersGetAll);
router.post('/savehauler', SaveHauler);
router.get('/gethaulerdetails', GetHaulerDetails);
router.get('/driversgetallhaulers', DriversGetAllHaulers);
router.get('/driversgetall', DriversGetAll);
router.post('/savedriver', SaveDriver);
router.get('/getdriverdetails', GetDriverDetails);
router.get('/productsgetall', ProductsGetAll);
router.get('/getproductdetails', GetProductDetails);
router.post('/saveproduct', SaveProduct);
router.post('/savecustomerdelivery', SaveCustomerDelivery);
router.get('/getdefaultsettings', GetDefaultSettings);
router.get('/sourcesgetall', SourcesGetAll);



// SALES ORDER 
const {
        GetAllDropDownSources,
        SalesOrderSave,
        SalesOrderGetDefaults,
        GetAllSalesOrder,
        GetSalesOrderDetails,
        GenerateSalesOrderPdf,
        ExportSalesOrderToExcel,
        SOExportList,
        SalesOrderCancel,
        SalesOrderSaveAdjustment,
} = require('../../controllers/logistics/salesorder.controller');

router.post('/salesordersaveadjustment', SalesOrderSaveAdjustment);
router.post('/salesordercancel', SalesOrderCancel);
router.get('/soexportlist', SOExportList);
router.get('/exportsalesordertoexcel', ExportSalesOrderToExcel);
router.get('/sogetalldropdownsources', GetAllDropDownSources);
router.post('/sosavesalesorder', SalesOrderSave);
router.get('/sosalesordergetdefaults', SalesOrderGetDefaults);
router.get('/sogetallsalesorder', GetAllSalesOrder);
router.get('/sogetsalesorderdetails', GetSalesOrderDetails);
router.get('/sogeneratesalesorderpdf', GenerateSalesOrderPdf);

//PURCHASE ORDER

const {
        POGetAllDropDownSources,
        POSave,
        POGetAll,
        POGetDtails,
        GeneratePurchaseOrderPdf,
        POCancel,
        ExportPurchaseOrderToExcel,
        POExportList,
        POSaveAdjustment
} = require('../../controllers/logistics/purchaseorder.controller');

router.post('/posaveadjustment', POSaveAdjustment);
router.get('/poexportlist', POExportList);
router.get('/exportpurchaseordertoexcel', ExportPurchaseOrderToExcel);
router.post('/pocancel', POCancel);
router.get('/pogetalldropdownsources', POGetAllDropDownSources);
router.post('/posave', POSave);
router.get('/pogetall', POGetAll);
router.get('/pogetdetails', POGetDtails);
router.get('/generatepurchaseorderpdf', GeneratePurchaseOrderPdf);


//SUPPLIER MONITORING
const {
        SMGetAllPendingPO,
        SMGetAllDropDownSource,
        SMSave,
        SMGetList,
        SMGetDetails,
        SMGetReportDetails,
        SMGetMonitoringReport,
        SMGetReceivingReport,
        SMPrintATL,
        SMExportList,
        SMExportReceivingReportToExcel,
        SMCancel
} = require('../../controllers/logistics/suppliersmonitoring');

router.post('/smcancel', SMCancel);
router.get('/smexportreceivingreporttoexcel', SMExportReceivingReportToExcel);
router.get('/smexportlist', SMExportList);
router.get('/smgetallpendingpo', SMGetAllPendingPO);
router.get('/smgetalldropdownsource', SMGetAllDropDownSource);
router.post('/smsave', SMSave);
router.get('/smgetlist', SMGetList);
router.get('/smgetdetails', SMGetDetails);
router.get('/smgetreportdetails', SMGetReportDetails);
router.get('/smgetmonitoringreport', SMGetMonitoringReport);
router.get('/smgetreceivingreport', SMGetReceivingReport);
router.get('/smprintatl', SMPrintATL);
//SUPPLIER MONITORING

//CUSTOMER DELIVERY
const {
        CDGetAllDropDownSource,
        CDGetPendingSO,
        CDGetDefaults,
        CDSave,
        CDGetAll,
        CDGetDetails,
        CDReport,
        CDPrintATW,
        CDPrintDeliveryReceipt,
        CDGetSiteLocation,
        CDExportToExcel,
        CDExportList,
        CDCancel,
        CDApproveForGatePass,
        CDGenerateGatePass,
        CDPartialLock
} = require('../../controllers/logistics/customerdelivery.controller');

router.post('/cdpartiallock', CDPartialLock);
router.get('/cdgenerategatepass', CDGenerateGatePass);
router.post('/cdapproveforgatepass', CDApproveForGatePass);
router.post('/cdcancel', CDCancel);
router.get('/cdexportlist', CDExportList);
router.get('/cdexporttoexcel', CDExportToExcel);
router.get('/cdgetsitelocation', CDGetSiteLocation);
router.get('/cdgetalldropdownsource', CDGetAllDropDownSource);
router.get('/cdgetpendingso', CDGetPendingSO);
router.get('/cdgetdefaults', CDGetDefaults);
router.post('/cdsave', CDSave);
router.get('/cdgetall', CDGetAll);
router.get('/cdgetdetails', CDGetDetails);
router.get('/cdreport', CDReport);
router.get('/cdprintatw', CDPrintATW);
router.get('/cdprintdeliveryreceipt', CDPrintDeliveryReceipt);
//CUSTOMER DELIVERY

//DASHBOARD

const {
        DashboardGetData,
        DashboardGetMonthlyData,
        DashboardGetDetails,
        DashboardGetDropDowns,
        DashboardGetGainLoss,
        DashboardGetGainLossSupplier
} = require('../../controllers/logistics/dashboard.controller');

router.get('/dashboardgetgainlosssupplier', DashboardGetGainLossSupplier);
router.get('/dashboardgetgainloss', DashboardGetGainLoss);
router.get('/DashboardGetDropDowns', DashboardGetDropDowns);
router.get('/dashboardgetdetails', DashboardGetDetails);
router.get('/dashboardgetmonthlydata', DashboardGetMonthlyData);
router.get('/dashboardgetdata', DashboardGetData);
//DASHBOARD
 

// REPORTS
const {
        SealUsageReport,
        HaulingSelfBillingReport,
        HaulingSelfBillingGetDropDowns,
        HaulingSelfBillingSave,
        WeighingReport,WeighingReportGetDropDowns,
        WeighingReportExportList,
        HaulingReportExportList,
} = require('../../controllers/logistics/reports.controller');

router.get('/haulingreportexportlist', HaulingReportExportList);
router.get('/weighingreportexportlist', WeighingReportExportList);
router.get('/weighingreportgetdropdowns', WeighingReportGetDropDowns);
router.get('/weighingreport', WeighingReport);
router.post('/haulingselfbillingsave', HaulingSelfBillingSave);
router.get('/haulingselfbillinggetdropdowns', HaulingSelfBillingGetDropDowns);
router.get('/haulingselfbillingreport', HaulingSelfBillingReport);
router.get('/sealusagereport', SealUsageReport);
//

// AUTHORIZE TO SERVE
const _ats = require('../../controllers/logistics/authorizetoserve.controller');
router.get('/atsgetall', _ats.ATSGetAll);
router.get('/atsgetdropdowns', _ats.ATSGetDropDowns);
router.post('/atssave', _ats.ATSSave);
router.get('/atsviewdetails', _ats.ATSViewDetails);
router.get('/atsviewdetailsgetsubdetails', _ats.ATSViewDetailsGetSubDetails);
module.exports = router;