-- CreateTable
CREATE TABLE "abl_users" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'patient',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_profiles" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'patient',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_otps" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'login',
    "otpHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,

    CONSTRAINT "abl_otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_partners" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "slug" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "operationalRadiusKm" INTEGER NOT NULL DEFAULT 15,
    "verificationStatus" TEXT NOT NULL DEFAULT 'pending',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "stnkUrl" TEXT,
    "sioUrl" TEXT,
    "fleetPhotoUrl" TEXT,
    "bankName" TEXT,
    "bankAccountNumber" TEXT,
    "bankAccountHolder" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_partner_price_rules" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "serviceType" TEXT NOT NULL,
    "minAmount" INTEGER NOT NULL,
    "maxAmount" INTEGER NOT NULL,

    CONSTRAINT "abl_partner_price_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_ambulance_units" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "unitCode" TEXT NOT NULL,
    "serviceType" TEXT NOT NULL,
    "supportLevel" TEXT NOT NULL,
    "badgeLabel" TEXT,
    "plateNumber" TEXT,
    "baseArea" TEXT NOT NULL,
    "cardColor" TEXT NOT NULL DEFAULT 'mint',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_ambulance_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_orders" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "patientUserId" TEXT,
    "partnerId" TEXT,
    "selectedUnitId" TEXT,
    "serviceType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_confirmation',
    "paymentStatus" TEXT NOT NULL DEFAULT 'unpaid',
    "paymentMethod" TEXT NOT NULL DEFAULT 'manual_transfer_admin',
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "pickupAddress" TEXT NOT NULL,
    "destinationAddress" TEXT NOT NULL,
    "notes" TEXT,
    "estimatedPriceMin" INTEGER,
    "estimatedPriceMax" INTEGER,
    "paymentProofUrl" TEXT,
    "paymentSubmittedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_order_status_history" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "abl_order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_driver_assignments" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "abl_driver_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abl_app_settings" (
    "key" TEXT NOT NULL,
    "valueJson" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abl_app_settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "abl_users_phone_key" ON "abl_users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "abl_profiles_phone_key" ON "abl_profiles"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "abl_partners_slug_key" ON "abl_partners"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "abl_orders_orderNumber_key" ON "abl_orders"("orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "abl_driver_assignments_orderId_key" ON "abl_driver_assignments"("orderId");

-- AddForeignKey
ALTER TABLE "abl_profiles" ADD CONSTRAINT "abl_profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "abl_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_otps" ADD CONSTRAINT "abl_otps_userId_fkey" FOREIGN KEY ("userId") REFERENCES "abl_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_partners" ADD CONSTRAINT "abl_partners_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "abl_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_partner_price_rules" ADD CONSTRAINT "abl_partner_price_rules_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "abl_partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_ambulance_units" ADD CONSTRAINT "abl_ambulance_units_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "abl_partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_orders" ADD CONSTRAINT "abl_orders_patientUserId_fkey" FOREIGN KEY ("patientUserId") REFERENCES "abl_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_orders" ADD CONSTRAINT "abl_orders_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "abl_partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_orders" ADD CONSTRAINT "abl_orders_selectedUnitId_fkey" FOREIGN KEY ("selectedUnitId") REFERENCES "abl_ambulance_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_order_status_history" ADD CONSTRAINT "abl_order_status_history_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "abl_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_driver_assignments" ADD CONSTRAINT "abl_driver_assignments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "abl_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abl_driver_assignments" ADD CONSTRAINT "abl_driver_assignments_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "abl_ambulance_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
