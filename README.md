# SecureLine – Smart Electric Fence System

SecureLine is a **comprehensive smart electric fence security system** featuring a modern **React.js web dashboard** for monitoring and managing perimeter security.  
It provides **real-time fence monitoring, analytics, alerts, drone surveillance, community reporting, and system health management** — all through an **intuitive enterprise-grade IoT dashboard**.  

Built with **React + Node.js + PostgreSQL**, SecureLine combines **IoT integration, modern UI/UX, and scalable backend services** for enterprise security solutions.

---

## 🚀 Features

- **Real-time Fence Monitoring** – Track voltage, current, and intrusion events live  
- **Analytics & Visualization** – Interactive charts powered by Recharts  
- **Drone Surveillance** – Integration-ready status and control module  
- **Alerts & Notifications** – Instant event reporting with community alerts  
- **System Health** – Monitor power, connectivity, and component performance  
- **Dark/Light Theme** – Custom theme provider with CSS variables  
- **Mobile-First UI** – Responsive design for desktop and mobile access  

---

## 🏗️ System Architecture

### Frontend
- **Framework**: React.js + TypeScript (Vite build tool)  
- **UI Components**: shadcn/ui (Radix primitives)  
- **Styling**: Tailwind CSS + CSS variables  
- **Animations**: Framer Motion  
- **Icons**: Lucide React  
- **Charts**: Recharts  
- **Routing**: Wouter  
- **Forms**: React Hook Form + Zod  
- **State Management**: React Query (@tanstack/react-query)  

### Backend
- **Runtime**: Node.js (Express.js)  
- **Language**: TypeScript (ES modules)  
- **Database ORM**: Drizzle ORM (PostgreSQL)  
- **Database**: Neon Database (serverless PostgreSQL)  
- **Storage**: In-memory + DB migration ready  
- **Sessions**: connect-pg-simple (prepared)  

---

## 📦 External Dependencies

- **Database**: Neon PostgreSQL + Drizzle ORM  
- **UI Frameworks**: Radix UI, Tailwind CSS, shadcn/ui  
- **Animations**: Framer Motion  
- **Icons**: Lucide React  
- **Charts**: Recharts  
- **Forms**: React Hook Form, Zod, Drizzle-Zod  
- **Utilities**: date-fns  

---

## 🔐 Authentication & Security

- Login system with **2FA-ready design**  
- Protected routes with Express session management  
- User accounts + credential schema  

---

## ⚡ Development Setup

### Prerequisites
- Node.js >= 18  
- PostgreSQL (Neon or local instance)  
- pnpm / npm / yarn  

### Install
```bash
# Clone repo
git clone https://github.com/your-username/secureline.git
cd secureline
```

# Install dependencies
```bash
pnpm install
```

### Run Frontend
```bash
cd frontend
pnpm run dev
```

### Run Backend 
```bash
cd backend
pnpm run dev
```
### 📊Project Structure

secureline/
│── frontend/        
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── routes/
│   └── utils/
│
│── backend/
│   ├── db/
│   ├── routes/
│   ├── services/
│   └── utils/
│
└── README.md


### 📜 License
This project is licensed under the **MIT License**.
