// AseGurala · Firmware de referencia para el relé del biométrico ZKTeco MB10-VL
//
// Protocolo serial (9600 baudios, una orden por línea terminada en \n):
//   PRUEBA          -> responde OK
//   INICIAR_CLASE   -> activa el relé (enciende el ZKTeco)  y responde CLASE_INICIADA
//   FINALIZAR_CLASE -> desactiva el relé (apaga el ZKTeco)  y responde CLASE_FINALIZADA
//
// Si ya tienen un sketch propio que respete este protocolo, pueden seguir usándolo.

const int PIN_RELE = 7;          // Pin digital conectado a IN del módulo relé
const bool RELE_ACTIVO_BAJO = true; // La mayoría de módulos relé se activan con LOW. Si el suyo es al revés, poner false.

void rele(bool encendido) {
  digitalWrite(PIN_RELE, (encendido ^ RELE_ACTIVO_BAJO) ? HIGH : LOW);
}

void setup() {
  pinMode(PIN_RELE, OUTPUT);
  rele(false);                   // Al arrancar, el biométrico queda apagado
  Serial.begin(9600);
}

void loop() {
  if (!Serial.available()) return;

  String orden = Serial.readStringUntil('\n');
  orden.trim();

  if (orden == "PRUEBA") {
    Serial.println("OK");
  } else if (orden == "INICIAR_CLASE") {
    rele(true);
    Serial.println("CLASE_INICIADA");
  } else if (orden == "FINALIZAR_CLASE") {
    rele(false);
    Serial.println("CLASE_FINALIZADA");
  } else if (orden.length() > 0) {
    Serial.println("ERROR");
  }
}
