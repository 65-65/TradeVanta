# TradeVanta

### Intelligent Trading. Measured Risk. Informed Decisions.

**TradeVanta** is a trading technology and analytics platform designed to help traders make more structured, informed and risk-conscious trading decisions.

The platform brings trading analytics, charting, risk management, performance tracking, financial education and trading activity management into one integrated environment.

TradeVanta aims to bridge the gap between market analysis and disciplined trading by combining analytical tools, educational resources and risk-management capabilities in a single platform.

---

## Table of Contents

- [Overview](#overview)
- [Vision and Mission](#vision-and-mission)
- [Platform Features](#platform-features)
- [Subscription Plans](#subscription-plans)
- [Platform Architecture](#platform-architecture)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Security and Governance](#security-and-governance)
- [Development Status](#development-status)
- [Roadmap](#roadmap)
- [Risk Disclaimer](#risk-disclaimer)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

TradeVanta is being developed as a subscription-based trading platform with three core priorities:

1. **Market intelligence** – supporting market research, chart analysis and informed trading decisions.
2. **Risk management** – helping users assess exposure, understand risk and develop disciplined trading practices.
3. **Performance improvement** – enabling traders to document, review and evaluate their trading activities.

The platform is designed around three experiences:

- **Public Website:** Introduces TradeVanta, its services, subscription options and company information.
- **Trading Platform:** Provides authenticated subscribers with their trading tools, analytics, educational resources and account management.
- **Administration Portal:** Provides authorised administrators and staff with secure access to platform operations, user management, governance and internal administration.

## Vision and Mission

### Vision

To become a trusted trading technology platform that empowers individuals to approach financial markets with greater knowledge, discipline and confidence.

### Mission

To make professional-style trading tools, risk awareness, financial education and performance analytics more accessible through an integrated digital platform.

---

## Platform Features

TradeVanta is organised into specialised modules.

| Module | Purpose |
|---|---|
| Dashboard | Central overview of trading activity and platform information. |
| VantaChart | Advanced charting and technical market analysis. |
| Risk Guard | Risk assessment and trading risk-management tools. |
| Performance Analytics | Analysis of trading performance and historical results. |
| Academy | Trading education and learning resources. |
| Notebook | Structured trading research and personal notes. |
| Journal | Trading records, observations and reflections. |
| Strategies | Trading strategy organisation and analysis. |
| VantaNews | Market news and relevant financial information. |
| Sanctuary | A dedicated environment for trader resources and support. |
| Brokers | Broker account management and supported integrations. |
| Trading Accounts | Management and monitoring of connected or manually recorded accounts. |
| Billing & Payments | Subscription management and payment processing. |
| My Account | Personal profile, account settings and security. |
| Tutorials | Platform guidance and instructional resources. |
| Contact Us | Customer support and communication. |

*Module availability may depend on the subscriber's plan, access permissions and integration status.*

### VantaChart

VantaChart is intended to provide an advanced charting environment for market analysis, technical indicators and trading research.

The development direction includes integration with TradingView Advanced Charts, subject to the relevant licensing and implementation requirements.

### Risk Guard

Risk Guard is designed to help traders assess trading exposure and apply more disciplined risk-management practices.

Its intended capabilities include risk calculations, position-sizing support and other risk-monitoring tools.

### Performance Analytics

Performance Analytics is intended to help users evaluate trading activity through structured performance metrics, historical records and analytical insights.

### Academy

TradeVanta Academy is designed to support continuous learning through educational materials, tutorials and structured trading knowledge.

---

## Subscription Plans

TradeVanta follows a tiered subscription model.

| Plan | Description |
|---|---|
| Free Trial | An introductory experience for exploring eligible platform features. |
| Essential | Access to a core selection of trading tools and analytics. |
| Elite | Access to an expanded suite of platform capabilities and premium features. |

Feature entitlements are managed centrally so that access can be controlled according to the user's subscription.

### Payment Infrastructure

The platform is being designed to support payment processing through:

- Flutterwave
- IntaSend
- M-Pesa Daraja

The platform uses USD as its canonical billing currency, with support for displaying relevant currency equivalents where configured.

Payment-provider availability and transaction capabilities depend on the corresponding provider integrations and credentials.

---

## Platform Architecture

TradeVanta uses a modern web application architecture with a separate frontend and backend.

### High-Level Architecture

```text
                    TRADEVANTA
                         |
          +--------------+--------------+
          |              |              |
     Public Website  Trading Platform  Admin Portal
          |              |              |
          +--------------+--------------+
                         |
                    Next.js
                         |
                     REST API
                         |
                    NestJS Backend
                         |
          +--------------+--------------+
          |              |              |
       PostgreSQL    Authentication   Integrations
          |              |              |
        Prisma       Access Control    External APIs
                         |
                 Platform Services
                         |
          +--------------+--------------+
          |              |              |
       Analytics     Risk Management   Notifications
```

### Core Architectural Components

**Frontend**
- Public-facing website.
- Subscriber trading interface.
- Private administrator portal.
- Responsive web application components.

**Backend**
- RESTful API.
- Authentication and session management.
- Role-based access control.
- Subscription and entitlement management.
- Trading and analytics services.
- Email and notification services.
- Administrative and governance services.

**Database**
- PostgreSQL relational database.
- Prisma ORM for database access and migrations.
- Structured records for users, subscriptions, trading data, permissions and platform operations.

---

## Technology Stack

| Technology | Application |
|---|---|
| Next.js | Frontend application |
| React | User interface |
| TypeScript | Application development |
| NestJS | Backend framework |
| Node.js | Backend runtime |
| PostgreSQL | Relational database |
| Prisma | Database ORM and migrations |
| JWT | Authentication and session security |
| bcrypt | Password hashing |
| GitHub Codespaces | Cloud development environment |

Additional integrations and services are introduced as individual platform modules are implemented.

---

## Project Structure

The principal application directories are organised as follows:

```text
TradeVanta/
│
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   │
│   └── src/
│       ├── auth/
│       ├── admin/
│       ├── mail/
│       ├── common/
│       └── ...
│
├── frontend/
│   ├── app/
│   │   └── admin-portal/
│   ├── public/
│   │   └── tradevanta/
│   └── ...
│
├── README.md
└── ...
```

The backend and frontend are maintained as separate application components within the same repository.

---

## Getting Started

### Prerequisites

Before running TradeVanta locally, ensure that you have:

- Node.js and npm.
- Git.
- PostgreSQL 16 or a compatible PostgreSQL environment.
- GitHub Codespaces or a local development environment.
- Access to the required application environment variables.

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd TradeVanta
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Configure the Backend Environment

Create a backend environment file using the project's required configuration variables.

Do not commit environment files containing credentials or secrets.

### 4. Configure the Database

Ensure PostgreSQL is running and that the database connection is correctly configured.

Apply the existing Prisma migrations:

```bash
npx prisma migrate deploy
```

Generate the Prisma client:

```bash
npx prisma generate
```

### 5. Start the Backend

```bash
npm run start:dev
```

The backend development server is configured to run on port `4000`.

The API uses the `/api/v1` route prefix.

### 6. Install Frontend Dependencies

Open another terminal:

```bash
cd frontend
npm install
```

### 7. Start the Frontend

```bash
npm run dev
```

The frontend development server is configured to run on port `3000`.

When using GitHub Codespaces, use the forwarded application URLs rather than assuming that the application is publicly available through localhost.

### 8. Verify the Backend

The health endpoint is:

```text
GET /api/v1/health
```

The API root is not necessarily a browser landing page; application functionality is exposed through its individual API routes.

---

## Environment Configuration

TradeVanta relies on environment-specific configuration for database connectivity, authentication, email delivery, payment processing and external integrations.

Examples of configuration categories include:

| Category | Purpose |
|---|---|
| Database | PostgreSQL connection |
| Authentication | JWT and session configuration |
| Application URLs | Frontend and backend origins |
| Email | Transactional email delivery |
| Mailbox provisioning | Staff company-email provisioning |
| Payments | Payment-provider configuration |
| Market data | External market-data services |
| Security | Encryption and other security settings |

Actual variable names and required values should be taken from the backend configuration and deployment environment.

**Important:** Never commit API keys, database credentials, private keys, access tokens or other secrets to GitHub.

---

## Security and Governance

Security is a foundational requirement of TradeVanta.

The platform is being developed with the following controls:

### Authentication
- Secure password hashing.
- Email verification.
- Password-reset workflows.
- Session management and refresh-token rotation.
- Multi-factor authentication for privileged accounts.
- Staff email verification during onboarding.

### Access Control
- Role-based permissions.
- Server-side authorization checks.
- Separation of subscriber and administrative access.
- Restricted access to sensitive administrative functions.

### Staff Administration
- Controlled staff invitations.
- Staff role and permission management.
- Dedicated administrator portal.
- Company mailbox provisioning workflow.
- Separate personal-email and company-email verification.
- Auditability of sensitive administrative actions.

### Data Protection
- Protected credentials and authentication secrets.
- Encrypted handling of sensitive broker-account information.
- Controlled access to platform records.
- Environment-based management of application secrets.

Security controls and integrations remain subject to implementation, testing and deployment verification.

---

## Development Status

TradeVanta is under active development.

The repository contains the foundational frontend and backend applications, database schema and migrations, authentication infrastructure, administrative functionality and platform service modules.

Development is proceeding incrementally, with emphasis on:

- Reliable backend services.
- Secure authentication and authorisation.
- Subscription entitlement enforcement.
- Consistent database integrity.
- Safe third-party integrations.
- Testing and validation before production deployment.

A module appearing in the platform interface does not necessarily mean that every underlying integration or production capability is operational.

---

## Roadmap

The planned development programme includes:

- [x] Initial frontend and backend application foundations.
- [x] PostgreSQL and Prisma database foundations.
- [x] Subscriber authentication foundation.
- [x] Subscription and entitlement foundations.
- [x] Administrative portal foundation.
- [x] Staff roles and permissions foundation.
- [ ] Complete staff company-mailbox onboarding and verification.
- [ ] Complete administrator and staff security workflows.
- [ ] Integrate and validate TradingView Advanced Charts.
- [ ] Expand Risk Guard capabilities.
- [ ] Expand trading performance analytics.
- [ ] Complete broker integrations and account synchronisation.
- [ ] Complete payment-provider integrations.
- [ ] Expand market intelligence and AI-assisted capabilities.
- [ ] Complete end-to-end testing and production-readiness checks.
- [ ] Production deployment and operational monitoring.

Roadmap items are subject to change as development progresses.

---

## Risk Disclaimer

TradeVanta is a technology and analytical platform. It is not a bank, broker, investment adviser or guarantee of financial returns.

Financial markets involve substantial risk. Trading can result in the loss of some or all invested capital.

Platform information, analytics, educational materials and risk-management tools are provided for informational and educational purposes. They should not be interpreted as personalised investment advice or a recommendation to buy or sell any financial instrument.

Users remain responsible for their own trading decisions and should understand the risks associated with the financial instruments and markets they access.

**TradeVanta does not guarantee profits, trading accuracy or investment performance.**

---

## Contributing

TradeVanta development should follow the established project architecture and coding conventions.

Before submitting changes:

1. Review the existing implementation.
2. Avoid unnecessary changes to approved interfaces and layouts.
3. Keep frontend and backend responsibilities clearly separated.
4. Validate database changes through Prisma.
5. Test authentication and permission-sensitive functionality.
6. Never commit credentials or sensitive configuration.
7. Document significant changes and integration requirements.

Pull requests should clearly explain the purpose of the change, the affected modules and the tests performed.

---

## License

Copyright © 2026 TradeVanta.

All rights reserved unless a separate licence is explicitly published in this repository.

The source code, platform design, branding and associated proprietary materials may not be redistributed or commercially reused without appropriate authorisation.

---

## TradeVanta

**Trade with Insight. Manage Risk. Build Discipline.**

A unified approach to trading technology, analytics and informed decision-making.
