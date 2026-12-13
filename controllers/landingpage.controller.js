const db = require('../db');
const nodemailer = require('nodemailer');

async function wrappedSendMail(mailOptions){
        return new Promise((resolve,reject)=>{
                let transporter = nodemailer.createTransport({
                        service: 'gmail',
                        auth: {
                               user: 'archem.user@gmail.com',
                               pass: 'dpcleinbhmfjnbud'
                           },
                        secure: false,
                });
    
                transporter.sendMail(mailOptions, function (error, info) {
                        if (error) {
                                console.log("error is " + error);
                                resolve(false); // or use rejcet(false) but then you will have to handle errors
                        }
                        else {
                                console.log('Email sent: ' + info.response);
                                resolve(true);
                        }
                });
        })
}


const SendMessageForContactUs = async(request, response) => {
        
        try {
                db.SetDbName('archem');
                const params = request.body;

                const qry = "insert into archem.contact_us_messages (name, email, subject, message) values (?,?,?,?)";
                const qryParams = [params.name, params.email, params.subject, params.message];

                await db.query(qry, qryParams);

                // var transporter = nodemailer.createTransport({
                //         service: 'gmail',
                //         auth: {
                //                user: 'archem.user@gmail.com',
                //                pass: 'Fww3Z7zTgtVts7bascMh'
                //            }
                // });
                
                const mailOptions = {
                        from: 'Customer Inquiry <inquiry@gmail.com>', // sender address
                        to: 'customercare@archemicalscorp.com', // list of receivers
                        cc:  'charlesceajr@yahoo.com;ael.archem@gmail.com', //;vijay_1925@yahoo.com
                        bcc: 'reyes_michael_s@yahoo.com', 
                        subject: `New Inquiry from ${params.name}`, // Subject line
                        html: `
                        <table>
                        <tbody>
                                <tr> <td>Subject</td><td>${params.subject}</td>  </tr>
                                <tr> <td>Name</td><td>${params.name}</td>  </tr>
                                <tr> <td>Email</td><td>${params.email}</td>  </tr>
                                <tr> <td>Message</td><td>${params.message}</td>  </tr>
                        </tbody>
                        </table>
                        `// plain text body
                      };
                
                let resp = await wrappedSendMail(mailOptions);
                console.log(resp);
                response.json({success: true, error: ''});
                // transporter.sendMail(mailOptions, function (err, info) {
                //         if(err)
                //           console.log(err)
                //         else
                //           console.log(info);
                //      });
        } catch (error) {
                if (error != null) response.json({ success: false, error: error.message });
        }
}

const landingPage = {
        SendMessageForContactUs
}

module.exports = landingPage;