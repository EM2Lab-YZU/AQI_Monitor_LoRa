//--
// 'use strict';
// process.env.TZ = 'Asia/Taipei'

// -- Initalize the PostgreSQL client on EM2Lab
// -- Connect to the DB server

const {Pool, Client} = require('pg');
var types = require('pg').types;
types.setTypeParser(1114, function(stringValue) {
    return stringValue;
})
const cltDB = new Client({
    user: 'hywu',
    host: 'localhost',
    database: 'sensors',
    password: '[PASSWORD]',
    port: 5432
});
cltDB.connect(err => {
    if (err){
        console.log("Fail to connect database sensors!");
        throw err;
    }
    else {
        console.log("Database sensors is connected!");
    }
});

// -- trigger
var triggerSnr = {}
var triggerConnect={}
setNotifier()
setInterval(setNotifier,7*60*1000);

//
const express = require('express')
const bodyParser = require('body-parser')
const app = express()
const https  = require("https");
const fs = require("fs");
const output_img='../../ImgSrv/images/';
const output_imgFormat='.png';
const img_prefix = 'sensor';
const ChartJSImage = require('chart.js-image');
const { exec } = require('child_process');
var plug_status = 0;
var images = require("images");
var moment = require('moment');
var epa_url = 'https://data.epa.gov.tw/api/v1/aqx_p_195?format=json&limit=100&api_key=46a8eda5-2c6b-4104-9984-d83ec2d128f5&ItemId=33'
var epa_url_day = 'https://data.epa.gov.tw/api/v1/aqx_p_195?format=json&limit=2500&api_key=46a8eda5-2c6b-4104-9984-d83ec2d128f5&ItemId=33'
const { login } = require("tplink-cloud-api");

const SERVER_CONFIG = {
    key:  fs.readFileSync('/opt/SSL-CT/private.key'),
    cert: fs.readFileSync('/opt/SSL-CT/full_chain.crt')
};

//Create Server
https.createServer(SERVER_CONFIG, app)
    .listen(9433,function() {
        console.log("HTTPS sever started at port 9433!!!");
    });

//LineBot Config
const line = require('@line/bot-sdk')
const config = {
    channelId: '1655741117',
    channelSecret: '3c028d1e2f858b61976047f01d6aaf9a',
    channelAccessToken: 'N4zeW3Hqr/hfSNkN546AKNgicO1VaOzB5TrZ85TrRdtZvg0QTCgjr/MLZLRacsxZWrN5G0X92Vtjsn7snxc74AFkLU9OANmlwBX2euzWRWXn0zU7xky3IeNRz7Xj1qoYEoLcFDyOVmJRQQweV0Fp6wdB04t89/1O/w1cDnyilFU='
}
const cltLine = new line.Client(config)
app.get('/', function(req,resp) {
    resp.status(200).json({"STATUS":"OK"});
});

//Building A LineBot Webhook
app.post('/webhook/', line.middleware(config), (req, res, next) => {
    const promises = req.body.events.map(event => {
        console.log(event)
        checkCustomerStatus(cb=>{
            if(cb==1 && event.type == 'follow'){
                var userid = event.source.userId
                console.log("update notifier's lineid")
                settingNotifier(userid,cb=>{
                    console.log(cb)
                })
            }else{
                console.log("Not Notifier!")
            }
        })
        var msg=[];
        console.log(event.source.userId);
        console.log(event.message.text)
        //
        if(event.message.text =='#DAY')
        {
            sdFlexMsg_TVOC(yy => {
                msg.push({
                    type: "flex",
                    altText: "This is a Flex Message of sensor TVOC data!",
                    contents: {
                        "type": "bubble",
                        "styles": {
                            "footer": {
                                "separator": true
                            }},
                        "body": {
                            "type": "box",
                            "layout": "vertical",
                            "contents": JSON.parse(yy)
                        }
                    }
                })//-End of the Flex message
                return cltLine.replyMessage(
                    event.replyToken, msg

                ) //- End of replyMessage
            })
        }
        else if(event.message.text =='%8HOUR'){
            hr_label(new Date().getHours(),cbhr=>{
                draw_8hr(cbhr,cb=>{
                    console.log(`https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`)
                    return cltLine.replyMessage(
                        event.replyToken,
                        [{
                            "type": "image",
                            "originalContentUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`,
                            "previewImageUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`

                        },{
                            "type": "image",
                            "originalContentUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[1]}`,
                            "previewImageUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[1]}`

                        }]
                    )
                })
            })
        }else if(event.message.text =='#7DAY'){
            date_label(new Date(),cbday=>{
                draw_7Day(cbday,cb=>{
                    console.log(`https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`)
                    return cltLine.replyMessage(
                        event.replyToken,
                        [{
                            "type": "image",
                            "originalContentUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`,
                            "previewImageUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[0]}`

                        },{
                            "type": "image",
                            "originalContentUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[1]}`,
                            "previewImageUrl": `https://em2lab.comm.yzu.edu.tw:3333/${cb[1]}`

                        }]
                    )
                })
            })
        }
    })
    Promise
        .all(promises)
        .then(() => res.json({success: true}))
})

function checkCustomerStatus(cb){
    var query = `select status from customers where custid = '215yvpjp';`
    console.log(query)
    cltDB.query(query)
        .then(res=>{
            // console.log(res.rows[0].status)
            var status = res.rows[0].status
            cb(status)
        })
        .catch(err=>{
            console.log(err)
            cb(false)
        })

}
function settingNotifier(userid,cb){
    var query = `update customers set primarycontact = '${userid}' where custid = '215yvpjp';`
    console.log(query)
    cltDB.query(query)
        .then(res=>{
            cb(true)
        })
        .catch(err=>{
            console.log(err)
            cb(false)
        })
}

