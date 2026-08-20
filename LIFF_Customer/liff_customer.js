process.env.TZ = 'Asia/Taipei'
//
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
        // cltDB.query('LISTEN regstatus_event')
    }
});

// -- trigger
cltDB.on('notification', async (data) => {
    console.log("Notification")
    const payload = JSON.stringify(data);
    console.log(payload);
});
//

const express = require('express');
const app = express();
const bodyParser = require('body-parser');
const https = require("https");
const fs = require("fs");

const SERVER_CONFIG = {
    key:  fs.readFileSync('/opt/SSL-CT/private.key'),
    cert: fs.readFileSync('/opt/SSL-CT/full_chain.crt')
};

//Port:9000 Registed Sensor Server
https.createServer(SERVER_CONFIG,app).listen(9001,function() {
    console.log("HTTPS sever started at port 9001!!!");
});

app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

app.get('/', function(req, res){
    res.status(200).json({"STATUS" : "OK"});
})

app.get('/liff_customerselect',function (req,res){
    res.writeHead(200,{'Content-Type':'text/html'});
    addBuilding(cb=>{
        var html = cb
        res.write(html)
        res.end()
    })

})

//Update DB Customers Status
app.post('/liff_qrcode',function (req,res){
    var custid=req.body.custid
    console.log("Open: "+custid)
    var url = 'https://qr-official.line.me/sid/L/' + custid+'.png'
    res.writeHead(200,{'Content-Type':'text/html'});
    updateCustomerStatus(1,custid,cb=>{
        if(cb){
            console.log(url)
            var html1 = fs.readFileSync("liff_qrcode.html", "utf-8");
            var html = html1.replace("\"qrhref\"",`"${url}"`).replace("closeCustid",custid)
            res.write(html)
            res.end()
        }
    })
})

app.post('/close_status',function (req,res){
    var custid=req.body.custid
    updateCustomerStatus(0,custid,cb=>{
        if(cb){console.log("Close: "+custid)}
    })
})

function addBuilding(cb){
    var query = "select custid, custname from customers;"
    cltDB.query(query)
        .then(res=>{
            var html1 = fs.readFileSync("liff_customer.html", "utf-8");
            var temp = ""
            for (var i=0;i<res.rows.length;i++){
                temp += "<option value="+res.rows[i].custid+">"+res.rows[i].custname+"</option><br/><br/>"
            }
            var html = html1.replace("##customer",temp)
            cb(html)
        })
        .catch(err=>{
            console.log(err)
        })
}

function updateCustomerStatus(status,custid,cb){
    var query = `update customers set status = ${status} where custid = '${custid}' ;`
    console.log(query)
    cltDB.query(query)
        .then(res=>{
            cb(true)
        })
        .catch(err=>{
            cb(false)
            console.log(err)
        })
}