
const express = require('express')
const app = express()
const https     = require("https");
const http     = require("http");
const fs        = require("fs");
var path = require('path');
const SERVER_CONFIG = {
	key:  fs.readFileSync('/opt/SSL-CT/private.key'),
	cert: fs.readFileSync('/opt/SSL-CT/full_chain.crt')
};
const bodyParser = require('body-parser')
https.createServer(SERVER_CONFIG, app)
     .listen(9434,function() { console.log("HTTPS sever started at port 9434!!!"); }
);
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', function(req,resp) {
    resp.status(200).json({"STATUS":"OK"});

});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.get('/liff/standard', function (req, resp) {
    resp.writeHead(200, {'Content-Type': 'text/html'});
    var html = fs.readFileSync("Standard.html", "utf-8");
    resp.write(html);
    resp.end();
});
