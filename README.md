# Recall, этап 1

## Supabase
1. Создайте проект на supabase.com.
2. SQL Editor: выполните `supabase/migrations/001_init.sql` целиком.
3. Authentication → URL Configuration: в Site URL и Redirect URLs укажите `https://USER.github.io/REPO/` и `http://localhost:5173/`.
4. Из настроек API возьмите Project URL и публичный anon (publishable) ключ. Ключ service_role не используйте.

## Локально
`cp .env.example .env`, впишите значения, затем `npm install && npm run dev`.

## GitHub Pages
1. Settings → Pages → Source: GitHub Actions.
2. Settings → Secrets and variables → Actions → Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. Push в `main`.

## Дальше
Колоды, карточки и Dashboard; FSRS и Study Mode; офлайн и синхронизация; полный интерфейс; PWA и инструкция для iPhone; тестирование.
