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
		cltDB.query('LISTEN regstatus_event')
	}
});

// -- trigger
cltDB.on('notification', async (data) => {
	console.log("Notification")
	const payload = JSON.stringify(data);
	console.log(payload);
});
//

//Find relate DB id
var subtype,connproto,locations;
createSubtypeLst(cb=>{
	subtype=cb
})
createConnprotoLst(cb=>{
	connproto = cb
})
createLocationLst(cb=>{
	locations = cb
})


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
https.createServer(SERVER_CONFIG,app).listen(9000,function() {
	console.log("HTTPS sever started at port 9000!!!"); 
});

app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

app.get('/', function(req, res){
    res.status(200).json({"STATUS" : "OK"});
})

app.get('/liff_snrmanage',function (req,res){
	res.writeHead(200,{'Content-Type':'text/html'});
	var html = fs.readFileSync("liff_Snrmanage.html","utf-8")
	res.write(html)
	res.end()
})

app.get('/liff_reg',function (req,res){
	res.writeHead(200, {'Content-Type': 'text/html'});
	addBuilding("liff_reg",cb=>{
		var html = cb
		res.write(html);
		res.end();
	})
})

// Sensor Registed and Insert to DB
app.post('/regsnrsinfo',function (req,res){
	var mac = req.body.mac
	var connect = req.body.conn
	var building = req.body.building
	var location = req.body.location
	var powertype = req.body.powertype
	var type = req.body.type
	var temp = `<li id="mac" data-value="${mac}"> mac = ${mac} </li><br/>` +
			`<li id="building" data-value="${building}"> building = ${building} </li><br/>` +
			`<li id="location" data-value="${location}"> location = ${location} </li><br/>` +
			`<li id="connect" data-value="${connect}"> connect = ${connect} </li><br/>` +
			`<li id="powertype" data-value="${powertype}"> powertype = ${powertype} </li><br/>` +
			`<li id="type" data-value="${type}"> type = ${type} </li><br/>`
	res.writeHead(200, {'Content-Type': 'text/html'});
	var html = fs.readFileSync("liff_Regsnrinfo.html","utf-8")
	var finalhtml = html.replace("#Replace",temp)
	res.write(finalhtml)
	res.end()

})

app.post('/updateReg',function (req,res){
	var mac = req.body.mac
	var connid = connproto[req.body.conn]
	var building = req.body.building
	var locid = locations[req.body.location]
	var powertype = req.body.powertype
	var type = subtype[req.body.type.split("(")[0]]
	if(powertype=="battery"){
		var powerid = 2
	}
	else if(powertype=="cable"){
		var powerid=1
	}
	updateSnrToDB(mac,type,connid,powerid,locid)

})

//Sensor uninstall and update status=0 to DB
app.get('/buildingSnr',function (req,res){
	res.writeHead(200, {'Content-Type': 'text/html'});
	addBuilding("buildingSnr",cb=>{
		var html = cb
		res.write(html);
		res.end();
	})
})

app.post('/buildingSnrloc',function (req,res){
	var building = req.body.building
	showSnrMacLoc(building,1,cb=>{
		if(cb != false){
			var html = cb
			res.writeHead(200, {'Content-Type': 'text/html'});
			res.write(html)
			res.end()
		}
	})
})

app.post('/uninstallSnrtoreg',function (req,res){
	uninstallSnr(req.body.macs,cb=>{
		console.log(cb)
	})

})

function addBuilding(page,cb){
	var bld = []
	var finalhtml="";
	var query = "select bldno from locations group by bldno;"
	if (page == "liff_reg"){
		cltDB.query(query)
			.then(res=>{
				var html1 = fs.readFileSync("liff_Reg.html", "utf-8");
				var temp = ""
				for (var i=0;i<res.rows.length;i++){
					bld.push(res.rows[i].bldno)
					temp += "<option value="+res.rows[i].bldno+">"+res.rows[i].bldno+"</option><br/><br/>"
				}
				var html = html1.replace("##building",temp)
				addLocation(bld,html,ccb=>{
					finalhtml = ccb
					cb(finalhtml)
				})
			})
	}else if (page== "buildingSnr"){
		cltDB.query(query)
			.then(res=>{
				var html1 = fs.readFileSync("liff_Buildingsnrs.html", "utf-8");
				var temp = ""
				for (var i=0;i<res.rows.length;i++){
					bld.push(res.rows[i].bldno)
					temp += "<option value="+res.rows[i].bldno+">"+res.rows[i].bldno+"</option><br/><br/>"
				}
				var html = html1.replace("##building",temp)
				cb(html)
			})
	}
}

