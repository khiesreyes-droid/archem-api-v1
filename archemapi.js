process.env["NO_PROXY"] = "*";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// PRODUCTION IS NOW CONTROLLED BY ecosystem.config.js - RUN as ubuntu
// sudo pm2 start ecosystem.config.js

// DEVELOPMENT RUN
// set NODE_ENV=development&& nodemon --inspect .\archemapi.js

// COMMENTED BY MIKE to move to pm2 ecosystem
// process.env.NODE_ENV = 'prod';
// process.env.NODE_ENV = 'development';

// const { errorHandler } = require("./middleware/errorHandler");
const { handleError } = require('./helpers/error');

const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const jwt = require('./jwt');

const app = express();
const nodemailer = require('nodemailer');
const config = require('config');
var glob = require('glob'),
  path = require('path');

const cron = require('node-cron');

String.prototype.escapeSpecialChars = function () {
  return this.replace(/\\n/g, "\\n")
    .replace(/\\'/g, "\\'")
    .replace(/\\"/g, '\\"')
    .replace(/\\&/g, "\\&")
    .replace(/\\r/g, "\\r")
    .replace(/\\t/g, "\\t")
    .replace(/\\b/g, "\\b")
    .replace(/\\f/g, "\\f");
};

var whitelist = ['http://localhost:4000', 'http://localhost:4000', 'https://archemicalscorp.com', 'https://www.archemicalscorp.com', '1*!_jN&cSF.bpxB*.I792HBgb7wN'];
var corsOptions = {
  origin: function (origin, callback) {
    // // callback(null, true)
    if (origin === undefined || whitelist.indexOf(origin) !== -1) { //if  (!origin || whitelist.indexOf(origin) !== -1) {
      callback(null, true)
    } else {
      console.log(`Not allowed by CORS: ${origin}`);
      callback(new Error(`Not allowed by CORS ${origin}`));
    }
  }
};

// UNCOMMENT TO ENABLE AUTO EMAIL REMINDER
cron.schedule(config.get('sendreminderinterval'), function () {
  console.log('sending reminders');
  const poReminder = require('./controllers/purchasing/purchaseorder.controller');
  poReminder.SendEmailReminderToSupplier();
});

cron.schedule('0 6 * * *', () => {
  console.log('running scheduled job');

}, {
  scheduled: true,
  timezone: "Asia/Singapore"
})
// global.nodemailer = nodemailer;
// global.gConfig = config;
// console.log(config.get('port'));

global.base_dir = __dirname;
global.abs_path = function (path) {
  return base_dir + path;
}
global.include = function (file) {
  return require(abs_path('/' + file));
}

app.set('port', config.get('port') || 7070);
app.use(bodyParser.urlencoded({ extended: false, limit: '20mb' }));
app.use(bodyParser.json({ limit: '20mb' }));

// app.use(express.json({ limit:"2048kb"  }))
app.use(cors());

// // app.use(cors(corsOptions));
// app.use(cors({
//         origin: ['http://localhost:4000', 'https://archemicalscorp.com', 'https://www.archemicalscorp.com','https://archemicalscorp.com/','https://www.archemicalscorp.com/'],
//         methods: ['GET','POST','DELETE','UPDATE','PUT','PATCH']
// }));

app.use((req, res, next) => {
  // Website you wish to allow to connect
  // res.setHeader('Access-Control-Allow-Origin', '*');

  //     // Request methods you wish to allow
  //     res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  //     // Request headers you wish to allow
  //     res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');

  //     // Set to true if you need the website to include cookies in the requests sent
  //     // to the API (e.g. in case you use sessions)
  //     res.setHeader('Access-Control-Allow-Credentials', true);
  const { version } = require('./package.json');
  res.set({ 'Access-Control-Expose-Headers': 'curr-version', 'curr-version': version })
  if (req.headers.authorization) {
    try {
      const token = req.headers.authorization.slice("Bearer ".length);
      if (token) {
        const decoded = jwt.decode(token);
        // console.log(decoded);
        if (decoded.expired || (decoded.valid && Date.now() >= (decoded.payload.exp * 1000))) {
          res.status(401).send('Token expired');
        } else {
          next();
        }
      }

    } catch (err) {
      // console.log(err.message);
    }
  } else {

    next();
  }

});

const loginRoute = require('./routes/login.routes');
const dayEntryRoute = require('./routes/dayentry.routes');
const tankFarmRoute = require('./routes/tankfarm.routes');
const sg = require('./routes/sg.routes');
const movementRoute = require('./routes/movements.routes');
const inventorysummary = require('./routes/inventorysummary.routes');
const heights = require('./routes/heights.routes');
const fractional = require('./routes/fractional.routes');
const maintenance = require('./routes/maintenance.routes');
const reports = require('./routes/reports.routes');
const pws = require('./routes/pws.routes');
const dashboard = require('./routes/dashboard.routes');
const landingpage = require('./routes/landingpage.routes');
const logistics = require('./routes/logistics/maintenance.routes');
const tanksoundingsettings = require('./routes/tanksounding.routes');
const usermaintenance = require('./routes/usermaintenance.routes');
const filemanager = require('./routes/filemanager.routes');
const purchasing = require('./routes/purchasing/purchaseorder.routes');
const ucapRoute = require('./routes/ucap/ucap.routes');
const monitoringRoute = require('./routes/logistics/monitoring.routes');

const pinoHttp = require('pino-http');

const archemRoute = require('./routes/archem.routes');
const { getPinoLogger } = require('./logger-pino');
const logger = getPinoLogger();
// const payrollRoute = require('./routes/payroll');
// const payroll = require('./routes/payroll');

require('./routes/autorequire')(app);


// set routes to api
app.use('/api/logistics/monitoring', monitoringRoute);
app.use('/api/usermaintenance', usermaintenance);
app.use('/api/login', loginRoute);
app.use('/api/dayentry', dayEntryRoute);
app.use('/api/tanksfarm', tankFarmRoute);
app.use('/api/sg', sg);
app.use('/api/heights', heights);
app.use('/api/movements', movementRoute);
app.use('/api/inventorysummary', inventorysummary);
app.use('/api/fractional', fractional);
app.use('/api/reports', reports);
app.use('/api/maintenance', maintenance);
app.use('/api/pws', pws);
app.use('/api/dashboard', dashboard);
app.use('/api/landingpage', landingpage);
app.use('/api/tanksounding', tanksoundingsettings);

app.use('/api/logistics', logistics);
app.use('/api/filemanager', filemanager);

app.use('/api/purchasing', purchasing);
app.use('/api/ucap', ucapRoute);

app.use('/api/archem', archemRoute);
// app.use('/api/payroll', payrollRoute);

app.get("/", (req, res) => {
  res.json({ message: "Archemicals API" });
});


app.use(pinoHttp({ logger }));

app.use((err, req, res, next) => {
  handleError(err, res, logger);
});

// add app version header to all responses (for checking for updates)
// app.use(function (req, res, next) {
//         res.set('x-version', '4.11.2');
//         next()
// });
const PORT = config.get('port') || 7070;
app.listen(PORT, () => {
  console.log(`Server is running on port: ${PORT}.`);
});
