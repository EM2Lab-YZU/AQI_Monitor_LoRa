//--
'use strict';
process.env.TZ = 'Asia/Taipei'

//LineBot Config
const line = require('@line/bot-sdk')
const config = {
    // channelId: '[channelId]',
    channelSecret: '[channelSecret]',
    channelAccessToken: '[channelAccessToken]'
}
const cltLine = new line.Client(config)

// - DB
// -- Initalize the PostgreSQL client on EM2Lab
const { Pool, Client } = require('pg');
const cltDB = new Client({
    user: 'hywu',
    host: 'localhost',
    database: 'sensors',
    password: '[PASSWORD]',
    port: 5432
});

// -- Connect to the DB server
// Listien Notify : RegStatus_event
cltDB.connect(err => {
    if (err){
        console.log("Fail to connect database sensors!");
        throw err;
    }
    else {
        console.log("Database sensors is connected!");
        cltDB.query('LISTEN regstatus_event')
    }
});

// -- trigger
var triggerMsg=""
cltDB.on('notification', async (data) => {
    console.log("Notification")
    const payload = JSON.parse(data.payload);
    if(payload.message=="Enabled" && data.payload != undefined){
        triggerMsg = `Enable Sensor : ${payload.mac}`
        cltLine.multicast(['U3d6bd27b9558db1e439126016ea7e112'],[{type:'text',text:triggerMsg}])
    }
    else if (payload.message=="Disabled" && data.payload != undefined){
        triggerMsg = `Disable Sensor : ${payload.mac}`
        cltLine.multicast(['U3d6bd27b9558db1e439126016ea7e112'],[{type:'text',text:triggerMsg}])
    }

    console.log(payload.message+ "  "+ payload.mac);
});

//
const express = require('express')
const bodyParser = require('body-parser')
const app = express()
const https  = require("https");
const fs = require("fs");
const SERVER_CONFIG = {
    key:  fs.readFileSync('/opt/SSL-CT/private.key'),
    cert: fs.readFileSync('/opt/SSL-CT/full_chain.crt')
};

//Create Server
https.createServer(SERVER_CONFIG, app)
    .listen(9500,function() {
        console.log("HTTPS sever started at port 9500!!!");
    });


app.get('/', function(req,resp) {
    resp.status(200).json({"STATUS":"OK"});
});

//Building A LineBot Webhook
app.post('/webhook/', line.middleware(config), (req, res, next) => {
    const promises = req.body.events.map(event => {
        console.log(event)
    })
    Promise
        .all(promises)
        .then(() => res.json({success: true}))
})
