# 9XM Morning Music Channel

A brandable Astro site that serves a multi-tenant radio experience for subdomains like `9xm.scenes.wtf` and `paris.scenes.wtf`.

This repo is built with Astro and Cloudflare Workers so the same codebase renders tenant-specific branding, hero art, playlist links, and track catalogs based on the request host.

---

## 🔥 What this project is

- **Tenant-driven layout**: the tenant is resolved from `Host` and renders unique branding for each subdomain.
- **Dynamic tenant assets**: hero images, favicons, and OG preview image all come from `public/tenants/<key>/`.
- **YouTube-powered audio player**: a lightweight client bundle loads YouTube embeds and shows current track metadata.
- **Live online count**: the top-right badge now uses a real `/api/online` endpoint.
- **Cloudflare deployment ready**: configured with `@astrojs/cloudflare` and `wrangler.deploy.jsonc`.

---

## 📁 Project structure

```text
/
├── public/                  # static assets, tenant hero art, icons, and scripts
│   ├── scripts/player.js
│   └── tenants/
│       ├── 9xm/
│       └── paris/
├── src/
│   ├── pages/
│   │   ├── api/online.ts
│   │   ├── favicon.ico.ts
│   │   ├── index.astro
│   │   └── site.webmanifest.ts
│   ├── styles/global.css
│   ├── tenant.ts
│   ├── tenants.json
│   └── tracks/
│       ├── 9xm.json
│       └── paris.json
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── wrangler.deploy.jsonc
```

---

## 🚀 Run locally

Install dependencies first:

```sh
npm install
```

Start the development server:

```sh
npm run dev
```

Open `http://localhost:4321` and you will see the default tenant (`9xm`).

---

## 🧪 Build and preview

Build the project for production:

```sh
npm run build
```

Preview the production build locally:

```sh
npm run preview
```

---

## 🌐 Tenant behavior

- `9xm` is the default tenant for localhost and fallback domains.
- Each tenant is configured in `src/tenants.json`.
- Tenant assets live in `public/tenants/<key>/`.
- Track catalogs are in `src/tracks/<key>.json`.

---

## 🚀 Deploy

This project can deploy on either **Vercel** or **Cloudflare Workers**.

### Vercel

Vercel is supported automatically by the Astro configuration.

```sh
npm run build
```

Then deploy through Vercel as usual.

### Cloudflare Workers

If you prefer Cloudflare, use the explicit Wrangler config:

```sh
npx wrangler deploy --config wrangler.deploy.jsonc
```

> Keep `wrangler.deploy.jsonc` as-is. The project is intentionally not using `wrangler.jsonc`.

---

## 🔧 Notes

- `src/pages/index.astro` resolves the tenant from the request host and renders tenant-specific text, links, and hero background.
- `public/scripts/player.js` is the shared client-side player bundle used by all tenants.
- `src/pages/api/online.ts` provides the live online-counter endpoint.
- `public/tenants/<key>/bg-desktop.png` and `bg-mobile.png` are required for each tenant’s hero art.

---

## ✅ Quick commands

```sh
npm install
npm run dev
npm run build
npm run preview
```

Enjoy the 9XM brand experience. If you want, I can also add a `9xm`-styled README image preview or custom launch banner for the repo.   
