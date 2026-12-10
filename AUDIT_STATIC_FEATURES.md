# AUDIT FITUR STATIS/MOCK YANG PERLU DIPERBAIKI
**Tanggal:** 2026-12-10  
**Status:** Setelah merge branch `fix/midtrans-snap-endpoint` ke main

---

## RINGKASAN
- **Sudah terhubung API (✅):** 35+ halaman
- **Masih statis/mock (❌):** 11 item kritis (9 FE + 2 BE blockers)
- **Butuh backend endpoints baru:** 8 endpoints

---

## FRONTEND (Kyle) - 9 ITEM

| # | Halaman/Komponen | Masalah | Solusi | Estimasi |
|---|------------------|---------|--------|----------|
| **FE-1** | `components/kasir/KasirSidebar.tsx` | Hardcoded user profile | Pakai `useActiveUserProfile()` hook | 0.5h |
| **FE-2** | `components/pemilik/PemilikSidebar.tsx` | Hardcoded user profile | Pakai `useActiveUserProfile()` hook | 0.5h |
| **FE-3** | `components/admin/AdminSidebar.tsx` | Hardcoded user profile | Pakai `useActiveUserProfile()` hook | 0.5h |
| **FE-4** | `components/gudang/GudangSidebar.tsx` | Hardcoded user profile | Pakai `useActiveUserProfile()` hook | 0.5h |
| **FE-5** | `app/(kasir)/kasir/pengaturan/page.tsx` | Hanya localStorage | CRUD ke backend `/kasir/settings` | 2h |
| **FE-6** | `app/(pemilik)/pemilik/laporan-scm/page.tsx` | OTIF 98.5%, Waste 1.6%, ITR 6.4x hardcoded | Hitung dari `dbPOs` + backend analytics | 2h |
| **FE-7** | `app/(pemasok)/pemasok/dashboard/page.tsx` | "PT Tani Makmur Sejahtera" hardcoded | Ambil dari `useMySupplierProfile()` | 0.5h |
| **FE-8** | `lib/pos-products.ts` | 7 produk fallback hardcoded | Hapus fallback, tampilkan loading/empty | 1h |
| **FE-9** | `components/kasir/KpiCards.tsx` | "Pesanan Pending = 0" hardcoded | Pakai `pendingOrders` dari backend | 1h |
| **FE-10** | `features/auth/components/RoleGuard.tsx:19` & `middleware.ts:11` | `BYPASS_ROLE_GUARD = true` | Hapus bypass, aktifkan guard | 0.5h |
| **FE-11** | `app/(pemilik)/pemilik/pemasok/page.tsx` | Tombol "Buat PO" cuma link ke list | Tambah modal buat PO per supplier/item | 2h |
| **FE-12** | `app/(pemilik)/pemilik/pembelian/page.tsx` | List PO only, no create | Tambah modal "Buat PO Baru" (mirip Gudang) | 2h |

---

## BACKEND (sunran) - 11 ITEM

| # | Area | Masalah | Solusi | Estimasi |
|---|------|---------|--------|----------|
| **BE-1** | `SupplierItem` model | Missing `ingredientId` field | Add relation ke `Ingredient`, migrasi | 2h |
| **BE-2** | Flask `/api/v1/ml/products` | Return `[]` | Sync products dari NestJS (cron/event) | 3h |
| **BE-3** | Webhook Midtrans | Tidak idempoten | Tambah kolom `midtrans_notification_id` unique + guard | 2h |
| **BE-4** | Rate limiting | Endpoint ML & Payment terbuka | Guard di `ml.controller.ts` & `payment.controller.ts` | 2h |
| **BE-5** | Confidence score | Hardcoded 0.85 di Flask | Hitung dari `prediction_interval` model | 2h |
| **BE-6** | Cron ML | N+1 query >50 business lambat | Batch query, parallel per business | 3h |
| **BE-7** | Audit trail webhook | `userId: "system"`, no raw payload | Simpan `notification_id`, `received_at`, `raw_payload` | 2h |
| **BE-8** | Manual cron trigger | Tidak ada endpoint test | Tambah `POST /ml/cron/run` | 1h |
| **BE-9** | Kasir Settings | Tidak ada endpoint | CRUD `/kasir/settings` (outletName, printer, payment methods, tax) | 2h |
| **BE-10** | SCM Analytics | Tidak ada endpoint OTIF/Waste/ITR | `GET /analytics/scm` hitung dari PO + inventory | 3h |
| **BE-11** | Pending Orders Kasir | Field `pendingOrders` tidak ada | Tambah ke `KasirTodayStats` response | 1h |

