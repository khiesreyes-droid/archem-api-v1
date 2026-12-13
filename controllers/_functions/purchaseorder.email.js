
const GenerateHTMLEmailContent = (emailBody) => {

    return `
    <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">

    <html xmlns="http://www.w3.org/1999/xhtml">
    <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Your Message Subject or Title</title>
        <style type="text/css">

            #outlook a {padding:0;}  
            body{width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; margin:0; padding:0;} 
            .ExternalClass {width:100%;} /* Force Hotmail to display emails at full width */
            .ExternalClass, .ExternalClass p, .ExternalClass span, .ExternalClass font, .ExternalClass td, .ExternalClass div {line-height: 100%;}
            #backgroundTable {margin:0; padding:0; width:100% !important; line-height: 100% !important;}
            
            img {outline:none; text-decoration:none; -ms-interpolation-mode: bicubic;}
            a img {border:none;}
            .image_fix {display:block;}
    
            p {margin: 1em 0;}

            h1, h2, h3, h4, h5, h6 {color: black !important;}

            h1 a, h2 a, h3 a, h4 a, h5 a, h6 a {color: blue !important;}

            h1 a:active, h2 a:active,  h3 a:active, h4 a:active, h5 a:active, h6 a:active {
                color: red !important; /* Preferably not the same color as the normal header link color.  There is limited support for psuedo classes in email clients, this was added just for good measure. */
            }

            h1 a:visited, h2 a:visited,  h3 a:visited, h4 a:visited, h5 a:visited, h6 a:visited {
                color: purple !important; /* Preferably not the same color as the normal header link color. There is limited support for psuedo classes in email clients, this was added just for good measure. */
            }

            table td {border-collapse: collapse;}

            table { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }

            a {color: orange;}
    
            @media only screen and (max-device-width: 480px) { 
                a[href^="tel"], a[href^="sms"] {
                    text-decoration: none;
                    color: black;  
                    pointer-events: none;
                    cursor: default;
                }

                .mobile_link a[href^="tel"], .mobile_link a[href^="sms"] {
                    text-decoration: default;
                    color: orange !important;  
                    pointer-events: auto;
                    cursor: default;
                }
            } 

            @media only screen and (min-device-width: 768px) and (max-device-width: 1024px) {
                
                a[href^="tel"], a[href^="sms"] {
                    text-decoration: none;
                    color: blue;  
                    pointer-events: none;
                    cursor: default;
                }

                .mobile_link a[href^="tel"], .mobile_link a[href^="sms"] {
                    text-decoration: default;
                    color: orange !important;
                    pointer-events: auto;
                    cursor: default;
                }
            }
    
        </style>

        <!--[if IEMobile 7]>
        <style type="text/css">
        </style>
        <![endif]-->


        <!--[if gte mso 9]>
        <style>
        </style>
        <![endif]-->
    </head>
    <body>  
        ${emailBody}
    </body>
</html>`;
}