//OLD
function sdFlexMsg(cb){
    // header
    var title = {
        "type": "text",
        "text": "Building 7 AQI",
        "weight": "bold",
        "size": "xl"
    }
    // separator red
    var red_separator = {
        "type": "separator",
        "margin": "md",
        "color": "#FF1100"
    }
    //
    typeUnitMan(function(xx){
        var type_obj='[' + xx + ']';
        // type
        var flex_type = {
            "type": "box",
            "layout": "vertical",
            "margin": "lg",
            "spacing": "sm",
            "contents": JSON.parse(type_obj)
        }
        //
        sensorDataMan(function(yy){
            var message = '[' + JSON.stringify(title) + ',' +  JSON.stringify(red_separator) + ','
                + JSON.stringify(flex_type) + ',' + JSON.stringify(red_separator) + ','
                + yy + ']';
            cb(message);
        });

    });


}
//SENT TVOC MSG
function sdFlexMsg_TVOC(cb){
    // header
    var title = {
        "type": "text",
        "text": "Building A TVOC",
        "weight": "bold",
        "size": "xl"
    }
    // separator red
    var red_separator = {
        "type": "separator",
        "margin": "md",
        "color": "#FF1100"
    }
    //
    typeUnitMan(function(xx){
        var type_obj='[' + xx + ']';
        // type
        var flex_type = {
            "type": "box",
            "layout": "vertical",
            "margin": "lg",
            "spacing": "sm",
            "contents": JSON.parse(type_obj)
        }
        //
        sensorDataMan_TVOC(function(yy){
            var message = '[' + JSON.stringify(title) + ',' +  JSON.stringify(red_separator) + ','
                + JSON.stringify(flex_type) + ',' + JSON.stringify(red_separator) + ','
                + yy + ']';
            cb(message);
        });

    });


}
function typeUnitMan(cb) {
    var arr_type = [];
    const queryCMD = 'select "Desc", unit from subtype order by unit;';
    cltDB.query(queryCMD)
        .then(res => {
            const rows = res.rows;
            for(var i=0; i<rows.length; i++){
                // replace string to subscript or superscript
                if(rows[i].Desc == 'CO2') rows[i].Desc = "CO"+"\u2082";
                else if(rows[i].Desc == 'PM2.5') rows[i].Desc = "PM"+"\u2082"+"."+"\u2085";
                if(rows[i].unit == 'degree C') rows[i].unit = "℃";
                else if(rows[i].unit == 'W/m2') rows[i].unit = "W/m"+"\u00B2";
                else if(rows[i].unit == 'μg/m3') rows[i].unit = "μg/m"+"\u00B3";
                //
                if(i != rows.length-1){
                    if(rows[i].unit == rows[i+1].unit){
                        rows[i+1].Desc = rows[i].Desc + ' or ' + rows[i+1].Desc;
                    }
                    else arr_type.push(rows[i]);
                }
                else arr_type.push(rows[i]);
            }

            var str = '';
            for(i = 0; i < arr_type.length; i++){
                if(i != 0) str += ',';
                str += JSON.stringify({
                    "type": "box",
                    "layout": "horizontal",
                    "margin": "md",
                    "contents": [
                        {
                            "type": "text",
                            "text": '' + arr_type[i].unit,
                            "size": "sm",
                            "align": "start"
                        },
                        {
                            "type": "text",
                            "text": '' + arr_type[i].Desc,
                            "size": "sm",
                            "color": "#111111",
                            "align": "start"
                        }
                    ]
                });
            }
            cb(str);
        })
        .catch(err => {
            console.log(err);
        });
}
//
function sensorDataMan(cb){
    var arr = [];
    const queryCMD = 'select "timestamp"+interval \'8 hours\' as SampleTime, SensorID, mac, "timestamp", value, "Desc", floor ' +
        'from ( select *, rank() over (partition by sensorid order by "timestamp" desc) rankGID from View_Building7) xx ' +
        'where rankGID <=1 order by floor, sensorid, "timestamp" desc, mac, stypeid;';

    var obj = {};
    cltDB.query(queryCMD)
        .then(res => {
            const rows = res.rows;
            rows.map(row => {
                obj = JSON.parse(JSON.stringify(row));
                // replace type's or unit's description to subscript or superscript
                if(obj.Desc == 'CO2') obj.Desc = "CO"+"\u2082";
                else if(obj.Desc == 'PM2.5') obj.Desc = "PM"+"\u2082"+"."+"\u2085";
                if(obj.unit == 'degree C') obj.unit = "℃";
                else if(obj.unit == 'W/m2') obj.unit = "W/m"+"\u00B2";
                else if(obj.unit == 'μg/m3') obj.unit = "μg/m"+"\u00B3";
                //
                if(obj.Desc != 'Temperature' && obj.Desc != 'Relative Humidity' && obj.Desc != 'TVOC'){
                    var num = (Math.floor(obj.value * 10)) / 10.0;
                    if(obj.value == num) obj.value = num + ".0";
                    else obj.value = num;
                }

                //
                arr.push(obj);
            });
            // separator black
            var separator = {
                "type": "separator",
                "margin": "sm",
                "color": "#000000"
            }
            var str = '';
            var floor;
            for(var i = 0; i < arr.length; i++){
                if(i != 0) str += ',';

                // floor and date
                if(floor != (arr[i].floor)){
                    floor = arr[i].floor;
                    var date = getDate(arr[i].sampletime);
                    var f = 'F';
                    if(floor == 0) f = 'Basement';
                    else if(arr[i].locDesc.split(" ")[0]=="Stairwell"){
                        f = "Stairwell"
                    }
                    else {
                        f = floor + f;
                    }

                    str += JSON.stringify({
                        "type": "box",
                        "layout": "horizontal",
                        "margin": "xxl",
                        "contents": [
                            {
                                "type": "text",
                                "text": "[" + f + "]",
                                "size": "sm",
                                "color": "#111111"
                            },
                            {
                                "type": "text",
                                "text": date,
                                "size": "sm",
                                "color": "#111111",
                                "align": "end"
                            }
                        ]
                    });
                    str += ',' + JSON.stringify(separator);
                    if(i == 0) str += ',';
                    i--;
                }
                // sensor data
                else{
                    var heart = "\uD83D\uDC9A";
                    var cont = [];
                    var MAC=arr[i].mac;
                    if (arr[i].Desc == ("CO"+"\u2082")){
                        if(arr[i].value > 750) heart = "\uD83D\uDC98";
                    }
                    else if (arr[i].Desc == 'CO'){
                        if(arr[i].value > 100) heart = "\uD83D\uDC98";
                    }
                    else if (arr[i].Desc == ("PM"+"\u2082"+"."+"\u2085")){
                        if(arr[i].value > 35) heart = "\uD83D\uDC98";
                    }
                    for(var M=MAC; M==arr[i].mac; i++){
                        if (arr[i].Desc == ("CO"+"\u2082")){
                            if(arr[i].value > 750) heart = "\uD83D\uDC98";
                        }
                        else if (arr[i].Desc == 'CO'){
                            if(arr[i].value > 100) heart = "\uD83D\uDC98";
                        }
                        else if (arr[i].Desc == ("PM"+"\u2082"+"."+"\u2085")){
                            if(arr[i].value > 35) heart = "\uD83D\uDC98";
                        }

                        if(arr[i].Desc == 'Temperature') cont.push({"type": "text",	"text": arr[i].value + '℃', "size": "sm", "color": "#555555", "flex": 3});
                        else if(arr[i].Desc == 'Relative Humidity') cont.push({"type": "text", "text": arr[i].value + '%', "size": "sm", "color": "#111111", "flex": 3});
                        else cont.push({"type": "text",	"text": arr[i].Desc + ': ' + arr[i].value, "size": "sm", "color": "#111111", "flex": 4,	"align": "start"});
                        if(i==arr.length-1) break;
                    }
                    if(i!=arr.length-1) i--;
                    cont.push({	"type": "text",	"text": "" + heart,	"size": "sm", "color": "#555555", "flex": 1, "align": "end"});
                    str += JSON.stringify({
                        "type": "box",
                        "layout": "horizontal",
                        "margin": "sm",
                        "contents": cont
                    });
                }
            }
            cb(str);
        })
        .catch(err => {
            console.log(err);
        });

}
//TVOC&PM2.5
function sensorDataMan_TVOC(cb){
    var arrTVOC = [];
    const queryCMD_TVOC = 'select "timestamp" as SampleTime, SensorID, mac, "timestamp", value, "Desc", floor, "locDesc" ' +
        'from ( select *, rank() over (partition by sensorid order by "timestamp" desc) rankGID from View_BuildingA1) xx ' +
        'where rankGID <=1 and (timestamp ISNULL = false) order by floor, sensorid,  "timestamp" desc, mac, stypeid;';
    var obj = {};
    console.log(queryCMD_TVOC)
    cltDB.query(queryCMD_TVOC)
        .then(res => {
            const rows = res.rows;
            rows.map(row => {
                // console.log(JSON.stringify(row))
                obj = JSON.parse(JSON.stringify(row));
                // replace type's or unit's description to subscript or superscript
                if(obj.Desc == 'PM2.5') obj.Desc = "PM"+"\u2082"+"."+"\u2085";
                if(obj.unit == 'degree C') obj.unit = "℃";
                else if(obj.unit == 'W/m2') obj.unit = "W/m"+"\u00B2";
                else if(obj.unit == 'μg/m3') obj.unit = "μg/m"+"\u00B3";
                //
                if(obj.Desc != 'Temperature' && obj.Desc != 'Relative Humidity' && obj.Desc!='TVOC'){
                    var num = (Math.floor(obj.value * 10)) / 10.0;
                    if(obj.value == num) obj.value = num + ".0";
                    else obj.value = num;
                }

                //
                if(obj.timestamp!=null){
                    console.log(obj)
                    arrTVOC.push(obj);
                }
            });
            /// separator black
            var separator = {
                "type": "separator",
                "margin": "sm",
                "color": "#000000"
            }
            var str = '';
            var floor;
            for(var i = 0; i < arrTVOC.length; i++) {
                if (i != 0) str += ',';

                // floor and date
                var loc_check
                if (floor != (arrTVOC[i].floor)) {
                    floor = arrTVOC[i].floor;
                    var date = getDate(arrTVOC[i].sampletime);
                    // console.log(date)
                    var f = 'F';
                    if (floor == '-1') f = 'Stairwell';
                    else {
                        f = floor + f;
                    }

                    str += JSON.stringify({
                        "type": "box",
                        "layout": "horizontal",
                        "margin": "xxl",
                        "contents": [
                            {
                                "type": "text",
                                "text": "[" + f + "]",
                                "size": "sm",
                                "color": "#111111"
                            },
                            {
                                "type": "text",
                                "text": date,
                                "size": "sm",
                                "color": "#111111",
                                "align": "end"
                            }
                        ]
                    });
                    str += ',' + JSON.stringify(separator);
                    if (i == 0) str += ',';
                    i--;
                }
                // sensor data
                else{
                    var heart_pm = "\uD83D\uDC9A";
                    var heart_tvoc = "\uD83D\uDC9A";
                    var cont_PM = [];
                    var cont_TVOC = [];
                    var MAC = arrTVOC[i].mac;
                    for (var M = MAC; M == arrTVOC[i].mac; i++) {
                        if (arrTVOC[i].Desc == 'TVOC') {
                            console.log(parseFloat(arrTVOC[i].value))
                            if (triggerSnr[MAC] == undefined) {
                                if (parseFloat(arrTVOC[i].value) > 0.56) {
                                    heart_tvoc = "\uD83D\uDC98";
                                }
                            } else {
                                heart_tvoc = "\u26a0";
                            }
                        } else if (arrTVOC[i].Desc == ("PM" + "\u2082" + "." + "\u2085")) {
                            if (triggerSnr[MAC] == undefined) {
                                if (arrTVOC[i].value > 35) {
                                    heart_pm = "\uD83D\uDC98";
                                }
                            } else {
                                heart_pm = "\u26a0";
                            }
                        }
                        if (arrTVOC[i].Desc == 'Temperature') {
                            console.log(arrTVOC[i].locDesc)
                            if (arrTVOC[i].locDesc.length > 9) {
                                if (arrTVOC[i].locDesc[0] == 'S') {
                                    arrTVOC[i].locDesc = arrTVOC[i].locDesc
                                } else if (arrTVOC[i].locDesc[0] == 'N') {
                                    arrTVOC[i].locDesc = arrTVOC[i].locDesc.split(" ")[0].substring(2, 4) + arrTVOC[i].locDesc.split(" ")[1]
                                }
                            }
                            cont_PM.push({
                                "type": "text",
                                "text": arrTVOC[i].locDesc,
                                "size": "sm",
                                "color": "#555555",
                                "flex": 5
                            });
                            cont_PM.push({
                                "type": "text",
                                "text": arrTVOC[i].value + '℃',
                                "size": "sm",
                                "color": "#555555",
                                "flex": 4
                            });
                            // cont_TVOC.push({"type": "text",	"text": arr[i].value + '℃', "size": "sm", "color": "#555555", "flex": 3});
                        } else if (arrTVOC[i].Desc == 'Relative Humidity') {
                            // cont_PM.push({"type": "text", "text": arr[i].value + '%', "size": "sm", "color": "#111111", "flex": 3});
                            cont_TVOC.push({"type": "text", "text": " ", "size": "sm", "color": "#111111", "flex": 5});
                            cont_TVOC.push({
                                "type": "text",
                                "text": arrTVOC[i].value + '%',
                                "size": "sm",
                                "color": "#111111",
                                "flex": 4
                            });
                        } else if (arrTVOC[i].Desc == ("PM" + "\u2082" + "." + "\u2085")) cont_PM.push({
                            "type": "text",
                            "text": arrTVOC[i].Desc + ': ' + arrTVOC[i].value,
                            "size": "sm",
                            "color": "#111111",
                            "flex": 5,
                            "align": "start"
                        });
                        else {
                            if (arrTVOC[i].value > 10) {
                                arrTVOC[i].value = Math.round(arrTVOC[i].value * 10) / 10
                            }
                            cont_TVOC.push({
                                "type": "text",
                                "text": arrTVOC[i].Desc + ': ' + arrTVOC[i].value,
                                "size": "sm",
                                "color": "#111111",
                                "flex": 5,
                                "align": "start"
                            });
                        }
                        if (i == arrTVOC.length - 1) break;
                    }
                    if (i != arrTVOC.length - 1) i--;
                    cont_PM.push({
                        "type": "text",
                        "text": "" + heart_pm,
                        "size": "sm",
                        "color": "#555555",
                        "flex": 1,
                        "align": "end",
                        "wrap": true
                    });
                    cont_TVOC.push({
                        "type": "text",
                        "text": "" + heart_tvoc,
                        "size": "sm",
                        "color": "#555555",
                        "flex": 1,
                        "align": "end",
                        "wrap": true
                    });
                    str += JSON.stringify({
                        "type": "box",
                        "layout": "horizontal",
                        "margin": "sm",
                        "contents": cont_PM
                    });
                    str += ","
                    str += JSON.stringify({
                        "type": "box",
                        "layout": "horizontal",
                        "margin": "sm",
                        "contents": cont_TVOC
                    });
                }
            }

            cb(str);
        })
        .catch(err => {
            console.log(err);
        });

}

