# PROJECT PLAN: SCM F&B - Capstone Project

**Project:** SCM F&B (Supply Chain Management for Food & Beverage)
**Tech Stack:** Next.js (Frontend) + NestJS/Prisma (Backend) + MySQL (Database) + Flask (ML Service)
**Team:** sunran (Backend), Kyle (Frontend), Judas (Project Manager)

---

## 📋 CURRENT STATE AUDIT SUMMARY

### ✅ **Already Working (Backend → Frontend Connected)**
| Module | Backend Endpoints | Frontend Pages | Status |
|--------|-------------------|----------------|--------|
| **Auth** | `/auth/login`, `/auth/register`, `/auth/me` | Login, Register, RoleGuard | ✅ Connected |
| **Products** | CRUD + BOM | `/pemilik/produk`, kasir catalog | ✅ Connected |
| **Inventory** | CRUD, opname, dispatch, movements | `/gudang/inventaris`, `/gudang/opname` | ✅ Connected |
| **Orders** | CRUD, status transitions, stock deduction | `/kasir` (PosTerminal), `/pemilik/dashboard`, `/pemilik/pesanan` | ✅ Connected |
| **Purchase Orders** | CRUD, QC status | `/pemilik/pembelian`, `/gudang/penerimaan-qc` | ✅ Connected |
| **Suppliers** | CRUD | `/pemilik/pemasok`, `/admin/pemasok` | ✅ Connected |
| **Dashboard** | Owner overview, SCM pipeline, admin stats | `/pemilik/dashboard`, `/admin/dashboard` | ✅ Connected |
| **Production** | Kitchen batches | `/pemilik/produksi`, `/gudang/pengeluaran-kitchen` | ✅ Connected |
| **Distribution** | Branch transfers | `/pemilik/distribusi`, `/gudang/distribusi` | ✅ Connected |

### ❌ **Gaps & Missing Features**

| # | Feature | Priority | Estimated Effort | Branch |
|---|---------|----------|------------------|--------|
| 1 | **Midtrans Sandbox Payment Integration** | 🔴 Critical | 3-4 days | `feature/midtrans-payment` |
| 2 | **ML Stock Prediction Service (Flask)** | 🔴 Critical | 5-7 days | `feature/ml-stock-prediction` |
| 3 | **Kasir Page Enhancement** (separate from owner) | 🟡 High | 2-3 days | `feature/kasir-page-enhancement` |
| 4 | **Supplier Stock Alert System** | 🟡 High | 2-3 days | `feature/supplier-stock-alert` |
| 5 | **Dummy Dataset Generator for ML** | 🔴 Critical | 1-2 days | `feature/ml-dummy-dataset` |
| 6 | **API Contract Validation & Type Safety** | 🟡 High | 2-3 days | `fix/api-contract-validation` |
| 7 | **Error Handling & Loading States** | 🟢 Medium | 2-3 days | `fix/error-handling-loading` |
| 8 | **Real-time Notifications (WebSocket)** | 🟢 Medium | 3-4 days | `feature/websocket-notifications` |
| 9 | **Unit & Integration Tests** | 🟢 Medium | 3-4 days | `feature/test-coverage` |
| 10 | **Deployment Config (Docker, CI/CD)** | 🟢 Medium | 2-3 days | `feature/deployment-config` |

---

## 🎯 DETAILED TASK BREAKDOWN

### 1. MIDTRANS SANDBOX PAYMENT INTEGRATION (`feature/midtrans-payment`)

**Backend (sunran):**
- [ ] Create `PaymentModule` with `PaymentController`, `PaymentService`
- [ ] Add Midtrans dependencies: `midtrans-client`
- [ ] Environment variables in `.env`:
  ```
  MIDTRANS_SERVER_KEY=<user_will_fill>
  MIDTRANS_CLIENT_KEY=<user_will_fill>
  MIDTRANS_IS_PRODUCTION=false
  ```
- [ ] Endpoints:
  - `POST /payment/create-transaction` - Create Midtrans Snap token
  - `POST /payment/notification` - Handle Midtrans webhook (payment status)
  - `GET /payment/status/:orderId` - Check payment status
- [ ] Update Orders: add `midtransOrderId`, `midtransTransactionId`, `paymentStatus` fields
- [ ] Integrate with Orders: when status=paid & paymentMethod=qris → call Midtrans

**Frontend (Kyle):**
- [ ] Add Midtrans Snap.js script loader in `PosTerminal`
- [ ] Update payment modal: when method="qris" → call backend `/payment/create-transaction`
- [ ] Display dynamic QRIS from Midtrans Snap token
- [ ] Poll payment status or handle redirect/callback
- [ ] Show payment status: pending → success/failed

