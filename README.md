# FLORIX: Autonomous IoT Plant-Care Robot

FLORIX is a small four-wheel-drive robot that checks the soil moisture of a plant and waters it **only when it is needed**. You control it from a web app, and it reports everything back in real time.

![FLORIX robot beside a plant pot with a QR code](images/6.jpeg)

*FLORIX beside a plant pot. The QR code on the pot tells the robot which plant it is.*

## Contents

- [What FLORIX does](#what-florix-does)
- [Photos and screenshots](#photos-and-screenshots)
- [Project structure](#project-structure)
- [Hardware](#hardware)
- [Wiring](#wiring)
- [Website setup](#website-setup)
- [Firmware setup](#firmware-setup)
- [Data stored in Firebase](#data-stored-in-firebase)
- [Settings you can tune](#settings-you-can-tune)
- [Safety features](#safety-features)
- [Known limitations and future work](#known-limitations-and-future-work)
- [Team](#team)

## What FLORIX does

On a **Start patrol** request from the website, the robot:

1. drives towards the pot and stops at a safe distance (VL53L0X distance sensor),
2. reads the plant ID from the QR code on the pot (ESP32-CAM),
3. lowers a capacitive soil moisture sensor into the soil (SG90 servo),
4. compares the moisture with that plant's threshold,
5. waters in small doses with a pump, waiting for the water to soak in between doses,
6. reports moisture, watering history and its state to the website through Firebase.

### System overview

```mermaid
flowchart LR
  U["User<br/>phone or laptop"] <--> W["FLORIX web app<br/>React + Vite"]
  W <--> F[("Firebase<br/>Auth + Realtime Database")]
  F <--> R["ESP32 robot<br/>florix_main"]
  C["ESP32-CAM<br/>florix_cam"] -- "plant ID over serial" --> R
  R --> M["L298N + 4 wheel motors"]
  R --> P["Pump via MOSFET"]
  R --> S["Servo + soil sensor"]
  R --> D["VL53L0X distance sensor"]
```

### One patrol

```mermaid
flowchart TD
  A["Start patrol on the website"] --> B["Drive to the pot, stop at about 12 cm"]
  B --> C["Read the plant QR code"]
  C --> D["Lower the sensor, measure moisture"]
  D --> E{"Below the plant's threshold?"}
  E -- No --> H["Raise sensor, back away, go idle"]
  E -- Yes --> F["Water one dose"]
  F --> G["Wait 45 s for the water to soak in"]
  G --> D2["Measure again"]
  D2 --> E2{"Still dry and within the dose limits?"}
  E2 -- Yes --> F
  E2 -- No --> H
```

## Photos and screenshots

### The robot

![Side view of the FLORIX robot during watering and QR scan test](images/6.jpeg)

*Side view: FLORIX robot scanning the QR-tagged pot with the soil moisture sensor and water tube in action.*

![Front view of the FLORIX robot](images/7.jpeg)

*Front view: ESP32-CAM, VL53L0X distance sensor, capacitive soil moisture sensor and water tube.*

### The web app

![Login page](images/8.png)

*Login page: every user has their own account, and the plants and readings are private to it.*

![Dashboard](images/1.jpeg)

*Dashboard: number of plants, which ones need water, plants watered today and the robot status.*

![My Plants](images/2.jpeg)

*My Plants: every plant has an ID, a type and a moisture threshold.*

![QR Codes](images/3.jpeg)

*QR Codes: one code per plant. Print it and stick it on the pot where the ESP32-CAM can see it.*

![Live Monitoring](images/4.jpeg)

*Live Monitoring: current moisture, watering status, raw sensor values and the moisture history graph.*

![Robot Control](images/5.jpeg)

*Robot Control: start or stop a patrol and follow the current stage (moving, scanning QR, measuring, watering).*

## Project structure

The repository root is the website. The two sketches and the images sit next to it.

```
florix/
├── florix_main/
│   └── florix_main.ino          Robot firmware (ESP32 DevKit)
├── florix_cam/
│   └── florix_cam.ino           Camera firmware (ESP32-CAM)
├── images/                      Photos and screenshots used in this README
├── src/                         Website source code
│   ├── main.jsx
│   ├── App.jsx
│   ├── auth.jsx
│   ├── store.jsx
│   ├── firebase.js
│   ├── styles.css
│   ├── components/
│   │   └── ui.jsx
│   ├── data/
│   │   ├── plantCare.js
│   │   └── sample.js
│   └── pages/
│       ├── Login.jsx
│       ├── Dashboard.jsx
│       ├── Plants.jsx
│       ├── QRCodes.jsx
│       ├── Monitoring.jsx
│       ├── History.jsx
│       └── Robot.jsx
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── database.rules.json
├── plantCareConfig.seed.json
├── .env.example
├── .gitignore
└── README.md
```

### What each part is

**Firmware (the robot)**

| Path | What it is |
|---|---|
| `florix_main/florix_main.ino` | The robot's brain, running on the ESP32 DevKit. Drives the wheels, reads the distance and soil sensors, moves the servo, switches the pump, signs in to Firebase, receives Start and Stop requests, reports results, and serves a live phone page. |
| `florix_cam/florix_cam.ino` | Runs on the ESP32-CAM. Reads the plant QR code and sends it to the robot as `PLANT:P002`. Also serves a live camera page for aiming and focusing. |
| `images/` | The photos and screenshots shown in this README. |

**Website (`src/` and the files at the top level)**

| Path | What it is |
|---|---|
| `src/main.jsx` | Entry point that starts the React app. |
| `src/App.jsx` | Layout (sidebar) and navigation between the pages. |
| `src/auth.jsx` | Login state, using Firebase Authentication. |
| `src/store.jsx` | Reads and writes the data in Firebase (plants, live readings, history, robot) and sends Start and Stop requests. |
| `src/firebase.js` | Connects to Firebase using the values in `.env`. With an empty `.env` the app runs in demo mode. |
| `src/styles.css` | Styling for the whole app. |
| `src/components/ui.jsx` | Small shared interface pieces used by several pages. |
| `src/data/plantCare.js` | Default moisture threshold for each plant type (for example succulent 20%, foliage 40%, flowering 50%, vegetable 55%, fern 60%). |
| `src/data/sample.js` | Demo data shown when Firebase is not configured. |
| `src/pages/Login.jsx` | Sign in and register. |
| `src/pages/Dashboard.jsx` | Overview: plants, which need water, and the robot status. |
| `src/pages/Plants.jsx` | **My Plants**: add, edit and delete plants. |
| `src/pages/QRCodes.jsx` | **QR Codes**: one printable code per plant. |
| `src/pages/Monitoring.jsx` | **Live Monitoring**: current moisture and the history graph. |
| `src/pages/History.jsx` | **Watering History**: every watering event. |
| `src/pages/Robot.jsx` | **Robot Control**: Start and Stop and the current stage. |
| `index.html` | The single page the app loads into. |
| `package.json`, `package-lock.json` | The list of dependencies and the run commands. |
| `vite.config.js` | Settings for the Vite build tool. |
| `database.rules.json` | Firebase security rules: each user can read and write only their own data. |
| `plantCareConfig.seed.json` | The default thresholds in a form that can be imported into Firebase to override the built-in ones. |
| `.env.example` | Template for the Firebase settings. Copy it to `.env`. |
| `.gitignore` | Keeps `.env`, `node_modules` and build output out of the repository. |

**Not uploaded to GitHub:** `.env` (your Firebase keys) and `node_modules/` (recreated by `npm install`).

## Hardware

| Part | Role |
|---|---|
| ESP32 DevKit (WROOM-32) | Main controller |
| ESP32-CAM (AI Thinker) with MB programming base | Reads the plant QR code and gives a live camera view |
| Capacitive Soil Moisture Sensor V2.0 | Soil moisture |
| VL53L0X | Distance to the pot |
| SG90 servo | Lowers and raises the soil sensor |
| L298N motor driver and 4WD chassis | Wheels |
| 6 V mini water pump and IRLZ44N MOSFET | Watering |
| 2 x 18650 cells (2S) and a power switch | Wheel motor power |
| USB power bank | ESP32, camera, servo and pump power |
| Silicone tube and a water container | Carry the water to the plant |

## Wiring

### Pin map (ESP32 DevKit)

| Function | Pin |
|---|---|
| Soil sensor (analog, ADC1) | D34 |
| VL53L0X SDA / SCL | D21 / D22 |
| Servo signal | D18 |
| Pump MOSFET gate | D23 |
| L298N ENA, IN1, IN2 | D25, D26, D27 |
| L298N ENB, IN3, IN4 | D33, RX2 (GPIO16), TX2 (GPIO17) |
| ESP32-CAM U0T (plant ID in) | D35 |

### Power

- The **L298N** (wheels) runs from the 2S battery through a switch on the battery's positive wire.
- The **ESP32, camera, servo and pump** run from the power bank. The pump and servo take 5 V from the DevKit's VIN pin.
- Sensors take 3.3 V from the DevKit's 3V3 pin.
- All grounds are joined.
- The pump is switched by the IRLZ44N MOSFET (gate on D23, drain to the pump, source to ground).

### ESP32-CAM on the robot

After uploading the camera sketch, take the camera off its programming base and wire three pins: **5V** to the 5 V rail, **GND** to ground, and **U0T** to D35 on the DevKit. Do not connect IO0 to ground.

## Website setup

You need Node.js installed.

```
npm install
copy .env.example .env      (Windows)     or:  cp .env.example .env
npm run dev
```

Open the address it prints, usually `http://localhost:5173`.

### Firebase

1. Create a Firebase project and add a **Web app**.
2. Enable **Authentication** with the Email/Password method.
3. Create a **Realtime Database** and publish the rules from `database.rules.json`.
4. Copy the web app settings into `.env` (see `.env.example` for the names).
5. Optional: import `plantCareConfig.seed.json` into a root node called `plantCareConfig` to override the built-in thresholds.

With an empty `.env` the site runs in **demo mode** with sample data.

### First use

1. Register on the website.
2. Add a plant in **My Plants**. It gets an ID such as `P002`.
3. Print its code from **QR Codes** and stick it on the pot.

## Firmware setup

Use the Arduino IDE with the ESP32 board package. Libraries: **ArduinoJson (version 7)**, **ESP32Servo**, **Adafruit VL53L0X** and **ESP32QRCodeReader**.

### 1. Camera (`florix_cam`)

1. Set the Wi-Fi name and password (2.4 GHz only).
2. Board: **AI Thinker ESP32-CAM**, partition scheme **Huge APP (3MB No OTA)**.
3. Upload through the MB programming base. If it stalls on "Connecting", hold IO0, tap RST, then release IO0.
4. Serial Monitor (115200) prints the camera's IP. Open it on a phone to see the live view.
5. If the picture is mirrored or upside down, change `CAM_HMIRROR` or `CAM_VFLIP`. Turn the lens focus ring until the QR code is sharp.

### 2. Robot (`florix_main`)

Fill in the settings at the top of the file:

| Setting | Value |
|---|---|
| `WIFI_SSID`, `WIFI_PASSWORD` | Your 2.4 GHz Wi-Fi |
| `FB_API_KEY`, `FB_DB_URL` | From the website's `.env` |
| `FB_EMAIL`, `FB_PASSWORD` | The account you use on the website. The robot signs in as you. |
| `DEFAULT_PLANT_ID` | A plant that exists on the website, used if the QR code cannot be read |
| `CAM_IP` | The camera's IP, so the robot page can show its picture |

Board: **ESP32 Dev Module**. After upload, Serial Monitor prints "FLORIX ready" and the address of the robot's live page. If the compiler cannot find `WebServer.h`, set `ENABLE_LIVE_PAGE` to `0`.

**Never commit real passwords or keys.** The sketches in this repository contain placeholders only.

## Data stored in Firebase

Everything is stored under `users/<your user id>/`.

| Path | Content |
|---|---|
| `plants/<id>` | Name, type, threshold |
| `live/<id>` | Moisture, watering status, last checked, raw sensor values |
| `moistureHistory/<id>/...` | Moisture readings over time |
| `wateringHistory/...` | Each watering: plant, time, moisture before and after, pump seconds, result |
| `robot` | Start and Stop request, acknowledgement, patrol state, activity, current plant, online and last seen |

The website only **asks** for a Start or Stop. The robot decides locally when and how long to water.

## Settings you can tune

In `florix_main.ino`:

| Setting | Default | Meaning |
|---|---|---|
| `DRIVE_SPEED` | 110 | Wheel speed (0 to 255). Raise by 10 if the robot stalls, lower if it is too fast. |
| `STOP_DIST_MM` | 120 | How far from the pot the robot stops |
| `DRIVE_TIMEOUT_MS` | 12000 | The robot stops if it finds no pot in this time |
| `SERVO_UP`, `SERVO_DOWN` | 20, 100 | Sensor arm angles |
| `SOIL_DRY_RAW`, `SOIL_WET_RAW` | 3320, 1490 | Calibration readings for 0% and 100% moisture |
| `DOSE_MS` | 3000 | Pump time per dose |
| `SOAK_MS` | 45000 | Wait between doses |
| `MAX_DOSES_PER_VISIT`, `MAX_DOSES_PER_HOUR` | 3, 6 | Watering limits |
| `QR_TIMEOUT_MS` | 8000 | How long to wait for a QR code |

The moisture calibration depends on your soil and sensor, so measure your own dry and wet readings.

## Safety features

- The pump is forced off at start-up.
- Limits on watering doses per visit and per hour.
- Old, unacknowledged Start requests are ignored when the robot powers on.
- A time limit when no pot is found, and a sanity check on the soil sensor reading.
- A power switch on the wheel motor supply.

## Known limitations and future work

- One pot per patrol, approached in a straight line.
- A Stop request is checked only when the robot is stopped, not while it is driving.
- The calibration must be redone for a different soil.
- Needs a 2.4 GHz Wi-Fi network.
- Ideas: an OLED status display, navigation between several pots, a water-level sensor for the tank, battery monitoring, notifications, and sending the camera address to the robot automatically.