//
function getDate(time){
    var month;
    var m = time.substring(5,7);
    var day = time.substring(8,10);
    var hour = Number(time.substring(11,13));
    if((hour+8)>=24){ //next day
        if(m<=7){ //Jan to July
            if(m==2){
                if(day==28){
                    m++;
                    day = 1;
                }
                else day++;
            }
            else if(m%2==1){ //1 3 5 7
                if(day==31){
                    m++;
                    day = 1;
                }
                else day++;
            }
            else{ //4 6
                if(day==30){
                    m++;
                    day = 1;
                }
                else day++;
            }
        }
        else{ //Aug to Dec
            if(m%2==0){ //8 10 12
                if(day==31){
                    if(m==12) m = 1;
                    else m++;
                    day = 1;
                }
                else day++;
            }
            else{ //9 11
                if(day==30){
                    m++;
                    day = 1;
                }
                else day++;
            }
        }
    }

    if(m == 1) month = 'Jan';
    else if(m == 2) month = 'Feb';
    else if(m == 3) month = 'Mar';
    else if(m == 4) month = 'Apr';
    else if(m == 5) month = 'May';
    else if(m == 6) month = 'Jun';
    else if(m == 7) month = 'Jul';
    else if(m == 8) month = 'Aug';
    else if(m == 9) month = 'Sep';
    else if(m == 10) month = 'Oct';
    else if(m == 11) month = 'Nov';
    else if(m == 12) month = 'Dec';
//   console.log(month + ' ' + day + ' ' + time.substring(0,4))
    return month + ' ' + day + ' ' + time.substring(0,4);
}

