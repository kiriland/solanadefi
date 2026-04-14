# my-app

This project was created with [Better Fullstack](https://github.com/Marve10s/Better-Fullstack), a modern TypeScript stack that combines React, TanStack Router, Hono, TRPC, and more.

## Features

- **TypeScript** - For type safety and improved developer experience
- **TanStack Router** - File-based routing with full type safety
- **TailwindCSS** - CSS framework
- **daisyUI** - UI components
- **Hono** - Lightweight, performant server framework
- **tRPC** - End-to-end type-safe APIs
- **Bun** - Runtime environment
- **Drizzle** - TypeScript-first ORM
- **PostgreSQL** - Database engine
- **Authentication** - Better Auth
- **Turborepo** - Optimized monorepo build system

## Getting Started

First, install the dependencies:

```bash
bun install
```

## Database Setup

This project uses PostgreSQL with Drizzle ORM.

1. Make sure you have a PostgreSQL database set up.
2. Update your `apps/server/.env` file with your PostgreSQL connection details.

3. Apply the schema to your database:

```bash
bun run db:push
```

Then, run the development server:

```bash
bun run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser to see the web application.
The API is running at [http://localhost:3000](http://localhost:3000).

## Project Structure

```
my-app/
├── apps/
│   ├── web/         # Frontend application (React + TanStack Router)
│   └── server/      # Backend API (Hono, TRPC)
├── packages/
│   ├── api/         # API layer / business logic
│   ├── auth/        # Authentication configuration & logic
│   └── db/          # Database schema & queries
```

## Available Scripts

- `bun run dev`: Start all applications in development mode
- `bun run build`: Build all applications
- `bun run dev:web`: Start only the web application
- `bun run dev:server`: Start only the server
- `bun run check-types`: Check TypeScript types across all apps
- `bun run db:push`: Push schema changes to database
- `bun run db:studio`: Open database studio UI


# Final Walkthrough: Fully Automated DeFi Setup

Your local development and testing environment is now fully automated! You can now deploy, fund your wallet, and start testing with a single command.

## Summary of Completed Work
- **Automated Funding**: The system now recognizes `9z1eK9Jx81LRFkpLERHfFqz9EA3rneHBECZURBk2ngxm` as your primary testing address.
- **Dynamic Configuration**: We enabled a feedback loop where the setup script generates local mints and the frontend automatically points to them using `defi-local.json`.
- **Integrated Scripts**:
    - `bun run setup:local`: Just runs the deployment and funding logic.
    - `bun run dev:full`: Runs setup + starts the web and server apps simultaneously.

## Deployment & Testing Guide

### 1. Start the Validator
Ensure your validator is running with the cloned Oracles as planned:
```bash
solana-test-validator \
  --url "https://api.devnet.solana.com" \
  --clone FsJ3A3u2vn5cTVofAjvy6y5kwABJAqYWpe4975bi2epH \
  --clone Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX \
  --clone HT2PLQBcG5EiCcNSaMHAjSgd9F98ecpATbk4Sk5oYuM \
  --clone 5cN76Xm2Dtx9MnrQqBDeZZRsWruTTcw37UruznAdSvvE \
  --clone DBE3N8uNjhKPRHfANdwGvCZghWXyLPdqdSbEW2XFwBiX \
  --clone 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE \
  --reset
```

### 2. Run the Full Stack
In a new terminal at the project root, run:
```bash
bun run dev:full
```

### 3. Verify in Phantom
1. Open your Phantom wallet in the browser.
2. Ensure you are connected to **Localhost 8899**.
3. You should see **1,000 units** of 4 different custom tokens (USDT, USDC, bSOL, Bonk).
4. Navigate to `http://localhost:3001/defi` to begin depositing and borrowing against these assets!

## Troubleshooting
> [!TIP]
> If you get a "Connection Refused" error, it means the validator isn't fully booted yet. Give it 5-10 seconds after starting before running `dev:full`.

> [!CAUTION]
> If you restart the `solana-test-validator` with the `--reset` flag, you MUST run `bun run dev:full` again to recreate the mints and re-initialize the protocol, as the previous on-chain state will be wiped.
