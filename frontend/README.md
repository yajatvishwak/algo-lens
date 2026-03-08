# Frontend (SvelteKit + Tailwind)

Svelte 5 UI for visualizing Python execution traces returned by the FastAPI backend.

## Stack

- SvelteKit (Svelte 5)
- Tailwind CSS (via `@tailwindcss/vite`)
- Vitest for utility tests

## Run locally

1. Install dependencies:
   - `npm install`
2. Copy `env.example` to `.env`:
   - `PUBLIC_API_BASE_URL=http://localhost:8000`
3. Start dev server:
   - `npm run dev`

## Available scripts

- `npm run dev` - start development server
- `npm run check` - run Svelte type checks
- `npm run test` - run Vitest tests
- `npm run build` - create production build
# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@0.12.5 create --template minimal --types ts --install npm frontend
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.