//Draw Pic
function randomRGB(){
    const randomBetween = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    const r = randomBetween(0, 255);
    const g = randomBetween(0, 255);
    const b = randomBetween(0, 255);
    const rgb = `rgb(${r},${g},${b})`;
    const rgba = `rgb(${r},${g},${b},0.2)`;
    return [rgb,rgba]
}

function hr_label(hr_now,cb){
    var time = new Array();
    for (var i=hr_now-7 ; i<=hr_now; i++){
        if(i<0){
            time.push(i+24+":00")
        }
        else if(i>24){
            time.push(i-24+":00")
        }
        else{
            time.push(i+":00")
        }
        if(i==hr_now){
            cb(time)
        }
    }
}

function hr_data(sensor_type,cb){
    var stypeid;
    if(sensor_type=="pm"){
        stypeid=3
    }else if(sensor_type="tvoc"){
        stypeid=7
    }
    const queryPM =`select r.sensorid, r.mac,l."locDesc" as locdesc,
                     date_trunc('hour',re.timestamp + (interval '8 hours')) as time, 
                     avg(re.value) as avg_hrvalue from registedsnrs r,records re,locations l 
                     where r.stypeid=${stypeid} and re.sensorid = r.sensorid and
                     date_trunc('hour',re.timestamp  + (interval '8 hours')) between date_trunc('hour', now()::timestamp - (interval '7 hours')) and date_trunc('hour', now()::timestamp) 
                     and r.locid = l.locid AND l.bldno::text = 'A'::text
                     group by date_trunc('hour',re.timestamp + (interval '8 hours')),r.sensorid, r.mac,l."locDesc" 
                     order by sensorid;`
    console.log(queryPM)
    var obj_hrdata={}
    var objkey;
    cltDB.query(queryPM)
        .then(res => {
            for (var i=0;i<res.rows.length;i++) {
                console.log(res.rows[i])
                var f = res.rows[i].locdesc
                if (obj_hrdata[res.rows[i].sensorid+"_"+f] == undefined) {
                    objkey = res.rows[i].sensorid
                    var value = parseFloat(res.rows[i].avg_hrvalue).toFixed(2)
                    obj_hrdata[objkey+"_"+f] = [value]
                } else {
                    var value = parseFloat(res.rows[i].avg_hrvalue).toFixed(2)
                    obj_hrdata[objkey+"_"+f].push(value)
                }
            }
            cb(obj_hrdata)
        })
        .catch(err => {
            console.log(err);
        })
}

function dataset_8HR(datapm,datatvoc,cb){
    var dataset = {"pm":[],"tvoc":[],"pmmax":0,"tvocmax":0}
    var pmmax=0
    var tvocmax=0
    var count_sensor = Object.keys(datapm)
    var count_sensortvoc = Object.keys(datatvoc)
    for (var i=0;i<count_sensor.length;i++){
        var colorArray = randomRGB()
        if(Math.max.apply(Math,datapm[count_sensor[i]])>pmmax){
            pmmax = Math.ceil(Math.max.apply(Math,datapm[count_sensor[i]])/5)*5
            dataset.pmmax=pmmax
        }
        var obj_pm = {label: "PM2.5_"+count_sensor[i].split("_")[1],
            type:"bar",
            data: datapm[count_sensor[i]],
            yAxisID: 'first-y-axis',
            fill: false,
            borderColor: colorArray[0],
            backgroundColor: colorArray[1]}
        dataset["pm"].push(obj_pm)
    }

    for (var j=0;j<count_sensortvoc.length;j++){
        var colorArray = randomRGB()
        if(Math.max.apply(Math,datatvoc[count_sensortvoc[j]])>tvocmax){
            tvocmax = Math.ceil(Math.max.apply(Math,datatvoc[count_sensortvoc[j]])/2)*2
            dataset.tvocmax=tvocmax
        }
        var obj_tvoc = {label: "TVOC_"+count_sensortvoc[j].split("_")[1],
            data: datatvoc[count_sensortvoc[j]],
            yAxisID: 'second-y-axis',
            fill: false,
            borderColor: colorArray[0],
            backgroundColor: colorArray[1]}
        dataset["tvoc"].push(obj_tvoc)
    }
    // console.log(dataset.pm)
    // console.log(dataset.tvoc)
    return dataset
}

function EPA_pm25(epaurl,cb){
    var epa_hr = []
    https.get(epaurl, (resp) => {
        let data = '';
        resp.on('data', (chunk) => {
            data += chunk;
        });
        resp.on('end', () => {
            var records = JSON.parse(data).records
            for(var i=0;i<records.length;i++){
                if(records[i].ItemId=='33'){
                    if(records[i].Concentration=='x'){
                        epa_hr.unshift('0')
                    }else{
                        epa_hr.unshift(records[i].Concentration)
                    }
                }
            }
            var obj_epa = {label: "PM2.5_EPA",
            type:"line",
            data: epa_hr.slice(0,8),
            fill: false,
            borderColor: "rgb(139,86,59)",
            backgroundColor: "rgb(139,86,59,+.5)"}
        cb(obj_epa)
    });
    }).on("error", (err) => {
        console.log("Error: " + err.message);
    });
}

