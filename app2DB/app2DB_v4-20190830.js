process.env.TZ = 'Asia/Taipei'
//
// - DB
// -- Initalize the PostgreSQL client
const { Pool, Client } = require('pg');
const cltDB = new Client({
		user: 'smartsensing',
        host: 'localhost',
   	database: 'sensors', 
   	password: '[PASSWORD]',
		port: 5432
});

// -- Connect to the DB server
cltDB.connect(err => {
	if (err){ 
		console.log("Fail to connect database sensors!");
		throw err;
	}
	else {
        console.log("Database sensors is connected!");
	}
});
/*--------------------------------------------------------------------------------------------
  HTTPS and RESTFul APIs 
----------------------------------------------------------------------------------------------*/
const express = require('express');
const app = express();

const bodyParser = require('body-parser');

const https = require("https");
const fs = require("fs");
const SERVER_CONFIG = {
    key:  fs.readFileSync('/opt/SSL-CT/private.key'),
	cert: fs.readFileSync('/opt/SSL-CT/full_chain.pem')
};
https.createServer(SERVER_CONFIG,app).listen(9000,function() {
	console.log("HTTPS sever started at port 9000!!!"); 
});

app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
//
//- DocumentRoot
//
app.get('/', function(req, res){
    res.status(200).json({"STATUS" : "OK"});
})
//
//- RESTFul API: /sensorData
//  回傳那些資料， 格式範例
//
app.get('/sensorData/', function(req, res){
	console.log('get sensorData');
	getSensorData(sd => {
		res.json(JSON.parse('' + sd));
	});
})
//
//- RESTFul API: /newSensor
//  將手機APP中所填的資料， 寫入資料庫
//
app.post('/newSensor/',function(req,res){
	console.log("MAC = " + req.body.MAC);
    console.log("location = " + req.body.location);
    console.log("connect = " + req.body.connect);
    console.log("powtype = " + req.body.powtype);
    console.log("type = " + req.body.type);
	console.log("unit = " + req.body.unit);
	if(req.body.category.length != 0) console.log("category = " + req.body.category);

	var PowerID = 0;
	if(req.body.powtype=='Wired') PowerID = 1;

	getID(req.body, idMap => {
		var catid = 0;
		if(idMap.get('CatID')==undefined) catid = idMap.get('maxCatID');
		else catid = idMap.get('CatID');
		var query = 'insert into Locations (LocID, BldNo, Floor, LocDesc) select \''+idMap.get('maxLocID')+'\', \''+req.body.location.substring(0,1)+'\', \''+req.body.location.substring(1,3)+'\', \''+req.body.location+'\' where not exists(select * from Locations where LocDesc=\''+req.body.location+'\');'
		+ ' insert into ConnProto (CPID, ConnDesc) select \''+idMap.get('maxCPID')+'\', \''+req.body.connect+'\' where not exists(select * from ConnProto where ConnDesc=\''+req.body.connect+'\');'
		if(req.body.category.length != 0) query += 
		(' insert into Category (CatID, CatDesp) select \''+idMap.get('maxCatID')+'\', \''+req.body.category+'\' where not exists(select * from Category where CatDesp=\''+req.body.category+'\');'
		+ ' insert into SubType (sTypeID, \"Desc\", CatID, unit) select \''+idMap.get('maxsTypeID')+'\', \''+req.body.type+'\', \''+catid+'\', \''+req.body.unit+'\' where not exists(select * from SubType where \"Desc\"=\''+req.body.type+'\');')
		updateDB(query, success => {
			if(success){
				getID(req.body, idM => {
					var qq = 'insert into RegistedSnrs (SensorID, mac, sTypeID, ConnID, PowerID, LocID, Status) values (' + idM.get('sensorID') + ', \'' + req.body.MAC + '\', ' + idM.get('sTypeID') + ', ' + idM.get('CPID') + ', ' + PowerID + ', ' + idM.get('LocID') + ', 1);';
					updateDB(qq, success => {
						if(success) res.end('Registered successfully!');
						else res.end('Registered failed!');
					});
				});
			}
			else res.end('Registered failed!');
		});
	});
});
/*-------------------------------------------------------------------------------------------
  Functions 
----------------------------------------------------------------------------------------------*/
//--- getSensorData
// ???
function getSensorData(cb){
	var query = 'select "Desc", unit from subtype order by stypeid;'
                + ' select LocDesc from locations order by locid;'
                + ' select ConnDesc from connproto order by cpid;'
                + ' select CatDesp from Category order by catid;';
	cltDB.query(query)
		.then(res => {
			const data = '[{\"type\":'+JSON.stringify(res[0].rows)
						+'},{\"location\":'+JSON.stringify(res[1].rows)
						+'},{\"connect\":'+JSON.stringify(res[2].rows)
						+'},{"category":'+JSON.stringify(res[3].rows)+'}]';
			cb(data);
		})
		.catch(err => {
			console.log(err);
		});
}
//--- getID
//
function getID(body, cb){
	var query = 'select max(locid) as id from locations;'
	+ ' select max(cpid) as id from connproto;'
	+ ' select max(sTypeID) as id from SubType;'
	+ ' select max(CatID) as id from category;'
	+ ' select locid as id from locations where locdesc = \'' + body.location + '\';'
	+ ' select cpid as id from connproto where conndesc = \'' + body.connect + '\';'
	+ ' select sTypeID as id from SubType where "Desc" = \'' + body.type + '\';'
	+ ' select CatID as id from category where catdesp = \'' + body.category + '\';'
	+ ' select max(sensorID) as id from RegistedSnrs;';
	cltDB.query(query)
		.then(res => {
			var myMap = new Map();
			var arr = ['maxLocID', 'maxCPID', 'maxsTypeID', 'maxCatID', 'LocID', 'CPID', 'sTypeID', 'CatID', 'sensorID'];
			for(i=0;i<arr.length;i++){
				if(JSON.stringify(res[i].rows.length)!=0){
					if(i<4 || i>7) myMap.set(arr[i], res[i].rows[0].id+1);
					else myMap.set(arr[i], res[i].rows[0].id);
				}
				else myMap.set(arr[i], undefined);
			}
			cb(myMap);
		})
		.catch(err => {
			console.log(err);
		});
}
//--- updateDB
//
function updateDB(query, cb) {

	cltDB.query(query)
	.then(res => {
		cb(true);
	})
	.catch(err => {
		console.log(err);
		cb(false);
	});
}
