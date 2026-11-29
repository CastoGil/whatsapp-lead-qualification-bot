# WhatsApp Lead Qualification Bot

Bot de WhatsApp Business para registrar y calificar consultas de potenciales clientes. Guía la conversación, guarda los contactos calificados en MongoDB y avisa a un asesor para que pueda continuar la atención desde un panel web.

[Portfolio de Casto Gil](https://casto-gil-portfolio.vercel.app) · [Código del backend](src/) · [Código del panel](client/)

## Funcionalidades

- Flujo conversacional para consultas sobre asesoría laboral, postulaciones y consultoría de management.
- Persistencia del estado de la conversación y de los contactos calificados con MongoDB y Mongoose.
- Avisos al asesor por WhatsApp y correo con Resend cuando se configuran esos canales.
- Panel en React con inicio y cierre de sesión, búsqueda, filtros y cambio de estado entre pendiente y contactado.
- API de administración protegida por una sesión y endpoint de estado en `/health`.

## Arquitectura

```mermaid
flowchart LR
    WA["WhatsApp Business"] --> API["Webhook Express"]
    API --> FLOW["Flujo de conversación"]
    FLOW --> DB[("MongoDB")]
    FLOW --> ALERT["Avisos al asesor"]
    PANEL["Panel React"] --> ADMIN["API de administración"]
    ADMIN --> DB
```

| Componente | Tecnología y ubicación |
| --- | --- |
| Backend | Node.js, Express y TypeScript en [`src/`](src/) |
| Conversación y notificaciones | WhatsApp Business Cloud API y Resend en [`src/services/`](src/services/) |
| Persistencia | MongoDB y Mongoose en [modelos](src/models/) y [repositorios](src/repositories/) |
| Panel | React, Vite y TanStack Query en [`client/`](client/) |

## Ejecutar en local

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

## Comprobaciones

| Comando | Qué verifica |
| --- | --- |
| `npm run check` | Tipos del backend. |
| `npm run build` | Compilación del panel y del servidor. |
| `npm --prefix client run lint` | Reglas de ESLint del panel. |

Los scripts `test:whatsapp` y `test:notifications` interactúan con servicios externos. Ejecutalos únicamente con credenciales y destinatarios de prueba.

## Privacidad

El panel contiene información de personas que consultaron por WhatsApp y requiere autorización. Para mostrar el proyecto, usá el código público y ejemplos con datos ficticios.