function draw_8hr(hrarray,cb) {
    (async () => {
        var now = Date.now();
        const chart_path = output_img + img_prefix + now + output_imgFormat;
        const chart_path2 = output_img + img_prefix + now +"_2"+ output_imgFormat;
        hr_data("pm",cbpm=>{
            var datapm=cbpm
            hr_data("tvoc",cbtvoc=>{
                EPA_pm25(epa_url,cbepa=>{
                    var datatvoc = cbtvoc
                    var sensordata = dataset_8HR(datapm,datatvoc)
                    console.log([sensordata.pm[0],sensordata.pm[3],cbepa])
                    // const chart_path = './'+img_prefix + now + output_imgFormat;
                    const configuration_pm = {
                        type: 'bar',
                        data: {
                            datasets: [cbepa,sensordata.pm[0],sensordata.pm[3]],
                            labels: hrarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Hours'
                                    }
                                }],
                                yAxes: [{
                                    id: 'first-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    display: true,
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.pmmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: `PM2.5(μg/m\u00B3)`
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_pm2 = {
                        type: 'bar',
                        data: {
                            datasets: [cbepa,sensordata.pm[1],sensordata.pm[2],sensordata.pm[4]],
                            labels: hrarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Hours'
                                    }
                                }],
                                yAxes: [{
                                    id: 'first-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    display: true,
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.pmmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: `PM2.5(μg/m\u00B3)`
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_tvoc = {
                        type: 'bar',
                        data: {
                            datasets: [sensordata.tvoc[0],sensordata.tvoc[3]],
                            labels: hrarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Hours'
                                    }
                                }],
                                yAxes: [{
                                    id: 'second-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.tvocmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'TVOC(ppm)'
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_tvoc2 = {
                        type: 'bar',
                        data: {
                            datasets: [sensordata.tvoc[1],sensordata.tvoc[2],sensordata.tvoc[4]],
                            labels: hrarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Hours'
                                    }
                                }],
                                yAxes: [{
                                    id: 'second-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.tvocmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'TVOC(ppm)'
                                    }
                                }]
                            }
                        }
                    };

                    var pm = ChartJSImage().chart(configuration_pm)
                        .backgroundColor('white')
                        .width(500) // 500px
                        .height(300) // 300px
                    pm.toFile("./hrpm.png")
                        .then(()=>{
                            var pm2 = ChartJSImage().chart(configuration_pm2)
                                .backgroundColor('white')
                                .width(500) // 500px
                                .height(300) // 300px
                                .toFile("./hrpm2.png")
                                .then(()=>{
                                    images(1100,1250).draw(images("./hrpm.png"),10,10)
                                        .draw(images("./hrpm2.png"),10,620)
                                        .save(chart_path,{quality : 100 })
                                })
                        })
                    var tvoc = ChartJSImage().chart(configuration_tvoc)
                        .backgroundColor('white')
                        .width(500) // 500px
                        .height(300) // 300px
                        .toFile("./hrtvoc.png")
                        .then(()=>{
                            var tvoc2 = ChartJSImage().chart(configuration_tvoc2)
                                .backgroundColor('white')
                                .width(500) // 500px
                                .height(300) // 300px
                                .toFile("./hrtvoc2.png")
                                .then(()=>{
                                    images(1100,1250).draw(images("./hrtvoc.png"),10,10)
                                        .draw(images("./hrtvoc2.png"),10,620)
                                        .save(chart_path2,{quality : 100 })
                                    cb([img_prefix + now + output_imgFormat,img_prefix + now +"_2"+ output_imgFormat])
                                })

                        })
                        .catch(err=>{
                            console.log("Draw 8 hr Error: "+err)
                        })
                })
            })
        })
    })();
}
//DAY
function convertTZ(date, tzString) {
    return new Date((typeof date === "string" ? new Date(date) : date).toLocaleString("en-US", {timeZone: tzString}));
}
function date_label(date_now,cb){
    const date = date_now
    convertTZ(date, "Asia/Taipei")
    console.log(date)
    // date.setHours( date.getHours() + 8 );
    var time = new Array();
    var start = moment(date).subtract(6, 'days')
    var end = moment(date).add(1,'days')
    console.log(end)
    for (var m = start; m.isBefore(end); m.add(1, 'days')) {
        time.push(m.format('MM-DD'))
    }
    cb(time)
}
function date_data(sensor_type,cb){
    var stypeid;
    if(sensor_type=="pm"){
        stypeid=3
    }else if(sensor_type="tvoc"){
        stypeid=7
    }
    const queryPM =`select r.sensorid, r.mac,l."locDesc" as locdesc,
                    date_trunc('day',re.timestamp + (interval '8 hours')) as time, 
                    avg(re.value) as avg_hrvalue
                    from registedsnrs r,
                    records re,
                    locations l
                    where r.stypeid=${stypeid} and re.sensorid = r.sensorid and
                    date_trunc('day',re.timestamp  + (interval '8 hours')) between date_trunc('day', now()::timestamp - (interval '6 days')) and date_trunc('day', now()::timestamp) 
                    and r.locid = l.locid AND l.bldno::text = 'A'::text
                    group by date_trunc('day',re.timestamp + (interval '8 hours')),r.sensorid, r.mac,l."locDesc"
                    order by sensorid;`
    console.log(queryPM)
    var obj_hrdata={}
    var objkey;
    cltDB.query(queryPM)
        .then(res => {
            for (var i=0;i<res.rows.length;i++) {
                var f = res.rows[i].locdesc
                if (obj_hrdata[res.rows[i].sensorid+"_"+f] == undefined) {
                    objkey = res.rows[i].sensorid
                    var value = parseFloat(res.rows[i].avg_hrvalue).toFixed(2)
                    obj_hrdata[objkey+"_"+f] = [value]
                } else {
                    var value = parseFloat(res.rows[i].avg_hrvalue).toFixed(2)
                    obj_hrdata[objkey+"_"+f].push(value)
                }
            }
            console.log(obj_hrdata)
            cb(obj_hrdata)
        })
        .catch(err => {
            console.log(err);
        })
}

function EPA_daypm25(epaurl,cb){
    https.get(epaurl, (resp) => {
        let data = '';
        resp.on('data', (chunk) => {
            data += chunk;
        });
        resp.on('end', () => {
            var records = JSON.parse(data).records
            var day_data = {}
            var objkey =""
            for(var i=0;i<records.length;i++){
                if(records[i].ItemId=='33'){
                    if(day_data[records[i].MonitorDate.split(" ")[0]]==undefined){
                        objkey = records[i].MonitorDate.split(" ")[0]
                        var value = records[i].Concentration
                        day_data[objkey] = []
                        if(value != "x"){
                            day_data[objkey].push(parseInt(value,10))
                        }
                    }
                    else{
                        var value = records[i].Concentration
                        if(value != "x"){
                            day_data[objkey].push(parseInt(value,10))
                        }
                    }
                }
            }
            for (var i=0;i<7;i++){
                var key = Object.keys(day_data)
                var total = 0
                var len = day_data[key[i]].length
                console.log(len)
                for (var j=0;j<day_data[key[i]].length;j++){
                    total += day_data[key[i]][j]
                }
                day_data[key[i]] = total/len
            }
            var obj_epa = {label: "PM2.5_EPA",
                type:"line",
                data: Object.values(day_data).slice(0,7),
                fill: false,
                borderColor: "rgb(139,86,59)",
                backgroundColor: "rgb(139,86,59,+.5)",
                order: 1}
            cb(obj_epa)
        });
    }).on("error", (err) => {
        console.log("Error: " + err.message);
    });
}



