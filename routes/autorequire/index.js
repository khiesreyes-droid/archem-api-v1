var path = require('path');
const dir = path.join(__dirname, '../..', 'controllers/autoregister'); //  require('../../../controllers/payroll');
const routeUrl = '/api/';
console.log(dir);
var fs = require('fs');
const express = require('express');

module.exports = function (app) {
  var glob = require('glob')

  glob.sync(dir + '/**/*.js').forEach(function (file) {
    var obj = require(file);
    const name = path.basename(file);
    var handler;
    var method;
    var url;
    var urlprefix = obj.urlprefix || '';
    // console.log('urlprefix: ' + urlprefix)
    // var app = express();

    for (var key in obj) {
      // "reserved" exports
      // if (~['name', 'prefix', 'engine', 'before'].indexOf(key)) continue;
      // route exports
      // console.log(key);
      if (key === 'urlprefix') continue;

      if (key.toLowerCase().startsWith('save')) {
        method = 'post';
      } else if (key.toLowerCase().startsWith('upload')) {
        method = 'post';
      } else if (key.toLowerCase().startsWith('cancel')) {
        method = 'post';
      } else if (key.toLowerCase().includes('_save_')) {
        method = 'post';
      } else if (key.toLowerCase().endsWith('_save')) {
        method = 'post';
      } else if (key.toLowerCase().startsWith('delete')) {
        method = 'post';
      } else if (key.toLowerCase().endsWith('save')) {
        method = 'post';
      } else if (key.toLowerCase().startsWith('approve')) {
        method = 'post';
      } else if (key.toLowerCase().startsWith('download')) {
        method = 'get';
      } else {
        method = 'get';
      }

      url = file.replace(dir.replace(/\\/g, '/'), '').replace(name, '') + name.replace('.js', '') + '/' + key.toLowerCase();

      // setup
      handler = obj[key];
      url = '/api' + url;
      // console.log('method: ' + method + ' || ' + 'url:' + url);
      const handlers = !Array.isArray(handler) ? [handler] : handler;
      app[method](url, ...handlers);
    }

    // parent.use(app); 
  })

}