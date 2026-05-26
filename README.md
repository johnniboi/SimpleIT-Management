# IT Inventory Management System

A simple web-based IT inventory management system built with Node.js, Express, and Microsoft SQL Server.

## Features

- **Dashboard** – Overview of inventory stats by category and area
- **Inventory Management** – Add and track IT equipment and assets
- **Item Assignment** – Assign equipment to users and process returns
- **User Management** – Manage equipment recipients
- **Admin Authentication** – Secure login for system administrators

## Tech Stack

- **Backend:** Node.js, Express.js
- **Database:** Microsoft SQL Server
- **Templating:** EJS
- **Auth:** bcrypt, express-session

## Prerequisites

- Node.js >= 18
- Microsoft SQL Server (or SQL Server Express)
- An `InventoryDB` database with the required schema

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/johnniboi/it-managementsystem.git
   cd it-managementsystem
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**

   Create a `.env` file in the root directory:
   ```env
   DB_USER=your_db_user
   DB_PASSWORD=your_db_password
   DB_HOST=localhost\SQLEXPRESS
   DB_NAME=InventoryDB
   DB_PORT=1433
   SECRET_KEY=your_secret_key
   ```

4. **Run the app**
   ```bash
   # Development
   npm run dev

   # Production
   npm start
   ```

5. on your browser go to `http://localhost:3000`

## Default Login

| Username | Password  |
|----------|-----------|
| admin    | admin123  |

> !! Change the default credentials before deploying to production. !!

## Project Structure

```
├── config/
│   └── database.js       # DB connection configuration
├── views/
│   ├── login.ejs         # login view
│   ├── dashboard.ejs     # Dashboard view
│   ├── add-inventory.ejs # inventory view 
│   └── assign-items.ejs  # Assignment view
├── public/
│   └── styles.css        # styles 
├── server.js             # Backend server logic
├── .env
└── package.json
```

## License

MIT