function dataset_7DAY(datapm,datatvoc){
    var dataset = {"pm":[],"tvoc":[],"pmmax":0,"tvocmax":0}
    var pmmax=0
    var tvocmax=0
    var count_sensor = Object.keys(datapm)
    var count_sensortvoc = Object.keys(datatvoc)
    if(datapm.length<7){
        for(var i=0;i<=7-datapm.length;i++){
            datapm.unshift(0)
        }
    }
    if(datatvoc.length<7){
        for(var i=0;i<=7-datatvoc.length;i++){
            datatvoc.unshift(0)
        }
    }
    for (var i=0;i<count_sensor.length;i++){
        var colorArray = randomRGB()
        if(Math.max.apply(Math,datapm[count_sensor[i]])>pmmax){
            pmmax = Math.ceil(Math.max.apply(Math,datapm[count_sensor[i]])/5)*5
            dataset.pmmax=pmmax
        }
        var obj_pm = {label: "PM2.5_"+count_sensor[i].split("_")[1],
            data: datapm[count_sensor[i]],
            type:"bar",
            yAxisID: 'first-y-axis',
            fill: false,
            borderColor: colorArray[0],
            backgroundColor: colorArray[1]}
        dataset["pm"].push(obj_pm)
    }
    for (var j=0;j<count_sensortvoc.length;j++){
        var colorArray = randomRGB()
        if(Math.max.apply(Math,datatvoc[count_sensortvoc[j]])>tvocmax){
            tvocmax = Math.ceil(Math.max.apply(Math,datatvoc[count_sensortvoc[j]])/2)*2
            dataset.tvocmax=tvocmax
        }
        var obj_tvoc = {label: "TVOC_"+count_sensortvoc[j].split("_")[1],
            data: datatvoc[count_sensortvoc[j]],
            type:"bar",
            yAxisID: 'second-y-axis',
            fill: false,
            borderColor: colorArray[0],
            backgroundColor: colorArray[1]}
        dataset["tvoc"].push(obj_tvoc)
    }
    return dataset
}
function draw_7Day(dayarray,cb) {
    (async () => {
        var now = Date.now();
        const chart_path2 = output_img + img_prefix + now +"_2"+ output_imgFormat;
        const chart_path = output_img + img_prefix + now + output_imgFormat;
        date_data("pm",cbpm=>{
            var datapm=cbpm
            date_data("tvoc",cbtvoc=>{
                EPA_daypm25(epa_url_day,cbepa=>{
                    var datatvoc = cbtvoc
                    var sensordata = dataset_7DAY(datapm,datatvoc)
                    console.log(sensordata.pm)
                    console.log(sensordata.tvoc)
                    // const chart_path = './'+img_prefix + now + output_imgFormat;
                    const configuration_pm = {
                        type: 'bar',
                        data: {
                            datasets: [cbepa,sensordata.pm[0],sensordata.pm[3]],
                            labels: dayarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Date'
                                    }
                                }],
                                yAxes: [{
                                    id: 'first-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.pmmax
                                    },
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: `PM2.5(μg/m\u00B3)`
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_pm2 = {
                        type: 'bar',
                        data: {
                            datasets: [cbepa,sensordata.pm[1],sensordata.pm[2],sensordata.pm[4]],
                            labels: dayarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Date'
                                    }
                                }],
                                yAxes: [{
                                    id: 'first-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.pmmax
                                    },
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: `PM2.5(μg/m\u00B3)`
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_tvoc = {
                        type: 'bar',
                        data: {
                            datasets: [sensordata.tvoc[0],sensordata.tvoc[3]],
                            labels: dayarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Date'
                                    }
                                }],
                                yAxes: [{
                                    id: 'second-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.tvocmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'TVOC(ppm)'
                                    }
                                }]
                            }
                        }
                    };
                    const configuration_tvoc2 = {
                        type: 'bar',
                        data: {
                            datasets: [sensordata.tvoc[1],sensordata.tvoc[2],sensordata.tvoc[4]],
                            labels: dayarray,
                        },
                        options: {
                            scales: {
                                xAxes: [{
                                    display: true,
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'Date'
                                    }
                                }],
                                yAxes: [{
                                    id: 'second-y-axis',
                                    type: 'linear',
                                    position: 'left',
                                    ticks: {
                                        beginAtZero: true,
                                        steps: 10,
                                        stepValue: 1,
                                        max: sensordata.tvocmax
                                    },
                                    scaleLabel: {
                                        display: true,
                                        labelString: 'TVOC(ppm)'
                                    }
                                }]
                            }
                        }
                    };
                    ChartJSImage().chart(configuration_pm2)
                        .backgroundColor('white')
                        .width(500) // 500px
                        .height(300) // 300px
                        .toFile("./hrpmday.png")
                        .then(()=>{
                            var pm = ChartJSImage().chart(configuration_pm)
                                .backgroundColor('white')
                                .width(500) // 500px
                                .height(300) // 300px
                                .toFile("./hrpmday2.png")
                                .then(()=>{
                                    images(1100,1250).draw(images("./hrpmday.png"),10,10)
                                        .draw(images("./hrpmday2.png"),10,620)
                                        .save(chart_path,{quality : 100 })
                                })
                        })

                    ChartJSImage().chart(configuration_tvoc)
                        .backgroundColor('white')
                        .width(500) // 500px
                        .height(300) // 300px
                        .toFile("./hrtvocday.png")
                        .then(()=>{
                            var tvoc = ChartJSImage().chart(configuration_tvoc2)
                                .backgroundColor('white')
                                .width(500) // 500px
                                .height(300) // 300px
                                .toFile("./hrtvocday2.png")
                                .then(()=>{
                                    images(1100,1250).draw(images("./hrtvocday.png"),10,10)
                                        .draw(images("./hrtvocday2.png"),10,620)
                                        .save(chart_path2,{quality : 100 })
                                    cb([img_prefix + now + output_imgFormat,img_prefix + now +"_2"+ output_imgFormat])
                                })

                        })
                })
            })
        })
    })();
}

//DB View_Building Trigger

//Check mqtt connection
function checkMqttconnect(cb){
    exec('pgrep -f mqtt2DB_em2lab.js', (error, stdout, stderr) => {
        if(stdout>0){
            cb(true)
        }
        if (error) {
            console.error(`mqtt2DB Connect error: ${error}`);
            cb(false)
        }
        if(stderr){
            console.error(`mqtt2DB Connect error: ${stderr}`);
            cb(false)
        }
    });
}

//Check Network Connection
function checkNetwork(cb){
    exec('ping -c 2 13.35.162.121 | grep  \'2 received\'', (error, stdout, stderr) => {
        if(stdout != null){
            console.log(stdout)
            cb(true)
        }
        if (error) {
            console.error(`Network Connect error: ${error}`);
            cb(false)
        }
        if(stderr){
            console.error(`Network Connect error: ${stderr}`);
            cb(false)
        }
    });
}

