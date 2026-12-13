module.exports = {
    DownloadMultipleFiles: async (request, response, next) => {
        try {
            const { files, zipFileName } = request.query;
            const AdmZip = require("adm-zip");
            const fs = require('fs');
            const path = require('path');
            let zip = new AdmZip();
            const { v4: uuid_v4 } = require('uuid');

            const config = require('config')
            const mainDir = path.join(config.get('upload_temp_directory'), '/', uuid_v4());
            const tempDir = path.join(mainDir, '/', zipFileName);
            const outputFile = path.join(mainDir, '/', `${zipFileName}.zip`);

            if (fs.mkdirSync(tempDir, { recursive: true }));

            const filesToDownload = JSON.parse(files);
            for (let file of filesToDownload) {
                const new_file = path.join(tempDir, '/', file.name);
                fs.copyFileSync(file.file_path, new_file)
            }

            zip.addLocalFolder(tempDir);
            zip.writeZip(outputFile)


            const sendFile = zip.toBuffer();
            return response.download(outputFile)
        } catch (err) {
            next(err);
        }
    },
}