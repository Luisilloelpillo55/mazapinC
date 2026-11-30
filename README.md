# Mazapin Mobile

Aplicación móvil de Mazapin migrada a Expo y React Native. Incluye catálogo, búsqueda, favoritos, autenticación y registro, carrito, reservas, pedidos, administración de usuarios y productos, panel de proveedor, dashboard, búsqueda externa e integración con el servicio wearable.

## Requisitos

- Node.js y npm.
- El proyecto usa Expo SDK 58; para Android, Expo Go tambien debe ser compatible con SDK 58.
- El backend de Mazapin en ejecución. Consulta la sección «Iniciar todos los servicios» de esta guía.
- Expo Go para probar en un teléfono o emulador Android/iOS, o un simulador de iOS.

## Configurar la API

La app detecta automáticamente la dirección de red que Expo anuncia y la usa para conectarse al gateway en el puerto `4000`. En el emulador Android usa `http://10.0.2.2:4000/api`; en el simulador de iOS o Expo Web usa `http://localhost:4000/api`. Para que funcione, el gateway debe estar corriendo en la misma computadora que Expo y los dos dispositivos deben estar en la misma red local.

Normalmente no necesitas crear `.env.local`. Si la detección automática no funciona, o el backend corre en otra computadora, configura la dirección IPv4 de la computadora del backend:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.25:4000/api
```

En PowerShell, desde `C:\Users\Luis\Desktop\mazapin\mazapinC`:

```powershell
Copy-Item .env.example .env.local
ipconfig
```

Busca la dirección IPv4 del adaptador Wi-Fi y asigna `EXPO_PUBLIC_API_URL=http://<IPv4-de-la-PC>:4000/api` en `.env.local`. No uses `localhost` ni `10.0.2.2` en un teléfono físico. Si cambias `.env.local`, detén Expo y reinícialo para que lea la configuración. Permite conexiones entrantes al puerto `4000` en el Firewall de Windows si se solicita. Para un Android conectado por USB con ADB, también puedes ejecutar `adb reverse tcp:4000 tcp:4000`.

Si la app abre pero no presenta datos, comprueba primero en el navegador de la PC que `http://localhost:4000/api` responda. Los usuarios, pedidos y reportes requieren iniciar sesión; la lista de usuarios y los reportes solo están disponibles para una cuenta administradora. El backend necesita además conectarse a la base MySQL configurada en `backend/.env`.

## Ejecutar

Desde `C:\Users\Luis\Desktop\mazapin\mazapinC`:

```powershell
npm ci
npm start
```

Escanea el código QR con Expo Go. Para abrir en un emulador Android, presiona `a` en la terminal de Expo. Para iniciar directamente:

```powershell
npm run android
```

Si Expo tenía una caché o rutas generadas dañadas, inicia una vez con `npx expo start --clear`.

En Android/iOS, el token de sesión se guarda con Expo SecureStore; la app migra y elimina el token antiguo de AsyncStorage. En web, el token solo permanece en memoria y la sesión se recupera mediante la cookie de renovación `HttpOnly`; el perfil no se conserva localmente. El hash del PIN del wearable también queda solo en memoria y se elimina su valor persistido anterior. Productos y favoritos no sensibles continúan en caché local. Con conexión activa se actualizan inventario y carrito periódicamente; sin conexión se pueden consultar los productos guardados.

Las URLs HTTP indicadas arriba son solo para desarrollo local. En producción, configura `EXPO_PUBLIC_API_URL` con una URL HTTPS; la cookie de renovación solo se marca `Secure` cuando `NODE_ENV=production`. El wearable usa HTTP únicamente en compilaciones debug; para crear un release configura `MAZAPIN_RELEASE_API_BASE_URL` con el endpoint HTTPS del gateway. Su almacenamiento migra las credenciales anteriores a preferencias cifradas respaldadas por Android Keystore y deshabilita la copia de seguridad automática.

## Asistente de ayuda

