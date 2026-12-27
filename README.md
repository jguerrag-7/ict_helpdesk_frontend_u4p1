# J&G Mesa de Ayuda TI · Frontend · Práctica U4-P1

Proyecto base de la práctica U4-P1.

## Requisitos

- Node.js 24
- Backend `ict_helpdesk_backend_u4p1` en ejecución en `http://localhost:8000`

## Instalación

```bash
git clone <url-del-repositorio> ict_helpdesk_frontend_u4p1
cd ict_helpdesk_frontend_u4p1
cp .env.example .env.local
npm install
```

## GitHub Codespaces

Si la computadora no puede ejecutar Docker Desktop: en GitHub, **Code → Codespaces → Create codespace on main**. El servidor se ejecuta en el mismo codespace; clonarlo en una terminal y seguir su README desde `cp .env.example .env`:

```bash
cd /workspaces
git clone https://github.com/jguerrag-7/ict_helpdesk_backend_u4p1.git
```

Después, en otra terminal, seguir aquí desde `cp .env.example .env.local`.

## Desarrollo

```bash
npm run dev
```

Abrir `http://localhost:3000`.

## Origen de los datos

`DATA_ADAPTER` en `.env.local` elige el adaptador de todos los puertos. Hay que reiniciar el cliente después de cambiarlo.

| Valor | Origen |
|---|---|
| `http` (por defecto) | API de Django |
| `memory` | Datos ficticios del propio cliente, sin servidor; los cambios y las sesiones se pierden al reiniciarlo |

Con `memory` hay que definir también `DEMO_PASSWORD`, de al menos 10 caracteres. Es la contraseña de estas cuentas ficticias:

| Rol | Correo electrónico |
|---|---|
| Supervisor | supervisor@example.com |
| Técnico | tecnico@example.com |
| Usuario | usuario@example.com |

## Sesión

La sesión se guarda en cookies `httpOnly` que solo lee el servidor de Next.js. Los tokens no llegan al navegador.

| Dónde se necesita | Cómo se obtiene |
|---|---|
| Componente de servidor | `getCurrentProfile()` de `src/ui/session/server-session.ts` |
| Componente de cliente | `useSession()` de `src/ui/session/session-context.tsx` |

Las opciones del menú las envía el servidor desde `apps/core/menu.py`.

## Verificación

```bash
npm run lint
npx tsc --noEmit
```

## Producción

```bash
npm run build
npm run start
```

## Rutas

| Ruta |
|---|
| /login |
| /dashboard |
| /categories |
| /categories/new |
| /categories/{id}/edit |
| /priorities |
| /priorities/new |
| /priorities/{id}/edit |
| /tickets |
| /tickets/new |
| /tickets/{id} |
| /indicators |
| /users |
| /users/new |
| /users/{id}/edit |
| /account/password |
