/*
  FLORIX camera sketch (ESP32-CAM, AI Thinker)  -  QR reader + live view

  1) Reads the QR code on the pot (it contains only the plant ID, e.g. P001)
     and sends it to the main ESP32 as a line like:  PLANT:P001
  2) Serves a small web page so you can see what the camera sees on your phone.
     The picture is grayscale on purpose: it is exactly what the QR reader sees.

  Library to install (Library Manager): ESP32QRCodeReader (by Alvaro Viebrantz)
  Board: AI Thinker ESP32-CAM, Partition Scheme: Huge APP (3MB No OTA)

  Wiring to the main ESP32 (after uploading, take the camera off its base):
    ESP32-CAM U0T  ->  main ESP32 D35
    ESP32-CAM GND  ->  main ESP32 GND
    ESP32-CAM 5V   ->  5 V rail (main ESP32 VIN)

  How to view: open Serial Monitor at 115200, press RST, and note the IP address.
  Open  http://<that IP>  on a phone or laptop that is on the same WiFi.
  If WiFi cannot connect, the camera makes its own network:
    name FLORIX-CAM, password florix1234, page at http://192.168.4.1
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include "esp_camera.h"
#include "img_converters.h"
#include <ESP32QRCodeReader.h>

// ======================= YOUR SETTINGS =======================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";       // must be 2.4 GHz
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Picture orientation. The QR reader can only read an un-mirrored picture.
// If text in the picture looks backwards, flip CAM_HMIRROR. If it is upside down, flip CAM_VFLIP.
const int CAM_HMIRROR = 0;   // 1 = mirror left/right, 0 = off
const int CAM_VFLIP   = 1;   // 1 = flip top/bottom, 0 = off

// ======================= GLOBALS =======================
ESP32QRCodeReader reader(CAMERA_MODEL_AI_THINKER);
WebServer server(80);

char lastQr[32] = "";
unsigned long lastQrMs = 0;

// ======================= QR TASK =======================
void onQrCodeTask(void *pvParameters) {
  struct QRCodeData qrCodeData;
  while (true) {
    if (reader.receiveQrCode(&qrCodeData, 100)) {
      if (qrCodeData.valid) {
        // Line for the main ESP32
        Serial.print("PLANT:");
        Serial.println((const char *)qrCodeData.payload);
        // Remember it for the web page
        strncpy(lastQr, (const char *)qrCodeData.payload, sizeof(lastQr) - 1);
        lastQr[sizeof(lastQr) - 1] = 0;
        lastQrMs = millis();
      }
    }
    vTaskDelay(100 / portTICK_PERIOD_MS);
  }
}

// ======================= WEB PAGE =======================
const char PAGE[] PROGMEM = R"HTML(
<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FLORIX camera</title>
<style>
body{font-family:sans-serif;margin:12px;text-align:center}
img{width:100%;max-width:480px;border:1px solid #888}
</style></head><body>
<h3>FLORIX camera view</h3>
<img id="v" src="/jpg">
<p id="e" style="color:#c00;font-size:14px"></p>
<p>Last QR code: <b id="q">none yet</b></p>
<p style="font-size:13px;color:#666">This is what the QR reader sees.<br>
Fill about half the picture with the code and turn the lens focus ring until it is sharp.</p>
<script>
const v=document.getElementById('v'), q=document.getElementById('q'), e=document.getElementById('e');
function next(){ v.src='/jpg?t='+Date.now(); }
v.onload=function(){ e.textContent=''; setTimeout(next,150); };
v.onerror=function(){ e.textContent='No picture yet, retrying...'; setTimeout(next,1000); };
setInterval(function(){
  fetch('/status').then(function(r){return r.text();}).then(function(t){q.textContent=t;}).catch(function(){});
},1000);
</script></body></html>
)HTML";

void handleRoot() {
  server.send_P(200, "text/html", PAGE);
}

void handleStatus() {
  if (lastQr[0] == 0) {
    server.send(200, "text/plain", "none yet");
  } else {
    String s = String(lastQr) + " (" + String((millis() - lastQrMs) / 1000) + " s ago)";
    server.send(200, "text/plain", s);
  }
}

void handleJpg() {
  camera_fb_t *fb = nullptr;
  for (int i = 0; i < 3 && !fb; i++) fb = esp_camera_fb_get();   // the QR reader may be holding the camera
  if (!fb) {
    server.send(503, "text/plain", "camera busy, no frame");
    return;
  }
  uint8_t *jpg = nullptr;
  size_t jpgLen = 0;
  bool mustFree = false;
  bool ok;
  if (fb->format == PIXFORMAT_JPEG) {
    jpg = fb->buf;
    jpgLen = fb->len;
    ok = true;
  } else {
    ok = fmt2jpg(fb->buf, fb->len, fb->width, fb->height, fb->format, 80, &jpg, &jpgLen);
    mustFree = true;
  }
  if (ok && jpg) {
    server.sendHeader("Cache-Control", "no-store");
    server.setContentLength(jpgLen);
    server.send(200, "image/jpeg", "");
    server.client().write(jpg, jpgLen);
  } else {
    server.send(500, "text/plain", "jpeg failed");
  }
  if (mustFree && jpg) free(jpg);
  esp_camera_fb_return(fb);
}

// ======================= WIFI =======================
void startWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("WiFi connecting");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
    if (MDNS.begin("florixcam")) Serial.println("Also try: http://florixcam.local");
  } else {
    WiFi.mode(WIFI_AP);
    WiFi.softAP("FLORIX-CAM", "florix1234");
    Serial.print("WiFi failed. Own network FLORIX-CAM started, IP: ");
    Serial.println(WiFi.softAPIP());
  }
}

// The web server runs in its own task with a higher priority than the QR reader,
// so the picture request can get a camera frame even while the QR reader is busy.
void webTask(void *pv) {
  while (true) {
    server.handleClient();
    vTaskDelay(2 / portTICK_PERIOD_MS);
  }
}

// ======================= SETUP / LOOP =======================
void setup() {
  Serial.begin(115200);

  reader.setup();      // starts the camera

  sensor_t *s = esp_camera_sensor_get();
  if (s) {
    s->set_hmirror(s, CAM_HMIRROR);
    s->set_vflip(s, CAM_VFLIP);
  }
  // reader.setDebug(true);   // only turn this on while testing, it floods the serial line
  reader.begin();
  xTaskCreate(onQrCodeTask, "onQrCode", 4 * 1024, NULL, 4, NULL);

  startWiFi();
  server.on("/", handleRoot);
  server.on("/jpg", handleJpg);
  server.on("/status", handleStatus);
  server.begin();
  xTaskCreate(webTask, "web", 12288, NULL, 10, NULL);
}

void loop() {
  delay(1000);   // everything runs in tasks
}