**Database (Prisma):**
- [ ] Add fields to `Order` model:
  ```prisma
  midtransOrderId   String?   @map("midtrans_order_id")
  midtransTransactionId String? @map("midtrans_transaction_id")
  paymentStatus     String?   @default("pending") @map("payment_status") // pending, success, failed, expired
  ```

---

### 2. ML STOCK PREDICTION SERVICE (`feature/ml-stock-prediction`)

**Architecture:** Separate Flask API service (pure Python) called by NestJS

**Flask Service Structure (sunran):**
```
backend/ml-service/
├── app.py                 # Flask entry point
├── requirements.txt       # Python deps
├── models/
│   ├── __init__.py
│   ├── predictor.py       # ML model wrapper
│   └── trainer.py         # Model training script
├── data/
│   ├── generator.py       # Dummy dataset generator
│   └── sample_sales.csv   # Generated data
├── api/
│   ├── routes.py          # Flask routes
│   └── schemas.py         # Request/Response validation
└── config.py              # Configuration
```

**ML Features (sunran):**
- [ ] **Dummy Dataset Generator** - Generate 12 months of daily sales per product
  - Seasonal patterns (weekends, holidays)
  - Product-specific trends
  - Weather/events impact simulation
- [ ] **Model Options** (choose one):
  - **Prophet** (Facebook) - Time series forecasting
  - **XGBoost/LightGBM** - Gradient boosting with features
  - **ARIMA/SARIMA** - Classical time series
  - **Simple Moving Average + Exponential Smoothing** - Baseline
- [ ] **Prediction Endpoint**: `POST /predict`
  ```json
  {
    "business_id": "uuid",
    "product_ids": ["uuid1", "uuid2"],
    "horizon_days": 30,
    "include_supplier_alert": true
  }
  ```
- [ ] **Response**:
  ```json
  {
    "predictions": [
      {
        "product_id": "uuid",
        "product_name": "Cold Brew",
        "daily_forecast": [{"date": "2026-01-15", "predicted_qty": 45}, ...],
        "total_needed": 1350,
        "current_stock": 500,
        "reorder_point": 200,
        "supplier_alert": false,
        "recommended_po_qty": 1000
      }
    ],
    "supplier_alerts": [
      {"supplier_id": "uuid", "supplier_name": "PT Kopi Nusantara", "items_at_risk": ["Biji Kopi Arabika"], "risk_level": "high"}
    ]
  }
  ```

**NestJS Integration (sunran):**
- [ ] Create `MlModule` with `MlService` (HTTP client to Flask)
- [ ] Add config: `ML_SERVICE_URL=http://localhost:5001`
- [ ] Endpoint: `GET /ml/stock-prediction?horizon=30`
- [ ] Schedule: Daily cron job to generate predictions & alerts

**Frontend (Kyle):**
- [ ] New page: `/pemilik/prediksi-stok` (Owner only)
- [ ] Dashboard widget: "Prediksi Stok 30 Hari"
- [ ] Supplier alert panel in `/pemilik/pembelian` & `/pemilik/monitoring`
- [ ] Visualization: Chart.js / Recharts for forecast

---

### 3. KASIR PAGE ENHANCEMENT (`feature/kasir-page-enhancement`)

**Current Issue:** Kasir only has `/kasir` with PosTerminal. Need dedicated pages for:
- [ ] `/kasir` - Main POS (exists)
- [ ] `/kasir/riwayat` - Transaction history (exists in pemilik, need kasir-specific)
- [ ] `/kasir/antrean` - Held orders management (exists in PosTerminal modal, make page)
- [ ] `/kasir/pengaturan` - POS settings (printer, payment methods)
- [ ] `/kasir/laporan-harian` - Daily closing report

**Frontend (Kyle):**
- [ ] Create layout: `app/(kasir)/kasir/layout.tsx` (exists)
- [ ] Add sidebar navigation for kasir role
- [ ] Move shared components to `components/kasir/`
- [ ] Ensure role-based access: only `kasir` role can access

---

### 4. SUPPLIER STOCK ALERT SYSTEM (`feature/supplier-stock-alert`)

**Backend (sunran):**
- [ ] Add `supplierStockAlert` field to `Supplier` or new `SupplierAlert` model
- [ ] Cron job: Check supplier stock daily via ML prediction
- [ ] Notify: Email/WA/In-app notification to owner
- [ ] API: `GET /suppliers/:id/stock-risk`

**Frontend (Kyle):**
- [ ] Alert badge on supplier cards
- [ ] Dedicated alert page: `/pemilik/pemasok/alert`
- [ ] Integration in PO creation: show supplier risk before ordering

---

### 5. DUMMY DATASET GENERATOR (`feature/ml-dummy-dataset`)

