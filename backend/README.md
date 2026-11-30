# Mazapin Backend Microservice

Este backend es un microservicio ligero para la app Mazapin. Está diseñado para soportar escalabilidad y servir datos al frontend React.

## Ejecutar localmente

Sigue los pasos y comandos de [la guía principal](../README.md#ejecutar-localmente-en-windows). Esta arquitectura se levanta como cuatro procesos separados (gateway, usuarios, productos y wearable), además de MySQL y el frontend.

Para usar otra instancia de MySQL, actualiza `backend/.env` con los datos locales y aplica `backend/schema.sql`.

## Conexión desde el emulador Android Studio Wearable

Para conectar el widget Flutter con este backend desde un emulador Android/ Wear OS:

- Uso recomendado desde el emulador Android:
  - `http://10.0.2.2:4000/api`
- Si usas un dispositivo físico conectado por USB, usa `adb reverse tcp:4000 tcp:4000`.

### Pasos rápidos

1. Inicia Android Studio y crea/arranca un emulador Wear OS.
2. Asegúrate de que el backend esté corriendo en `localhost:4000`.
3. En tu app Flutter wearable, consume `http://10.0.2.2:4000/api`.
4. Si necesitas depurar desde un dispositivo físico:

```bash
adb reverse tcp:4000 tcp:4000
```

5. Verifica que la app Flutter puede conectarse al backend y obtener datos.
