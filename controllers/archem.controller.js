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
            const util = require('../helpers/utils');
            
            const _txnid = request.headers.txnid;
            const _newFile_uid = request.headers.newfileuid;
            const fileDetails = path.parse(originalFilename);

            const _dir = util.GetAttachmentsDirectoryStructure({ directory: "upload_temp_directory", txnid: _txnid}); 
            const newFileName = path.join(_dir.formatteddirectory, `/${_newFile_uid}` + fileDetails.ext);
            await fs.promises.rename(path.join(_dir.directory, `/${originalFilename}`), newFileName); 
            
            return response.status(200).send({ uploaded: 'uploaded', txnid: _txnid, newfileuid: _newFile_uid, name: originalFilename, filename: fileDetails.name, ext: fileDetails.ext, tempdirpath: newFileName });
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
            // const util = require('../helpers/utils');
            // const _txnid = request.headers.txnid; ;

            // const _dir = util.GetFormattedAttachmentsDirectory("upload_temp", _txnid); 
            // const newFileName = path.join(_dir.formatteddirectory, `/${_newFile_uid}.` + fileDetails.ext);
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
            const path = require('path');
            const { tempdirpath } = request.query;
            const fs = require('fs');
            if (fs.existsSync(tempdirpath)) {
                return response.download(tempdirpath, 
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