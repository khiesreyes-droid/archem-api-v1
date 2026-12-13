

function GetFormattedAttachmentsDirectory(uploaddirectory, txnid) {
    const path = require('path');
    const config = require('config'); 
    const _dir = config.get(uploaddirectory || 'upload_temp_directory');
    const _tempdir = config.get('upload_temp_directory');
    const moment = require('moment');
    // let _newtxnid = txnid.replace(/-/g, '');
    const _folderYearMonth = moment().format("YYYY") + '/' + moment().format("MMYYYY");
    const _formatted = path.join(_dir, `/${_folderYearMonth}/${txnid}`);
    const _temp = path.join(_tempdir, `/${_folderYearMonth}/${txnid}`);

    const fs = require('fs');
    fs.mkdirSync(_formatted, { recursive: true });
    
    
    return {
        directory: _dir,
        formatteddirectory: _formatted,
        tempdirectory: _temp
    }
}

module.exports = {
    UploadDocument: async (request, response, next) => { 
        try { 
            let originalFilename = '';
            if (request.files === undefined) {
                console.log('no files uploaded');
            } else {
                originalFilename = request.files[0].originalname;
            }
    
            const params = request.body;
            const path = require('path');
            const fs = require('fs');
            const config = require('config');  
            const util = require('../../helpers/utils');
            const moment = require('moment');
            
            const _txnid = request.headers.txnid;
            const _newFile_uid = request.headers.newfileuid;
            const fileDetails = path.parse(originalFilename);
 
            let tempDir = "monitoring_export_temp_directory";
            if (request.files[0].fieldname === 'monitor-import') {
                tempDir = "monitoring_import_temp_directory";
            }

            const _dir = util.GetFormattedAttachmentsDirectory(tempDir, _txnid); 
            const newFileName = path.join(_dir.formatteddirectory, `/${_newFile_uid}` + fileDetails.ext);
            await fs.promises.rename(path.join(_dir.directory, `/${originalFilename}`), newFileName); 
            // response.setHeader('txnid', _txnid);
            // response.status(200); 
            return response.send({ timestamp: moment().toDate(), uploaded: 'uploaded', txnid: _txnid, newfileuid: _newFile_uid, name: originalFilename, filename: fileDetails.name, ext: fileDetails.ext, tempdirpath: newFileName });
        } catch (err) {
            console.log(err);
            next(err);
        }
    },
    RemoveDocument:async (request, response, next) => { 
        try { 
            const params = request.body; 
            const fileToDelete = request.headers.tempdirpath;
            const newfileuid = request.headers.newfileuid;
            const name = request.headers.name;
             
            const fs = require('fs');   
            await fs.promises.rm(fileToDelete, { force: true }); 
            // response.setHeader('txnid', _txnid);
            response.status(200); 
            response.send({ uploaded: 'removed', newfileuid, name });

            return response.json();
        } catch (err) {
            next(err);
        }
    },
    DownloadDocument: async (request, response, next) => {
        try {
            // const path = require('path');
            const { tempdirpath, path } = request.query;
            const fs = require('fs');

            let filepath = tempdirpath;
            const util = require('../../utils/utils');
            if (!(util.isEmptyNullOrUndefined(path))) {
                filepath = path;
            }
            
            if (fs.existsSync(filepath)) {
                return response.download(filepath, 
                    function (err) { 
                            if (err) { 
                            console.log(err); } 
                        }
                );
            } else {
                throw new Error('File not found.');
            }

            // // const params = request.query;

            // // const poid = params.txnid;
            // // const extension = params.extension;
            // // const new_file_uid = params.new_file_uid;
    
            // // const fileName = `${new_file_uid + '.' + extension}`;
            // // const _defaultDirectory = GetFormattedAttachmentsDirectory(params.uploaddirectory, params.txnid);
            // // const _tempDirectoryFile = path.join(_defaultDirectory.tempdirectory, '/', fileName);
            // // const _formattedDirectoryFile = path.join(_defaultDirectory.formatteddirectory, '/', fileName); 
             
    
            // // const fs = require('fs');
            // // let fileFullPathToDownload = '';
            // // if (fs.existsSync( _tempDirectoryFile )) {
            // //     fileFullPathToDownload = _tempDirectoryFile; 
            // // } else if (fs.existsSync(_formattedDirectoryFile)) {
            // //     fileFullPathToDownload = _formattedDirectoryFile; 
            // // } else {
            // //     throw new Error('File not found.');
            // // }
    
            // // if (fileFullPathToDownload !== '') {
            // //     response.download(fileFullPathToDownload, function (err) { 
            // //         if (err) { 
            // //         console.log(err); } 
            // //     });
            // // } 
        } catch (error) {
            next(error);
        }
    }
}