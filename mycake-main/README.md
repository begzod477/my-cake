# 3D Cake Studio (Expo + React Native + TypeScript)

A fully interactive 3D cake customizer built with Expo and React Native.

This repo now also includes a Django backend for order processing and Telegram group updates.

## What you can customize

- Number of layers (1 to 5)
- Per-layer flavor and sponge color
- Frosting type and frosting color
- Filling type
- Decorations (sprinkles, berries, pearls, shards, flowers, candles)
- Ingredient boosters and dietary options
- Topper style

The 3D cake updates live as selections change.

## UX flow

- 3D-first hero model with drag + pinch gestures
- Auto-spin toggle for model presentation
- Step tabs: Build, Finish, Extras, Summary
- Live metrics for price, prep time, and servings

## Tech stack

- Expo SDK 54
- React Native + TypeScript
- `three`
- `@react-three/fiber` via `@react-three/fiber/native`
- `expo-gl`

## Run locally

```bash
npm install
npm run start
```

Then launch on Android/iOS from Expo.

## Backend (Django) setup

The backend lives in `backend/` and exposes:
- `POST /api/orders/` to create an order from the app
- `GET /api/orders/<order_uuid>/` to fetch current status and timeline
- `POST /api/telegram/webhook/<secret>/` to process Telegram inline button callbacks

### 1) Install Python deps

```bash
pip install -r backend/requirements.txt
```

### 2) Configure env vars

Use `backend/.env.example` as a reference:

- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`: PostgreSQL connection values
- Optional `DATABASE_URL`: full postgres URL, e.g. `postgresql://user:pass@host:5432/dbname?sslmode=prefer`
- `TELEGRAM_BOT_TOKEN`: bot token from BotFather
- `TELEGRAM_GROUP_CHAT_ID`: target bakery group ID (usually starts with `-100`)
- `TELEGRAM_WEBHOOK_SECRET`: random secret used in webhook URL

If Telegram vars are missing, orders are still saved, but dispatch to group is skipped.

Backend now uses PostgreSQL as the default database.
The app auto-loads `backend/.env` (and repo-root `.env` as fallback), so create one of those files before running migrations.

If you need a quick local Postgres:

```bash
docker run --name mycake-postgres -e POSTGRES_DB=mycake -e POSTGRES_USER=mycake_app -e POSTGRES_PASSWORD=change-me -p 5432:5432 -d postgres:16
```

If you see `password authentication failed for user "mycake_app"`:
- your running Postgres password does not match `.env` `POSTGRES_PASSWORD`
- either update `.env` to the real password, or recreate the container with matching credentials

### 3) Run migrations + server

```bash
python backend/manage.py migrate
python backend/manage.py runserver 0.0.0.0:8000
```

### 4) Set Telegram webhook

```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=<PUBLIC_BASE_URL>/api/telegram/webhook/<TELEGRAM_WEBHOOK_SECRET>/"
```

Example:

`https://example.com/api/telegram/webhook/very-long-secret/`

### 5) Point mobile app to backend

Set Expo public env var before running app:

```bash
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000/api npm run start
```

Use your machine LAN IP for physical devices, for example:

`EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:8000/api`

## Order flow

1. User customizes cake in app.
2. In Summary tab, user enters phone/link and taps `Place Order`.
3. App automatically captures a screenshot from the 3D model view and sends it with the order.
4. Backend creates order and sends Telegram message to bakery group.
5. Telegram message has two inline buttons: `Prepared` and `Delivered`.
6. When bakery taps a button, backend updates order status.
7. App polls order endpoint every 4 seconds and shows live progress timeline.

## Notes

- This app renders native 3D through Expo GL + React Three Fiber.
- For iOS, testing on a physical device is recommended for the most reliable GL behavior.

## Reference sources used for cake defaults

- King Arthur Baking, *Classic Birthday Cake*:
  https://www.kingarthurbaking.com/recipes/classic-birthday-cake-recipe
- King Arthur Baking, *Cake Guide* (frostings/fillings):
  https://www.kingarthurbaking.com/learn/guides/cake
- Wilton, *How to Decorate a Cake*:
  https://blog.wilton.com/how-to-decorate-a-cake/
- Wilton, *How to Fill & Layer a Cake*:
  https://wilton.com/how-to-fill-layer-a-cake/wltech-395/
- Wilton, *How to Decorate a Cake: 4 Easy Ways*:
  https://blog.wilton.com/how-to-decorate-a-cake-4-easy-ways/

## Reference sources used for 3D implementation

- Expo docs, `expo-gl`:
  https://docs.expo.dev/versions/latest/sdk/gl-view/
- React Three Fiber docs, installation and React Native notes:
  https://r3f.docs.pmnd.rs/getting-started/installation
# mycake
