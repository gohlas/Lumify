<p align="center">
  <img src="lumify-logo.svg" alt="Lumify" width="120" />
</p>

<h1 align="center">Lumify</h1>
<p align="center">A modern interface for <a href="https://github.com/firefly-iii/firefly-iii">Firefly III</a></p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.9.1-c9a84c?style=flat-square" />
  <img src="https://img.shields.io/badge/docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white" />
  <img src="https://img.shields.io/badge/PWA-installable-8b5cf6?style=flat-square" />
  <img src="https://img.shields.io/badge/license-MIT-gray?style=flat-square" />
</p>

---

## First of all:
Lumify only exists because of [Firefly III](https://github.com/firefly-iii/firefly-iii) and the years of work [JC5](https://github.com/JC5) and its contributors have put in. If it's useful to you, consider [sponsoring the project](https://github.com/sponsors/JC5).

This is still a beta release, I'm look for testers to help find issues. I have been using this for quite some times and fixed some. Issues may be found until full v1 release.
I never had any problems but it is always usefull to keep backup of you Firefly data.

## What is it?
[Firefly III](https://github.com/firefly-iii/firefly-iii) is a great self-hosted app for keeping track of your money. Its built-in interface does the job, but Lumify wraps it in a cleaner, faster front end that's nicer to use day to day.

It talks to your existing Firefly III over the API, so there's no second database and nothing to migrate. Point it at your server, paste in a token, and you're in.

<p align="center">
  <img src="img/Dashboard.png" alt="Lumify dashboard" width="900" />
</p>

## Highlights

The things Lumify adds on top of the standard Firefly III interface:

- **Bulk editing** — tick several transactions and delete, retag, recategorise or move them to another account in one go.
- **CSV import** — bring in transactions from a bank export with column mapping, reusable templates, value matching, a full review/edit step and duplicate detection. No separate importer container.
- **Resizable cards** — drag dashboard cards to whatever size fits your screen.
- **Hide / show / reorder cards** — drag cards into the order you want and toggle off the ones you don't use.
- **Eight themes** — four dark, four light, with a one-click light/dark toggle in the sidebar.
- **Drill-down panels** — click an account, tag or category to slide open its full transaction history without leaving the page.
- **Inline creation** — add new categories and tags right inside the transaction form.
- **Run rules on demand** — execute a single rule, a group, or all of them over past transactions from the page.
- **Installable app (PWA)** — run it in a standalone window with recent data available offline.

## What's inside

**Dashboard**
Net worth, cash flow, budgets, bills, piggy banks and recent activity on one screen. Hide, show or drag the cards into whatever order you like.

**Transactions**
Add, edit and delete expenses, income and transfers. Filter by date, type or a search term, and sort by date, description or amount with one click. Tick several at once to delete, retag or move them to another account in a single step. You can create new categories and tags right inside the form.

**Accounts, budgets and tags**
Each account opens a side panel with its transaction history. Budgets show progress bars that change colour as you near the limit. Tags and categories open a drill-down list of everything filed under them.

**Import**
Bring in transactions from a CSV exported by your bank. Map each column to a Firefly field (with reusable templates), match CSV values like payees and categories onto existing Firefly objects, then review and edit every transaction before importing. Duplicate detection flags rows that already exist so you can skip, import anyway, or replace them.

**Rules**
A full editor for Firefly's rules, with conditions and actions. Run a single rule, a whole group, or everything at once against your past transactions without leaving the page. You can also apply a rule the moment you save it.

**The rest of Firefly III**
Bills, piggy banks, recurring transactions, webhooks, currencies and reports are all covered too.

**Themes**
Eight to pick from: four dark (Midnight, Forest, Nebula, Ember) and four light (Arctic, Dawn, Blossom, Sage). There's a quick light/dark toggle in the sidebar and the full set lives in Options. Charts and panels follow whichever one you choose.

**Works as an app**
Install it from Chrome or Edge for a standalone window on your phone or desktop. Recent data stays available offline.

## Getting started

You'll need a Firefly III server already running, plus a Personal Access Token so Lumify can talk to it.

To make a token: open Firefly III and go to **Profile > OAuth > Personal Access Tokens**, then click **Create new token**. Copy it somewhere safe, because Firefly only shows it once.

### Run it with Docker

The quickest way to try Lumify:

```bash
docker run -d \
  --name lumify \
  -p 6192:80 \
  -v lumify-config:/config \
  --restart unless-stopped \
  gohlas/lumify:latest
```

Open http://localhost:6192. The first time, it asks you to set a password, then for your Firefly III address and token. Those are saved in the `/config` volume so they survive restarts and updates.

### Or with Docker Compose

Drop this into a `docker-compose.yml`:

```yaml
services:
  lumify:
    image: gohlas/lumify:latest
    container_name: lumify
    ports:
      - "6192:80"
    volumes:
      - ./lumify-config:/config
    restart: unless-stopped
```

```bash
docker compose up -d
```

## For developers

Want to hack on it? Clone the repo and start the dev server:

```bash
git clone https://github.com/gohlas/lumify.git
cd lumify
npm install
npm run dev
```

It's a React app built with Vite and Tailwind, using Zustand for state and Recharts for the graphs. The dev server proxies API calls to Firefly, so set your server address in `vite.config.js` before you start it.

To build your own image:

```bash
docker build -t lumify .
docker run -d -p 6192:80 lumify
```

## Good to know

A couple of things that look slow but aren't bugs. They're just how Firefly III works under the hood:

- **Editing an old transaction can take a while.** When you change an amount, date or account, Firefly recalculates every balance from that date up to today. For a transaction from months back that can be a minute or two. Lumify closes the form straight away and shows a "recalculating" note while it finishes in the background. Changing only the description, tags or notes is instant.
- **Running rules over a long history is slow.** "Run all" and "run group" happen entirely on the Firefly server. With thousands of transactions it can run for several minutes, and Lumify keeps a loading note up until it's done.

## License

MIT. Use it, fork it, change it.
