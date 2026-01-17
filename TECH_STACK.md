# ViewPulse Technology Stack

Complete list of technologies, frameworks, and tools used in this project.

## 🎯 Project Overview

**ViewPulse** - A Loom-like video and document sharing platform with real-time engagement tracking and analytics.

---

## 📱 Frontend Stack

### Core Framework
- **React** `^18.2.0` - UI library
- **TypeScript** `^5.2.2` - Type-safe JavaScript
- **Vite** `^5.0.8` - Build tool and dev server

### Routing
- **React Router DOM** `^6.20.0` - Client-side routing

### State Management
- React Hooks (`useState`, `useEffect`, `useContext`, `useCallback`, `useMemo`)
- React Context API - Global state management

### HTTP Client
- **Axios** `^1.6.2` - HTTP client for API calls

### UI & Styling
- **CSS3** - Custom styling
- CSS Modules - Component-scoped styles
- CSS Variables - Theming support

### Media Processing
- **RecordRTC** `^5.6.2` - Screen/camera recording
- **@ffmpeg/ffmpeg** `^0.12.15` - Video processing (optional, can be removed)
- **@ffmpeg/util** `^0.12.2` - FFmpeg utilities

### Document Handling
- **react-pdf** `^7.6.0` - PDF viewer and rendering
- **PDF.js** - PDF.js worker for PDF processing

### Data Visualization
- **Recharts** `^2.10.3` - Chart library for analytics

### Real-time Communication
- **Socket.io Client** `^4.6.1` - WebSocket client for real-time updates

### Utilities
- **date-fns** `^2.30.0` - Date manipulation and formatting

### Backend Services Integration
- **@supabase/supabase-js** `^2.38.4` - Supabase client SDK

---

## 🔧 Backend Stack

### Runtime & Language
- **Node.js** `18+` - JavaScript runtime
- **TypeScript** `^5.2.2` - Type-safe JavaScript
- **ES Modules** - Modern module system

### Web Framework
- **Express.js** `^4.18.2` - Web application framework

### Development Tools
- **tsx** `^4.7.0` - TypeScript execution for development
- **dotenv** `^16.3.1` - Environment variable management

### Database
- **PostgreSQL** `15` - Relational database
- **pg** `^8.16.3` - PostgreSQL client for Node.js
- **Supabase** - PostgreSQL with additional features

### Authentication & Security
- **bcryptjs** `^2.4.3` - Password hashing
- **uuid** `^9.0.1` - UUID generation
- **Supabase Auth** - Authentication service

### File Handling
- **Multer** `^1.4.5-lts.1` - File upload middleware

### Real-time Communication
- **Socket.io** `^4.6.1` - WebSocket server for real-time updates

### Validation
- **Zod** `^3.22.4` - Schema validation

### CORS
- **cors** `^2.8.5` - Cross-Origin Resource Sharing middleware

### Backend Services
- **@supabase/supabase-js** `^2.38.4` - Supabase client SDK

---

## 🗄️ Database & Storage

### Database
- **PostgreSQL 15** - Primary database
- **Supabase** - Managed PostgreSQL with:
  - Row Level Security (RLS)
  - Real-time subscriptions
  - REST API (PostgREST)
  - Storage API

### Storage
- **Supabase Storage** - File storage service
- Local file system (for development uploads)

---

## 🧪 Testing Stack

### Frontend Testing
- **Vitest** `^1.0.4` - Unit testing framework
- **@testing-library/react** `^14.1.2` - React testing utilities
- **@testing-library/jest-dom** `^6.1.5` - DOM matchers
- **@testing-library/user-event** `^14.5.1` - User interaction simulation
- **jsdom** `^23.0.1` - DOM implementation for testing
- **@vitest/coverage-v8** `^1.0.4` - Code coverage
- **@vitest/ui** `^1.0.4` - Test UI

### Backend Testing
- **Jest** `^29.7.0` - Testing framework
- **ts-jest** `^29.1.1` - TypeScript preprocessor for Jest
- **Supertest** `^6.3.3` - HTTP assertion library

### E2E Testing
- **Playwright** `^1.40.0` - End-to-end testing framework

---

## 🛠️ Development Tools

### Code Quality
- **ESLint** `^8.55.0` - Linting
- **@typescript-eslint/parser** `^6.14.0` - TypeScript ESLint parser
- **@typescript-eslint/eslint-plugin** `^6.14.0` - TypeScript ESLint plugin
- **eslint-plugin-react-hooks** `^4.6.0` - React Hooks linting
- **eslint-plugin-react-refresh** `^0.4.5` - React Refresh linting

### Type Definitions
- **@types/node** `^20.10.4`
- **@types/react** `^18.2.43`
- **@types/react-dom** `^18.2.17`
- **@types/express** `^4.17.21`
- **@types/cors** `^2.8.17`
- **@types/pg** `^8.16.0`
- **@types/bcryptjs** `^2.4.6`
- **@types/multer** `^1.4.13`
- **@types/uuid** `^9.0.7`
- **@types/jest** `^29.5.11`
- **@types/supertest** `^6.0.2`