function viewTrigger(){
    var query = `select mac,"locDesc", powerid, timestamp + interval \'8hours\'+ interval \'7 minutes\'  as checktime from view_buildinga1 group by mac,"locDesc" ,powerid,checktime;`
    var query_notifier = `select primarycontact, seccontact from customers where custname = 'BuildingA'`
    var Time=new Date().toString()
    var notifier=[]
    cltDB.query(query_notifier)
        .then(res=>{
            if(res.rows[0].primarycontact!=undefined){
                notifier.push(res.rows[0].primarycontact)
                if(res.rows[0].seccontact!=undefined){
                    notifier.push(res.rows[0].seccontact)
                }
            }
            cltDB.query(query)
                .then(res=>{
                    for (var i=0; i<res.rows.length; i++){
                        var dbtime = new Date(res.rows[i].checktime).toString()
                        var diffDbLocal = Math.abs(new Date().getTime()-new Date(res.rows[i].checktime).getTime())
                        console.log(diffDbLocal)
                        var mac = res.rows[i].mac
                        if(diffDbLocal>600000){
                            if(res.rows[i].powerid == 1){
                                var flex_msg = `{
                                    "type": "flex",
                                    "altText": "Out of Order",
                                    "contents": {
                                        "type": "bubble",
                                        "size": "kilo",
                                        "header": {
                                            "type": "box",
                                            "layout": "vertical",
                                            "contents": [
                                                {
                                                    "type": "text",
                                                    "text": "Out of Order",
                                                    "size": "lg",
                                                    "position": "relative",
                                                    "align": "center",
                                                    "margin": "none",
                                                    "style": "normal",
                                                    "weight": "bold"
                                                }
                                            ],
                                            "backgroundColor":  "#FFFFFF",
                                            "margin": "xs"
                                        },
                                        "body": {
                                            "type": "box",
                                            "layout": "vertical",
                                            "contents": [
                                                {
                                                    "type": "text",
                                                    "text": "Location : ${res.rows[i].locDesc}",
                                                    "size": "sm"
                                                },
                                                {
                                                    "type": "text",
                                                    "text": "# of Notice : #Number",
                                                    "size": "sm",
                                                    "margin": "xl"
                                                }
                                            ],
                                            "backgroundColor": "#FFFFFF"
                                      },
                                      "styles": {
                                        "body": {
                                          "separator": true,
                                          "separatorColor": "#4682B4"
                                        }
                                      }
                                    }
                                }`
                                // var msg = `故障通知\nmac : ${res.rows[i].mac}\n位置 : ${res.rows[i].locDesc}\nmessage : 請前往檢查Sensor線路是否故障!\n故障發生時間: ${dbtime}\n本地時間:${Time}\n`
                                if(triggerSnr[mac] ==undefined){
                                    console.log("First Notify!")
                                    var send_msg = flex_msg.replace("#Number",'1')
                                    cltLine.multicast(notifier,[send_msg])
                                    triggerSnr[mac]={"times":1,"starttime":new Date().getTime()}
                                }else if(triggerSnr[mac].times%5 == 1){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 2){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 3*60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 3){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 12*60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 4) {
                                    var timediff = (new Date().getTime() - triggerSnr[mac].starttime) / 1000
                                    if (timediff > 24 * 60 * 59) {
                                        triggerSnr[mac].times += 1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 0) {
                                    var timediff = (new Date().getTime() - triggerSnr[mac].starttime) / 1000
                                    if (timediff > 48 * 60 * 59) {
                                        triggerSnr[mac].times += 1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }
                            }else if(res.rows[i].powerid == 2){
                                var flex_msg = `{
                                              "type": "flex",
                                              "altText": "Out of Battery",
                                              "contents":{
                                                  "type": "bubble",
                                                  "size": "kilo",
                                                  "header": {
                                                    "type": "box",
                                                    "layout": "vertical",
                                                    "contents": [
                                                      {
                                                        "type": "text",
                                                        "text": "Out of Battery",
                                                        "size": "lg",
                                                        "position": "relative",
                                                        "align": "center",
                                                        "margin": "none",
                                                        "style": "normal",
                                                        "weight": "bold"
                                                      }
                                                    ],
                                                    "backgroundColor":  "#FFFFFF",
                                                    "margin": "xs"
                                                  },
                                                  "body": {
                                                    "type": "box",
                                                    "layout": "vertical",
                                                    "contents": [
                                                      {
                                                        "type": "text",
                                                        "text": "Location : ${res.rows[i].locDesc}",
                                                        "size": "sm"
                                                      },
                                                      {
                                                        "type": "text",
                                                        "text": "# of Notice : #Number",
                                                        "size": "sm",
                                                        "margin": "xl"
                                                      }
                                                    ],
                                                    "backgroundColor": "#FFFFFF"
                                                      },
                                                      "styles": {
                                                        "body": {
                                                          "separator": true,
                                                          "separatorColor": "#4682B4"
                                                        }
                                                      }
                                                    }
                                            }`
                                // var msg = `故障通知\nmac : ${res.rows[i].mac}\n位置 : ${res.rows[i].locDesc}\nmessage : 請前往檢查Sensor電池是否沒電!\n故障發生時間: ${dbtime}\n本地時間:${Time}\n`
                                if(triggerSnr[mac] ==undefined){
                                    console.log("First Notify!")
                                    var send_msg = flex_msg.replace("#Number",'1')
                                    console.log(send_msg)
                                    console.log(notifier)
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                        .catch(err=>{
                                            console.log("Send Error:"+err)
                                        })
                                    triggerSnr[mac]={"times":1,"starttime":new Date().getTime()}
                                }else if(triggerSnr[mac].times%5 == 1){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 2){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 3*60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 3){
                                    var timediff = (new Date().getTime()-triggerSnr[mac].starttime)/1000
                                    if(timediff > 12*60*59){
                                        triggerSnr[mac].times +=1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 4) {
                                    var timediff = (new Date().getTime() - triggerSnr[mac].starttime) / 1000
                                    if (timediff > 24 * 60 * 59) {
                                        triggerSnr[mac].times += 1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }else if(triggerSnr[mac].times%5 == 0) {
                                    var timediff = (new Date().getTime() - triggerSnr[mac].starttime) / 1000
                                    if (timediff > 48 * 60 * 59) {
                                        triggerSnr[mac].times += 1
                                        var send_msg = flex_msg.replace("#Number",triggerSnr[mac].times)
                                        cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                    }
                                }
                            }
                        }else{
                            if(triggerSnr[mac] != undefined){
                                delete triggerSnr[mac]
                            }
                        }
                    }
                    console.log("-----------------------------------")
                })
                .catch(err=>{
                    console.log(err)
                })
        })

}

function setNotifier(){
    var query_notifier = `select primarycontact, seccontact from customers where custname = 'BuildingA'`
    var Time=new Date().toString()
    var notifier=[]
    cltDB.query(query_notifier)
        .then(res=> {
            if (res.rows[0].primarycontact != undefined) {
                notifier.push(res.rows[0].primarycontact)
                if (res.rows[0].seccontact != undefined) {
                    notifier.push(res.rows[0].seccontact)
                }
            }
            checkNetwork(cb=>{
                console.log("Network Status:"+cb)
                if(cb){
                    checkMqttconnect(cbmqtt=>{
                        console.log("Mqtt Status:"+cbmqtt)
                        if(cbmqtt){
                            if(triggerConnect["Mqtt"]!=undefined){
                                delete triggerConnect["Mqtt"]
                                setTimeout(viewTrigger,7*60*1000)
                            }else{
                                if(triggerConnect["Network"] != undefined){
                                    delete triggerConnect["Network"]
                                    setTimeout(viewTrigger,7*60*1000)
                                }else{
                                    viewTrigger()
                                }
                            }
                        }else{
                            var flex_msg = `{
                                "type": "flex",
                                "altText": "MQTT Disconnect",
                                "contents": {
                                    "type": "bubble",
                                    "size": "kilo",
                                    "header": {
                                        "type": "box",
                                        "layout": "vertical",
                                        "contents": [
                                            {
                                                "type": "text",
                                                "text": "MQTT Disconnect",
                                                "size": "lg",
                                                "position": "relative",
                                                "align": "center",
                                                "margin": "none",
                                                "style": "normal",
                                                "weight": "bold"
                                            }
                                        ],
                                        "backgroundColor":  "#FFFFFF",
                                        "margin": "xs"
                                    },
                                    "body": {
                                        "type": "box",
                                        "layout": "vertical",
                                        "contents": [
                                            {
                                                "type": "text",
                                                "text": "Time : ${Time}",
                                                "size": "sm"
                                            },
                                            {
                                                "type": "text",
                                                "text": "# of Notice : #Number",
                                                "size": "sm",
                                                "margin": "xl"
                                            }
                                        ],
                                        "backgroundColor": "#FFFFFF"
                                  },
                                  "styles": {
                                    "body": {
                                      "separator": true,
                                      "separatorColor": "#4682B4"
                                    }
                                  }
                                }
                            }`
                            // var msg = `故障通知:\nmsg : mqtt 尚未執行\n本地時間:${Time}`
                            if(triggerConnect["Mqtt"] ==undefined){
                                triggerConnect["Mqtt"]={"times":1,"starttime":new Date().getTime()}
                                cltLine.multicast(notifier,[JSON.parse(send_msg)])
                            }else if(triggerConnect["Mqtt"].times%5 == 1) {
                                var timediff = (new Date().getTime() - triggerConnect["Mqtt"].starttime) / 1000
                                if (timediff > 60 * 59) {
                                    triggerConnect["Mqtt"].times += 1
                                    var send_msg = flex_msg.replace("#Number",triggerConnect["Mqtt"].times)
                                    // msg = msg + `第${triggerConnect["Mqtt"].times}次通知`
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                }
                            }else if(triggerConnect["Mqtt"].times%5 == 2) {
                                var timediff = (new Date().getTime() - triggerConnect["Mqtt"].starttime) / 1000
                                if (timediff > 2*60 * 59) {
                                    triggerConnect["Mqtt"].times += 1
                                    var send_msg = flex_msg.replace("#Number",triggerConnect["Mqtt"].times)
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                }
                            }else if(triggerConnect["Mqtt"].times%5 == 3) {
                                var timediff = (new Date().getTime() - triggerConnect["Mqtt"].starttime) / 1000
                                if (timediff > 6 * 60 * 59) {
                                    triggerConnect["Mqtt"].times += 1
                                    var send_msg = flex_msg.replace("#Number",triggerConnect["Mqtt"].times)
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                }
                            }else if(triggerConnect["Mqtt"].times%5 == 4) {
                                var timediff = (new Date().getTime() - triggerConnect["Mqtt"].starttime) / 1000
                                if (timediff > 12*60 * 59) {
                                    triggerConnect["Mqtt"].times += 1
                                    var send_msg = flex_msg.replace("#Number",triggerConnect["Mqtt"].times)
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                }
                            }else if(triggerConnect["Mqtt"].times%5 == 0) {
                                var timediff = (new Date().getTime() - triggerConnect["Mqtt"].starttime) / 1000
                                if (timediff > 24*60 * 59) {
                                    triggerConnect["Mqtt"].times += 1
                                    var send_msg = flex_msg.replace("#Number",triggerConnect["Mqtt"].times)
                                    cltLine.multicast(notifier,[JSON.parse(send_msg)])
                                }
                            }
                        }
                    })
                }else{
                    var flex_msg = `{
                        "type": "flex",
                        "altText": "NetWork Disconnect",
                        "contents": {
                            "type": "bubble",
                            "size": "kilo",
                            "header": {
                                "type": "box",
                                "layout": "vertical",
                                "contents": [
                                    {
                                        "type": "text",
                                        "text": "NetWork Disconnect",
                                        "size": "lg",
                                        "position": "relative",
                                        "align": "center",
                                        "margin": "none",
                                        "style": "normal",
                                        "weight": "bold"
                                    }
                                ],
                                "backgroundColor":  "#FFFFFF",
                                "margin": "xs"
                            },
                            "body": {
                                "type": "box",
                                "layout": "vertical",
                                "contents": [
                                    {
                                        "type": "text",
                                        "text": "Time : ${Time}",
                                        "size": "sm"
                                    },
                                    {
                                        "type": "text",
                                        "text": "# of Notice : #Number",
                                        "size": "sm",
                                        "margin": "xl"
                                    }
                                ],
                                "backgroundColor": "#FFFFFF"
                                  },
                                  "styles": {
                                    "body": {
                                      "separator": true,
                                      "separatorColor": "#4682B4"
                                    }
                                  }
                                }
                    }`
                    // var msg = `故障通知:\nmsg : 目前無法連線!\n本地時間:${Time}\n`
                    if(triggerConnect["Network"] ==undefined){
                        triggerConnect["Network"]={"times":1,"starttime":new Date().getTime()}
                    }else if(triggerConnect["Network"].times%5 == 1) {
                        var timediff = (new Date().getTime() - triggerConnect["Network"].starttime) / 1000
                        if (timediff > 3 * 59) {
                            triggerConnect["Network"].times += 1
                            var send_msg = flex_msg.replace("#Number",triggerConnect["Network"].times-1)
                            cltLine.multicast(notifier,[JSON.parse(send_msg)])
                            // msg = msg + `第${triggerConnect["Network"].times-1}次通知`
                        }
                    }else if(triggerConnect["Network"].times%5 == 2) {
                        var timediff = (new Date().getTime() - triggerConnect["Network"].starttime) / 1000
                        if (timediff > 60 * 59) {
                            triggerConnect["Network"].times += 1
                            var send_msg = flex_msg.replace("#Number",triggerConnect["Network"].times-1)
                            cltLine.multicast(notifier,[JSON.parse(send_msg)])
                        }
                    }else if(triggerConnect["Network"].times%5 == 3) {
                        var timediff = (new Date().getTime() - triggerConnect["Network"].starttime) / 1000
                        if (timediff > 6 * 60 * 59) {
                            triggerConnect["Network"].times += 1
                            var send_msg = flex_msg.replace("#Number",triggerConnect["Network"].times-1)
                            cltLine.multicast(notifier,[JSON.parse(send_msg)])
                        }
                    }else if(triggerConnect["Network"].times%5 == 4) {
                        var timediff = (new Date().getTime() - triggerConnect["Network"].starttime) / 1000
                        if (timediff > 12*60 * 59) {
                            triggerConnect["Network"].times += 1
                            var send_msg = flex_msg.replace("#Number",triggerConnect["Network"].times-1)
                            cltLine.multicast(notifier,[JSON.parse(send_msg)])
                        }
                    }else if(triggerConnect["Network"].times%5 == 0) {
                        var timediff = (new Date().getTime() - triggerConnect["Network"].starttime) / 1000
                        if (timediff > 24*60 * 59) {
                            triggerConnect["Network"].times += 1
                            var send_msg = flex_msg.replace("#Number",triggerConnect["Network"].times-1)
                            cltLine.multicast(notifier,[JSON.parse(send_msg)])
                        }
                    }
                }
            })
        })
        .catch(err=>{
            console.log(err)
        })
}
//AQI Alert
function AQIAlert(){
    const query = " select count(mac) from view_buildinga1 where (stypeid=3 and value >35) or (stypeid=7 and value>0.56);"
    var sensor_alert = 0;
    // console.log(query)
    console.log("Check Alert")
    cltDB.query(query)
        .then(res => {
            var countnum = Number(res.rows[0].count)
            console.log("plug status:"+plug_status)
            if(countnum>0 && plug_status==0){
                // sensor_alert = 1
                plug_status = 1
                device_toggle('oovason@gmail.com','[PASSWORD]',cb=>{
                    let response = cb.powerOn().then(cb3=>{
                        console.log(cb3)
                    })
                })
            }else if(countnum == 0 && plug_status != 0){
                // sensor_alert = 0
                plug_status = 0
                device_toggle('oovason@gmail.com','[PASSWORD]',cb=>{
                    let response = cb.powerOff().then(cb3=>{
                        console.log(cb3)
                    })
                })
            }
        })
        .catch(err => {
            console.log(err);
        })

}

//Device Toggle Control : kasa_plug, philip_bulb
function device_toggle(username,pass,cb){
    const tplink =login(username, pass, "TermID").then(cb_usr=>{
        let deviceList = cb_usr.getDeviceList().then(cb_lst=>{
            console.log(cb_lst)
            let myPlug = cb_usr.getHS100('QB KongWu')
            cb(myPlug)
        })
    })
}
setInterval(function (){AQIAlert()},50000)