function addLocation(bldno,html,cb){
	var temp = {}
	for (var i=0;i<bldno.length;i++){
		const bld = bldno[i]
		let query = `select "locDesc" from locations where bldno = '`+bld+"';"
		cltDB.query(query)
			.then((res,loc=[])=>{
					for (var j=0;j<res.rows.length;j++) {
						loc.push(res.rows[j].locDesc)
					}
					return loc
			})
			.then(loc=>{
				temp[bld] = loc
				if(Object.keys(temp).length == bldno.length){
					var finalhtml = html.replace("createlocdic","var locdict = "+ JSON.stringify(temp))
					cb(finalhtml)
				}
			})
	}
}

//Update Sensor to DB RegisteredSnrs
function updateSnrToDB(mac,stypeid,connid,powerid,locid){
	var query = `insert into registedsnrs ( mac,stypeid,connid,powerid,locid,status ) values `+
		        `( '${mac}',${stypeid},${connid},${powerid},${locid},1 ) `+
				`on conflict on constraint check_unique do `+
				`update set sensorid = setval('registedsnrs_sensorid_seq',(select max(sensorid) from registedsnrs));`
	cltDB.query(query)
		.then(res=>{
			console.log(res)
		})
		.catch(err=>{
			console.log(err)
		})

}

//Uninstall Sensor, DB RegisteredSnrs:change status
function uninstallSnr(mac){
	var query =`update registedsnrs set status = 0 where mac in ( ${mac} ) ;`
	cltDB.query(query)
		.then(res=>{
			console.log("Unistall Finishes")
		})
		.catch(err=>{
			console.log(err)
		})
}

//Show Building Sensor mac and location
function showSnrMacLoc(bldno,status,cb){
	var query = `select distinct on(mac) mac,"locDesc" from `+
		`(select r.mac, l.bldno, l."locDesc" from registedsnrs r, locations l  where l.locid = r.locid and r.status = ${status}) as t`+
		` where bldno = '${bldno}'`
	cltDB.query(query)
		.then(res=>{
			var temp=`<h3>Building ${bldno} Sensors</h3><br/>`
			for(var i=0;i<res.rows.length;i++){
				temp += `<input type="checkbox" id="${res.rows[i].mac}" value="${res.rows[i].mac}">`
				temp += `<label for="${res.rows[i].mac}"> MAC: ${res.rows[i].mac} , Location: ${res.rows[i].locDesc}</label><br/>`
			}
			return temp
		})
		.then(temp=>{
			temp += `<br/>`
			var html = fs.readFileSync("liff_SnrLoaction.html", "utf-8");
			var finalhtml = html.replace("##maclocation",temp)
			cb(finalhtml)
		})
		.catch(err=>{
			console.log(err)
			cb(false)
		})
}

// Create Relation List
function createSubtypeLst(cb){
	var subtype_query = `select stypeid,"Desc" from subtype order by stypeid`
	cltDB.query(subtype_query)
		.then((res)=>{
			var subdic = {}
			for (var i=0;i<res.rows.length;i++){
				subdic[res.rows[i].Desc] = res.rows[i].stypeid
			}
			return subdic
		})
		.then(subdic=>{
			cb(subdic)
		})
}
function createConnprotoLst(cb){
	var connproto_query = `select * from connproto order by cpid`
	cltDB.query(connproto_query)
		.then((res)=>{
			var conndic = {}
			for (var i=0;i<res.rows.length;i++) {
				conndic[res.rows[i].connDesc] = res.rows[i].cpid
			}
			return conndic
		})
		.then(conndic=>{
			cb(conndic)
		})
}
function createLocationLst(cb){
	var loc_query = `select locid,"locDesc" from locations order by locid`
	cltDB.query(loc_query)
		.then((res)=>{
			var locdic = {}
			for (var i=0;i<res.rows.length;i++) {
				locdic[res.rows[i].locDesc] = res.rows[i].locid
			}
			return locdic
		})
		.then(locdic=>{
			cb(locdic)
		})
}