const GenerateEmailContent = (po_number, content, token, forApproval, pageType, isConfirmPO) => {
    const config = require('config');
    const pageUrl = pageType === 'Sales Contract' ? 'salescontract' : 'purchaseorder';
    const adminReplyTo = pageType === 'Sales Contract' ? 'sales@archemicalscorp.com' : 'purchaseorder@archemicalscorp.com';

    let divButtons = ``;
    // <div style="margin: 32px 0px 32px 0px; text-align: center;">
    //     <a style="margin-right: 10px; background-color: #288CF4; padding: 8px 16px 8px 16px; text-decoration: none; color: #fff; border-radius: 0px; font-size:13px;" 
    //         href="${config.get('archemurl')}${pageUrl}/co/${token}/pomail">
    //         ACKNOWLEDGE RECEIPT
    //     </a> 
    //     <div>&nbsp;</div>
    //     <div style="margin: 0px; padding: 0px; font-size:13px; text-align: left;">
    //         If you have any questions, please do not hesitate to contact us. 
    //     </div>
    // </div>;

    if (forApproval === true) {
        divButtons = `
        <div style="margin: 32px 0px 32px 0px; text-align: center;">
            <a style="margin-right: 10px; background-color: #4CAF50; padding: 8px 16px 8px 16px; text-decoration: none; color: #fff; border-radius: 0px; font-size:13px;" 
                href="${config.get('archemurl')}purchasing/${pageUrl}/approve/${token}">
                APPROVE ${pageType.toUpperCase()}
            </a>   
            
            <a style="margin-right: 10px; background-color: #F44336; padding: 8px 16px 8px 16px; text-decoration: none; color: #fff; border-radius: 0px; font-size:13px;" 
                href="${config.get('archemurl')}purchasing/${pageUrl}/approve/${token}">
                REJECT ${pageType.toUpperCase()}
            </a>
        </div> 
        `;
    }

    if (isConfirmPO) {
        divButtons = '';
    }

    return `
    <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">
    
    <html xmlns="http://www.w3.org/1999/xhtml">
    <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Your Message Subject or Title</title>
        <style type="text/css">
    
            #outlook a {padding:0;}  
            body{width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; margin:0; padding:0;} 
            .ExternalClass {width:100%;} /* Force Hotmail to display emails at full width */
            .ExternalClass, .ExternalClass p, .ExternalClass span, .ExternalClass font, .ExternalClass td, .ExternalClass div {line-height: 100%;}
            #backgroundTable {margin:0; padding:0; width:100% !important; line-height: 100% !important;}
             
            img {outline:none; text-decoration:none; -ms-interpolation-mode: bicubic;}
            a img {border:none;}
            .image_fix {display:block;}
     
            p {margin: 1em 0;}
    
            h1, h2, h3, h4, h5, h6 {color: black !important;}
    
            h1 a, h2 a, h3 a, h4 a, h5 a, h6 a {color: blue !important;}
    
            h1 a:active, h2 a:active,  h3 a:active, h4 a:active, h5 a:active, h6 a:active {
                color: red !important; /* Preferably not the same color as the normal header link color.  There is limited support for psuedo classes in email clients, this was added just for good measure. */
             }
    
            h1 a:visited, h2 a:visited,  h3 a:visited, h4 a:visited, h5 a:visited, h6 a:visited {
                color: purple !important; /* Preferably not the same color as the normal header link color. There is limited support for psuedo classes in email clients, this was added just for good measure. */
            }
    
            table td {border-collapse: collapse;}
    
            table { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
    
            a {color: orange;}
     
            @media only screen and (max-device-width: 480px) { 
                a[href^="tel"], a[href^="sms"] {
                    text-decoration: none;
                    color: black;  
                    pointer-events: none;
                    cursor: default;
                }
    
                .mobile_link a[href^="tel"], .mobile_link a[href^="sms"] {
                    text-decoration: default;
                    color: orange !important;  
                    pointer-events: auto;
                    cursor: default;
                }
            } 
    
            @media only screen and (min-device-width: 768px) and (max-device-width: 1024px) { 
                a[href^="tel"], a[href^="sms"] {
                    text-decoration: none;
                    color: blue;  
                    pointer-events: none;
                    cursor: default;
                }
    
                .mobile_link a[href^="tel"], .mobile_link a[href^="sms"] {
                    text-decoration: default;
                    color: orange !important;
                    pointer-events: auto;
                    cursor: default;
                }
            } 
        </style>
    
        <!--[if IEMobile 7]>
        <style type="text/css">
        </style>
        <![endif]-->
    
    
        <!--[if gte mso 9]>
        <style>
        </style>
        <![endif]-->
    </head>
    <body>  
        <table border="0" cellpadding="0" cellspacing="0" style="padding-top: 20px; background-color: #F3F3F3; font-family:Verdana, Arial,sans-serif; color: #454748; width: 100%; border-collapse:separate;">
            <tr><td align="center">
                <table border="0" cellpadding="0" cellspacing="0" width="590" style="padding: 24px; background-color: white; color: #454748; border-collapse: separate;">
                    <tbody>
                        <tr>
                            <td align="center" style="min-width: 590px;">
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: white; padding: 0; border-collapse:separate;">
                                    <tr>
                                        <td valign="middle">
                                            <span style="font-size: 10px;">${pageType}</span><br>
                                            <span style="font-size: 20px; font-weight: bold;">
                                                ${po_number}
                                            </span>
                                        </td>
                                        <td valign="middle" align="right">
                                            <img style="padding: 0px; margin: 0px; height: 68px; width: 200px;" src="cid:uqarchemlogo@archemlogo.corp" alt="Archemicals Corp">
                                        </td>
                                    </tr>
                                    <tr>
                                        <td colspan="2" style="text-align:center;">
                                            <hr width="100%" style="background-color:rgb(204,204,204);border:medium none;clear:both;display:block;font-size:0px;min-height:1px;line-height:0; margin: 4px 0px 15px 0px;">
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 0">
                                <div style="margin: 0px; padding: 0px; font-size:13px;"> 
                                    ${content} 
                                </div> 
                                ${divButtons}
                                <div style="margin: 0px; padding: 0px; font-size:13px;">
                                    Best regards,
                                </div>
                                <div>&nbsp;</div>
                                <div style="font-size: 13px;">
                                    <div>
                                        <span data-o-mail-quote="1" style="box-sizing:border-box;">-- <br data-o-mail-quote="1" style="box-sizing:border-box;">
                                            Administrator
                                        </span>
                                    </div>
                                </div>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 0; font-size:11px;">
                                <hr width="100%" style="background-color:rgb(204,204,204);border:medium none;clear:both;display:block;font-size:0px;min-height:1px;line-height:0; margin: 32px 0px 4px 0px;">
                                <b>Archemicals Corp</b>
                                <div style="color: #999999"> 
                                    <a style="text-decoration:none; color: #999999;" href=="mailto:${adminReplyTo}">${adminReplyTo}</a>
                                </div>
                            </td>
                        </tr> 
                    </tbody>
                </table>
            </td>
            </tr>
            <tr>
                <td><div>&nbsp;</div></td>
            </tr>
        </table>
    </body>
    </html>`;

}