**Flask Service (sunran):**
- [ ] `data/generator.py` - Generate realistic sales data
- [ ] Parameters:
  - 50+ products with categories
  - 365 days of history
  - Seasonal patterns (Ramadhan, weekends, holidays)
  - Product lifecycle (new product launch, declining)
  - Weather correlation (rainy = more hot drinks)
- [ ] Output: CSV + JSON for training

---

## 🌿 BRANCHING STRATEGY

```
main
├── feature/midtrans-payment
├── feature/ml-stock-prediction
├── feature/kasir-page-enhancement
├── feature/supplier-stock-alert
├── feature/ml-dummy-dataset
├── fix/api-contract-validation
├── fix/error-handling-loading
├── feature/websocket-notifications
├── feature/test-coverage
└── feature/deployment-config
```

**Rules:**
- Each feature/fix = **one branch**
- Branch naming: `feature/<name>` or `fix/<name>`
- PR required for each branch
- No direct commits to main
- Code review by Judas (PM) before merge

---

## 📅 IMPLEMENTATION SEQUENCE

### Phase 1: Foundation (Week 1)
1. `fix/api-contract-validation` - Validate all API contracts, fix type mismatches
2. `feature/ml-dummy-dataset` - Generate dummy data for ML
3. `feature/ml-stock-prediction` - Build Flask ML service + NestJS integration

### Phase 2: Critical Features (Week 2)
4. `feature/midtrans-payment` - Payment integration
5. `feature/kasir-page-enhancement` - Complete kasir pages
6. `feature/supplier-stock-alert` - Supplier risk alerts

### Phase 3: Polish (Week 3)
7. `fix/error-handling-loading` - Global error boundaries, loading states
8. `feature/websocket-notifications` - Real-time updates
9. `feature/test-coverage` - Unit/integration tests
10. `feature/deployment-config` - Docker, CI/CD

---

## 🔧 TECHNICAL DEBT TO FIX DURING AUDIT

### Backend (sunran):
- [ ] Add Swagger/OpenAPI documentation for all endpoints
- [ ] Implement global exception filter with proper error codes
- [ ] Add request validation pipes (class-validator)
- [ ] Implement rate limiting (ThrottlerModule)
- [ ] Add logging (Winston/Pino)
- [ ] Fix: Orders service duplicates stock deduction logic (create + updateStatus)
- [ ] Add database indexes for frequent queries
- [ ] Implement soft deletes where needed

### Frontend (Kyle):
- [ ] Add React Query error boundaries
- [ ] Implement global loading states
- [ ] Add TypeScript strict mode fixes
- [ ] Optimize bundle size (code splitting)
- [ ] Add accessibility (ARIA labels, keyboard nav)
- [ ] Fix: PosTerminal uses localStorage for held orders → should use backend
- [ ] Add E2E tests (Playwright/Cypress)

---

## 📝 ENVIRONMENT VARIABLES NEEDED

### Backend `.env` (add to existing):
```env
# Midtrans
MIDTRANS_SERVER_KEY=<user_will_fill>
MIDTRANS_CLIENT_KEY=<user_will_fill>
MIDTRANS_IS_PRODUCTION=false

# ML Service
ML_SERVICE_URL=http://localhost:5001
ML_SERVICE_API_KEY=<generate_secure_key>

# Notifications (optional)
ONESIGNAL_APP_ID=<optional>
ONESIGNAL_API_KEY=<optional>
WHATSAPP_API_URL=<optional>
WHATSAPP_API_TOKEN=<optional>
```

### Frontend `.env.local` (add to existing):
```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=<user_will_fill>
NEXT_PUBLIC_ML_SERVICE_URL=http://localhost:5001
```

---

## ✅ DEFINITION OF DONE PER FEATURE

| Feature | Backend Done | Frontend Done | Tested | Doc Updated |
|---------|--------------|---------------|--------|-------------|
| Midtrans Payment | ☐ | ☐ | ☐ | ☐ |
| ML Stock Prediction | ☐ | ☐ | ☐ | ☐ |
| Kasir Pages | ☐ | ☐ | ☐ | ☐ |
| Supplier Alerts | ☐ | ☐ | ☐ | ☐ |
| Dummy Dataset | ☐ | N/A | ☐ | ☐ |

---

## 🎯 NEXT IMMEDIATE ACTIONS

1. **Create branch `fix/api-contract-validation`** - Audit all API contracts
2. **Create branch `feature/ml-dummy-dataset`** - Build Flask service + data generator
3. **Create branch `feature/ml-stock-prediction`** - ML model + NestJS integration
4. **Create branch `feature/midtrans-payment`** - Payment integration
5. **Create branch `feature/kasir-page-enhancement`** - Complete kasir pages

---

*Document created by Judas (Project Manager)*
*All branches to be reviewed before merge to main*