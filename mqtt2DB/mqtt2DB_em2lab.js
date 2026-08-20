/* --------------------------------------------------------------
  The sensing data from GemTek air sensors are sent to PostgreSQL
  sever via MQTT mechiam.
  1. MQTT and PG moudle should be installed using npm command in
     node.js environment.  
----------------------------------------------------------------*/
//
// -- The registration table in memory 
//    1. When the registration packet is received, the MAC and Loc is updated
//    2. Update the tables in database server
//    3. Updated by trigger from table if status is set to retired
//

// -- Initalize the PostgreSQL client
//const { Pool, Client } = require('pg');
const { Pool } = require('pg');
const cltDB = new Pool({
	user: 'hywu',
	host: 'localhost',
	database: 'sensors',
	password: '[PASSWORD]',
	port: 5432
        //idleTimeoutMillis:0,
	//connectionTimeoutMillis: 0,
});
// -- Connect to the DB server
cltDB.connect(err => {
	if (err){ 
		console.log("Fail to connect database sensors!");
		throw err;
}
	else {
		console.log("Database sensors is connected!");
		queryDatabase(true);
		cltDB.query('LISTEN new_testevent');
	}
});

// -- trigger
cltDB.on('notification', async (data) => {
	const payload = JSON.parse(data.payload);
	console.log('\nNew sensors registed!\n', payload);
	queryDatabase(false);
});
//

// -- Query DB
function queryDatabase(onCreate) {
	console.log('Query DB');

	var Subtype = new Map();
	cltDB.query('select * from subtype order by stypeid;')
	.then(res => {
		const rows = res.rows;
		rows.map(row => {
			var obj = JSON.parse(JSON.stringify(row));
			Subtype.set(obj.stypeid, [obj.Desc, obj.unit]);
		});

		var count = 0;
		var RegistedSnrs = [];
		cltDB.query('select * from RegistedSnrs where status = 1;')
			.then(res => {
				const rows = res.rows;
				rows.map(row => {
					var obj = JSON.parse(JSON.stringify(row));
					var myMap = new Map();
					myMap.set('sensorid', obj.sensorid);
					myMap.set('mac', obj.mac);
					myMap.set('stypeid', obj.stypeid);
					RegistedSnrs.push(myMap);
					count++;
					if((count == rows.length) && onCreate) {
						connectMQTT(RegistedSnrs, Subtype);
						onCreate = false;
					}
					if(!onCreate){
						cltMQTT.end();
						console.log(RegistedSnrs)
						connectMQTT(RegistedSnrs, Subtype);
					}
				});
			})
			.catch(err => {
				console.log(err);
			});
	})
	.catch(err => {
		console.log(err);
	});
}

// -- MQTT Client
var mqtt = require('mqtt');
var cltMQTT;
//增加locid 20201125
function connectMQTT(RegistedSnrs, Subtype){

	//cltMQTT = mqtt.connect('tcp://crs.comm.yzu.edu.tw');
	//cltMQTT = mqtt.connect('tcp://test.mosquitto.org');
	cltMQTT = mqtt.connect('tcp://5.196.95.208');
	cltMQTT.subscribe('GIOT-GW/UL/1C497B432298')
	cltMQTT.publish('GIOT-GW/UL/1C497B432298', 'Connection from IoT server!!!')
	cltMQTT.subscribe('GIOT-GW/UL/1C497BC7D410')
	cltMQTT.publish('GIOT-GW/UL/1C497BC7D410', 'Connection for TVOC from IoT server!!!')

		
	cltMQTT.on('connect', function(){
		console.log("MQTT is connected!");
	});

	// -- If there is any message sent to the subscribed topic
	cltMQTT.on('message', function (topic, message) { //有message時
		//
		var result = message.toString()
		var matches = result.match(/\[(.*?)\]/); // Remove the [] from the message body
		if (matches) {
			if (isJSON(matches[1])) {
				var jsonObj = JSON.parse(matches[1]); // Transfer the strings array to a JSON object
				// Check if the packet is an registration one. Check if jsonObj.reg exist and the code valid
				if (!jsonObj.hasOwnProperty('reg')) {
					var Mac = jsonObj.macAddr;
					
					//-- Filter out those registered sensors.
					for(i = 0; i < RegistedSnrs.length; i++){
						if(RegistedSnrs[i].get('mac') == Mac){
							process(RegistedSnrs, Subtype, jsonObj, i);
						}
					}
				}
				else {
					// Deal with the registration packet
					console.log("Registration Object");
				}
			}
		}
	});
}

function isJSON(str) {
	if (typeof str == 'string') {
			try {
				JSON.parse(str);
				return true;
			} catch(e) {
				console.log(e);
				return false;
			}
	}
}
//MAC table20201113
//16進位轉小數
function process(RegistedSnrs, Subtype, jsonObj, index) {
	var data=jsonObj.data;
	var Time=jsonObj.time;

	var typeid = RegistedSnrs[index].get('stypeid');
	var typeinfo = Subtype.get(typeid);
	//處理GEMTek LoRa AQI 的資料
	var value;
	if(typeid==1){
		value = parseInt(data.substring(2,6), 16).toString(10)/100;
	}
	else if(typeid==2){
		value = parseInt(data.substring(6,10), 16).toString(10)/100;
	}
	else if(typeid==3 || typeid==4 || typeid==5){
		value = parseInt(data.substring(10,14), 16).toString(10);
	}
	else if(typeid==7){
		value=parseInt(data.substring(14,18),16).toString(10)/1000;
	}

	console.log('\nSensorID = '+ RegistedSnrs[index].get('sensorid'));
	console.log(typeinfo[0] + ' = ' + value + typeinfo[1]);
	cltDB.query('insert into Records (SensorID, "timestamp", value) values (' + RegistedSnrs[index].get('sensorid') + ', \'' + Time + '\', ' + value + ') ON CONFLICT DO NOTHING;')
		.then(res => {
			if(RegistedSnrs[index].get('sensorid')==43){
				console.log('(SensorID, "timestamp", value) values (' + RegistedSnrs[index].get('sensorid') + ', \'' + Time + '\', ' + value + ')')
			}
		})
		.catch(err => {
			console.log(err);
		});
}
