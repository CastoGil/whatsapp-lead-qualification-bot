# WhatsApp Lead Qualification Bot · IA local

**TypeScript · Node.js · MongoDB · React · n8n · Ollama · Docker Compose**

Un asesor recibe una consulta de WhatsApp y necesita saber qué busca la persona y cómo empezar la conversación. El bot registra la solicitud, mantiene el contexto y prepara una guía que el asesor puede revisar desde su panel. El modelo no decide a quién atender ni envía mensajes.

[Portfolio](https://casto-gil-portfolio.vercel.app/es) · [English overview](automation/README.en.md) · [Workflow de n8n](automation/lead-brief.json) · [Pruebas](tests/) · [Integración continua](.github/workflows/quality.yml)

## Demo local sin claves comerciales

Requisitos: Node.js 24, Docker con Compose v2 reciente y espacio para las imágenes y el modelo. La primera ejecución descarga dependencias, imágenes y Qwen 2.5 de 1.5B (aproximadamente 1 GB de pesos). No hace falta GPU. El tiempo depende de la CPU.

```sh
npm run demo:init
npm run demo:up
npm run demo:run
```

1. El primer comando crea `.env.demo` con secretos aleatorios y se ejecuta una sola vez. Conservá ese archivo fuera del repositorio. No reemplaces los secretos mientras uses el mismo volumen.
2. Abrí [el panel local](http://localhost:3000/admin/) con usuario `admin` y la contraseña `DEMO_ADMIN_PASSWORD` de ese archivo.
3. Buscá **Alex Demo**. El último comando recorre la conversación con datos ficticios, espera el resultado persistido y falla si solo recibió una plantilla. No requiere una cuenta de WhatsApp. En el panel, el botón de WhatsApp abre un enlace externo y no es necesario para la demo.
4. Para detener los servicios conservando los datos, ejecutá `npm run demo:down`. Para reiniciar, repetí únicamente los dos últimos comandos del bloque.

### Ejemplo de salida local

| Campo | Ejemplo |
| --- | --- |
| Opciones elegidas | Primer empleo · Optimización de CV y perfil profesional |
| Resumen de Ollama | La persona busca mejorar su currículum para conseguir su primer empleo. |
| Pregunta para revisar | ¿Qué habilidad o experiencia desea destacar en su CV? |

El texto puede variar. El asesor debe comprobarlo antes de usarlo. Si la guía dice **Guía predefinida**, el modelo no generó una respuesta válida. Revisá `docker compose --env-file .env.demo logs --tail 40 n8n ollama` y volvé a ejecutar la demo para crear una consulta nueva.

## Cómo funciona

```mermaid
flowchart TD
    A[Conversación] --> B[Express y TypeScript]
    B --> C[(MongoDB)]
    C --> D[Proceso en segundo plano]
    D -->|Dos opciones de menú| E[n8n]
    E --> F[Ollama local]
    F -->|JSON vía n8n| G[Validación en TypeScript]
    G -->|Guía o plantilla| C
    C --> H[API privada y panel React]
```

- **Persistencia.** El alta del lead y la marca de trabajo pendiente se guardan en la misma operación. La clave única combina teléfono e inicio de conversación. El procesamiento se activa solo para altas nuevas con `LOCAL_AI=true`.
- **Recuperación.** Un proceso reserva una consulta por vez en MongoDB. Si se interrumpe, la reserva vence tras 120 segundos. Una respuesta tardía no puede sobrescribir otra reserva. La conversación no espera la inferencia.
- **Privacidad.** El backend solo acepta dos valores del menú para n8n, servicio y situación laboral. Excluye teléfono, nombre, edad, país, duración del desempleo y texto libre. La base y el panel sí contienen los datos originales.
- **Control.** n8n solicita JSON a Ollama. TypeScript comprueba estructura, longitud y contenido. Si falla la red, vence el plazo de 90 segundos o la salida es inválida, se almacena una plantilla identificada. El asesor conserva la decisión.
- **Aislamiento.** Solo se publica el panel y la API en localhost. MongoDB, n8n y la inferencia operan en una red interna. El servicio de descarga del modelo finaliza antes de iniciar Ollama. La demo omite los envíos de WhatsApp y Resend. El flujo de n8n se importa desde el archivo versionado en cada arranque.
- **Alcance.** Es una demo de desarrollo. Para exponer un webhook real, verificá primero la firma de Meta, la deduplicación de eventos y la política de conservación de datos. No expongas el webhook interno de n8n a Internet.

## Pruebas

```sh
npm ci
npm test
npm run check
npm --prefix client run lint
npm run build
```

La suite usa el servidor HTTP local y dobles de MongoDB y de inferencia. Comprueba autenticación, estados, privacidad, errores, validación de salida y reserva concurrente. La prueba de integración con los servicios reales es `npm run demo:run` tras iniciar Compose. Las pruebas automáticas no usan las credenciales de Meta.

## Configuración independiente del canal real

Usá Node.js 24 y npm. Desde la raíz del repositorio:

```powershell
npm ci
Copy-Item .env.example .env
```

Completá las variables de MongoDB, WhatsApp Business y la sesión administrativa en `.env`. Los canales de notificación se configuran con sus variables respectivas. Consultá [`.env.example`](.env.example) para ver los nombres y mantené los valores reales fuera del repositorio.

```powershell
npm run build
npm start
```

Con el puerto por defecto, el panel abre en `http://localhost:3000/admin/` y el estado del servidor en `http://localhost:3000/health`. Para desarrollo, `npm run dev` inicia el backend y `npm run dev:client` inicia el panel de Vite en otra terminal.

Los scripts `test:whatsapp` y `test:notifications` interactúan con servicios externos. Ejecutalos únicamente con credenciales y destinatarios de prueba.

## Privacidad

El panel contiene información de personas que consultaron por WhatsApp y requiere autorización. Para mostrar el proyecto, usá el código público y ejemplos con datos ficticios.