---

## PRIORITAS EKSEKUSI

### Sprint 1 (Hari 1-2) - Blocker Utama
| Task | Agent | Branch |
|------|-------|--------|
| FE-10: Hapus BYPASS_ROLE_GUARD | Kyle | `feature/fix-role-guards` |
| FE-1..4: Sidebar pakai profil sesi | Kyle | `feature/sidebar-user-profile` |
| BE-9: Endpoint Kasir Settings | sunran | `feature/kasir-settings-api` |
| FE-5: Kasir Pengaturan CRUD | Kyle | `feature/kasir-settings-fe` (butuh BE-9) |

### Sprint 2 (Hari 2-3) - Owner PO Flow
| Task | Agent | Branch |
|------|-------|--------|
| FE-11: Owner Pemasok → Buat PO per item | Kyle | `feature/owner-create-po` |
| FE-12: Owner Pembelian → Modal Buat PO | Kyle | `feature/owner-create-po` (same) |

### Sprint 3 (Hari 3-4) - Data Quality & Analytics
| Task | Agent | Branch |
|------|-------|--------|
| BE-1: SupplierItem.ingredientId | sunran | `feature/supplier-ingredient-relation` |
| BE-10: SCM Analytics (OTIF/Waste/ITR) | sunran | `feature/scm-analytics` |
| FE-6: Laporan SCM pakai data real | Kyle | `feature/scm-report-real` (butuh BE-10) |
| BE-11: Pending Orders count | sunran | `feature/kasir-pending-orders` |
| FE-9: KPI Cards pakai pendingOrders | Kyle | `feature/kasir-kpi-real` (butuh BE-11) |

### Sprint 4 (Hari 4-5) - ML & Infra
| Task | Agent | Branch |
|------|-------|--------|
| BE-2: Flask products sync | sunran | `feature/ml-products-sync` |
| BE-4: Rate limiting | sunran | `feature/rate-limiting` |
| BE-3: Webhook idempotency | sunran | `feature/webhook-idempotency` |
| BE-5: Confidence score real | sunran | `feature/ml-confidence-score` |
| BE-6: Cron optimization | sunran | `feature/cron-optimization` |
| BE-7: Audit trail webhook | sunran | `feature/webhook-audit-trail` |
| BE-8: Manual cron trigger | sunran | `feature/ml-cron-trigger` |
| FE-7: Pemasok dashboard company name | Kyle | `feature/pemasok-company-name` |
| FE-8: Hapus fallback POS products | Kyle | `feature/pos-products-no-fallback` |

---

## DEPENDENCY GRAPH

```
BE-9 ──► FE-5 (Kasir Settings)
BE-10 ─┬► FE-6 (SCM Report)
       └── (butuh BE-1 dulu untuk supplier mapping)
BE-11 ─► FE-9 (KPI Pending)
BE-2  ─► ML predictions accuracy
BE-1  ─► Better PO creation (ingredient mapping)
```

---

## CATATAN TEKNIS

### Backend Endpoints Baru Diperlukan:
```
GET    /api/v1/kasir/settings           # Ambil pengaturan POS
PUT    /api/v1/kasir/settings           # Update pengaturan POS
GET    /api/v1/analytics/scm            # OTIF, Waste, ITR, dll
POST   /api/v1/ml/cron/run              # Manual trigger ML cron
GET    /api/v1/kasir/stats/today        # Tambah pendingOrders field
```

### Database Migrasi:
- `SupplierItem.ingredientId` (FK ke Ingredient, nullable)
- `KasirSettings` table (outletName, printer, paymentMethods JSON, taxRate)
- `MidtransNotification` table (idempotency + audit)
- `MLProductSync` tracking table

### Frontend Hooks Baru:
```typescript
useActiveUserProfile()      // untuk sidebar
useKasirSettings()          // CRUD settings
useSCMAnalytics()           // OTIF/Waste/ITR
usePendingOrders()          // KPI kasir
```

---

## STATUS KERJA

- [ ] sunran: Claim task & buat branch
- [ ] Kyle: Claim task & buat branch  
- [ ] PM: Review PR & merge ke main setelah test