### Build Tools
- **TypeScript Compiler** - Type checking and compilation
- **Vite** - Fast build tool and HMR (Hot Module Replacement)

---

## 🐳 DevOps & Infrastructure

### Containerization
- **Docker** - Container platform
- **Docker Compose** - Multi-container orchestration

### Database
- **PostgreSQL 15 Alpine** - Lightweight PostgreSQL image

### Version Control
- **Git** - Version control system

### Package Management
- **npm** - Node package manager

---

## ☁️ Cloud Services & APIs

### Backend as a Service (BaaS)
- **Supabase** - Backend platform providing:
  - PostgreSQL database
  - Authentication
  - Storage
  - Real-time subscriptions
  - REST API (PostgREST)
  - Row Level Security

---

## 📦 Project Structure

```
viewpulse/
├── frontend/          # React + TypeScript + Vite
├── backend/           # Express.js + TypeScript
├── e2e/              # Playwright E2E tests
├── supabase/         # Database migrations
└── docker-compose.yml # Docker configuration
```

---

## 🔌 APIs & Protocols

### Communication Protocols
- **HTTP/HTTPS** - REST API
- **WebSocket** - Real-time communication (Socket.io)
- **REST** - RESTful API endpoints

### API Endpoints
- `/api/auth` - Authentication
- `/api/content` - Content management
- `/api/analytics` - Analytics data
- `/api/notifications` - Notifications
- `/api/comments` - Comments
- `/api/reactions` - Reactions

---

## 🎨 Frontend Features

### Video Features
- Screen recording
- Camera recording
- Microphone recording
- Video editing (trim, multi-cut)
- Video playback
- Thumbnail generation

### Document Features
- PDF upload
- PDF viewer
- Page navigation
- Text layer rendering

### UI Features
- Responsive design
- Dark/light theme support
- Real-time notifications
- Analytics dashboard
- Content sharing
- Privacy controls

---

## 🔐 Security

### Authentication
- Custom authentication (local tokens)
- Supabase Auth integration
- Password hashing (bcrypt)
- JWT support (configurable)

### Authorization
- Row Level Security (RLS)
- Multi-tenant support
- Role-based access control

### Data Protection
- Environment variable management
- Secure file storage
- Signed URLs for file access
- CORS configuration

---

## 📊 Data & Analytics

### Analytics Tracking
- Video watch progress
- Document page views
- Engagement metrics
- Viewer insights
- Completion rates

### Data Visualization
- Charts (Recharts)
- Analytics dashboards
- Real-time metrics

---

## 🚀 Deployment

### Development
- Local development servers
- Hot Module Replacement (HMR)
- TypeScript watch mode

### Production
- Docker containerization
- Environment-based configuration
- Build optimization

---

## 📝 Summary

### Frontend
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite
- **Styling**: CSS3
- **State**: React Hooks + Context
- **Routing**: React Router
- **HTTP**: Axios
- **Real-time**: Socket.io Client

### Backend
- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: PostgreSQL 15
- **ORM/Client**: pg (node-postgres)
- **Real-time**: Socket.io
- **File Upload**: Multer

### Database & Storage
- **Database**: PostgreSQL 15 (via Supabase)
- **Storage**: Supabase Storage
- **Migrations**: SQL migration files

### Testing
- **Unit Tests**: Vitest (Frontend), Jest (Backend)
- **E2E Tests**: Playwright
- **Coverage**: Vitest Coverage

### DevOps
- **Containers**: Docker + Docker Compose
- **CI/CD**: GitHub Actions (if configured)

### Services
- **BaaS**: Supabase
- **Auth**: Supabase Auth + Custom
- **Storage**: Supabase Storage

---

## 🔄 Real-time Features

- WebSocket connections (Socket.io)
- Real-time notifications
- Live analytics updates
- Real-time comments
- Live viewer tracking

---

## 📈 Performance

### Frontend
- Vite for fast builds
- Code splitting
- Lazy loading
- Optimized bundle size

### Backend
- Connection pooling (pg)
- Efficient database queries
- File streaming
- Caching strategies

---

## 🎯 Key Technologies by Category

| Category | Technology |
|----------|-----------|
| **Frontend Framework** | React 18 |
| **Backend Framework** | Express.js |
| **Language** | TypeScript |
| **Database** | PostgreSQL 15 |
| **Build Tool** | Vite |
| **Testing** | Vitest, Jest, Playwright |
| **Real-time** | Socket.io |
| **Storage** | Supabase Storage |
| **Auth** | Supabase Auth + Custom |
| **Containerization** | Docker |

---

**Last Updated**: Complete tech stack documentation
