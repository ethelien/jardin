# Jardín Valencia

App Android para cuidar tus plantas con el tiempo de Valencia. Todo se calcula y se guarda en el móvil; los avisos de riego (8:00 por defecto) los genera el propio teléfono, sin pasar por Claude.

## Instalar el APK
1. En GitHub: pestaña **Actions** → última ejecución verde de "Compilar APK" → **Artifacts** → `jardin-valencia-apk` (descarga un .zip con `app-debug.apk`).
2. Pasa el APK al móvil y ábrelo. Android pedirá permitir "instalar apps desconocidas" para esa app (el navegador o el gestor de archivos).
3. Abre Jardín Valencia y acepta el permiso de notificaciones.
4. Ajustes → **Probar aviso** para comprobar que llega.

## Primeros pasos
- Ajustes → clave gratuita de PlantNet (my.plantnet.org) para identificar plantas al darlas de alta con foto. Se identifica una sola vez.
- Ficha de planta → **Enviar a Claude (diagnóstico)**: comparte la foto más reciente y los datos; pega después la respuesta en la ficha para guardarla.
- Abre la app de vez en cuando: así actualiza el tiempo y reprograma los avisos de los próximos 21 días.

## Desarrollo
`npm ci && npm test && npm run build && npx cap sync android`
