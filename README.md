# AseGurala · Control de asistencia con biométrico

Migración a **Next.js 16 + Supabase** del sistema Laravel [AseGurala](https://github.com/2602-DanielFR/AseGurala).
Sirve para controlar la asistencia de alumnos con un biométrico **ZKTeco MB10-VL** que se enciende y apaga mediante un relé conectado a un **Arduino**.

## Arquitectura

```
 Navegador (terminal / panel)        Supabase (nube)                PC del laboratorio
 ┌───────────────────────┐        ┌────────────────────┐        ┌─────────────────────────┐
 │ Next.js               │──API──▶│ Postgres + RLS     │◀──────▶│ agente/ (Node)          │
 │  /asistencia (kiosco) │        │ funciones:         │Realtime│  ├─ Arduino (USB, COM8) │──▶ relé
 │  /admin (panel)       │◀─Realtime (broadcast)──────────────────│  └─ ZKTeco (TCP 4370)  │
 └───────────────────────┘        └────────────────────┘        └─────────────────────────┘
```

1. El docente escanea su DNI en `/asistencia` y elige el curso.
2. Al presionar **Iniciar clase**, `iniciar_sesion()` crea la sesión (se habilita 10 minutos antes del inicio y hasta la hora de fin), precarga la lista con todos en "falta" y encola `INICIAR_CLASE`.
3. El **agente local** recibe el comando por Realtime y activa el relé del Arduino. Cuando el ZKTeco arranca, el agente se conecta, recibe cada huella **en tiempo real** y la registra con `registrar_marcacion()`. Como respaldo, cada 10 s también lee todas las marcaciones del equipo.
4. Con cada marcación, el agente avisa por Realtime y la tabla del kiosco se actualiza al instante. Además, el kiosco consulta el estado cada 3 s por si se pierde el aviso.
5. Al presionar **Finalizar clase**, el agente sincroniza las marcaciones pendientes y luego apaga el relé.

### Cambios respecto al sistema original

- **Seguridad**: las APIs del kiosco exigen un equipo habilitado (cookie firmada) o un administrador. RLS está activo en todas las tablas y las funciones de negocio solo se ejecutan con service role.
- **Marcaciones asignadas por matrícula**: una marcación va a la sesión del curso en el que el alumno está matriculado. Antes iba a "la última sesión iniciada", lo que mezclaba clases paralelas.
- **Los IDs desconocidos ya no crean alumnos solos**: quedan registrados en *Marcaciones* para que el administrador los revise.
- **Historial protegido**: no se puede borrar un curso, docente o alumno con historial de asistencia; se desactiva en su lugar.
- **Matrícula desde el panel** (antes solo era posible por seeder).
- **Reporte en PDF** listo para imprimir, y también en Excel real (.xlsx) en lugar de un HTML con extensión .xls.
- **Sin Python**: el agente usa `serialport` y `node-zklib`.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En el **SQL Editor**, ejecuta en este orden:
   - `supabase/migrations/20261207000000_esquema_inicial.sql`
   - `supabase/seed.sql` (datos de prueba: 3 docentes, 3 cursos, 41 alumnos matriculados en IoT con horario de 08:00 a 09:30 todos los días)
3. En **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**. Cualquier usuario autenticado es administrador.

### 2. App web

```powershell
copy .env.example .env.local   # completar las claves
npm install
npm run crear-admin -- admin@tu-dominio.edu.pe "una-contraseña-segura"
npm run dev
```

Entra a `http://localhost:3000/login`. Luego, en el **Dashboard**, usa **Habilitar como terminal** en el navegador que funcionará como kiosco.

### 3. Agente local (PC conectada al Arduino y en la red del ZKTeco)

```powershell
cd agente
copy .env.example .env         # SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, puerto COM, IP del ZKTeco
npm install
npm run probar-arduino         # debe responder: COMUNICACIÓN CORRECTA (OK)
npm run probar-biometrico      # con el ZKTeco encendido: lista usuarios y marcaciones
npm start
```

**Sin hardware**: `npm run simular` usa un Arduino y un ZKTeco simulados. Con una clase iniciada, escribe en la consola del agente el ID biométrico de un alumno (por ejemplo `5`) y presiona Enter: la marcación aparece en el kiosco.

> Importante: el **ID biométrico** de cada alumno en el panel (campo `codigo`) debe coincidir con el ID de usuario registrado en el ZKTeco. Si no coincide, el agente intenta emparejar por nombre.

## Guía para ejecutarlo con el hardware real

Esta guía es para quien monte el sistema en el laboratorio con el Arduino y el ZKTeco MB10-VL.

### Qué se necesita

- Una **PC con Windows** y **Node.js 20.6 o superior** ([nodejs.org](https://nodejs.org)). Es la PC del laboratorio: el Arduino va por USB y el ZKTeco en la misma red.
- **Arduino** (Uno, Nano o similar) con un **módulo relé** que corte la alimentación del ZKTeco.
- **ZKTeco MB10-VL** conectado por **cable de red** a la misma red que la PC.
- Las claves de Supabase. Pídeselas al administrador del proyecto; **no están en el repositorio**.

### Paso 1 · Cargar el firmware del Arduino

1. Conecta el módulo relé: `VCC → 5V`, `GND → GND`, `IN → pin 7`. El relé interrumpe el cable de alimentación del ZKTeco (usa los contactos **COM** y **NO**).
2. Abre `agente/arduino/asegurala_rele/asegurala_rele.ino` en el **Arduino IDE** y súbelo a la placa.
3. En el **Monitor Serie** (9600 baudios, fin de línea "Nueva línea") escribe `PRUEBA`. Debe responder `OK`. Con `INICIAR_CLASE` el relé debe hacer clic y el ZKTeco encender; con `FINALIZAR_CLASE` debe apagarse.
4. **Cierra el Monitor Serie** antes de seguir, porque el agente necesita el puerto libre.
5. Anota el puerto COM. Lo ves en *Herramientas → Puerto* o en el *Administrador de dispositivos → Puertos (COM y LPT)*.

> Si el relé funciona al revés (el ZKTeco se enciende al apagar la clase), cambia `RELE_ACTIVO_BAJO` a `false` en el sketch y vuelve a subirlo.

### Paso 2 · Configurar el ZKTeco MB10-VL

En el menú del equipo (*Menú → Comunicación / COMM*):

| Opción | Valor |
|---|---|
| Dirección IP | Una IP fija de la red del laboratorio (ej. `192.168.1.201`) |
| Máscara / Puerta de enlace | Las de su red |
| Puerto | `4370` |
| **Clave de comunicación (Comm Key)** | **`0`**. Con otra clave el agente no se conecta. |

Además:

- **Fecha y hora** (*Sistema → Fecha/Hora*): pon la **hora de Perú**. El sistema usa esa hora para decidir a qué clase pertenece cada marcación.
- **Usuarios**: registra a cada alumno con su **ID de usuario igual a su "ID biométrico"** del panel (columna *ID bio.*). En los datos de prueba, los alumnos van del `1` al `41`.

Comprueba la conexión desde la PC:

```powershell
ping 192.168.1.201
```

### Paso 3 · Configurar el agente

```powershell
cd agente
copy .env.example .env
notepad .env
```

Completa el archivo `.env`:

| Variable | Qué poner |
|---|---|
| `SUPABASE_URL` | URL del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave *service_role* (secreta, no compartirla ni subirla a Git) |
| `DISPOSITIVO_ID` | `lab-1` (ya existe en la base de datos) |
| `ARDUINO_PUERTO` | El COM del paso 1, por ejemplo `COM8` |
| `ZK_IP` | La IP del ZKTeco del paso 2 |
| `SIMULAR` | **`0`** (con `1` usa hardware simulado) |

Opcionales:

- `ZK_ARRANQUE_MS`: tiempo que espera tras encender el ZKTeco antes de conectarse. Por defecto es `12000`; súbelo si el equipo tarda más en arrancar.
- `ARDUINO_TIMEOUT_MS`: cuánto espera la respuesta del Arduino.

### Paso 4 · Probar cada pieza

```powershell
npm install
npm run probar-arduino
```

Debe mostrar **COMUNICACIÓN CORRECTA (OK)**.

Ahora enciende el ZKTeco a mano (por ejemplo, con `INICIAR_CLASE` desde el Monitor Serie, que luego debes cerrar) y ejecuta:

```powershell
npm run probar-biometrico
```

Debe listar los usuarios y las marcaciones guardadas en el equipo.

### Paso 5 · Poner en marcha

1. Inicia el agente y **déjalo abierto** durante las clases:
   ```powershell
   npm start
   ```
2. En el navegador del kiosco:
   - Entra a la app (`npm run dev` en la raíz del proyecto, o la URL donde esté publicada).
   - Inicia sesión como administrador.
   - En el **Dashboard**, pulsa **Habilitar como terminal**.
3. En el **Dashboard** del panel, la sección *Hardware del laboratorio* debe mostrar en verde 🟢 **Agente local** y **Arduino (relé)**.

### Paso 6 · Usarlo en clase

1. El docente escanea su DNI en `/asistencia` y elige el curso.
2. Pulsa **Iniciar clase**. Se habilita desde 10 minutos antes del horario hasta la hora de fin; el curso IoT es de 08:00 a 09:30. El relé enciende el ZKTeco y, en unos segundos, el indicador cambia a **ZKTeco en línea**.
3. Los alumnos marcan su huella y la tabla del kiosco se actualiza sola.
4. Pulsa **Finalizar clase**. El agente guarda las marcaciones pendientes y apaga el ZKTeco.
5. **Exportar PDF** abre el reporte listo para imprimir. **Excel** lo descarga en `.xlsx`.

### Problemas frecuentes

| Síntoma | Causa probable / solución |
|---|---|
| `No se pudo abrir COMx` | Puerto incorrecto en `.env`, o el Monitor Serie del Arduino IDE sigue abierto. |
| Arduino no responde `OK` | Firmware no cargado, o la velocidad no es 9600 baudios. |
| `ZKTeco sin conexión` | IP o red incorrecta, Comm Key distinta de `0`, o el equipo aún está arrancando (sube `ZK_ARRANQUE_MS`). |
| Marcaciones como **alumno no encontrado** (panel → *Marcaciones*) | El ID de usuario del ZKTeco no coincide con el *ID biométrico* del alumno en el panel. |
| Marcaciones como **sin sesión** | No hay una clase iniciada para ese alumno a esa hora, o el reloj del ZKTeco no está en hora de Perú. |
| "Estás fuera del horario permitido" | Solo se puede iniciar desde 10 minutos antes hasta la hora de fin del horario (ver *Horarios* en el panel). |
| "Esta clase ya fue finalizada hoy" | Cada horario admite una sola clase por día. |
| El kiosco muestra **Agente local desconectado** | `npm start` no está corriendo, o la PC no tiene internet. |

> **Compatibilidad**: el agente usa la librería `node-zklib` (protocolo ZK estándar, TCP 4370). Si con el MB10-VL `probar-biometrico` no lista datos aunque el `ping` funcione, revisa la Comm Key y el firmware del equipo y avisa para ajustar la integración.

## Estructura

| Ruta | Contenido |
|---|---|
| `supabase/migrations/` | Esquema, RLS y funciones `iniciar_sesion`, `finalizar_sesion`, `registrar_marcacion` |
| `supabase/seed.sql` | Datos de prueba |
| `src/app/asistencia/` | Terminal del docente (kiosco) |
| `src/app/admin/` | Panel: dashboard, docentes, cursos y matrícula, alumnos, horarios, marcaciones |
| `src/app/api/kiosco/` | API del kiosco (docente, padrón, iniciar/finalizar, estado de la sesión) |
| `src/app/api/reportes/asistencia/` | Reporte en PDF (por defecto) o Excel (`?formato=xlsx`) |
| `src/lib/` | Clientes de Supabase, autorización, consultas y utilidades de hora de Lima |
| `src/proxy.ts` | Refresca la sesión de Supabase y protege `/admin` |
| `agente/` | Agente local (Node): Arduino, ZKTeco y modo simulado |
| `agente/arduino/` | Firmware de referencia del Arduino (relé) |
