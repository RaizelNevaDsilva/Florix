/*
  FLORIX main robot sketch (ESP32 DevKit)
  Works with the FLORIX website (Firebase Realtime Database).

  What it does
    1. Waits for "Start patrol" from the website.
    2. Drives to the pot and stops (VL53L0X distance sensor).
    3. Reads the plant ID from the ESP32-CAM QR scanner (falls back to DEFAULT_PLANT_ID).
    4. Lowers the soil sensor, measures moisture, compares with the plant's threshold.
    5. Waters if the soil is too dry (with safety limits), re-checks after soaking.
    6. Reports everything to the website, backs away, goes idle.

  Live camera view: the ESP32-CAM (florix_cam.ino) serves the picture itself and keeps
  streaming while the robot drives. It also sends its address over the same wire as the
  QR code, and this sketch prints it in the Serial Monitor as "Camera view: http://...".
  Open that link on your phone (same WiFi) to see what the robot sees.

  Libraries to install (Library Manager): ArduinoJson (version 7), ESP32Servo,
  Adafruit VL53L0X.
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <ESP32Servo.h>
#include "Adafruit_VL53L0X.h"
#include <sys/time.h>

// ======================= 1) YOUR SETTINGS =======================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";  // must be 2.4 GHz, same network as the ESP32-CAM
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Copy these two from the website's .env file
const char* FB_API_KEY = "PASTE_VITE_FIREBASE_API_KEY";
const char* FB_DB_URL  = "PASTE_VITE_FIREBASE_DATABASE_URL";  // https://xxxx-default-rtdb....firebaseio.com

// The SAME account you log in with on the website (the robot signs in as you)
const char* FB_EMAIL    = "YOUR_WEBSITE_EMAIL";
const char* FB_PASSWORD = "YOUR_WEBSITE_PASSWORD";

// Used when the QR code cannot be read. Must be a plant that exists on the website.
const char* DEFAULT_PLANT_ID = "P001";

// ======================= 2) PINS =======================
#define ENA 25
#define IN1 26
#define IN2 27
#define ENB 33
#define IN3 16
#define IN4 17
#define SOIL_PIN   34   // ADC1 pin, keeps working with WiFi on
#define PUMP_PIN   23   // MOSFET gate
#define SERVO_PIN  18
#define SDA_PIN    21
#define SCL_PIN    22
#define QR_RX_PIN  35   // ESP32-CAM U0T wire goes here

// ======================= 3) TUNING =======================
const int  FWD = 1;                       // set to -1 if the robot drives backward
const int  DRIVE_SPEED = 150;             // 0-255
const int  LEFT_TRIM = 0;                 // add to the slower side if the robot veers
const int  RIGHT_TRIM = 0;
const int  STOP_DIST_MM = 120;            // stop this far from the pot
const unsigned long DRIVE_TIMEOUT_MS = 12000;   // give up if no pot is found
const bool ALLOW_BLIND_DRIVE = true;      // if the VL53L0X is missing, drive for a fixed time
const unsigned long BLIND_DRIVE_MS = 3000;
const unsigned long BACK_MS = 2000;       // reverse time at the end

const int SERVO_UP = 20;                  // soil sensor raised
const int SERVO_DOWN = 100;               // soil sensor in the soil

const int SOIL_DRY_RAW = 4500;            // your calibration: 0 %
const int SOIL_WET_RAW = 1490;            // your calibration: 100 %

const unsigned long DOSE_MS = 3000;       // pump run time per dose
const unsigned long SOAK_MS = 45000;      // wait for water to soak in
const int MAX_DOSES_PER_VISIT = 3;
const int MAX_DOSES_PER_HOUR  = 6;
const unsigned long QR_TIMEOUT_MS = 15000;

// ======================= GLOBALS =======================
Adafruit_VL53L0X lox;
Servo soilServo;
bool useDistance = true;

WiFiClientSecure secureClient;
String idToken, uid, base;
unsigned long tokenTime = 0;
unsigned long hourStart = 0, lastPoll = 0, lastBeat = 0;
int hourDoses = 0;
String camIp = "PASTE_CAMERA_IP";          // address of the ESP32-CAM, sent over the serial wire

// ======================= TIME =======================
uint64_t nowMs() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return (uint64_t)tv.tv_sec * 1000ULL + tv.tv_usec / 1000;
}
String msStr() {
  char b[24];
  snprintf(b, sizeof(b), "%llu", (unsigned long long)nowMs());
  return String(b);
}
String fmtNum(double v) {
  char b[32];
  snprintf(b, sizeof(b), "%.0f", v);
  return String(b);
}

// ======================= MOTORS =======================
void setLeft(int dir, int speed) {
  dir *= FWD;
  digitalWrite(IN1, dir > 0);
  digitalWrite(IN2, dir < 0);
  analogWrite(ENA, dir == 0 ? 0 : constrain(speed, 0, 255));
}
void setRight(int dir, int speed) {
  dir *= FWD;
  digitalWrite(IN3, dir > 0);
  digitalWrite(IN4, dir < 0);
  analogWrite(ENB, dir == 0 ? 0 : constrain(speed, 0, 255));
}
void forward()  { setLeft(1, DRIVE_SPEED + LEFT_TRIM);  setRight(1, DRIVE_SPEED + RIGHT_TRIM); }
void backward() { setLeft(-1, DRIVE_SPEED + LEFT_TRIM); setRight(-1, DRIVE_SPEED + RIGHT_TRIM); }
void stopMotors() { setLeft(0, 0); setRight(0, 0); }

void pumpOn()  { digitalWrite(PUMP_PIN, HIGH); }
void pumpOff() { digitalWrite(PUMP_PIN, LOW); }

// ======================= SENSORS =======================
int readDistance() {  // median of 3 readings, 9999 = nothing seen
  int v[3];
  for (int i = 0; i < 3; i++) {
    VL53L0X_RangingMeasurementData_t m;
    lox.rangingTest(&m, false);
    v[i] = (m.RangeStatus != 4 && m.RangeMilliMeter < 1200) ? m.RangeMilliMeter : 9999;
    delay(10);
  }
  return max(min(v[0], v[1]), min(max(v[0], v[1]), v[2]));
}
int readSoilRaw() {
  long sum = 0;
  for (int i = 0; i < 20; i++) { sum += analogRead(SOIL_PIN); delay(5); }
  return sum / 20;
}
int rawToPercent(int raw) {
  return constrain(map(raw, SOIL_DRY_RAW, SOIL_WET_RAW, 0, 100), 0, 100);
}
bool soilValid(int raw) { return raw > 500 && raw < 3900; }  // catches a disconnected sensor

// ======================= QR (from the ESP32-CAM) =======================
bool validId(const String& s) {
  if (s.length() < 2 || s[0] != 'P') return false;
  for (unsigned i = 1; i < s.length(); i++) if (!isDigit(s[i])) return false;
  return true;
}
String readQR(unsigned long timeoutMs) {
  while (Serial2.available()) Serial2.read();   // throw away old data
  unsigned long t0 = millis();
  String line;
  while (millis() - t0 < timeoutMs) {
    while (Serial2.available()) {
      char ch = Serial2.read();
      if (ch == '\n') {
        line.trim();
        if (line.startsWith("PLANT:")) {
          String id = line.substring(6);
          id.trim();
          if (validId(id)) return id;
        }
        line = "";
      } else if (ch != '\r' && line.length() < 40) {
        line += ch;
      }
    }
    delay(5);
  }
  return "";
}

// Listens to the ESP32-CAM while the robot is idle and remembers its address ("IP:x.x.x.x").
void pollCam() {
  static String line;
  while (Serial2.available()) {
    char ch = Serial2.read();
    if (ch == '\n') {
      line.trim();
      if (line.startsWith("IP:")) {
        String ip = line.substring(3);
        ip.trim();
        if (ip.length() >= 7 && ip.length() <= 15 && ip != camIp) {
          camIp = ip;
          Serial.printf("Camera view: http://%s\n", camIp.c_str());
        }
      }
      line = "";
    } else if (ch != '\r' && line.length() < 40) {
      line += ch;
    }
  }
}

// ======================= FIREBASE (REST) =======================
bool signIn() {
  HTTPClient http;
  String url = String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FB_API_KEY;
  if (!http.begin(secureClient, url)) return false;
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(10000);
  JsonDocument req;
  req["email"] = FB_EMAIL;
  req["password"] = FB_PASSWORD;
  req["returnSecureToken"] = true;
  String body;
  serializeJson(req, body);
  int code = http.POST(body);
  String resp = http.getString();
  http.end();
  if (code != 200) {
    Serial.printf("Sign-in failed (%d): %s\n", code, resp.c_str());
    return false;
  }
  JsonDocument doc;
  if (deserializeJson(doc, resp)) return false;
  idToken = doc["idToken"].as<String>();
  uid = doc["localId"].as<String>();
  base = "users/" + uid + "/";
  tokenTime = millis();
  Serial.println("Signed in to Firebase");
  return true;
}

String dbUrl(const String& path, bool silent) {
  String u = FB_DB_URL;
  if (u.endsWith("/")) u.remove(u.length() - 1);
  u += "/" + base + path + ".json?auth=" + idToken;
  if (silent) u += "&print=silent";
  return u;
}

// method: "GET", "PUT", "PATCH", "POST". Returns the HTTP code (or -1).
int dbCall(const char* method, const String& path, const String& body, String& out, bool silent) {
  for (int attempt = 0; attempt < 2; attempt++) {
    if (idToken.length() == 0 || millis() - tokenTime > 50UL * 60UL * 1000UL) {
      if (!signIn()) return -1;
    }
    HTTPClient http;
    http.setTimeout(8000);
    if (!http.begin(secureClient, dbUrl(path, silent))) return -1;
    http.addHeader("Content-Type", "application/json");
    int code;
    if (strcmp(method, "GET") == 0) code = http.GET();
    else code = http.sendRequest(method, body);
    out = http.getString();
    http.end();
    if (code == 401) { idToken = ""; continue; }   // token expired, sign in again
    return code;
  }
  return 401;
}
bool okCode(int c) { return c >= 200 && c < 300; }

bool dbPatch(const String& path, const String& json) {
  String o;
  return okCode(dbCall("PATCH", path, json, o, true));
}
bool dbPush(const String& path, const String& json) {
  String o;
  return okCode(dbCall("POST", path, json, o, true));
}

// ======================= WEBSITE DATA =======================
void setActivity(const char* act, const String& plant, bool patrolActive) {
  String j = String("{\"online\":true,\"activity\":\"") + act +
             "\",\"currentPlant\":\"" + plant +
             "\",\"patrolActive\":" + (patrolActive ? "true" : "false") +
             ",\"lastSeen\":" + msStr() + "}";
  dbPatch("robot", j);
}
void heartbeat() {
  dbPatch("robot", String("{\"online\":true,\"lastSeen\":") + msStr() + "}");
}
void publishLive(const String& id, int raw, int pct, const char* status) {
  float v = raw * 3.3f / 4095.0f;
  String j = String("{\"moisture\":") + pct +
             ",\"wateringStatus\":\"" + status +
             "\",\"lastChecked\":" + msStr() +
             ",\"sensor\":{\"rawADC\":" + raw + ",\"voltage\":" + String(v, 2) + "}}";
  dbPatch("live/" + id, j);
}
void pushMoistureHistory(const String& id, int pct) {
  dbPush("moistureHistory/" + id, String("{\"ts\":") + msStr() + ",\"moisture\":" + pct + "}");
}
void pushWateringHistory(const String& id, int before, int after, unsigned long pumpMs, const char* result) {
  String j = String("{\"plantId\":\"") + id + "\",\"timestamp\":" + msStr() +
             ",\"before\":" + before + ",\"after\":" + after +
             ",\"durationSec\":" + (pumpMs + 500) / 1000 +
             ",\"result\":\"" + result + "\"}";
  dbPush("wateringHistory", j);
}

// Reads robot/command and robot/ack.
bool readCommand(String& action, double& requestedAt, double& ack) {
  String out;
  int c = dbCall("GET", "robot", "", out, false);
  if (c != 200 || out == "null") return false;
  JsonDocument d;
  if (deserializeJson(d, out)) return false;
  action = d["command"]["action"] | "";
  requestedAt = d["command"]["requestedAt"].as<double>();
  ack = d["ack"].as<double>();
  return true;
}
// Returns 1 = new Start, -1 = new Stop, 0 = nothing new. A new command is acknowledged.
int checkCommand() {
  String action;
  double req = 0, ack = 0;
  if (!readCommand(action, req, ack)) return 0;
  if (action.length() == 0 || req == ack) return 0;
  Serial.printf("New command: %s\n", action.c_str());
  dbPatch("robot", String("{\"ack\":") + fmtNum(req) + "}");
  if (action == "start") return 1;
  if (action == "stop") return -1;
  return 0;
}
// At power-on, ignore any old unacknowledged command so the robot never starts by itself.
void ignoreOldCommand() {
  String action;
  double req = 0, ack = 0;
  if (readCommand(action, req, ack) && action.length() && req != ack) {
    Serial.println("Ignoring an old command from before power-on");
    dbPatch("robot", String("{\"ack\":") + fmtNum(req) + "}");
  }
}

// ======================= PATROL =======================
void finishPatrol(bool backAway) {
  pumpOff();
  stopMotors();
  soilServo.write(SERVO_UP);
  delay(600);
  if (backAway) { backward(); delay(BACK_MS); stopMotors(); }
  setActivity("idle", "", false);
  Serial.println("=== Patrol finished ===");
}

bool driveToPot() {
  if (!useDistance) {
    if (!ALLOW_BLIND_DRIVE) return false;
    forward(); delay(BLIND_DRIVE_MS); stopMotors();
    return true;
  }
  unsigned long t0 = millis();
  int near = 0;
  while (millis() - t0 < DRIVE_TIMEOUT_MS) {
    int d = readDistance();
    Serial.printf("Distance: %d mm\n", d);
    if (d <= STOP_DIST_MM) {
      if (++near >= 2) { stopMotors(); return true; }
    } else {
      near = 0;
    }
    forward();
    delay(30);
  }
  stopMotors();
  return false;
}

// Waits for the water to soak in. Returns false if a Stop request arrives.
bool waitSoak() {
  unsigned long t0 = millis(), lastCheck = millis();
  while (millis() - t0 < SOAK_MS) {
    delay(200);
    if (millis() - lastCheck > 8000) {
      lastCheck = millis();
      if (checkCommand() == -1) return false;
    }
  }
  return true;
}

void runPatrol() {
  Serial.println("=== Patrol started ===");
  setActivity("moving", "", true);

  if (!driveToPot()) {
    Serial.println("No pot found -> stopping");
    finishPatrol(false);
    return;
  }

  setActivity("scanning", "", true);
  unsigned long qrStart = millis();
  String id = readQR(QR_TIMEOUT_MS);
  if (id == "") {
    Serial.printf("QR not read -> using %s\n", DEFAULT_PLANT_ID);
    id = DEFAULT_PLANT_ID;
  } else {
    Serial.printf("QR read: %s (after %.1f s)\n", id.c_str(), (millis() - qrStart) / 1000.0);
  }

  String out;
  int c = dbCall("GET", "plants/" + id + "/threshold", "", out, false);
  if (c != 200 || out == "null") {
    Serial.printf("Plant %s is not on the website -> stopping\n", id.c_str());
    finishPatrol(true);
    return;
  }
  float threshold = out.toFloat();

  setActivity("measuring", id, true);
  soilServo.write(SERVO_DOWN);
  delay(1500);
  int raw = readSoilRaw();
  if (!soilValid(raw)) {
    Serial.printf("Soil sensor reading looks wrong (%d) -> not watering\n", raw);
    finishPatrol(true);
    return;
  }
  int before = rawToPercent(raw);
  int current = before;
  Serial.printf("Moisture %d%% (threshold %.0f%%)\n", before, threshold);
  publishLive(id, raw, before, "idle");
  pushMoistureHistory(id, before);

  int doses = 0;
  unsigned long pumpMs = 0;
  bool stopped = false;

  while (current < threshold && doses < MAX_DOSES_PER_VISIT && hourDoses < MAX_DOSES_PER_HOUR) {
    setActivity("watering", id, true);
    dbPatch("live/" + id, "{\"wateringStatus\":\"watering\"}");
    Serial.println("Watering");
    pumpOn(); delay(DOSE_MS); pumpOff();
    doses++; hourDoses++; pumpMs += DOSE_MS;

    if (!waitSoak()) { stopped = true; break; }

    setActivity("measuring", id, true);
    raw = readSoilRaw();
    if (!soilValid(raw)) break;
    current = rawToPercent(raw);
    Serial.printf("After watering: %d%%\n", current);
    publishLive(id, raw, current, "watered");
    pushMoistureHistory(id, current);
  }

  if (doses > 0) {
    const char* result = current >= threshold ? "success" : (current > before ? "partial" : "failed");
    pushWateringHistory(id, before, current, pumpMs, result);
    Serial.printf("Watering result: %s\n", result);
  } else {
    Serial.println("Soil is moist enough, no watering needed");
  }
  if (stopped) Serial.println("Stopped from the website");
  finishPatrol(true);
}

// ======================= SETUP / LOOP =======================
void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("WiFi connecting");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    if (millis() - t0 > 30000) { Serial.println("\nWiFi failed, restarting"); ESP.restart(); }
  }
  Serial.println("\nWiFi connected");
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);

  int outs[] = {ENA, IN1, IN2, ENB, IN3, IN4, PUMP_PIN};
  for (int p : outs) pinMode(p, OUTPUT);
  stopMotors();
  pumpOff();

  ESP32PWM::allocateTimer(0);
  soilServo.setPeriodHertz(50);
  soilServo.attach(SERVO_PIN, 500, 2400);
  soilServo.write(SERVO_UP);

  Wire.begin(SDA_PIN, SCL_PIN);
  if (!lox.begin()) {
    Serial.println("VL53L0X not found -> blind driving will be used");
    useDistance = false;
  }

  Serial2.begin(115200, SERIAL_8N1, QR_RX_PIN, -1);

  connectWiFi();
  secureClient.setInsecure();   // skips certificate checks (fine for a student project)

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  Serial.print("Syncing time");
  unsigned long t0 = millis();
  while (time(nullptr) < 1700000000 && millis() - t0 < 20000) { delay(500); Serial.print("."); }
  Serial.println();

  if (!signIn()) Serial.println("Could not sign in. Check the email, password and API key.");
  ignoreOldCommand();
  setActivity("idle", "", false);

  hourStart = millis();
  Serial.println("FLORIX ready. Waiting for Start from the website.");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) { WiFi.reconnect(); delay(2000); return; }

  if (millis() - hourStart > 3600000UL) { hourStart = millis(); hourDoses = 0; }

  pollCam();

  if (millis() - lastPoll > 4000) {
    lastPoll = millis();
    int cmd = checkCommand();
    if (cmd == 1) {
      runPatrol();
      lastPoll = millis();
    } else if (cmd == -1) {
      setActivity("idle", "", false);
    }
  }

  if (millis() - lastBeat > 15000) {
    lastBeat = millis();
    heartbeat();
    if (camIp.length()) Serial.printf("Camera view: http://%s\n", camIp.c_str());
  }
  delay(50);
}