const PurchaseOrder = async (from, to, cc, subject, content, attachments, po_number, token, forApproval = false, pageType, isConfirmPO = false, messageId) => {
    try {

        const emailBody = ``

        const htmlContent = GenerateEmailContent(po_number, content, token, forApproval, pageType, isConfirmPO);

        let fileAttachments = [];
        const path = require('path');
        const logo = path.join(__dirname, '/templates/archemlogo.png');
        fileAttachments.push({ filename: 'image.png', path: logo, cid: 'uqarchemlogo@archemlogo.corp' });

        attachments.forEach(file => {
            fileAttachments.push({ filename: file.filename, path: file.path })
        });

        const db = require('../../database');

        const qrySender = `call purchasing.sp_SendMailGetEmailToUse(?)`;
        const resSender = await db.query(qrySender, [pageType]);

        const mailOptions = {
            from: `${resSender[0][0].display_name} <${resSender[0][0].email_address}>`,// 'Archemicals Corp <customercare@archemicalscorp.com>', // sender address
            to: to, //'customercare@archemicalscorp.com', // list of receivers
            cc: cc,
            // cc:  'reyes.michael.s@icloud.com;reyes.michael.s@outlook.com', //'charlesceajr@yahoo.com;ael.archem@gmail.com;vijay_1925@yahoo.com',
            // bcc: 'reyes_michael_s@yahoo.com',
            replyTo: resSender[0][0].email_address,
            subject: subject,
            html: htmlContent, // plain text body
            attachments: fileAttachments,
            // inReplyTo: '<b91d2a20-2838-f4dd-3745-4e64fec0a081@gmail.com>',
            // references: '<b91d2a20-2838-f4dd-3745-4e64fec0a081@gmail.com> <58a85555-e5af-fe8f-1233-22f7d36b988c@gmail.com>'
        };

        // if (messageId) {
        //     mailOptions['messageId'] = messageId;
        // }

        const util = require('../../utils');
        const messageId = await util.wrappedOutlookSendMail(mailOptions, resSender[0][0].email_address, resSender[0][0].email_password);
        // console.log(messageId);
        return { messageId };
    } catch (error) {
        console.log(error);
        if (error != null) return { error: error.message };
    }
}


const CustomerMessage = async (from, to, cc, subject, content, attachments, po_number, token) => {
    try {
        // const htmlContent = GenerateEmailContent(po_number, content, token);
        let fileAttachments = [];
        const path = require('path');
        const logo = path.join(__dirname, '/templates/archemlogo.png');
        fileAttachments.push({ filename: 'image.png', path: logo, cid: 'uqarchemlogo@archemlogo.corp' });

        attachments.forEach(file => {
            fileAttachments.push({ filename: file.filename, path: file.path })
        });

        const mailOptions = {
            from: 'Purchase Order - Customer Message<reyesmichaelph@gmail.com>', // sender address
            to: to, //'customercare@archemicalscorp.com', // list of receivers
            cc: cc,
            // cc:  'reyes.michael.s@icloud.com;reyes.michael.s@outlook.com', //'charlesceajr@yahoo.com;ael.archem@gmail.com;vijay_1925@yahoo.com',
            // bcc: 'reyes_michael_s@yahoo.com',
            subject: subject,
            html: content, // plain text body
            attachments: fileAttachments
        };

        const util = require('../../utils');
        await util.wrappedSendMail(mailOptions);
        return true;
    } catch (error) {
        if (error != null) return error.message;
    }
}

module.exports = { PurchaseOrder, CustomerMessage };