La burbuja flotante «?» se muestra en todas las pantallas. Abre un chat de ayuda rápida con accesos a catálogo, cuenta, carrito y contacto. Sus respuestas se generan localmente según el catálogo, la sesión, el carrito y la conectividad que la app ya conoce; no envía las preguntas a un proveedor de IA ni sustituye soporte humano. El historial dura mientras la app permanezca abierta.

## Verificaciones

```powershell
npx tsc --noEmit
npm run lint
npx expo-doctor
```

## Pruebas de demostración

- Administrador: `admin@mazapin.com` / `admin123`
- Proveedor: `proveedor@mazapin.com` / `proveedor123`
- Cliente: `cliente@mazapin.com` / `cliente123`

El formulario de contacto abre el menú nativo para compartir. El backend actual no incluye un endpoint para enviar solicitudes de soporte.

## Iniciar todos los servicios en Windows

En una terminal PowerShell, desde la raíz `C:\Users\Luis\Desktop\mazapin\mazapinC`, instala las dependencias una vez:

```powershell
npm ci
npm ci --prefix web
npm ci --prefix backend\api-gateway
npm ci --prefix backend\users-service
npm ci --prefix backend\products-service
npm ci --prefix backend\wearable-service
Copy-Item backend\.env.example backend\.env
```

Inicia XAMPP/MySQL y carga el esquema si todavía no lo importaste. Con la instalación predeterminada de XAMPP:

```powershell
Get-Content .\backend\schema.sql | & 'C:\xampp\mysql\bin\mysql.exe' -u root
```

Si MySQL tiene contraseña, añade `-p` al comando. Mantén `backend\.env` local y verifica que sus valores de base de datos coincidan con XAMPP.

Abre cuatro terminales PowerShell, siempre en la raíz del proyecto, y ejecuta un servicio en cada una:

```powershell
Set-Location .\backend\users-service
npm start
```

```powershell
Set-Location .\backend\products-service
npm start
```

```powershell
Set-Location .\backend\wearable-service
npm start
```

```powershell
Set-Location .\backend\api-gateway
npm start
```

El gateway queda en `http://localhost:4000/api`. Expo y la web se pueden iniciar manualmente en terminales adicionales:

```powershell
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:4000/api'
npm run web -- --port 8081
```

```powershell
$env:REACT_APP_API_BASE_URL = 'http://127.0.0.1:4000/api'
npm --prefix web start
```

El emulador Wear OS usa `http://10.0.2.2:4000/` para alcanzar el gateway del host.

## Pruebas automatizadas y flujo de integración

Con XAMPP y los cuatro microservicios activos, ejecuta desde la raíz:

```powershell
npm run test:gate
```

El gate ejecuta lint, TypeScript, integración del backend, pruebas unitarias de la web, builds web/Expo y Playwright. Playwright inicia los dos frontends de prueba, genera `playwright-report\index.html` y conserva trazas de los fallos en `test-results`. El workflow de GitHub sube ambos como el artefacto descargable `playwright-report`; también compila el APK Wear OS y publica un resumen en la ejecución de Actions.

Para descargar el reporte: GitHub → Actions → ejecución de `Mazapin CI` → artefactos → `playwright-report`; abre `index.html` localmente. Playwright verifica el protocolo WebSocket (pairing, evento de producto y ACK en MariaDB), pero no controla la interfaz nativa del emulador Wear OS; esa validación visual sigue siendo manual.

Los hooks locales bloquean `commit` y `push` si falla el mismo gate. Configúralos una vez:

```powershell
.\scripts\setup-git-hooks.ps1
```

El workflow crea un pull request desde una rama solo después de pasar las pruebas y solicita auto-merge. En GitHub habilita **Allow auto-merge** y protege `main` exigiendo los checks `Tests, API and web` y `Build Wear OS app`. El primer push debe crear la rama `main`; para cambios posteriores, crea una rama de trabajo y súbela. Como en cualquier hook de Git, `--no-verify` puede saltarse la comprobación local; la protección de `main` es el control remoto definitivo.
