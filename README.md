# API_SRV — Program Manual

> **Air Quality Monitoring (AQM) LoRa — API Server Programs**
>
> This manual documents all programs within the `repos/API_SRV` directory. The system is a Node.js-based backend suite that supports an Air Quality Monitoring (AQM) platform built on LoRa sensor networks, LINE Bot messaging, PostgreSQL databases, and MQTT data ingestion.

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Common Infrastructure](#3-common-infrastructure)
4. [Program 1 — LIFF_Customer](#4-program-1--liff_customer)
5. [Program 2 — LIFF_RegistedSNRS](#5-program-2--liff_registedsnrs)
6. [Program 3 — Standard](#6-program-3--standard)
7. [Program 4 — Webhook (Building A)](#7-program-4--webhook-building-a)
8. [Program 5 — WebhookSS](#8-program-5--webhookss)
9. [Program 6 — app2DB](#9-program-6--app2db)
10. [Program 7 — mqtt2DB](#10-program-7--mqtt2db)
11. [Port Allocation Summary](#11-port-allocation-summary)
12. [Database Schema Reference](#12-database-schema-reference)

---

## 1. System Overview

The `API_SRV` directory contains **seven** Node.js programs that together form the backend services for the AQM LoRa air quality monitoring system deployed at EM2Lab (Yuan Ze University). The system:

- **Collects** sensor data from GemTek LoRa air quality sensors via MQTT.
- **Stores** data in a PostgreSQL database (`sensors`).
- **Displays** real-time and historical AQI data through LINE Bot (LIFF apps).
- **Notifies** administrators of sensor faults, MQTT disconnection, or network issues.
- **Controls** IoT smart plugs (TP-Link Kasa) based on AQI alert thresholds.
- **Provides** RESTful APIs for mobile app sensor registration.

---

## 2. Architecture Diagram

```
┌────────────────────┐     ┌────────────────────┐     ┌────────────────────┐
│   GemTek LoRa      │     │   EPA Open Data     │     │   TP-Link Kasa     │
│   Air Quality      │     │   API (PM2.5)       │     │   Smart Plug       │
│   Sensors          │     │                     │     │                    │
└────────┬───────────┘     └─────────┬───────────┘     └─────────▲──────────┘
         │ MQTT                      │ HTTPS                     │ Cloud API
         ▼                           ▼                           │
┌────────────────────┐     ┌────────────────────┐     ┌──────────┴─────────┐
│   mqtt2DB          │     │   Webhook           │────▶│   AQI Alert        │
│   (MQTT → DB)      │     │   (LINE Bot)        │     │   (Auto Control)   │
│   Port: N/A        │     │   Port: 9433        │     └────────────────────┘
└────────┬───────────┘     └────────┬───────────┘
         │                          │
         ▼                          ▼
┌────────────────────────────────────────────────┐
│           PostgreSQL Database: sensors          │
│   Tables: registedsnrs, records, locations,     │
│   subtype, connproto, customers, category       │
│   Views: View_Building7, View_BuildingA1        │
└────────────────────┬───────────────────────────┘
                     │
     ┌───────────────┼───────────────┬───────────────────┐
     ▼               ▼               ▼                   ▼
┌──────────┐  ┌──────────────┐  ┌───────────┐  ┌──────────────┐
│ app2DB   │  │ LIFF_Customer│  │ LIFF_Reg  │  │  WebhookSS   │
│ Port:9000│  │ Port: 9001   │  │ Port:9000 │  │  Port: 9500  │
│ (REST)   │  │ (LIFF Web)   │  │ (LIFF Web)│  │ (LINE Bot)   │
└──────────┘  └──────────────┘  └───────────┘  └──────────────┘
                                                     │
                                              ┌──────┴──────┐
                                              │  Standard   │
                                              │  Port: 9434 │
                                              │ (LIFF Web)  │
                                              └─────────────┘
```

---

## 3. Common Infrastructure

### 3.1 Runtime Environment

| Item | Value |
|------|-------|
| **Runtime** | Node.js |
| **Timezone** | `Asia/Taipei` |
| **Host Server** | `em2lab.comm.yzu.edu.tw` |
| **Protocol** | HTTPS (all web-facing services) |

### 3.2 SSL Certificate Configuration

All HTTPS servers share the same SSL certificate location:

| File | Path |
|------|------|
| **Private Key** | `/opt/SSL-CT/private.key` |
| **Full Chain Certificate** | `/opt/SSL-CT/full_chain.crt` |

> **Note:** The `app2DB` program uses `/opt/SSL-CT/full_chain.pem` (a PEM variant).

### 3.3 PostgreSQL Database

| Parameter | Value |
|-----------|-------|
| **Database** | `sensors` |
| **Host** | `localhost` |
| **Port** | `5432` |
| **User** | `hywu` (most programs) / `smartsensing` (app2DB) |
| **Password** | `Oc!(L2vp` (hywu) / `EM2Lab` (smartsensing) |

### 3.4 Common Dependencies

| Package | Purpose |
|---------|---------|
| `express` | HTTP/HTTPS web framework |
| `body-parser` | Request body parsing (URL-encoded + JSON) |
| `https` / `fs` | HTTPS server creation with SSL certs |
| `pg` | PostgreSQL client driver |

---

## 4. Program 1 — LIFF_Customer

### 4.1 Purpose

A LINE Front-end Framework (LIFF) web application that manages **customer registration** for the AQM notification system. Customers can select their identity, view a LINE QR code for adding the bot, and manage their notification subscription status.

### 4.2 File Structure

| File | Description |
|------|-------------|
| `liff_customer.js` | Main server application (120 lines) |
| `liff_customer.html` | Customer selection page (LIFF template) |
| `liff_qrcode.html` | QR code display page (LIFF template) |
| `package.json` | Node.js package manifest |

### 4.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9001` |
| **LIFF ID** | `1655614340-5e7okVq1` |
| **Database** | PostgreSQL `sensors` (user: `hywu`) |

### 4.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `GET` | `/liff_customerselect` | Renders customer selection dropdown (populated from DB `customers` table) |
| `POST` | `/liff_qrcode` | Accepts `custid`, sets customer status to **active** (1), displays LINE QR code |
| `POST` | `/close_status` | Accepts `custid`, sets customer status to **inactive** (0) |

### 4.5 Key Functions

| Function | Description |
|----------|-------------|
| `addBuilding(cb)` | Queries `customers` table for `custid` and `custname`, injects options into `liff_customer.html` |
| `updateCustomerStatus(status, custid, cb)` | Updates the `status` field in `customers` table for the given `custid` |

### 4.6 User Flow

1. User opens the LIFF URL in LINE app.
2. `GET /liff_customerselect` renders a dropdown of all customers from the database.
3. User selects a customer and clicks **"Show QRcode"**.
4. `POST /liff_qrcode` activates the customer (status=1) and displays the LINE Official Account QR code.
5. After scanning, clicking **"結束註冊"** (Finish Registration) sends `POST /close_status` to deactivate (status=0) and closes the LIFF window.

### 4.7 Dependencies

```json
{
  "body-parser": "^1.19.0",
  "express": "^4.17.1",
  "fs": "0.0.1-security",
  "https": "^1.0.0",
  "pg": "^8.5.1"
}
```

---

## 5. Program 2 — LIFF_RegistedSNRS

### 5.1 Purpose

A LINE LIFF web application for **sensor registration and management**. It allows authorized users to:
- Register (install) new sensors by specifying MAC address, building, location, connection type, power type, and measurement type.
- View registered sensors per building.
- Uninstall (disable) sensors by changing their status.

### 5.2 File Structure

| File | Description |
|------|-------------|
| `liff_Reg.js` | Main server application (310 lines) |
| `liff_Reg.html` | Sensor registration form |
| `liff_Regsnrinfo.html` | Registered sensor info confirmation page |
| `liff_Snrmanage.html` | Sensor management menu (Install / Disabled) |
| `liff_Buildingsnrs.html` | Building selection for viewing sensors |
| `liff_SnrLoaction.html` | Sensor list with checkboxes for disable/enable |
| `package.json` | Node.js package manifest |

### 5.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9000` |
| **LIFF IDs** | `1655614340-M63Enloy` (Registration), `1655614340-nVXZAdlp` (Building Sensors) |
| **Database** | PostgreSQL `sensors` (user: `hywu`) |
| **DB Notification** | Listens on `regstatus_event` |

### 5.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `GET` | `/liff_snrmanage` | Renders sensor management menu (Install / Disabled buttons) |
| `GET` | `/liff_reg` | Renders sensor registration form with dynamically populated building/location dropdowns |
| `POST` | `/regsnrsinfo` | Accepts sensor details (`mac`, `conn`, `building`, `location`, `powertype`, `type`), renders confirmation page |
| `POST` | `/updateReg` | Writes sensor registration data to `registedsnrs` table (INSERT with ON CONFLICT update) |
| `GET` | `/buildingSnr` | Renders building selection page for viewing installed sensors |
| `POST` | `/buildingSnrloc` | Accepts `building`, returns sensor list (MAC + location) with checkboxes |
| `POST` | `/uninstallSnrtoreg` | Accepts `macs`, sets `status = 0` in `registedsnrs` to uninstall selected sensors |

### 5.5 Key Functions

| Function | Description |
|----------|-------------|
| `addBuilding(page, cb)` | Queries `locations` table for building numbers, renders appropriate HTML page |
| `addLocation(bldno, html, cb)` | Queries `locations` for each building's location descriptions, injects a JavaScript dictionary into the HTML for dynamic dropdown |
| `updateSnrToDB(mac, stypeid, connid, powerid, locid)` | Inserts or updates sensor in `registedsnrs` table with conflict handling |
| `uninstallSnr(mac)` | Sets `status = 0` for selected MACs in `registedsnrs` |
| `showSnrMacLoc(bldno, status, cb)` | Joins `registedsnrs` and `locations` to display all sensors in a building with their locations |
| `createSubtypeLst(cb)` | Loads sensor sub-type lookup dictionary from `subtype` table |
| `createConnprotoLst(cb)` | Loads connection protocol lookup dictionary from `connproto` table |
| `createLocationLst(cb)` | Loads location lookup dictionary from `locations` table |

### 5.6 Sensor Registration Form Fields

| Field | HTML Element | Options |
|-------|-------------|---------|
| **MAC** | Text input | Free-form MAC address |
| **Building** | Select dropdown | Dynamically populated from DB |
| **Location** | Select dropdown | Dynamically changes based on building selection |
| **Connect** | Select dropdown | Wired, WiFi, BT, BLE, BLE5, LoRa, NB-IoT, ZigBee |
| **Power Type** | Select dropdown | Cable, Battery |
| **Type / Unit** | Select dropdown | Temperature (°C), Relative Humidity (%), PM2.5 (μg/m³), CO2 (ppm), CO (ppm), UV (W/m²), TVOC (ppm) |

### 5.7 Dependencies

```json
{
  "body-parser": "^1.19.0",
  "express": "^4.17.1",
  "fs": "0.0.1-security",
  "https": "^1.0.0",
  "pg": "^8.5.1"
}
```

---

## 6. Program 3 — Standard

### 6.1 Purpose

A simple LIFF web application that serves a **static page displaying Taiwan EPA air quality standards** (空氣品質標準法規). The page presents a regulatory table of pollutant limits as defined by Taiwan's Environmental Protection Administration.

### 6.2 File Structure

| File | Description |
|------|-------------|
| `liffStandard.js` | Main server application (30 lines) |
| `Standard.html` | Air quality standards reference page |
| `package.json` | Node.js package manifest |

### 6.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9434` |
| **LIFF ID** | `1655614340-WlapOg8z` |

### 6.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `GET` | `/liff/standard` | Serves the air quality standards HTML page |

### 6.5 Standards Table Content

The `Standard.html` page displays the following pollutant standards:

| Pollutant | Metric | Standard Value | Unit |
|-----------|--------|---------------|------|
| PM₁₀ | 24-hour average | 100 | μg/m³ |
| PM₁₀ | Annual average | 50 | μg/m³ |
| PM₂.₅ | 24-hour value | 35 | μg/m³ |
| PM₂.₅ | Annual average | 15 | μg/m³ |
| SO₂ | Hourly average | 0.075 | ppm |
| SO₂ | Annual average | 0.02 | ppm |
| NO₂ | Hourly average | 0.1 | ppm |
| NO₂ | Annual average | 0.03 | ppm |
| CO | Hourly average | 35 | ppm |
| CO | 8-hour average | 9 | ppm |
| O₃ | Hourly average | 0.12 | ppm |
| O₃ | 8-hour average | 0.06 | ppm |
| Pb | 3-month moving average | 0.15 | μg/m³ |
| TVOC | Hourly cumulative | 0.56 | ppm |

### 6.6 Dependencies

```json
{
  "express": "^4.17.1",
  "fs": "0.0.1-security",
  "http": "0.0.1-security",
  "https": "^1.0.0",
  "path": "^0.12.7"
}
```

---

## 7. Program 4 — Webhook (Building A)

### 7.1 Purpose

The **main LINE Bot webhook server** for Building A of the AQM system. This is the most complex program (~1935 lines), responsible for:

- Receiving and processing LINE messages.
- Responding with real-time air quality data as LINE Flex Messages.
- Generating PM2.5 and TVOC charts (8-hour and 7-day).
- Comparing sensor data against Taiwan EPA open data.
- Monitoring sensor health and sending fault notifications.
- Checking MQTT and network connectivity.
- Controlling TP-Link Kasa smart plugs based on AQI thresholds.

### 7.2 File Structure

| File | Description |
|------|-------------|
| `webhookA.js` | Main server application (1935 lines) |
| `webhookA_0628.js` | Backup/archive version (dated 0628) |
| `package.json` | Node.js package manifest |

### 7.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9433` |
| **LINE Channel ID** | `1655741117` |
| **LINE Channel Secret** | `3c028d1e2f858b61976047f01d6aaf9a` |
| **Database** | PostgreSQL `sensors` (user: `hywu`) |
| **Image Output Dir** | `../../ImgSrv/images/` |
| **Image Server URL** | `https://em2lab.comm.yzu.edu.tw:3333/` |
| **EPA API URL** | `https://data.epa.gov.tw/api/v1/aqx_p_195` (ItemId=33 for PM2.5) |

### 7.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `POST` | `/webhook/` | LINE Bot webhook endpoint — receives and processes user messages |

### 7.5 LINE Bot Commands

| Command | Response |
|---------|----------|
| `#DAY` | Sends a LINE Flex Message with current TVOC and PM2.5 readings from Building A sensors, organized by floor |
| `%8HOUR` | Generates and sends 8-hour PM2.5 and TVOC bar charts comparing sensor data with EPA readings |
| `#7DAY` | Generates and sends 7-day PM2.5 and TVOC trend charts with daily averages compared to EPA data |

### 7.6 Key Functional Modules

#### 7.6.1 Flex Message Generation

| Function | Description |
|----------|-------------|
| `sdFlexMsg(cb)` | Builds Flex Message for Building 7 AQI data (legacy) |
| `sdFlexMsg_TVOC(cb)` | Builds Flex Message for Building A TVOC/PM2.5 data |
| `typeUnitMan(cb)` | Queries `subtype` table and formats type/unit descriptions with Unicode subscripts/superscripts |
| `sensorDataMan(cb)` | Queries `View_Building7` for latest sensor readings, formats as Flex Message with health indicators (💚/💘) |
| `sensorDataMan_TVOC(cb)` | Queries `View_BuildingA1` for latest TVOC and PM2.5 readings with health/warning indicators (💚/💘/⚠) |
| `getDate(time)` | Converts timestamp to human-readable date string (e.g., "Aug 20 2026") |

#### 7.6.2 Chart Generation

| Function | Description |
|----------|-------------|
| `hr_label(hr_now, cb)` | Generates an array of 8 hour labels for the x-axis |
| `hr_data(sensor_type, cb)` | Queries hourly average sensor data for PM2.5 or TVOC from the last 8 hours |
| `dataset_8HR(datapm, datatvoc, cb)` | Constructs Chart.js datasets for 8-hour charts with random colors |
| `draw_8hr(hrarray, cb)` | Generates 8-hour PM2.5 and TVOC chart images using Chart.js-image and composites them into combined images |
| `date_label(date_now, cb)` | Generates an array of 7 day labels (MM-DD format) |
| `date_data(sensor_type, cb)` | Queries daily average sensor data for PM2.5 or TVOC from the last 7 days |
| `dataset_7DAY(datapm, datatvoc)` | Constructs Chart.js datasets for 7-day charts |
| `draw_7Day(dayarray, cb)` | Generates 7-day trend chart images |
| `randomRGB()` | Generates random RGB and RGBA color strings for chart datasets |

#### 7.6.3 EPA Data Integration

| Function | Description |
|----------|-------------|
| `EPA_pm25(epaurl, cb)` | Fetches hourly PM2.5 data from Taiwan EPA open data API and formats as Chart.js dataset |
| `EPA_daypm25(epaurl, cb)` | Fetches and averages daily PM2.5 data from EPA for 7-day comparison |

#### 7.6.4 Fault Monitoring & Notification

| Function | Description |
|----------|-------------|
| `setNotifier()` | Master monitoring function — runs every **7 minutes** via `setInterval`. Checks network → MQTT → sensor health in sequence |
| `viewTrigger()` | Queries `view_buildinga1` for sensors whose last timestamp exceeds 10 minutes. Sends escalating fault notifications via LINE Flex Messages |
| `checkMqttconnect(cb)` | Checks if `mqtt2DB_em2lab.js` process is running via `pgrep` |
| `checkNetwork(cb)` | Pings `13.35.162.121` to verify network connectivity |
| `checkCustomerStatus(cb)` | Checks customer `215yvpjp` status for notifier registration flow |
| `settingNotifier(userid, cb)` | Sets `primarycontact` LINE user ID for a customer |

#### 7.6.5 Notification Escalation Schedule

The system uses a progressive notification schedule to avoid alert fatigue:

| Notice # (mod 5) | Escalation Delay |
|-------------------|-----------------|
| 1st notice | Immediate |
| 2nd notice | After 1 hour |
| 3rd notice | After 3 hours |
| 4th notice | After 12 hours |
| 5th notice | After 24 hours |
| Cycle repeats | After 48 hours |

Notifications are sent as LINE Flex Messages with two categories:
- **"Out of Order"** — For cable-powered sensors (powerid=1)
- **"Out of Battery"** — For battery-powered sensors (powerid=2)
- **"MQTT Disconnect"** — When MQTT service is not running
- **"Network Disconnect"** — When network connectivity fails

#### 7.6.6 AQI Alert & Smart Plug Control

| Function | Description |
|----------|-------------|
| `AQIAlert()` | Runs every **50 seconds** via `setInterval`. Queries `view_buildinga1` for sensors exceeding PM2.5 > 35 or TVOC > 0.56. Toggles TP-Link Kasa smart plug on/off accordingly |
| `device_toggle(username, pass, cb)` | Authenticates with TP-Link Cloud API and controls the smart plug named "QB KongWu" |

### 7.7 Health Indicator System

| Icon | Meaning |
|------|---------|
| 💚 (Green Heart) | Normal — all values within safe range |
| 💘 (Heart Arrow) | Warning — value exceeds threshold (CO₂ > 750, CO > 100, PM2.5 > 35, TVOC > 0.56) |
| ⚠ (Warning) | Fault — sensor is in trigger/fault state |

### 7.8 Dependencies

```json
{
  "@line/bot-sdk": "^7.2.0",
  "body-parser": "^1.19.0",
  "express": "^4.17.1",
  "fs": "0.0.1-security",
  "https": "^1.0.0",
  "pg": "^8.5.1"
}
```

Additional runtime dependencies (required but not in `package.json`):
- `chart.js-image` — Server-side chart generation
- `images` — Image composition / stitching
- `moment` — Date manipulation
- `tplink-cloud-api` — TP-Link smart device control
- `child_process` — System command execution (`pgrep`, `ping`)

---

## 8. Program 5 — WebhookSS

### 8.1 Purpose

A lightweight LINE Bot webhook server dedicated to **sensor registration status notifications**. It listens for PostgreSQL `NOTIFY` events on the `regstatus_event` channel and sends LINE messages when sensors are enabled or disabled.

### 8.2 File Structure

| File | Description |
|------|-------------|
| `webhook_reg.js` | Main server application (86 lines) |
| `package.json` | Node.js package manifest |

### 8.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9500` |
| **LINE Channel Secret** | `ccd88fa87cea4ae1290784e40ebbd39f` |
| **Database** | PostgreSQL `sensors` (user: `hywu`) |
| **DB Notification Channel** | `regstatus_event` |
| **Notification Recipient** | `U3d6bd27b9558db1e439126016ea7e112` (LINE User ID) |

### 8.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `POST` | `/webhook/` | LINE Bot webhook endpoint (logs events only) |

### 8.5 Notification Logic

When the PostgreSQL trigger fires `regstatus_event`:

1. The `notification` event is received with a JSON payload containing `message` and `mac`.
2. If `message` is `"Enabled"`:
   - Sends LINE message: `"Enable Sensor : <mac>"`
3. If `message` is `"Disabled"`:
   - Sends LINE message: `"Disable Sensor : <mac>"`

Messages are sent via `cltLine.multicast()` to the hardcoded LINE User ID.

### 8.6 Dependencies

```json
{
  "@line/bot-sdk": "^7.2.0",
  "body-parser": "^1.19.0",
  "express": "^4.17.1",
  "fs": "0.0.1-security",
  "https": "^1.0.0",
  "pg": "^8.5.1"
}
```

---

## 9. Program 6 — app2DB

### 9.1 Purpose

A **RESTful API server** designed for the mobile companion app. It provides two main functions:
1. **GET sensor metadata** — Returns all sensor types, locations, connection protocols, and categories for populating the mobile app's registration form.
2. **POST new sensor registration** — Accepts sensor details from the mobile app and writes them to the PostgreSQL database, auto-creating any new locations, connection protocols, categories, or sub-types as needed.

### 9.2 File Structure

| File | Description |
|------|-------------|
| `app2DB_v4-20190830.js` | Main server application, version 4 dated 2019-08-30 (163 lines) |

> **Note:** This program has no `package.json` or `node_modules`. It relies on dependencies installed at a higher level or via another mechanism.

### 9.3 Configuration

| Parameter | Value |
|-----------|-------|
| **HTTPS Port** | `9000` |
| **Database User** | `smartsensing` |
| **Database Password** | `EM2Lab` |
| **SSL Cert** | `/opt/SSL-CT/full_chain.pem` (note: `.pem` not `.crt`) |

### 9.4 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Health check — returns `{"STATUS": "OK"}` |
| `GET` | `/sensorData/` | Returns sensor metadata (types, locations, connections, categories) as JSON array |
| `POST` | `/newSensor/` | Registers a new sensor — accepts `MAC`, `location`, `connect`, `powtype`, `type`, `unit`, `category` |

### 9.5 GET `/sensorData/` Response Format

```json
[
  {"type": [{"Desc": "Temperature", "unit": "degree C"}]},
  {"location": [{"LocDesc": "A3F"}]},
  {"connect": [{"ConnDesc": "WiFi"}]},
  {"category": [{"CatDesp": "AQI"}]}
]
```

### 9.6 POST `/newSensor/` Request Body

| Field | Description | Example |
|-------|-------------|---------|
| `MAC` | Sensor MAC address | `"00:1A:2B:3C:4D:5E"` |
| `location` | Location descriptor | `"A3F"` |
| `connect` | Connection protocol | `"LoRa"` |
| `powtype` | Power type | `"Wired"` or `"Battery"` |
| `type` | Sensor measurement type | `"PM2.5"` |
| `unit` | Measurement unit | `"μg/m3"` |
| `category` | Sensor category (optional) | `"AQI"` |

### 9.7 Key Functions

| Function | Description |
|----------|-------------|
| `getSensorData(cb)` | Queries 4 tables (subtype, locations, connproto, category) and returns combined JSON |
| `getID(body, cb)` | Retrieves max IDs from all reference tables and checks if entries already exist, returns a Map of IDs |
| `updateDB(query, cb)` | Generic database update wrapper with success/failure callback |

### 9.8 Registration Logic

1. Query for max IDs of all reference tables and check for existing entries.
2. Insert new `Location`, `ConnProto`, `Category`, `SubType` records only if they don't already exist (conditional INSERT).
3. Re-query for actual IDs after inserts.
4. Insert into `RegistedSnrs` with the resolved IDs.
5. Return success/failure response.

---

## 10. Program 7 — mqtt2DB

### 10.1 Purpose

The **MQTT data ingestion service** that bridges GemTek LoRa air quality sensors to the PostgreSQL database. It:
- Connects to an MQTT broker and subscribes to sensor gateway topics.
- Receives raw hex-encoded sensor data.
- Decodes the data into human-readable values (temperature, humidity, PM2.5, TVOC).
- Inserts decoded sensor records into the `records` table.
- Dynamically re-subscribes when new sensors are registered (via PostgreSQL `NOTIFY`).

### 10.2 File Structure

| File | Description |
|------|-------------|
| `mqtt2DB_em2lab.js` | Main server application (186 lines) |
| `package.json` | Node.js package manifest |

### 10.3 Configuration

| Parameter | Value |
|-----------|-------|
| **MQTT Broker** | `tcp://5.196.95.208` |
| **MQTT Topics** | `GIOT-GW/UL/1C497B432298`, `GIOT-GW/UL/1C497BC7D410` |
| **Database** | PostgreSQL `sensors` (user: `hywu`, uses Pool connection) |
| **DB Notification Channel** | `new_testevent` |

### 10.4 MQTT Topics

| Topic | Gateway MAC | Purpose |
|-------|-------------|---------|
| `GIOT-GW/UL/1C497B432298` | `1C497B432298` | General AQI sensors |
| `GIOT-GW/UL/1C497BC7D410` | `1C497BC7D410` | TVOC sensors |

### 10.5 Key Functions

| Function | Description |
|----------|-------------|
| `queryDatabase(onCreate)` | Queries `subtype` and `registedsnrs` tables to build in-memory lookup maps, then initializes/re-initializes the MQTT connection |
| `connectMQTT(RegistedSnrs, Subtype)` | Establishes MQTT connection, subscribes to topics, and sets up the message handler |
| `isJSON(str)` | Validates whether a string is valid JSON |
| `process(RegistedSnrs, Subtype, jsonObj, index)` | Decodes hex sensor data and inserts into `records` table |

### 10.6 GemTek LoRa Data Decoding

The raw `data` field from GemTek sensors is a hex string. Values are extracted by position:

| Hex Substring | Sensor Type (stypeid) | Conversion | Measurement |
|---------------|----------------------|------------|-------------|
| `data[2:6]` | 1 (Temperature) | `parseInt(hex, 16) / 100` | Temperature (°C) |
| `data[6:10]` | 2 (Relative Humidity) | `parseInt(hex, 16) / 100` | RH (%) |
| `data[10:14]` | 3, 4, 5 (PM2.5, CO2, CO) | `parseInt(hex, 16)` | Raw integer value |
| `data[14:18]` | 7 (TVOC) | `parseInt(hex, 16) / 1000` | TVOC (ppm) |

### 10.7 Message Processing Flow

```
MQTT Message Received
  └─ Extract content between [ ] brackets
      └─ Validate JSON
          └─ Check if it's NOT a registration packet (!jsonObj.reg)
              └─ Extract macAddr from JSON
                  └─ Match against RegistedSnrs array
                      └─ process() → Decode hex data
                          └─ INSERT INTO records (SensorID, timestamp, value)
                              └─ ON CONFLICT DO NOTHING
```

### 10.8 Dynamic Sensor Registration

When a new sensor is registered in the database:
1. PostgreSQL fires `NOTIFY new_testevent` with the new sensor's payload.
2. `mqtt2DB` receives the notification via its `pg` client listener.
3. `queryDatabase(false)` is called, which:
   - Disconnects the current MQTT client (`cltMQTT.end()`).
   - Re-queries all registered sensors and subtypes.
   - Re-establishes the MQTT connection with updated sensor mappings.

### 10.9 Dependencies

```json
{
  "mqtt": "^4.2.6",
  "pg": "^8.5.1"
}
```

---

## 11. Port Allocation Summary

| Port | Program | Service |
|------|---------|---------|
| `9000` | LIFF_RegistedSNRS / app2DB | Sensor registration LIFF / Mobile REST API |
| `9001` | LIFF_Customer | Customer management LIFF |
| `9433` | Webhook | Building A LINE Bot (main) |
| `9434` | Standard | Air quality standards LIFF |
| `9500` | WebhookSS | Sensor status notification bot |
| `3333` | (External — ImgSrv) | Chart image static file server |
| N/A | mqtt2DB | MQTT client (no HTTP server) |

> **⚠ Port Conflict Warning:** Both `LIFF_RegistedSNRS` and `app2DB` are configured to use port `9000`. These two programs should **not** run simultaneously. `app2DB` appears to be an older version of the registration API that has been superseded by the LIFF-based `LIFF_RegistedSNRS`.

---

## 12. Database Schema Reference

### 12.1 Core Tables

| Table | Description | Key Columns |
|-------|-------------|-------------|
| `registedsnrs` | Registered sensor devices | `sensorid`, `mac`, `stypeid`, `connid`, `powerid`, `locid`, `status` |
| `records` | Sensor measurement records | `sensorid`, `timestamp`, `value` |
| `locations` | Physical locations | `locid`, `bldno`, `floor`, `locDesc` |
| `subtype` | Sensor measurement types | `stypeid`, `Desc`, `unit`, `catid` |
| `connproto` | Connection protocols | `cpid`, `connDesc` |
| `customers` | LINE Bot notification recipients | `custid`, `custname`, `status`, `primarycontact`, `seccontact` |
| `category` | Sensor categories | `catid`, `catDesp` |

### 12.2 Database Views

| View | Description | Used By |
|------|-------------|---------|
| `View_Building7` | Joined view of Building 7 sensor data with metadata | Webhook (`sensorDataMan`) |
| `View_BuildingA1` | Joined view of Building A sensor data with metadata | Webhook (`sensorDataMan_TVOC`, `viewTrigger`, `AQIAlert`) |

### 12.3 Database Triggers / Notifications

| Event Channel | Fired When | Listener |
|---------------|-----------|----------|
| `regstatus_event` | Sensor enabled/disabled in `registedsnrs` | WebhookSS, LIFF_Customer, LIFF_RegistedSNRS |
| `new_testevent` | New sensor registered | mqtt2DB |

### 12.4 Constraints

| Constraint | Table | Description |
|-----------|-------|-------------|
| `check_unique` | `registedsnrs` | Prevents duplicate sensor registrations (used in UPSERT logic) |

---

> **Document generated:** 2026-08-20
>
> **Source directory:** `repos/API_SRV`
