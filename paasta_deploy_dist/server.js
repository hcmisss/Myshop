// server.ts
import crypto2 from "crypto";
import dotenv from "dotenv";
import express from "express";
import fs2 from "fs";
import path2 from "path";

// src/utils/pricing.ts
var SNAPP_PAY_COMMISSION_NOTICE = "\u062F\u0631 \u067E\u0631\u062F\u0627\u062E\u062A \u0642\u0633\u0637\u06CC \u062A\u062E\u0641\u06CC\u0641 \u0627\u0639\u0645\u0627\u0644 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F \u0628\u0647 \u062F\u0644\u06CC\u0644 \u06A9\u0627\u0631\u0645\u0632\u062F \u0627\u0633\u0646\u067E\u200C\u067E\u06CC";
var PERSIAN_DIGITS = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
function toPersianDigits(input) {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}
function normalizeDigitsToEnglish(input) {
  return input.replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 1632));
}
function formatToman(amount) {
  const rounded = Math.max(0, Math.round(amount));
  const formatted = rounded.toLocaleString("en-US");
  return `${toPersianDigits(formatted)} \u062A\u0648\u0645\u0627\u0646`;
}
function calculateProductDiscount(originalPrice, discountPercent, variantPriceDelta = 0) {
  const basePrice = Math.max(0, Math.round(originalPrice + variantPriceDelta));
  const clampedPercent = Math.min(90, Math.max(0, Math.round(discountPercent)));
  const discountAmount = Math.round(basePrice * clampedPercent / 100);
  const discountedPrice = Math.max(0, basePrice - discountAmount);
  return {
    basePrice,
    discountPercent: clampedPercent,
    discountAmount,
    discountedPrice
  };
}
function getEffectiveItemPrice(product, paymentMethod, variantPriceDelta = 0, installmentCount = 4) {
  const { basePrice, discountAmount, discountedPrice } = calculateProductDiscount(
    product.originalPrice,
    product.discountPercent,
    variantPriceDelta
  );
  if (paymentMethod === "snapppay") {
    const safeInstallments = Math.max(1, installmentCount);
    return {
      originalUnitPrice: basePrice,
      appliedUnitPrice: basePrice,
      discountAmount: 0,
      discountApplied: false,
      monthlyInstallment: Math.ceil(basePrice / safeInstallments),
      notice: SNAPP_PAY_COMMISSION_NOTICE
    };
  }
  return {
    originalUnitPrice: basePrice,
    appliedUnitPrice: discountedPrice,
    discountAmount,
    discountApplied: discountAmount > 0,
    monthlyInstallment: 0
  };
}
function validateCouponForAmount(coupon, eligibleCashSubtotal) {
  if (!coupon) {
    return { valid: false, discountAmount: 0, reason: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u0627\u0631\u062F \u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." };
  }
  if (!coupon.active) {
    return { valid: false, discountAmount: 0, reason: "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A." };
  }
  if (eligibleCashSubtotal <= 0) {
    return {
      valid: false,
      discountAmount: 0,
      reason: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0641\u0642\u0637 \u0631\u0648\u06CC \u0633\u0641\u0627\u0631\u0634\u200C\u0647\u0627\u06CC \u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0642\u062F\u06CC \u0642\u0627\u0628\u0644 \u0627\u0639\u0645\u0627\u0644 \u0627\u0633\u062A."
    };
  }
  if (eligibleCashSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `\u062D\u062F\u0627\u0642\u0644 \u0645\u0628\u0644\u063A \u062E\u0631\u06CC\u062F \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u06A9\u062F ${formatToman(coupon.minOrderAmount)} \u0627\u0633\u062A.`
    };
  }
  const rawDiscount = coupon.type === "percent" ? Math.round(eligibleCashSubtotal * Math.min(80, Math.max(0, coupon.value)) / 100) : Math.max(0, Math.round(coupon.value));
  const discountAmount = Math.min(eligibleCashSubtotal, rawDiscount);
  return { valid: true, discountAmount };
}
function calculateCartTotals(items, products, checkoutPaymentMethod, coupon, installmentCount = 4) {
  let subtotalOriginal = 0;
  let productDiscountTotal = 0;
  let subtotalAfterProductDiscount = 0;
  let itemCount = 0;
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || item.quantity <= 0) continue;
    const delta = item.selectedSpecialVariant?.priceDelta ?? 0;
    const pricing = getEffectiveItemPrice(product, checkoutPaymentMethod, delta, installmentCount);
    subtotalOriginal += pricing.originalUnitPrice * item.quantity;
    productDiscountTotal += pricing.discountAmount * item.quantity;
    subtotalAfterProductDiscount += pricing.appliedUnitPrice * item.quantity;
    itemCount += item.quantity;
  }
  let couponDiscount = 0;
  if (coupon && checkoutPaymentMethod === "cash") {
    const couponResult = validateCouponForAmount(coupon, subtotalAfterProductDiscount);
    if (couponResult.valid) {
      couponDiscount = couponResult.discountAmount;
    }
  }
  const finalPayable = Math.max(0, subtotalAfterProductDiscount - couponDiscount);
  const monthlyInstallment = checkoutPaymentMethod === "snapppay" && finalPayable > 0 ? Math.ceil(finalPayable / Math.max(1, installmentCount)) : 0;
  return {
    subtotalOriginal,
    productDiscountTotal,
    subtotalAfterProductDiscount,
    couponDiscount,
    finalPayable,
    monthlyInstallment,
    itemCount
  };
}
function validateIranianPhone(rawPhone) {
  const normalized = normalizeDigitsToEnglish(rawPhone).replace(/[\s-]/g, "");
  return /^09\d{9}$/.test(normalized);
}
function validatePostalCode(rawCode) {
  const normalized = normalizeDigitsToEnglish(rawCode).replace(/[\s-]/g, "");
  return /^\d{10}$/.test(normalized);
}
function computeSalesAnalytics(orders) {
  const paidOrdersList = orders.filter((o) => o.paymentStatus === "paid");
  const totalRevenue = paidOrdersList.reduce((sum, o) => sum + o.finalPayable, 0);
  const cashPaid = paidOrdersList.filter((o) => o.paymentMethod === "cash");
  const snappPaid = paidOrdersList.filter((o) => o.paymentMethod === "snapppay");
  const cashRevenue = cashPaid.reduce((sum, o) => sum + o.finalPayable, 0);
  const snappPayRevenue = snappPaid.reduce((sum, o) => sum + o.finalPayable, 0);
  const buckets = /* @__PURE__ */ new Map();
  const shamsiFormatter = new Intl.DateTimeFormat("fa-IR", {
    day: "numeric",
    month: "short"
  });
  const sortedOrders = [...orders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  for (const order of sortedOrders) {
    const dt = new Date(order.createdAt);
    const monthLabel = Number.isNaN(dt.getTime()) ? "\u0633\u0627\u06CC\u0631" : shamsiFormatter.format(dt);
    const existing = buckets.get(monthLabel) ?? { revenue: 0, orders: 0 };
    existing.orders += 1;
    if (order.paymentStatus === "paid") {
      existing.revenue += order.finalPayable;
    }
    buckets.set(monthLabel, existing);
  }
  const series = Array.from(buckets.entries()).slice(-7).map(([label, data]) => ({
    label,
    revenue: data.revenue,
    orders: data.orders
  }));
  return {
    totalRevenue,
    totalOrders: orders.length,
    paidOrders: paidOrdersList.length,
    pendingOrFailedOrders: orders.length - paidOrdersList.length,
    averageOrderValue: paidOrdersList.length > 0 ? Math.round(totalRevenue / paidOrdersList.length) : 0,
    cashRevenue,
    snappPayRevenue,
    cashOrdersCount: cashPaid.length,
    snappPayOrdersCount: snappPaid.length,
    series
  };
}

// src/utils/appearance.ts
var UPLOADED_BANNER_ASSETS = {
  boombox4: "/assets/aistudio/Picsart_26-11-29_21-37-36-785_33ae0d65.jpg",
  auraStudio5: "/assets/aistudio/Picsart_26-11-29_21-37-58-788_9f51251b.jpg",
  baseus65: "/assets/aistudio/Picsart_26-11-29_21-37-46-810_9771418c.jpg",
  giftGuide: "/assets/aistudio/Picsart_26-11-29_21-38-07-315_fc2f0fee.jpg",
  watchSale: "/assets/aistudio/Picsart_26-11-29_21-37-24-801_f928d042.jpg",
  powerbankWide: "/assets/aistudio/Picsart_26-11-29_21-38-15-980_70f57653.jpg",
  glassWide: "/assets/aistudio/Picsart_26-11-29_21-38-25-605_d06a5b5b.jpg"
};
var BANNER_GALLERY_PRESETS = [
  { label: "\u0628\u0646\u0631 JBL Boombox 4", category: "\u0628\u0646\u0631 \u0627\u0635\u0644\u06CC", url: UPLOADED_BANNER_ASSETS.boombox4 },
  { label: "\u0628\u0646\u0631 Harman Kardon Aura 5", category: "\u0628\u0646\u0631 \u0627\u0635\u0644\u06CC", url: UPLOADED_BANNER_ASSETS.auraStudio5 },
  { label: "\u0628\u0646\u0631 \u0634\u0627\u0631\u0698\u0631 \u0648 \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 Baseus", category: "\u0628\u0646\u0631 \u0627\u0635\u0644\u06CC", url: UPLOADED_BANNER_ASSETS.baseus65 },
  { label: "\u0628\u0646\u0631 \u067E\u06A9\u06CC\u062C \u0647\u062F\u06CC\u0647 JBL", category: "\u0628\u0646\u0631 \u0627\u0635\u0644\u06CC", url: UPLOADED_BANNER_ASSETS.giftGuide },
  { label: "\u0628\u0646\u0631 \u0641\u0631\u0648\u0634 \u0648\u06CC\u0698\u0647 \u0633\u0627\u0639\u062A \u0647\u0648\u0634\u0645\u0646\u062F", category: "\u0628\u0646\u0631 \u0627\u0635\u0644\u06CC", url: UPLOADED_BANNER_ASSETS.watchSale },
  { label: "\u0628\u0646\u0631 \u0639\u0631\u06CC\u0636 \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 (Baseus/Xiaomi)", category: "\u0628\u0646\u0631 \u0645\u06CC\u0627\u0646\u06CC", url: UPLOADED_BANNER_ASSETS.powerbankWide },
  { label: "\u0628\u0646\u0631 \u0639\u0631\u06CC\u0636 \u06AF\u0644\u0633 \u0645\u0627\u062A \u0648 \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC", category: "\u0628\u0646\u0631 \u0645\u06CC\u0627\u0646\u06CC", url: UPLOADED_BANNER_ASSETS.glassWide }
];
var DEFAULT_HOME_SECTIONS = [
  {
    id: "heroSlider",
    label: "\u0628\u0646\u0631 \u0627\u0633\u0644\u0627\u06CC\u062F\u0634\u0648 \u0627\u0635\u0644\u06CC",
    description: "\u0627\u0633\u0644\u0627\u06CC\u062F\u0631 \u0628\u0632\u0631\u06AF \u0628\u0627\u0644\u0627\u06CC \u0635\u0641\u062D\u0647 \u0628\u0627 \u0642\u0627\u0628\u0644\u06CC\u062A \u0644\u0645\u0633 \u0648 \u06A9\u0644\u06CC\u06A9 \u0631\u0648\u06CC \u0645\u062D\u0635\u0648\u0644",
    visible: true,
    widthMode: "full",
    sizeScale: "md"
  },
  {
    id: "amazingDeals",
    label: "\u0642\u0641\u0633\u0647 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0634\u06AF\u0641\u062A\u200C\u0627\u0646\u06AF\u06CC\u0632",
    description: "\u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0627\u0631\u0627\u06CC \u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u062A\u0627\u06CC\u0645\u0631 \u0634\u0645\u0627\u0631\u0634 \u0645\u0639\u06A9\u0648\u0633",
    visible: true,
    widthMode: "container",
    sizeScale: "md"
  },
  {
    id: "audioShowcase",
    label: "\u0642\u0641\u0633\u0647 \u062F\u0648\u0645 \u0645\u062D\u0635\u0648\u0644\u0627\u062A (\u0627\u0633\u067E\u06CC\u06A9\u0631 \u0648 \u0635\u062F\u0627)",
    description: "\u0642\u0641\u0633\u0647 \u0627\u0633\u06A9\u0631\u0648\u0644 \u0627\u0641\u0642\u06CC \u0642\u0627\u0628\u0644 \u062A\u0646\u0638\u06CC\u0645 \u0628\u0631\u0627\u06CC \u0647\u0631 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u062F\u0644\u062E\u0648\u0627\u0647",
    visible: true,
    widthMode: "container",
    sizeScale: "md"
  },
  {
    id: "promoBanners",
    label: "\u0628\u0646\u0631\u0647\u0627\u06CC \u062A\u0628\u0644\u06CC\u063A\u0627\u062A\u06CC \u0645\u06CC\u0627\u0646\u06CC (\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0648 \u06AF\u0644\u0633)",
    description: "\u0628\u0646\u0631\u0647\u0627\u06CC \u06A9\u0644\u06CC\u06A9\u06CC \u0647\u062F\u0627\u06CC\u062A \u0628\u0647 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06CC\u0627 \u0645\u062D\u0635\u0648\u0644 \u062E\u0627\u0635",
    visible: true,
    widthMode: "container",
    sizeScale: "md"
  },
  {
    id: "categoryGrid",
    label: "\u0634\u0628\u06A9\u0647 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0628\u0631 \u0627\u0633\u0627\u0633 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC",
    description: "\u0646\u0645\u0627\u06CC\u0634 \u062A\u0628\u200C\u0628\u0646\u062F\u06CC\u200C\u0634\u062F\u0647 \u0648 \u062C\u062F\u0648\u0644\u06CC \u062A\u0645\u0627\u0645 \u06A9\u0627\u0644\u0627\u0647\u0627\u06CC \u0641\u0631\u0648\u0634\u06AF\u0627\u0647",
    visible: true,
    widthMode: "container",
    sizeScale: "md"
  },
  {
    id: "bottomServicesAbout",
    label: "\u062E\u062F\u0645\u0627\u062A \u0641\u0631\u0648\u0634\u06AF\u0627\u0647\u060C \u0645\u0639\u0631\u0641\u06CC \u0648 \u062A\u0645\u0627\u0633",
    description: "\u06F4 \u06A9\u0627\u0631\u062A \u0645\u0632\u06CC\u062A \u0641\u0631\u0648\u0634\u06AF\u0627\u0647\u060C \u0645\u0639\u0631\u0641\u06CC \u06A9\u0648\u062A\u0627\u0647 \u0648 \u0634\u0645\u0627\u0631\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u062A\u0642\u06CC\u0645",
    visible: true,
    widthMode: "container",
    sizeScale: "md"
  }
];
var CUSTOM_BLOCK_TEMPLATES = [
  {
    blockType: "banner-single",
    label: "\u06A9\u0627\u062F\u0631 \u0628\u0646\u0631 \u062A\u06A9 \u06A9\u0644\u06CC\u06A9\u06CC",
    shortDesc: "\u0628\u0646\u0631 \u062A\u0628\u0644\u06CC\u063A\u0627\u062A\u06CC \u0639\u0631\u06CC\u0636 \u06CC\u0627 \u062A\u0645\u0627\u0645\u200C\u0639\u0631\u0636 \u0628\u0627 \u0644\u06CC\u0646\u06A9 \u0628\u0647 \u062F\u0633\u062A\u0647 \u06CC\u0627 \u0645\u062D\u0635\u0648\u0644",
    defaultWidth: "container",
    defaultSize: "md"
  },
  {
    blockType: "banner-grid",
    label: "\u06AF\u0627\u0644\u0631\u06CC \u06F2 \u06CC\u0627 \u06F3 \u0628\u0646\u0631 \u06A9\u0646\u0627\u0631 \u0647\u0645",
    shortDesc: "\u0686\u06CC\u062F\u0645\u0627\u0646 \u0686\u0646\u062F \u0628\u0646\u0631 \u062F\u0631 \u06CC\u06A9 \u0631\u062F\u06CC\u0641 \u0628\u0631\u0627\u06CC \u06A9\u0645\u067E\u06CC\u0646\u200C\u0647\u0627 \u0648 \u062F\u0633\u062A\u0647\u200C\u0647\u0627",
    defaultWidth: "container",
    defaultSize: "md"
  },
  {
    blockType: "product-shelf",
    label: "\u0642\u0641\u0633\u0647 \u0627\u0641\u0642\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062C\u062F\u06CC\u062F",
    shortDesc: "\u0627\u0633\u06A9\u0631\u0648\u0644 \u0627\u0641\u0642\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0641\u06CC\u0644\u062A\u0631\u0634\u062F\u0647 \u0628\u0627 \u0631\u0646\u06AF\u200C\u0628\u0646\u062F\u06CC \u06AF\u0631\u0627\u062F\u06CC\u0627\u0646\u06CC \u062F\u0644\u062E\u0648\u0627\u0647",
    defaultWidth: "container",
    defaultSize: "md"
  },
  {
    blockType: "product-grid",
    label: "\u0634\u0628\u06A9\u0647 \u062C\u062F\u0648\u0644\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A",
    shortDesc: "\u0646\u0645\u0627\u06CC\u0634 \u06F2 \u062A\u0627 \u06F5 \u0633\u062A\u0648\u0646\u0647 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0645\u0646\u062A\u062E\u0628\u060C \u062A\u062E\u0641\u06CC\u0641\u200C\u062F\u0627\u0631 \u06CC\u0627 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u062E\u0627\u0635",
    defaultWidth: "container",
    defaultSize: "md"
  },
  {
    blockType: "promo-box",
    label: "\u06A9\u0627\u062F\u0631 \u062A\u0628\u0644\u06CC\u063A\u0627\u062A\u06CC / \u0627\u0637\u0644\u0627\u0639\u06CC\u0647 + \u062F\u06A9\u0645\u0647",
    shortDesc: "\u06A9\u0627\u062F\u0631 \u062C\u0630\u0627\u0628 \u0628\u0627 \u062A\u06CC\u062A\u0631\u060C \u062A\u0648\u0636\u06CC\u062D\u0627\u062A\u060C \u0646\u0634\u0627\u0646 \u0648\u06CC\u0698\u0647\u060C \u062A\u0635\u0648\u06CC\u0631 \u0627\u062E\u062A\u06CC\u0627\u0631\u06CC \u0648 \u062F\u06A9\u0645\u0647 \u0627\u0642\u062F\u0627\u0645",
    defaultWidth: "container",
    defaultSize: "md"
  },
  {
    blockType: "category-strip",
    label: "\u0646\u0648\u0627\u0631 \u0633\u0631\u06CC\u0639 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC\u200C\u0647\u0627",
    shortDesc: "\u06A9\u0627\u0631\u062A\u200C\u0647\u0627\u06CC \u062F\u0633\u062A\u0631\u0633\u06CC \u0633\u0631\u06CC\u0639 \u0648 \u0631\u0646\u06AF\u0627\u0631\u0646\u06AF \u0628\u0647 \u062A\u0645\u0627\u0645 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC\u200C\u0647\u0627\u06CC \u0641\u0631\u0648\u0634\u06AF\u0627\u0647",
    defaultWidth: "container",
    defaultSize: "md"
  }
];
var DEFAULT_APPEARANCE = {
  sections: DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })),
  heroSlides: [
    {
      id: "slide-boombox4",
      productId: "prod-speaker-boombox4",
      imageUrl: UPLOADED_BANNER_ASSETS.boombox4,
      title: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u0628\u0644\u0648\u062A\u0648\u062B\u06CC \u062C\u06CC\u200C\u0628\u06CC\u200C\u0627\u0644 \u0645\u062F\u0644 JBL Boombox 4",
      tag: "\u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0635\u062F\u0627\u06CC \u067E\u0631\u062A\u0627\u0628\u0644",
      active: true
    },
    {
      id: "slide-aura5",
      productId: "prod-speaker-aura5",
      imageUrl: UPLOADED_BANNER_ASSETS.auraStudio5,
      title: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u062E\u0627\u0646\u06AF\u06CC \u0647\u0627\u0631\u0645\u0646 \u06A9\u0627\u0631\u062F\u0646 \u0645\u062F\u0644 Aura Studio 5",
      tag: "\u0635\u062F\u0627\u06CC \u0644\u0648\u06A9\u0633 \u06F3\u06F6\u06F0 \u062F\u0631\u062C\u0647",
      active: true
    },
    {
      id: "slide-baseus65",
      productId: "prod-powerbank-baseus65",
      imageUrl: UPLOADED_BANNER_ASSETS.baseus65,
      title: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0648 \u0634\u0627\u0631\u0698\u0631 \u0633\u0631\u06CC\u0639 \u06F6\u06F5 \u0648\u0627\u062A \u0628\u06CC\u0633\u0648\u0633",
      tag: "\u0641\u0633\u062A\u200C\u0634\u0627\u0631\u0698 \u0644\u067E\u200C\u062A\u0627\u067E \u0648 \u0645\u0648\u0628\u0627\u06CC\u0644",
      active: true
    },
    {
      id: "slide-giftpack",
      productId: "prod-jbl-giftpack",
      imageUrl: UPLOADED_BANNER_ASSETS.giftGuide,
      title: "\u067E\u06A9\u06CC\u062C \u0647\u062F\u06CC\u0647 \u0648\u06CC\u0698\u0647 \u062C\u06CC\u200C\u0628\u06CC\u200C\u0627\u0644 (\u0647\u062F\u0641\u0648\u0646 + \u0627\u0633\u067E\u06CC\u06A9\u0631)",
      tag: "\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0647\u062F\u06CC\u0647 \u062E\u0627\u0635",
      active: true
    }
  ],
  promoBanners: [
    {
      id: "promo-powerbank",
      title: "\u062E\u0631\u06CC\u062F \u0627\u0646\u0648\u0627\u0639 \u067E\u0627\u0648\u0631 \u0628\u0627\u0646\u06A9 Baseus \u0648 Xiaomi",
      imageUrl: UPLOADED_BANNER_ASSETS.powerbankWide,
      linkType: "category",
      targetCategory: "powerbank",
      active: true
    },
    {
      id: "promo-glass",
      title: "\u062E\u0631\u06CC\u062F \u0627\u0646\u0648\u0627\u0639 \u06AF\u0644\u0633 \u0645\u0627\u062A\u060C \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u0648 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC",
      imageUrl: UPLOADED_BANNER_ASSETS.glassWide,
      linkType: "category",
      targetCategory: "glass",
      active: true
    }
  ],
  colors: {
    presetId: "avatech-ocean",
    primaryColor: "#0f2356",
    accentColor: "#4f46e5",
    secondaryColor: "#7c3aed",
    canvasBg: "#e5ebf6",
    headerNavBg: "#0d2154",
    discountBadgeColor: "#2563eb"
  },
  layout: {
    heroWidthMode: "full",
    heroHeightMode: "standard",
    heroAutoPlay: true,
    heroAutoPlaySeconds: 6,
    heroShowDots: false,
    heroShowCaption: false,
    promoBannerLayout: "stacked",
    promoBannerAspect: "balanced",
    desktopGridCols: 4,
    mobileGridCols: 2,
    sectionSpacing: "normal",
    cardStyle: "glass",
    borderRadius: "balanced"
  },
  amazingDealsShelf: {
    title: "\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0634\u06AF\u0641\u062A\u200C\u0627\u0646\u06AF\u06CC\u0632",
    subtitle: "\u062A\u062E\u0641\u06CC\u0641 \u0646\u0642\u062F\u06CC \u0648\u06CC\u0698\u0647 \u067E\u0631\u0686\u0645\u062F\u0627\u0631\u0647\u0627",
    gradientStart: "#0f2356",
    gradientEnd: "#7c3aed",
    itemLimit: 8,
    showCountdown: true
  },
  secondaryShelf: {
    title: "\u0627\u0633\u067E\u06CC\u06A9\u0631\u060C \u0647\u062F\u0641\u0648\u0646 \u0648 \u0635\u062F\u0627",
    subtitle: "\u062C\u062F\u06CC\u062F\u062A\u0631\u06CC\u0646 \u0645\u062D\u0635\u0648\u0644\u0627\u062A JBL\u060C \u0647\u0627\u0631\u0645\u0646 \u06A9\u0627\u0631\u062F\u0646 \u0648 \u0622\u0648\u0627 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648",
    gradientStart: "#0f2356",
    gradientEnd: "#0284c7",
    itemLimit: 8,
    categoryFilter: "audio"
  },
  cardDisplay: {
    showFastDelivery: true,
    showColorSwatches: true,
    showOldPrice: true,
    showDiscountBadge: true,
    showBrandName: true
  },
  effects: {
    glassBlur: "medium",
    showAmbientOrbs: true,
    animationMode: "smooth"
  },
  headerExtras: {
    showConsultButton: true,
    showCategoryBar: true,
    announcementBg: "#0b1f4d"
  }
};
var HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
function sanitizeHexColor(value, fallback) {
  if (typeof value === "string" && HEX_COLOR_RE.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}
function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
var VALID_WIDTH_MODES = /* @__PURE__ */ new Set(["container", "wide", "full"]);
var VALID_SIZE_SCALES = /* @__PURE__ */ new Set(["sm", "md", "lg", "xl"]);
var VALID_CUSTOM_BLOCK_TYPES = /* @__PURE__ */ new Set([
  "banner-single",
  "banner-grid",
  "product-shelf",
  "product-grid",
  "promo-box",
  "category-strip"
]);
var BUILTIN_SECTION_IDS = new Set(
  DEFAULT_HOME_SECTIONS.map((s) => s.id)
);
function normalizeWidthMode(val, fallback = "container") {
  return typeof val === "string" && VALID_WIDTH_MODES.has(val) ? val : fallback;
}
function normalizeSizeScale(val, fallback = "md") {
  return typeof val === "string" && VALID_SIZE_SCALES.has(val) ? val : fallback;
}
function normalizeCustomBlock(raw) {
  const blockType = raw?.blockType && VALID_CUSTOM_BLOCK_TYPES.has(raw.blockType) ? raw.blockType : "promo-box";
  const allowedCols = [2, 3, 4, 5];
  const columns = allowedCols.includes(raw?.columns) ? raw?.columns : blockType === "banner-grid" ? 2 : 4;
  const sourceFilter = raw?.sourceFilter === "discounted" || raw?.sourceFilter === "newest" || raw?.sourceFilter === "category" ? raw.sourceFilter : "all";
  const banners = Array.isArray(raw?.banners) ? raw.banners.filter((b) => b && typeof b === "object").map((b, idx) => ({
    id: typeof b.id === "string" && b.id.trim() ? b.id : `slot-${idx + 1}`,
    title: typeof b.title === "string" ? b.title.trim() : `\u0628\u0646\u0631 ${idx + 1}`,
    imageUrl: typeof b.imageUrl === "string" && b.imageUrl.trim() ? b.imageUrl.trim() : UPLOADED_BANNER_ASSETS.powerbankWide,
    linkType: b.linkType === "product" ? "product" : "category",
    targetCategory: typeof b.targetCategory === "string" ? b.targetCategory : "all",
    targetProductId: typeof b.targetProductId === "string" ? b.targetProductId : void 0
  })) : void 0;
  return {
    blockType,
    title: typeof raw?.title === "string" && raw.title.trim() ? raw.title.trim() : "\u06A9\u0627\u062F\u0631 \u0633\u0641\u0627\u0631\u0634\u06CC \u062C\u062F\u06CC\u062F",
    subtitle: typeof raw?.subtitle === "string" ? raw.subtitle.trim() : "",
    badgeText: typeof raw?.badgeText === "string" ? raw.badgeText.trim() : "",
    ctaText: typeof raw?.ctaText === "string" ? raw.ctaText.trim() : "\u0645\u0634\u0627\u0647\u062F\u0647 \u0645\u062D\u0635\u0648\u0644\u0627\u062A",
    linkType: raw?.linkType === "product" ? "product" : "category",
    targetCategory: typeof raw?.targetCategory === "string" ? raw.targetCategory : "all",
    targetProductId: typeof raw?.targetProductId === "string" ? raw.targetProductId : void 0,
    imageUrl: typeof raw?.imageUrl === "string" ? raw.imageUrl.trim() : "",
    banners,
    columns,
    itemLimit: clampNumber(raw?.itemLimit, 2, 16, 8),
    sourceFilter,
    categoryId: typeof raw?.categoryId === "string" ? raw.categoryId : "all",
    bgStart: sanitizeHexColor(raw?.bgStart, "#0f2356"),
    bgEnd: sanitizeHexColor(raw?.bgEnd, "#4f46e5"),
    textColor: raw?.textColor === "dark" ? "dark" : "light",
    textAlign: raw?.textAlign === "center" ? "center" : "right"
  };
}
function normalizeAppearance(raw) {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_APPEARANCE);
  }
  const seenIds = /* @__PURE__ */ new Set();
  const normalizedSections = [];
  if (Array.isArray(raw.sections)) {
    for (const item of raw.sections) {
      if (!item || typeof item.id !== "string" || seenIds.has(item.id)) continue;
      if (BUILTIN_SECTION_IDS.has(item.id)) {
        const def = DEFAULT_HOME_SECTIONS.find((d) => d.id === item.id);
        seenIds.add(item.id);
        normalizedSections.push({
          id: item.id,
          label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : def.label,
          description: typeof item.description === "string" && item.description.trim() ? item.description.trim() : def.description,
          visible: typeof item.visible === "boolean" ? item.visible : def.visible,
          widthMode: normalizeWidthMode(item.widthMode, def.widthMode ?? "container"),
          sizeScale: normalizeSizeScale(item.sizeScale, def.sizeScale ?? "md")
        });
      } else if (item.id.startsWith("custom-") && item.customBlock) {
        seenIds.add(item.id);
        const normalizedBlock = normalizeCustomBlock(item.customBlock);
        const meta = CUSTOM_BLOCK_TEMPLATES.find((t) => t.blockType === normalizedBlock.blockType);
        normalizedSections.push({
          id: item.id,
          label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : normalizedBlock.title,
          description: typeof item.description === "string" && item.description.trim() ? item.description.trim() : meta?.shortDesc ?? "\u06A9\u0627\u062F\u0631 \u0633\u0641\u0627\u0631\u0634\u06CC \u0635\u0641\u062D\u0647\u200C\u0633\u0627\u0632",
          visible: typeof item.visible === "boolean" ? item.visible : true,
          widthMode: normalizeWidthMode(item.widthMode, meta?.defaultWidth ?? "container"),
          sizeScale: normalizeSizeScale(item.sizeScale, meta?.defaultSize ?? "md"),
          customBlock: normalizedBlock
        });
      }
    }
  }
  for (const def of DEFAULT_HOME_SECTIONS) {
    if (!seenIds.has(def.id)) {
      normalizedSections.push({ ...def });
    }
  }
  const rawColors = raw.colors ?? {};
  const rawLayout = raw.layout ?? {};
  const rawAmazing = raw.amazingDealsShelf ?? {};
  const rawSecondary = raw.secondaryShelf ?? {};
  const rawCardDisplay = raw.cardDisplay ?? {};
  const rawEffects = raw.effects ?? {};
  const rawHeaderExtras = raw.headerExtras ?? {};
  const heroSlides = Array.isArray(raw.heroSlides) && raw.heroSlides.length > 0 ? raw.heroSlides.filter((s) => s && typeof s.imageUrl === "string" && s.imageUrl.trim().length > 0).map((s, idx) => ({
    id: typeof s.id === "string" && s.id.trim() ? s.id : `slide-${idx + 1}`,
    productId: typeof s.productId === "string" ? s.productId : "prod-speaker-boombox4",
    imageUrl: s.imageUrl.trim(),
    title: typeof s.title === "string" ? s.title : "\u0628\u0646\u0631 \u0648\u06CC\u0698\u0647 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647",
    tag: typeof s.tag === "string" ? s.tag : "",
    active: s.active !== false
  })) : structuredClone(DEFAULT_APPEARANCE.heroSlides);
  const promoBanners = Array.isArray(raw.promoBanners) ? raw.promoBanners.filter((b) => b && typeof b.imageUrl === "string" && b.imageUrl.trim().length > 0).map((b, idx) => ({
    id: typeof b.id === "string" && b.id.trim() ? b.id : `promo-${idx + 1}`,
    title: typeof b.title === "string" ? b.title : "\u0628\u0646\u0631 \u062A\u0628\u0644\u06CC\u063A\u0627\u062A\u06CC",
    imageUrl: b.imageUrl.trim(),
    linkType: b.linkType === "product" ? "product" : "category",
    targetCategory: b.targetCategory ?? "all",
    targetProductId: b.targetProductId,
    active: b.active !== false
  })) : structuredClone(DEFAULT_APPEARANCE.promoBanners);
  const allowedDesktopCols = [3, 4, 5];
  const desktopGridCols = allowedDesktopCols.includes(rawLayout.desktopGridCols) ? rawLayout.desktopGridCols : DEFAULT_APPEARANCE.layout.desktopGridCols;
  const mobileGridCols = rawLayout.mobileGridCols === 1 ? 1 : 2;
  return {
    sections: normalizedSections,
    heroSlides,
    promoBanners,
    colors: {
      presetId: typeof rawColors.presetId === "string" ? rawColors.presetId : DEFAULT_APPEARANCE.colors.presetId,
      primaryColor: sanitizeHexColor(rawColors.primaryColor, DEFAULT_APPEARANCE.colors.primaryColor),
      accentColor: sanitizeHexColor(rawColors.accentColor, DEFAULT_APPEARANCE.colors.accentColor),
      secondaryColor: sanitizeHexColor(rawColors.secondaryColor, DEFAULT_APPEARANCE.colors.secondaryColor),
      canvasBg: sanitizeHexColor(rawColors.canvasBg, DEFAULT_APPEARANCE.colors.canvasBg),
      headerNavBg: sanitizeHexColor(rawColors.headerNavBg, DEFAULT_APPEARANCE.colors.headerNavBg),
      discountBadgeColor: sanitizeHexColor(
        rawColors.discountBadgeColor,
        DEFAULT_APPEARANCE.colors.discountBadgeColor
      )
    },
    layout: {
      heroWidthMode: rawLayout.heroWidthMode === "boxed" ? "boxed" : "full",
      heroHeightMode: rawLayout.heroHeightMode === "compact" || rawLayout.heroHeightMode === "tall" ? rawLayout.heroHeightMode : "standard",
      heroAutoPlay: rawLayout.heroAutoPlay !== false,
      heroAutoPlaySeconds: clampNumber(rawLayout.heroAutoPlaySeconds, 2, 15, 6),
      heroShowDots: Boolean(rawLayout.heroShowDots),
      heroShowCaption: Boolean(rawLayout.heroShowCaption),
      promoBannerLayout: rawLayout.promoBannerLayout === "grid-2" ? "grid-2" : "stacked",
      promoBannerAspect: rawLayout.promoBannerAspect === "slim" || rawLayout.promoBannerAspect === "tall" ? rawLayout.promoBannerAspect : "balanced",
      desktopGridCols,
      mobileGridCols,
      sectionSpacing: rawLayout.sectionSpacing === "compact" || rawLayout.sectionSpacing === "relaxed" ? rawLayout.sectionSpacing : "normal",
      cardStyle: rawLayout.cardStyle === "minimal" || rawLayout.cardStyle === "elevated" ? rawLayout.cardStyle : "glass",
      borderRadius: rawLayout.borderRadius === "sharp" || rawLayout.borderRadius === "pill" ? rawLayout.borderRadius : "balanced"
    },
    amazingDealsShelf: {
      title: typeof rawAmazing.title === "string" && rawAmazing.title.trim() ? rawAmazing.title.trim() : DEFAULT_APPEARANCE.amazingDealsShelf.title,
      subtitle: typeof rawAmazing.subtitle === "string" ? rawAmazing.subtitle.trim() : DEFAULT_APPEARANCE.amazingDealsShelf.subtitle,
      gradientStart: sanitizeHexColor(
        rawAmazing.gradientStart,
        DEFAULT_APPEARANCE.amazingDealsShelf.gradientStart
      ),
      gradientEnd: sanitizeHexColor(
        rawAmazing.gradientEnd,
        DEFAULT_APPEARANCE.amazingDealsShelf.gradientEnd
      ),
      itemLimit: clampNumber(rawAmazing.itemLimit, 3, 12, 8),
      showCountdown: rawAmazing.showCountdown !== false
    },
    secondaryShelf: {
      title: typeof rawSecondary.title === "string" && rawSecondary.title.trim() ? rawSecondary.title.trim() : DEFAULT_APPEARANCE.secondaryShelf.title,
      subtitle: typeof rawSecondary.subtitle === "string" ? rawSecondary.subtitle.trim() : DEFAULT_APPEARANCE.secondaryShelf.subtitle,
      gradientStart: sanitizeHexColor(
        rawSecondary.gradientStart,
        DEFAULT_APPEARANCE.secondaryShelf.gradientStart
      ),
      gradientEnd: sanitizeHexColor(
        rawSecondary.gradientEnd,
        DEFAULT_APPEARANCE.secondaryShelf.gradientEnd
      ),
      itemLimit: clampNumber(rawSecondary.itemLimit, 3, 12, 8),
      categoryFilter: rawSecondary.categoryFilter ?? "audio"
    },
    cardDisplay: {
      showFastDelivery: rawCardDisplay.showFastDelivery !== false,
      showColorSwatches: rawCardDisplay.showColorSwatches !== false,
      showOldPrice: rawCardDisplay.showOldPrice !== false,
      showDiscountBadge: rawCardDisplay.showDiscountBadge !== false,
      showBrandName: rawCardDisplay.showBrandName !== false
    },
    effects: {
      glassBlur: rawEffects.glassBlur === "low" || rawEffects.glassBlur === "high" ? rawEffects.glassBlur : "medium",
      showAmbientOrbs: rawEffects.showAmbientOrbs !== false,
      animationMode: rawEffects.animationMode === "subtle" || rawEffects.animationMode === "none" ? rawEffects.animationMode : "smooth"
    },
    headerExtras: {
      showConsultButton: rawHeaderExtras.showConsultButton !== false,
      showCategoryBar: rawHeaderExtras.showCategoryBar !== false,
      announcementBg: sanitizeHexColor(
        rawHeaderExtras.announcementBg,
        DEFAULT_APPEARANCE.headerExtras.announcementBg
      )
    }
  };
}

// src/utils/adminHelpers.ts
var DEFAULT_CATEGORIES = [
  {
    id: "audio",
    name: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u0648 \u0647\u062F\u0641\u0648\u0646",
    slug: "audio",
    description: "\u0627\u0633\u067E\u06CC\u06A9\u0631\u0647\u0627\u06CC \u0628\u0644\u0648\u062A\u0648\u062B\u06CC JBL\u060C \u0647\u0627\u0631\u0645\u0646 \u06A9\u0627\u0631\u062F\u0646 \u0648 \u0647\u062F\u0641\u0648\u0646\u200C\u0647\u0627\u06CC \u067E\u0631\u0686\u0645\u062F\u0627\u0631",
    icon: "headphones",
    accentColor: "#4f46e5",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 0
  },
  {
    id: "mobile",
    name: "\u0645\u0648\u0628\u0627\u06CC\u0644",
    slug: "mobile",
    description: "\u062C\u062F\u06CC\u062F\u062A\u0631\u06CC\u0646 \u06AF\u0648\u0634\u06CC\u200C\u0647\u0627\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u0628\u0627 \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627",
    icon: "smartphone",
    accentColor: "#2563eb",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 1
  },
  {
    id: "laptop",
    name: "\u0644\u067E\u200C\u062A\u0627\u067E",
    slug: "laptop",
    description: "\u0627\u0648\u0644\u062A\u0631\u0627\u0628\u0648\u06A9\u200C\u0647\u0627 \u0648 \u0644\u067E\u200C\u062A\u0627\u067E\u200C\u0647\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0648 \u0645\u0647\u0646\u062F\u0633\u06CC",
    icon: "laptop",
    accentColor: "#0284c7",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 2
  },
  {
    id: "powerbank",
    name: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0648 \u0634\u0627\u0631\u0698\u0631",
    slug: "powerbank",
    description: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9\u200C\u0647\u0627\u06CC \u0641\u0633\u062A\u200C\u0634\u0627\u0631\u0698 \u0628\u06CC\u0633\u0648\u0633\u060C \u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u0648 \u0634\u0627\u0631\u0698\u0631\u0647\u0627\u06CC GaN",
    icon: "battery",
    accentColor: "#7c3aed",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 3
  },
  {
    id: "glass",
    name: "\u06AF\u0644\u0633 \u0648 \u0645\u062D\u0627\u0641\u0638",
    slug: "glass",
    description: "\u06AF\u0644\u0633 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC\u060C \u0645\u0627\u062A \u0636\u062F\u0628\u0627\u0632\u062A\u0627\u0628 \u0648 \u067E\u0631\u0627\u06CC\u0648\u0633\u06CC \u062A\u0645\u0627\u0645\u200C\u0686\u0633\u0628",
    icon: "shield",
    accentColor: "#0d9488",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 4
  },
  {
    id: "gadget",
    name: "\u0633\u0627\u0639\u062A \u0648 \u06AF\u062C\u062A",
    slug: "gadget",
    description: "\u0633\u0627\u0639\u062A\u200C\u0647\u0627\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u0648 \u06AF\u062C\u062A\u200C\u0647\u0627\u06CC \u067E\u0648\u0634\u06CC\u062F\u0646\u06CC \u0631\u0648\u0632\u0645\u0631\u0647",
    icon: "watch",
    accentColor: "#db2777",
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 5
  }
];
var DEFAULT_STORE_SETTINGS = {
  shippingCost: 95e3,
  freeShippingThreshold: 5e6,
  tehranDeliveryText: "\u062A\u062D\u0648\u06CC\u0644 \u0627\u06A9\u0633\u067E\u0631\u0633 \u0632\u06CC\u0631 \u06F3 \u0633\u0627\u0639\u062A \u062F\u0631 \u062A\u0647\u0631\u0627\u0646",
  countryDeliveryText: "\u0627\u0631\u0633\u0627\u0644 \u0628\u06CC\u0645\u0647\u200C\u0634\u062F\u0647 \u06F2\u06F4 \u062A\u0627 \u06F4\u06F8 \u0633\u0627\u0639\u062A\u0647 \u0628\u0647 \u0633\u0631\u0627\u0633\u0631 \u0627\u06CC\u0631\u0627\u0646",
  lowStockThreshold: 5,
  seoHomeTitle: "\u0622\u0648\u0627\u062A\u06A9 | \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u062A\u062E\u0635\u0635\u06CC \u0644\u0648\u0627\u0632\u0645 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644",
  seoHomeDescription: "\u062E\u0631\u06CC\u062F \u0622\u0646\u0644\u0627\u06CC\u0646 \u0627\u0633\u067E\u06CC\u06A9\u0631 JBL\u060C \u0647\u0627\u0631\u0645\u0646 \u06A9\u0627\u0631\u062F\u0646\u060C \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0628\u06CC\u0633\u0648\u0633\u060C \u06AF\u0644\u0633\u060C \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0644\u067E\u200C\u062A\u0627\u067E \u0628\u0627 \u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A \u0648 \u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0642\u062F\u06CC \u06CC\u0627 \u0627\u0642\u0633\u0627\u0637\u06CC \u0627\u0633\u0646\u067E\u200C\u067E\u06CC.",
  maintenanceMode: false,
  maintenanceMessage: "\u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0645\u0648\u062C\u0648\u062F\u06CC \u0648 \u0642\u06CC\u0645\u062A\u200C\u0647\u0627\u0633\u062A\u061B \u062A\u0627 \u062F\u0642\u0627\u06CC\u0642\u06CC \u062F\u06CC\u06AF\u0631 \u0628\u0627\u0632\u0645\u06CC\u200C\u06AF\u0631\u062F\u06CC\u0645.",
  allowGuestCheckout: true,
  autoApproveReviews: true
};
function slugifyCategoryId(raw) {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\s-_]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!cleaned) return `cat-${Date.now().toString(36)}`;
  if (/^[a-z0-9-]+$/.test(cleaned)) return cleaned.slice(0, 32);
  return `cat-${Date.now().toString(36).slice(-5)}`;
}
function parsePostgresConnectionSummary(env) {
  const rawUrl = env.DATABASE_URL?.trim();
  const sslMode = env.PGSSLMODE?.trim().toLowerCase() === "require" || env.DB_SSLMODE?.trim().toLowerCase() === "require" ? "require" : "disable";
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const dbName = parsed.pathname.replace(/^\/+/, "") || "paasta";
      const urlSsl = parsed.searchParams.get("sslmode")?.toLowerCase();
      return {
        configured: true,
        connectionString: rawUrl,
        host: parsed.hostname || env.PGHOST?.trim() || env.DB_HOST?.trim() || "database-62849d78-edc",
        port: Number(parsed.port) || Number(env.PGPORT) || Number(env.DB_PORT) || 5432,
        database: decodeURIComponent(dbName),
        username: decodeURIComponent(
          parsed.username || env.PGUSER?.trim() || env.DB_USER?.trim() || env.DB_USERNAME?.trim() || "paasta"
        ),
        password: parsed.password ? decodeURIComponent(parsed.password) : env.PGPASSWORD?.trim() || env.DB_PASSWORD?.trim() || void 0,
        sslMode: urlSsl === "require" ? "require" : sslMode
      };
    } catch {
    }
  }
  const host = env.PGHOST?.trim() || env.DB_HOST?.trim() || "";
  const database = env.PGDATABASE?.trim() || env.DB_DATABASE?.trim() || env.DB_NAME?.trim() || "paasta";
  const username = env.PGUSER?.trim() || env.DB_USER?.trim() || env.DB_USERNAME?.trim() || "paasta";
  const password = env.PGPASSWORD?.trim() || env.DB_PASSWORD?.trim() || void 0;
  const port = Number(env.PGPORT?.trim() || env.DB_PORT?.trim()) || 5432;
  if (host) {
    return {
      configured: true,
      host,
      port,
      database,
      username,
      password,
      sslMode
    };
  }
  return {
    configured: false,
    host: "database-62849d78-edc",
    port: 5432,
    database: "paasta",
    username: "paasta",
    sslMode: "disable"
  };
}

// server/store.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
import pg from "pg";

// server/defaultData.ts
var ASSET_IMAGES = {
  heroHeadphones: "/src/assets/images/hero_flagship_headphones_1795892181706.jpg",
  smartphonePro: "/src/assets/images/product_smartphone_pro_1795892180830.jpg",
  laptopUltrabook: "/src/assets/images/product_laptop_ultrabook_1795892179883.jpg",
  earbudsAnc: "/src/assets/images/product_earbuds_anc_1795892182908.jpg",
  smartwatchUltra: "/src/assets/images/product_smartwatch_ultra_1795892183229.jpg",
  gadgetCharger: "/src/assets/images/product_gadget_charger_1795892183475.jpg",
  studioBoombox: "/src/assets/images/studio_boombox_speaker_1795985017533.jpg",
  studioAuraSpeaker: "/src/assets/images/studio_aura_speaker_1795985015499.jpg",
  studioGiftAudioSet: "/src/assets/images/studio_gift_audio_set_1795985017763.jpg",
  studioPowerbank65w: "/src/assets/images/studio_powerbank_65w_1795985019592.jpg",
  studioPowerbankSilver: "/src/assets/images/studio_powerbank_silver_1795985020013.jpg",
  studioScreenProtector: "/src/assets/images/studio_screen_protector_1795985019916.jpg"
};
var DEFAULT_PRODUCTS = [
  {
    id: "prod-headphones-studio",
    title: "\u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648 \u067E\u0631\u0648 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
    category: "audio",
    brand: "AvaAudio",
    originalPrice: 285e5,
    discountPercent: 14,
    shortDescription: "\u0647\u062F\u0641\u0648\u0646 \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0628\u0627 \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0641\u0639\u0627\u0644 \u062A\u0637\u0628\u06CC\u0642\u06CC\u060C \u0628\u062F\u0646\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0628\u0631\u0633\u200C\u062E\u0648\u0631\u062F\u0647 \u0648 \u06F4\u06F8 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u0645\u062F\u0627\u0648\u0645.",
    fullDescription: "\u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648 \u067E\u0631\u0648 \u0628\u0627 \u062F\u0631\u0627\u06CC\u0648\u0631\u0647\u0627\u06CC \u06F4\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631\u06CC \u0646\u0626\u0648\u062F\u06CC\u0645\u06CC\u0648\u0645\u06CC \u0648 \u067E\u0631\u062F\u0627\u0632\u0634\u06AF\u0631 \u0635\u062F\u0627\u06CC \u0641\u0636\u0627\u06CC\u06CC\u060C \u062A\u062C\u0631\u0628\u0647\u200C\u0627\u06CC \u0634\u0641\u0627\u0641 \u0648 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648\u06CC\u06CC \u0631\u0627 \u062F\u0631 \u0645\u062D\u06CC\u0637\u200C\u0647\u0627\u06CC \u0634\u0644\u0648\u063A \u0641\u0631\u0627\u0647\u0645 \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0628\u0627\u0644\u0634\u062A\u06A9\u200C\u0647\u0627\u06CC \u0645\u0645\u0648\u0631\u06CC\u200C\u0641\u0648\u0645 \u062A\u0646\u0641\u0633\u200C\u067E\u0630\u06CC\u0631 \u0648 \u0647\u062F\u0628\u0646\u062F \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645\u06CC \u0633\u0628\u06A9\u060C \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0637\u0648\u0644\u0627\u0646\u06CC\u200C\u0645\u062F\u062A \u062F\u0631 \u0633\u0641\u0631 \u0648 \u06A9\u0627\u0631 \u0631\u0648\u0632\u0645\u0631\u0647 \u0631\u0627 \u06A9\u0627\u0645\u0644\u0627\u064B \u0628\u06CC\u200C\u062E\u0633\u062A\u06AF\u06CC \u0645\u06CC\u200C\u0633\u0627\u0632\u0646\u062F.",
    shortReview: "\u062F\u0631 \u0628\u0631\u0631\u0633\u06CC \u0639\u0645\u0644\u06CC \u062A\u06CC\u0645 \u0641\u0646\u06CC \u0622\u0648\u0627\u062A\u06A9\u060C \u0639\u0645\u0644\u06A9\u0631\u062F \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u062F\u0631 \u0641\u0631\u06A9\u0627\u0646\u0633\u200C\u0647\u0627\u06CC \u0628\u0645 (\u0645\u0627\u0646\u0646\u062F \u06A9\u0627\u0628\u06CC\u0646 \u0647\u0648\u0627\u067E\u06CC\u0645\u0627 \u0648 \u0645\u062A\u0631\u0648) \u0627\u0633\u062A\u062B\u0646\u0627\u06CC\u06CC \u0628\u0648\u062F \u0648 \u062A\u0641\u06A9\u06CC\u06A9 \u0635\u062F\u0627\u06CC \u0633\u0627\u0632\u0647\u0627 \u062F\u0631 \u062D\u0627\u0644\u062A \u0633\u06CC\u0645\u06CC USB-C lossless \u062F\u0631 \u0633\u0637\u062D \u0647\u062F\u0641\u0648\u0646\u200C\u0647\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0627\u0633\u062A\u0648\u062F\u06CC\u0648 \u0627\u0631\u0632\u06CC\u0627\u0628\u06CC \u0634\u062F.",
    shortFeatures: [
      "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0641\u0639\u0627\u0644 \u0647\u06CC\u0628\u0631\u06CC\u062F\u06CC \u062A\u0627 \u06F4\u06F5 \u062F\u0633\u06CC\u200C\u0628\u0644",
      "\u06F4\u06F8 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0645\u062F\u0627\u0648\u0645 \u0628\u0627 \u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 USB-C",
      "\u0628\u062F\u0646\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0648 \u0686\u0631\u0645 \u06AF\u06CC\u0627\u0647\u06CC \u062A\u0646\u0641\u0633\u200C\u067E\u0630\u06CC\u0631"
    ],
    keySpecs: [
      { label: "\u0646\u0648\u0639 \u0627\u062A\u0635\u0627\u0644", value: "\u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F4 \u0648 USB-C Lossless" },
      { label: "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0641\u0639\u0627\u0644", value: "Adaptive Hybrid ANC" },
      { label: "\u0639\u0645\u0631 \u0628\u0627\u062A\u0631\u06CC", value: "\u062A\u0627 \u06F4\u06F8 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0645\u0648\u0633\u06CC\u0642\u06CC" },
      { label: "\u0648\u0632\u0646 \u062E\u0627\u0644\u0635", value: "\u06F2\u06F5\u06F8 \u06AF\u0631\u0645" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u0639\u0648\u06CC\u0636 \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [
      ASSET_IMAGES.heroHeadphones,
      ASSET_IMAGES.earbudsAnc,
      ASSET_IMAGES.gadgetCharger
    ],
    extraImages: [ASSET_IMAGES.heroHeadphones, ASSET_IMAGES.earbudsAnc],
    showColors: true,
    colors: [
      { id: "c-pearl", name: "\u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0635\u062F\u0641\u06CC", hex: "#e2e8f0" },
      { id: "c-graphite", name: "\u06AF\u0631\u0627\u0641\u06CC\u062A \u0645\u0627\u062A", hex: "#334155" },
      { id: "c-sand", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u06AF\u0631\u0645", hex: "#cbd5e1" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0646\u0633\u062E\u0647 \u0648 \u067E\u06A9\u06CC\u062C",
    specialVariants: [
      { id: "v-std", label: "\u067E\u06A9\u06CC\u062C \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F", priceDelta: 0 },
      { id: "v-case", label: "\u067E\u06A9\u06CC\u062C \u062D\u0631\u0641\u0647\u200C\u0627\u06CC + \u06A9\u06CC\u0633 \u0633\u062E\u062A \u0645\u0633\u0627\u0641\u0631\u062A\u06CC", priceDelta: 18e5 }
    ],
    stock: 14,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-10-12T08:30:00.000Z"
  },
  {
    id: "prod-phone-16pro",
    title: "\u06AF\u0648\u0634\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u06F1\u06F6 \u067E\u0631\u0648",
    category: "mobile",
    brand: "Apple / Flagship",
    originalPrice: 92e6,
    discountPercent: 8,
    shortDescription: "\u0628\u062F\u0646\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u06AF\u0631\u06CC\u062F \u06F5\u060C \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F1\u06F2\u06F0 \u0647\u0631\u062A\u0632 LTPO OLED \u0648 \u0633\u06CC\u0633\u062A\u0645 \u062F\u0648\u0631\u0628\u06CC\u0646 \u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u06F4\u06F8 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC.",
    fullDescription: "\u0646\u0633\u0644 \u062C\u062F\u06CC\u062F \u06AF\u0648\u0634\u06CC \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0628\u0627 \u062A\u0631\u0627\u0634\u0647 \u06F3 \u0646\u0627\u0646\u0648\u0645\u062A\u0631\u06CC\u060C \u0641\u06CC\u0644\u0645\u200C\u0628\u0631\u062F\u0627\u0631\u06CC 4K \u0628\u0627 \u0646\u0631\u062E \u06F1\u06F2\u06F0 \u0641\u0631\u06CC\u0645 \u0628\u0631 \u062B\u0627\u0646\u06CC\u0647 \u0648 \u0628\u0627\u062A\u0631\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u0628\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u0632 \u0634\u0627\u0631\u0698 \u0645\u06AF\u0646\u062A\u06CC \u0633\u0631\u06CC\u0639 \u0639\u0631\u0636\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u062A\u0645\u0627\u0645\u06CC \u062F\u0633\u062A\u06AF\u0627\u0647\u200C\u0647\u0627 \u0628\u0627 \u06A9\u062F \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627 \u0648 \u067E\u0644\u0645\u067E \u0627\u0635\u0644\u06CC \u062A\u062D\u0648\u06CC\u0644 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.",
    shortReview: "\u067E\u0627\u06CC\u062F\u0627\u0631\u06CC \u0641\u0631\u06CC\u0645\u200C\u0631\u06CC\u062A \u062F\u0631 \u067E\u0631\u062F\u0627\u0632\u0634\u200C\u0647\u0627\u06CC \u0633\u0646\u06AF\u06CC\u0646 \u0648 \u062F\u0642\u062A \u0631\u0646\u06AF \u062F\u0631 \u0639\u06A9\u0627\u0633\u06CC \u0634\u0628 \u0646\u0633\u0628\u062A \u0628\u0647 \u0646\u0633\u0644 \u0642\u0628\u0644 \u062C\u0647\u0634 \u0645\u062D\u0633\u0648\u0633\u06CC \u062F\u0627\u0631\u062F. \u062D\u0627\u0634\u06CC\u0647\u200C\u0647\u0627\u06CC \u0641\u0648\u0642\u200C\u0628\u0627\u0631\u06CC\u06A9 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062D\u0633 \u06CC\u06A9 \u0635\u0641\u062D\u0647 \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u06CC\u06A9\u067E\u0627\u0631\u0686\u0647 \u0631\u0627 \u0645\u0646\u062A\u0642\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortFeatures: [
      "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0633\u0627\u0645\u0627\u0646\u0647 \u0647\u0645\u062A\u0627 \u0648 \u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC",
      "\u062F\u0648\u0631\u0628\u06CC\u0646 \u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u06F4\u06F8 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644\u06CC \u0628\u0627 \u0632\u0648\u0645 \u0627\u067E\u062A\u06CC\u06A9\u0627\u0644 \u06F5x",
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F6.\u06F3 \u0627\u06CC\u0646\u0686 ProMotion \u06F1\u06F2\u06F0 \u0647\u0631\u062A\u0632"
    ],
    keySpecs: [
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F6.\u06F3 \u0627\u06CC\u0646\u0686 OLED \u0628\u0627 \u0646\u0631\u062E \u06F1\u06F2\u06F0 \u0647\u0631\u062A\u0632" },
      { label: "\u062C\u0646\u0633 \u0628\u062F\u0646\u0647", value: "\u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u06AF\u0631\u06CC\u062F \u06F5 \u0648 \u0634\u06CC\u0634\u0647 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC" },
      { label: "\u062F\u0648\u0631\u0628\u06CC\u0646 \u0627\u0635\u0644\u06CC", value: "\u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u06F4\u06F8 + \u06F4\u06F8 + \u06F1\u06F2 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A", value: "\u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F IP68 \u0636\u062F\u0622\u0628 \u0648 \u06AF\u0631\u062F\u0648\u063A\u0628\u0627\u0631" },
      { label: "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC", value: "\u062A\u0636\u0645\u06CC\u0646 \u0627\u0646\u062A\u0642\u0627\u0644 \u0645\u0627\u0644\u06A9\u06CC\u062A \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627" }
    ],
    images: [
      ASSET_IMAGES.smartphonePro,
      ASSET_IMAGES.gadgetCharger,
      ASSET_IMAGES.smartwatchUltra
    ],
    extraImages: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.gadgetCharger],
    showColors: true,
    colors: [
      { id: "c-nat-ti", name: "\u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0637\u0628\u06CC\u0639\u06CC", hex: "#94a3b8" },
      { id: "c-white-ti", name: "\u0633\u0641\u06CC\u062F \u06CC\u062E\u06CC", hex: "#f1f5f9" },
      { id: "c-black-ti", name: "\u0645\u0634\u06A9\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645", hex: "#1e293b" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0638\u0631\u0641\u06CC\u062A \u062D\u0627\u0641\u0638\u0647 \u062F\u0627\u062E\u0644\u06CC",
    specialVariants: [
      { id: "mem-256", label: "\u06F2\u06F5\u06F6 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A", priceDelta: 0 },
      { id: "mem-512", label: "\u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A", priceDelta: 145e5 },
      { id: "mem-1tb", label: "\u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A", priceDelta: 27e6 }
    ],
    stock: 9,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-10-15T09:00:00.000Z"
  },
  {
    id: "prod-laptop-air",
    title: "\u0644\u067E\u200C\u062A\u0627\u067E \u0627\u0648\u0644\u062A\u0631\u0627\u0628\u0648\u06A9 \u0622\u0648\u0627\u0628\u0648\u06A9 \u0627\u06CC\u0631 \u06F1\u06F4 \u0627\u06CC\u0646\u0686 M4",
    category: "laptop",
    brand: "UltraBook",
    originalPrice: 118e6,
    discountPercent: 10,
    shortDescription: "\u0628\u062F\u0646\u0647 \u06CC\u06A9\u067E\u0627\u0631\u0686\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 \u0622\u0646\u0648\u062F\u0627\u06CC\u0632\u060C \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 Liquid Retina \u0634\u0641\u0627\u0641 \u0648 \u062A\u0627 \u06F1\u06F8 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u0628\u0631\u0627\u06CC \u06A9\u0627\u0631\u0647\u0627\u06CC \u0633\u0646\u06AF\u06CC\u0646.",
    fullDescription: "\u0627\u0648\u0644\u062A\u0631\u0627\u0628\u0648\u06A9 \u06F1\u06F4 \u0627\u06CC\u0646\u0686\u06CC \u0628\u0627 \u0645\u0639\u0645\u0627\u0631\u06CC \u06A9\u0645\u200C\u0645\u0635\u0631\u0641 \u0648 \u0642\u062F\u0631\u062A \u067E\u0631\u062F\u0627\u0632\u0634\u06CC \u0628\u0627\u0644\u0627\u060C \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u0627\u06CC\u062F\u0647\u200C\u0622\u0644 \u0628\u0631\u0627\u06CC \u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0646\u0648\u06CC\u0633\u0627\u0646\u060C \u0637\u0631\u0627\u062D\u0627\u0646 \u0648 \u0645\u062F\u06CC\u0631\u0627\u0646 \u0627\u0633\u062A. \u06A9\u06CC\u0628\u0648\u0631\u062F \u062F\u0642\u06CC\u0642 \u0628\u0627 \u0646\u0648\u0631 \u067E\u0633\u200C\u0632\u0645\u06CC\u0646\u0647\u060C \u062A\u0631\u06A9\u200C\u067E\u062F \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u0639\u0631\u06CC\u0636 \u0648 \u0633\u06CC\u0633\u062A\u0645 \u0635\u0648\u062A\u06CC \u06F6 \u0627\u0633\u067E\u06CC\u06A9\u0631\u0647 \u062A\u062C\u0631\u0628\u0647\u200C\u0627\u06CC \u0628\u06CC\u200C\u0646\u0642\u0635 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0631 \u0631\u0648\u0632\u0627\u0646\u0647 \u0645\u06CC\u200C\u0633\u0627\u0632\u062F.",
    shortReview: "\u062F\u0631 \u062A\u0633\u062A \u0631\u0646\u062F\u0631 \u0648 \u06A9\u0627\u0645\u067E\u0627\u06CC\u0644 \u067E\u0631\u0648\u0698\u0647\u200C\u0647\u0627\u06CC \u0633\u0646\u06AF\u06CC\u0646\u060C \u062F\u0633\u062A\u06AF\u0627\u0647 \u06A9\u0627\u0645\u0644\u0627\u064B \u0628\u06CC\u200C\u0635\u062F\u0627 \u0648 \u062E\u0646\u06A9 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F \u0648 \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062A\u0631\u06A9\u06CC\u0628\u06CC \u0648\u0628 \u0648 \u06A9\u062F\u0646\u0648\u06CC\u0633\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u06F1\u06F4 \u0633\u0627\u0639\u062A \u062B\u0628\u062A \u0634\u062F.",
    shortFeatures: [
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F1\u06F4.\u06F2 \u0627\u06CC\u0646\u0686 Liquid Retina \u0628\u0627 \u067E\u0648\u0634\u0634 P3",
      "\u0648\u0632\u0646 \u0641\u0648\u0642\u200C\u0633\u0628\u06A9 \u06F1.\u06F2\u06F4 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645 \u0628\u0627 \u0628\u062F\u0646\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645",
      "\u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u062A\u0627 \u06F1\u06F8 \u0633\u0627\u0639\u062A \u0628\u0627 \u0634\u0627\u0631\u0698\u0631 \u0633\u0631\u06CC\u0639 \u06F6\u06F7 \u0648\u0627\u062A"
    ],
    keySpecs: [
      { label: "\u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647", value: "\u062A\u0631\u0627\u0634\u0647 \u06F1\u06F0 \u0647\u0633\u062A\u0647\u200C\u0627\u06CC \u0646\u0633\u0644 \u062C\u062F\u06CC\u062F M4" },
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F1\u06F4.\u06F2 \u0627\u06CC\u0646\u0686 Liquid Retina 120Hz" },
      { label: "\u0627\u062A\u0635\u0627\u0644\u0627\u062A", value: "\u06F2 \u067E\u0648\u0631\u062A Thunderbolt 4 + MagSafe" },
      { label: "\u0648\u0632\u0646", value: "\u06F1.\u06F2\u06F4 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F2\u06F4 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0633\u062E\u062A\u200C\u0627\u0641\u0632\u0627\u0631\u06CC \u0645\u0639\u062A\u0628\u0631" }
    ],
    images: [
      ASSET_IMAGES.laptopUltrabook,
      ASSET_IMAGES.gadgetCharger,
      ASSET_IMAGES.heroHeadphones
    ],
    extraImages: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.heroHeadphones],
    showColors: true,
    colors: [
      { id: "c-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u06A9\u0644\u0627\u0633\u06CC\u06A9", hex: "#cbd5e1" },
      { id: "c-space", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u0641\u0636\u0627\u06CC\u06CC", hex: "#475569" },
      { id: "c-star", name: "\u0634\u0627\u0645\u067E\u0627\u06CC\u0646\u06CC \u0631\u0648\u0634\u0646", hex: "#e7e5e4" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0631\u0645 \u0648 \u062D\u0627\u0641\u0638\u0647 SSD",
    specialVariants: [
      { id: "cfg-16-512", label: "\u0631\u0645 \u06F1\u06F6 / \u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF SSD", priceDelta: 0 },
      { id: "cfg-24-1tb", label: "\u0631\u0645 \u06F2\u06F4 / \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 19e6 }
    ],
    stock: 7,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-10-18T11:20:00.000Z"
  },
  {
    id: "prod-earbuds-anc",
    title: "\u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627\u067E\u0627\u062F\u0632 \u067E\u0631\u0648 \u0646\u0633\u0644 \u06F2",
    category: "audio",
    brand: "AvaAudio",
    originalPrice: 148e5,
    discountPercent: 18,
    shortDescription: "\u06A9\u06CC\u0633 \u0634\u0627\u0631\u0698 \u0645\u06AF\u0646\u062A\u06CC\u060C \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0647\u0648\u0634\u0645\u0646\u062F \u0645\u06A9\u0627\u0644\u0645\u0647\u060C \u0635\u062F\u0627\u06CC \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0641\u0631\u0627\u06AF\u06CC\u0631 \u0648 \u0645\u0642\u0627\u0648\u0645\u062A \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u062A\u0639\u0631\u06CC\u0642 IPX5.",
    fullDescription: "\u0622\u0648\u0627\u067E\u0627\u062F\u0632 \u067E\u0631\u0648 \u0646\u0633\u0644 \u06F2 \u0628\u0627 \u0637\u0631\u0627\u062D\u06CC \u0627\u0631\u06AF\u0648\u0646\u0648\u0645\u06CC\u06A9 \u0641\u0648\u0642\u200C\u0633\u0628\u06A9 \u0648 \u06F4 \u062C\u0641\u062A \u0633\u0631\u06CC \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646\u06CC\u060C \u0628\u0647 \u062E\u0648\u0628\u06CC \u062F\u0631 \u06AF\u0648\u0634 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F. \u062A\u0631\u0627\u0634\u0647 \u0635\u0648\u062A\u06CC \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0622\u0646 \u0646\u0648\u06CC\u0632 \u0645\u062D\u06CC\u0637 \u0631\u0627 \u062A\u0627 \u06F2 \u0628\u0631\u0627\u0628\u0631 \u0628\u0647\u062A\u0631 \u062D\u0630\u0641 \u06A9\u0631\u062F\u0647 \u0648 \u062F\u0631 \u062D\u0627\u0644\u062A Transparency \u0635\u062F\u0627\u06CC \u0645\u062D\u06CC\u0637 \u0631\u0627 \u0637\u0628\u06CC\u0639\u06CC \u0645\u0646\u062A\u0642\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u06A9\u06CC\u0641\u06CC\u062A \u0645\u06CC\u06A9\u0631\u0648\u0641\u0648\u0646 \u062F\u0631 \u0641\u0636\u0627\u06CC \u0628\u0627\u0632 \u0648 \u0628\u0627\u062F \u0634\u062F\u06CC\u062F \u0628\u0633\u06CC\u0627\u0631 \u0648\u0627\u0636\u062D \u0627\u0633\u062A \u0648 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0647 \u062F\u0648 \u062F\u0633\u062A\u06AF\u0627\u0647 (\u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0644\u067E\u200C\u062A\u0627\u067E) \u0628\u062F\u0648\u0646 \u0642\u0637\u0639\u06CC \u0639\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortFeatures: [
      "\u06F3\u06F0 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u062A\u0631\u06A9\u06CC\u0628\u06CC \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u06A9\u06CC\u0633 \u0645\u06AF\u0646\u062A\u06CC",
      "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0647\u0648\u0634\u0645\u0646\u062F \u0645\u06A9\u0627\u0644\u0645\u0647 \u0628\u0627 \u06F6 \u0645\u06CC\u06A9\u0631\u0648\u0641\u0648\u0646",
      "\u0645\u0642\u0627\u0648\u0645 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0622\u0628 \u0648 \u062A\u0639\u0631\u06CC\u0642 (IPX5)"
    ],
    keySpecs: [
      { label: "\u0628\u0644\u0648\u062A\u0648\u062B", value: "\u0646\u0633\u062E\u0647 \u06F5.\u06F4 \u0628\u0627 \u062A\u0627\u062E\u06CC\u0631 \u067E\u0627\u06CC\u06CC\u0646 \u06AF\u06CC\u0645\u06CC\u0646\u06AF" },
      { label: "\u0628\u0627\u062A\u0631\u06CC \u06AF\u0648\u0634\u06CC\u200C\u0647\u0627", value: "\u062A\u0627 \u06F7 \u0633\u0627\u0639\u062A (\u06F3\u06F0 \u0633\u0627\u0639\u062A \u0628\u0627 \u06A9\u06CC\u0633)" },
      { label: "\u0634\u0627\u0631\u0698 \u0628\u06CC\u200C\u0633\u06CC\u0645", value: "\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u0632 Qi \u0648 \u0645\u06AF\u200C\u0633\u06CC\u0641" },
      { label: "\u0648\u0632\u0646 \u0647\u0631 \u06AF\u0648\u0634\u06CC", value: "\u06F4.\u06F8 \u06AF\u0631\u0645" }
    ],
    images: [
      ASSET_IMAGES.earbudsAnc,
      ASSET_IMAGES.heroHeadphones,
      ASSET_IMAGES.gadgetCharger
    ],
    extraImages: [ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.heroHeadphones],
    showColors: true,
    colors: [
      { id: "c-white", name: "\u0633\u0641\u06CC\u062F \u0645\u0631\u0648\u0627\u0631\u06CC\u062F\u06CC", hex: "#f8fafc" },
      { id: "c-titanium", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645", hex: "#94a3b8" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0646\u0648\u0639 \u06A9\u06CC\u0633 \u0634\u0627\u0631\u0698",
    specialVariants: [
      { id: "case-usbc", label: "\u06A9\u06CC\u0633 USB-C \u0645\u06AF\u200C\u0633\u06CC\u0641", priceDelta: 0 },
      { id: "case-bundle", label: "\u06A9\u06CC\u0633 \u0645\u06AF\u200C\u0633\u06CC\u0641 + \u06A9\u0627\u0648\u0631 \u0645\u062D\u0627\u0641\u0638 \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646\u06CC", priceDelta: 65e4 }
    ],
    stock: 28,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-10-20T14:00:00.000Z"
  },
  {
    id: "prod-watch-ultra",
    title: "\u0633\u0627\u0639\u062A \u0647\u0648\u0634\u0645\u0646\u062F \u0622\u0648\u0627\u0648\u0627\u0686 \u0627\u0648\u0644\u062A\u0631\u0627 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
    category: "gadget",
    brand: "AvaWear",
    originalPrice: 36e6,
    discountPercent: 12,
    shortDescription: "\u0642\u0627\u0628 \u06F4\u06F9 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0636\u062F\u062E\u0634\u060C \u062C\u06CC\u200C\u067E\u06CC\u200C\u0627\u0633 \u062F\u0648 \u0628\u0627\u0646\u062F\u0647 \u062F\u0642\u06CC\u0642\u060C \u062D\u0633\u06AF\u0631 \u0627\u06A9\u0633\u06CC\u0698\u0646 \u062E\u0648\u0646 \u0648 \u0628\u0627\u062A\u0631\u06CC \u06F7\u06F2 \u0633\u0627\u0639\u062A\u0647.",
    fullDescription: "\u0622\u0648\u0627\u0648\u0627\u0686 \u0627\u0648\u0644\u062A\u0631\u0627 \u0628\u0631\u0627\u06CC \u0648\u0631\u0632\u0634\u06A9\u0627\u0631\u0627\u0646 \u0648 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0634\u06CC\u0634\u0647 \u06CC\u0627\u0642\u0648\u062A \u06A9\u0628\u0648\u062F \u062A\u062E\u062A\u060C \u0631\u0648\u0634\u0646\u0627\u06CC\u06CC \u06F3\u06F0\u06F0\u06F0 \u0646\u06CC\u062A \u0632\u06CC\u0631 \u0646\u0648\u0631 \u0645\u0633\u062A\u0642\u06CC\u0645 \u062E\u0648\u0631\u0634\u06CC\u062F \u0648 \u0645\u0642\u0627\u0648\u0645\u062A \u062A\u0627 \u0639\u0645\u0642 \u06F1\u06F0\u06F0 \u0645\u062A\u0631 \u0632\u06CC\u0631 \u0622\u0628\u060C \u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0631\u0627 \u0628\u0647 \u0647\u0645\u0631\u0627\u0647\u06CC \u0645\u0637\u0645\u0626\u0646 \u062F\u0631 \u0637\u0628\u06CC\u0639\u062A \u0648 \u0634\u0647\u0631 \u062A\u0628\u062F\u06CC\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u062E\u0648\u0627\u0646\u0627\u06CC\u06CC \u0635\u0641\u062D\u0647 \u062F\u0631 \u0646\u0648\u0631 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0622\u0641\u062A\u0627\u0628 \u0628\u06CC\u200C\u0646\u0638\u06CC\u0631 \u0627\u0633\u062A \u0648 \u062F\u0642\u062A \u062B\u0628\u062A \u0636\u0631\u0628\u0627\u0646 \u0642\u0644\u0628 \u0648 \u0645\u0633\u06CC\u0631 \u062F\u0648\u06CC\u062F\u0646 \u0628\u0627 \u062A\u062C\u0647\u06CC\u0632\u0627\u062A \u062A\u062E\u0635\u0635\u06CC \u0648\u0631\u0632\u0634\u06CC \u0628\u0631\u0627\u0628\u0631\u06CC \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortFeatures: [
      "\u0631\u0648\u0634\u0646\u0627\u06CC\u06CC \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u06F3\u06F0\u06F0\u06F0 \u0646\u06CC\u062A \u0628\u0627 \u0634\u06CC\u0634\u0647 \u06CC\u0627\u0642\u0648\u062A",
      "\u0628\u0627\u062A\u0631\u06CC \u062A\u0627 \u06F7\u06F2 \u0633\u0627\u0639\u062A \u062F\u0631 \u062D\u0627\u0644\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0645\u0631\u0647",
      "GPS \u062F\u0648 \u0628\u0627\u0646\u062F\u0647 \u062F\u0642\u06CC\u0642 \u0648 \u067E\u0627\u06CC\u0634 \u06A9\u0627\u0645\u0644 \u0633\u0644\u0627\u0645\u062A"
    ],
    keySpecs: [
      { label: "\u0627\u0646\u062F\u0627\u0632\u0647 \u0642\u0627\u0628", value: "\u06F4\u06F9 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0628\u0631\u0633\u200C\u062E\u0648\u0631\u062F\u0647" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0622\u0628", value: "WR100 \u0648 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F EN13319" },
      { label: "\u062D\u0633\u06AF\u0631\u0647\u0627", value: "\u0636\u0631\u0628\u0627\u0646 \u0642\u0644\u0628\u060C ECG\u060C \u0627\u06A9\u0633\u06CC\u0698\u0646 \u062E\u0648\u0646\u060C \u062F\u0645\u0627\u0633\u0646\u062C" },
      { label: "\u0628\u0627\u062A\u0631\u06CC", value: "\u062A\u0627 \u06F7\u06F2 \u0633\u0627\u0639\u062A \u06A9\u0627\u0631\u06A9\u0631\u062F \u0645\u062F\u0627\u0648\u0645" }
    ],
    images: [
      ASSET_IMAGES.smartwatchUltra,
      ASSET_IMAGES.smartphonePro,
      ASSET_IMAGES.gadgetCharger
    ],
    extraImages: [ASSET_IMAGES.smartwatchUltra, ASSET_IMAGES.smartphonePro],
    showColors: true,
    colors: [
      { id: "c-slate", name: "\u0622\u0628\u06CC \u0627\u0642\u06CC\u0627\u0646\u0648\u0633\u06CC", hex: "#64748b" },
      { id: "c-alpine", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u0622\u0644\u067E\u0627\u06CC\u0646", hex: "#cbd5e1" },
      { id: "c-midnight", name: "\u0633\u0631\u0645\u0647\u200C\u0627\u06CC \u0634\u0628", hex: "#1e293b" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0633\u0627\u06CC\u0632 \u0628\u0646\u062F",
    specialVariants: [
      { id: "band-sm", label: "\u0628\u0646\u062F \u0633\u0627\u06CC\u0632 S/M (\u0645\u0686 \u06F1\u06F3\u06F0 \u062A\u0627 \u06F1\u06F8\u06F0 \u0645\u200C\u0645)", priceDelta: 0 },
      { id: "band-ml", label: "\u0628\u0646\u062F \u0633\u0627\u06CC\u0632 M/L (\u0645\u0686 \u06F1\u06F5\u06F0 \u062A\u0627 \u06F2\u06F1\u06F0 \u0645\u200C\u0645)", priceDelta: 0 }
    ],
    stock: 11,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-10-25T16:15:00.000Z"
  },
  {
    id: "prod-charger-station",
    title: "\u0627\u0633\u062A\u06CC\u0634\u0646 \u0634\u0627\u0631\u0698 \u0645\u06AF\u0646\u062A\u06CC \u06F3 \u062F\u0631 \u06F1 \u0648 \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 GaN",
    category: "powerbank",
    brand: "Baseus / AvaPower",
    originalPrice: 96e5,
    discountPercent: 15,
    shortDescription: "\u067E\u0627\u06CC\u0647 \u0634\u0627\u0631\u0698 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645\u06CC \u06F1\u06F5 \u0648\u0627\u062A Qi2 \u0628\u0631\u0627\u06CC \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0628\u0647 \u0647\u0645\u0631\u0627\u0647 \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0645\u06AF\u0646\u062A\u06CC \u06F1\u06F0\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631.",
    fullDescription: "\u0627\u06CC\u0646 \u0645\u062C\u0645\u0648\u0639\u0647 \u0647\u0648\u0634\u0645\u0646\u062F \u0645\u06CC\u0632 \u06A9\u0627\u0631 \u0634\u0645\u0627 \u0631\u0627 \u0627\u0632 \u0634\u0644\u0648\u063A\u06CC \u0633\u06CC\u0645\u200C\u0647\u0627 \u0631\u0647\u0627 \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0627\u0633\u062A\u06CC\u0634\u0646 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645\u06CC \u0628\u0627 \u0632\u0627\u0648\u06CC\u0647 \u0642\u0627\u0628\u0644 \u062A\u0646\u0638\u06CC\u0645 \u0648 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u062C\u062F\u06CC\u062F Qi2 \u06AF\u0648\u0634\u06CC \u0648 \u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0631\u0627 \u0647\u0645\u0632\u0645\u0627\u0646 \u0634\u0627\u0631\u0698 \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u06F6\u06F5 \u0648\u0627\u062A\u06CC GaN \u0647\u0645\u0631\u0627\u0647 \u0622\u0646 \u062F\u0631 \u0633\u0641\u0631\u0647\u0627 \u062D\u062A\u06CC \u0644\u067E\u200C\u062A\u0627\u067E \u0631\u0627 \u0646\u06CC\u0632 \u0634\u0627\u0631\u0698 \u0645\u06CC\u200C\u0646\u0645\u0627\u06CC\u062F.",
    shortReview: "\u06A9\u06CC\u0641\u06CC\u062A \u062A\u0631\u0627\u0634 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 \u0648 \u0622\u0647\u0646\u0631\u0628\u0627\u06CC \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u067E\u0627\u06CC\u0647\u060C \u06AF\u0648\u0634\u06CC \u0631\u0627 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u062D\u06A9\u0645 \u0646\u06AF\u0647 \u0645\u06CC\u200C\u062F\u0627\u0631\u062F \u0648 \u0633\u06CC\u0633\u062A\u0645 \u06A9\u0646\u062A\u0631\u0644 \u062D\u0631\u0627\u0631\u062A \u0647\u0648\u0634\u0645\u0646\u062F \u0627\u0632 \u062F\u0627\u063A \u0634\u062F\u0646 \u0628\u0627\u062A\u0631\u06CC \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortFeatures: [
      "\u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0634\u0627\u0631\u0698 \u0628\u06CC\u200C\u0633\u06CC\u0645 \u067E\u0631\u0633\u0631\u0639\u062A Qi2 (\u06F1\u06F5 \u0648\u0627\u062A \u0648\u0627\u0642\u0639\u06CC)",
      "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0645\u06AF\u0646\u062A\u06CC \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u062E\u0631\u0648\u062C\u06CC \u06F6\u06F5 \u0648\u0627\u062A GaN",
      "\u0645\u062D\u0627\u0641\u0638\u062A \u0686\u0646\u062F\u0644\u0627\u06CC\u0647 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0646\u0648\u0633\u0627\u0646 \u0648\u0644\u062A\u0627\u0698 \u0648 \u062F\u0645\u0627"
    ],
    keySpecs: [
      { label: "\u062A\u0648\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC \u0628\u06CC\u200C\u0633\u06CC\u0645", value: "\u06F1\u06F5 \u0648\u0627\u062A Qi2 + \u06F5 \u0648\u0627\u062A \u0647\u0646\u062F\u0632\u0641\u0631\u06CC" },
      { label: "\u0638\u0631\u0641\u06CC\u062A \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9", value: "\u06F1\u06F0,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A" },
      { label: "\u062C\u0646\u0633 \u0628\u062F\u0646\u0647", value: "\u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 CNC \u0648 \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646 \u0646\u0631\u0645" },
      { label: "\u06A9\u0627\u0628\u0644 \u0647\u0645\u0631\u0627\u0647", value: "\u06A9\u0627\u0628\u0644 \u0628\u0627\u0641\u062A\u0647 \u0634\u062F\u0647 USB-C \u0628\u0647 \u0637\u0648\u0644 \u06F1.\u06F5 \u0645\u062A\u0631" }
    ],
    images: [
      ASSET_IMAGES.gadgetCharger,
      ASSET_IMAGES.smartphonePro,
      ASSET_IMAGES.earbudsAnc
    ],
    extraImages: [ASSET_IMAGES.gadgetCharger, ASSET_IMAGES.laptopUltrabook],
    showColors: true,
    colors: [
      { id: "c-silver-alu", name: "\u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 \u0646\u0642\u0631\u0647\u200C\u0627\u06CC", hex: "#e2e8f0" },
      { id: "c-space-gray", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u062A\u06CC\u0631\u0647", hex: "#475569" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0646\u0633\u062E\u0647 \u0622\u062F\u0627\u067E\u062A\u0648\u0631",
    specialVariants: [
      { id: "pwr-30", label: "\u0628\u0627 \u0622\u062F\u0627\u067E\u062A\u0648\u0631 \u062F\u06CC\u0648\u0627\u0631\u06CC \u06F4\u06F5 \u0648\u0627\u062A", priceDelta: 0 },
      { id: "pwr-65", label: "\u0628\u0627 \u0622\u062F\u0627\u067E\u062A\u0648\u0631 \u062F\u06CC\u0648\u0627\u0631\u06CC \u06F1\u06F0\u06F0 \u0648\u0627\u062A GaN", priceDelta: 12e5 }
    ],
    stock: 22,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-01T10:00:00.000Z"
  },
  {
    id: "prod-phone-s25-ultra",
    title: "\u06AF\u0648\u0634\u06CC \u0633\u0627\u0645\u0633\u0648\u0646\u06AF \u06AF\u0644\u06A9\u0633\u06CC S25 \u0627\u0648\u0644\u062A\u0631\u0627 \u06F5G",
    category: "mobile",
    brand: "Samsung",
    originalPrice: 865e5,
    discountPercent: 11,
    shortDescription: "\u0642\u0644\u0645 \u0647\u0648\u0634\u0645\u0646\u062F S-Pen\u060C \u062F\u0648\u0631\u0628\u06CC\u0646 \u06F2\u06F0\u06F0 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644\u06CC \u0628\u0627 \u0632\u0648\u0645 \u0641\u0636\u0627\u06CC\u06CC \u0648 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u0636\u062F\u0627\u0646\u0639\u06A9\u0627\u0633 Dynamic AMOLED 2X.",
    fullDescription: "\u06AF\u0644\u06A9\u0633\u06CC S25 \u0627\u0648\u0644\u062A\u0631\u0627 \u0628\u0627 \u0641\u0631\u06CC\u0645 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645\u06CC \u0645\u0642\u0627\u0648\u0645\u060C \u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647 Snapdragon \u0646\u0633\u0644 \u062C\u062F\u06CC\u062F \u0648 \u0642\u0627\u0628\u0644\u06CC\u062A\u200C\u0647\u0627\u06CC \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0628\u0631\u0627\u06CC \u06CC\u0627\u062F\u062F\u0627\u0634\u062A\u200C\u0628\u0631\u062F\u0627\u0631\u06CC\u060C \u062A\u0631\u062C\u0645\u0647 \u0647\u0645\u0632\u0645\u0627\u0646 \u0648 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0639\u06A9\u0633 \u0647\u0645\u0631\u0627\u0647 \u0647\u0645\u06CC\u0634\u06AF\u06CC \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0627\u0633\u062A.",
    shortReview: "\u067E\u0648\u0634\u0634 \u0636\u062F\u0627\u0646\u0639\u06A9\u0627\u0633 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062F\u0631 \u0646\u0648\u0631 \u0631\u0648\u0632 \u0628\u06CC\u200C\u0631\u0642\u06CC\u0628 \u0627\u0633\u062A \u0648 \u06A9\u06CC\u0641\u06CC\u062A \u0639\u06A9\u0627\u0633\u06CC \u062A\u0644\u0647\u200C\u0641\u0648\u062A\u0648 \u062F\u0631 \u0632\u0648\u0645 \u06F1\u06F0 \u0628\u0631\u0627\u0628\u0631\u06CC \u0634\u0641\u0627\u0641\u06CC\u062A \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647\u200C\u0627\u06CC \u062F\u0627\u0631\u062F.",
    shortFeatures: [
      "\u062F\u0648\u0631\u0628\u06CC\u0646 \u06F2\u06F0\u06F0 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644\u06CC + \u0642\u0644\u0645 S-Pen",
      "\u0641\u0631\u06CC\u0645 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0628\u0627 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u06F1\u06F8 \u0645\u0627\u0647\u0647",
      "\u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 \u06F4\u06F5 \u0648\u0627\u062A \u0648 \u0628\u0627\u062A\u0631\u06CC \u06F5\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631"
    ],
    keySpecs: [
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F6.\u06F9 \u0627\u06CC\u0646\u0686 Dynamic AMOLED 2X 120Hz" },
      { label: "\u062F\u0648\u0631\u0628\u06CC\u0646 \u0627\u0635\u0644\u06CC", value: "\u06F2\u06F0\u06F0 + \u06F5\u06F0 + \u06F5\u06F0 + \u06F1\u06F0 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644" },
      { label: "\u0628\u0627\u062A\u0631\u06CC", value: "\u06F5\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A \u0628\u0627 \u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639" },
      { label: "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC", value: "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627 + \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u06F1\u06F8 \u0645\u0627\u0647\u0647" }
    ],
    images: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.smartwatchUltra, ASSET_IMAGES.gadgetCharger],
    extraImages: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.smartwatchUltra],
    showColors: true,
    colors: [
      { id: "c-s25-gray", name: "\u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u062E\u0627\u06A9\u0633\u062A\u0631\u06CC", hex: "#64748b" },
      { id: "c-s25-black", name: "\u0645\u0634\u06A9\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645", hex: "#1e293b" },
      { id: "c-s25-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u0631\u0648\u0634\u0646", hex: "#e2e8f0" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0638\u0631\u0641\u06CC\u062A \u062D\u0627\u0641\u0638\u0647",
    specialVariants: [
      { id: "s25-256", label: "\u06F2\u06F5\u06F6 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A / \u0631\u0645 \u06F1\u06F2", priceDelta: 0 },
      { id: "s25-512", label: "\u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A / \u0631\u0645 \u06F1\u06F2", priceDelta: 11e6 }
    ],
    stock: 13,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-03T12:00:00.000Z"
  },
  {
    id: "prod-laptop-pro-16",
    title: "\u0644\u067E\u200C\u062A\u0627\u067E \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0622\u0648\u0627\u0628\u0648\u06A9 \u067E\u0631\u0648 \u06F1\u06F6 \u0627\u06CC\u0646\u0686 M4 Pro",
    category: "laptop",
    brand: "UltraBook",
    originalPrice: 164e6,
    discountPercent: 9,
    shortDescription: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 Mini-LED ProMotion 120Hz\u060C \u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647 \u06F1\u06F4 \u0647\u0633\u062A\u0647\u200C\u0627\u06CC M4 Pro \u0648 \u0633\u06CC\u0633\u062A\u0645 \u062E\u0646\u06A9\u200C\u06A9\u0646\u0646\u062F\u0647 \u0628\u06CC\u200C\u0635\u062F\u0627 \u0628\u0631\u0627\u06CC \u062A\u062F\u0648\u06CC\u0646 8K.",
    fullDescription: "\u0622\u0648\u0627\u0628\u0648\u06A9 \u067E\u0631\u0648 \u06F1\u06F6 \u0627\u06CC\u0646\u0686 \u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0648\u062F\u06CC\u0648\u0647\u0627\u06CC \u0637\u0631\u0627\u062D\u06CC\u060C \u062A\u062F\u0648\u06CC\u0646 \u0648\u06CC\u062F\u06CC\u0648 \u0648 \u06CC\u0627\u062F\u06AF\u06CC\u0631\u06CC \u0645\u0627\u0634\u06CC\u0646 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0631\u0648\u0634\u0646\u0627\u06CC\u06CC \u06F1\u06F6\u06F0\u06F0 \u0646\u06CC\u062A HDR\u060C \u0628\u0627\u062A\u0631\u06CC \u06F2\u06F2 \u0633\u0627\u0639\u062A\u0647 \u0648 \u062F\u0631\u06AF\u0627\u0647 \u06A9\u0627\u0645\u0644 HDMI \u0648 SDXC \u0646\u06CC\u0627\u0632 \u0634\u0645\u0627 \u0631\u0627 \u0628\u0647 \u0647\u0631 \u0645\u0628\u062F\u0644\u06CC \u0628\u0631\u0637\u0631\u0641 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u0642\u062F\u0631\u062A \u067E\u0631\u062F\u0627\u0632\u0634 \u06AF\u0631\u0627\u0641\u06CC\u06A9\u06CC \u062F\u0631 \u0631\u0646\u062F\u0631 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0648 \u062A\u062F\u0648\u06CC\u0646 \u06F4K \u0628\u06CC\u200C\u0646\u0638\u06CC\u0631 \u0627\u0633\u062A \u0648 \u06A9\u06CC\u0641\u06CC\u062A \u0627\u0633\u067E\u06CC\u06A9\u0631\u0647\u0627 \u0645\u0627\u0646\u0646\u062F \u0645\u0627\u0646\u06CC\u062A\u0648\u0631 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648\u06CC\u06CC \u0639\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortFeatures: [
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F1\u06F6.\u06F2 \u0627\u06CC\u0646\u0686 Mini-LED 120Hz",
      "\u062A\u0631\u0627\u0634\u0647 M4 Pro \u0628\u0627 \u06F2\u06F2 \u0633\u0627\u0639\u062A \u0628\u0627\u062A\u0631\u06CC",
      "\u0628\u062F\u0646\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 + \u062F\u0631\u06AF\u0627\u0647 \u06A9\u0627\u0645\u0644 HDMI/SD"
    ],
    keySpecs: [
      { label: "\u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647", value: "\u06F1\u06F4 \u0647\u0633\u062A\u0647 CPU + \u06F2\u06F0 \u0647\u0633\u062A\u0647 GPU" },
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F1\u06F6.\u06F2 \u0627\u06CC\u0646\u0686 Liquid Retina XDR" },
      { label: "\u0628\u0627\u062A\u0631\u06CC", value: "\u062A\u0627 \u06F2\u06F2 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0648\u06CC\u062F\u06CC\u0648" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F2\u06F4 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u062E\u0635\u0635\u06CC \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.heroHeadphones, ASSET_IMAGES.gadgetCharger],
    extraImages: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.gadgetCharger],
    showColors: true,
    colors: [
      { id: "c-pro-black", name: "\u0645\u0634\u06A9\u06CC \u0641\u0636\u0627\u06CC\u06CC", hex: "#1e293b" },
      { id: "c-pro-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC", hex: "#cbd5e1" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0631\u0645 \u0648 SSD",
    specialVariants: [
      { id: "pro-24-512", label: "\u0631\u0645 \u06F2\u06F4 / \u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF SSD", priceDelta: 0 },
      { id: "pro-48-1tb", label: "\u0631\u0645 \u06F4\u06F8 / \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 28e6 }
    ],
    stock: 5,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-04T09:15:00.000Z"
  },
  {
    id: "prod-phone-xiaomi-15",
    title: "\u06AF\u0648\u0634\u06CC \u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u06F1\u06F5 \u067E\u0631\u0648 \u062F\u0648\u0631\u0628\u06CC\u0646 \u0644\u0627\u06CC\u06A9\u0627",
    category: "mobile",
    brand: "Xiaomi",
    originalPrice: 54e6,
    discountPercent: 13,
    shortDescription: "\u0644\u0646\u0632\u0647\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC Leica Summilux\u060C \u0634\u0627\u0631\u0698 \u0641\u0648\u0642\u200C\u0633\u0631\u06CC\u0639 \u06F9\u06F0 \u0648\u0627\u062A \u0648 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F2K LTPO \u0628\u0627 \u0631\u0648\u0634\u0646\u0627\u06CC\u06CC \u06F3\u06F2\u06F0\u06F0 \u0646\u06CC\u062A.",
    fullDescription: "\u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u06F1\u06F5 \u067E\u0631\u0648 \u0628\u0627 \u0647\u0645\u06A9\u0627\u0631\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC \u0627\u067E\u062A\u06CC\u06A9 \u0644\u0627\u06CC\u06A9\u0627\u060C \u0631\u0646\u06AF\u200C\u0647\u0627\u06CC\u06CC \u0633\u06CC\u0646\u0645\u0627\u06CC\u06CC \u0648 \u0637\u0628\u06CC\u0639\u06CC \u062F\u0631 \u0639\u06A9\u0627\u0633\u06CC \u067E\u0631\u062A\u0631\u0647 \u062E\u0644\u0642 \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0628\u0627\u062A\u0631\u06CC \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646-\u06A9\u0631\u0628\u0646 \u06F5\u06F4\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631\u06CC \u062A\u0646\u0647\u0627 \u062F\u0631 \u06F3\u06F2 \u062F\u0642\u06CC\u0642\u0647 \u06A9\u0627\u0645\u0644\u0627\u064B \u0634\u0627\u0631\u0698 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    shortReview: "\u067E\u0631\u0648\u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0631\u0646\u06AF\u06CC Leica Authentic \u062A\u062C\u0631\u0628\u0647 \u0639\u06A9\u0627\u0633\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0645\u062A\u0641\u0627\u0648\u062A\u06CC \u0627\u06CC\u062C\u0627\u062F \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u0648 \u0633\u0631\u0639\u062A \u0634\u0627\u0631\u0698 \u06F9\u06F0 \u0648\u0627\u062A\u06CC \u0628\u0633\u06CC\u0627\u0631 \u06A9\u0627\u0631\u0628\u0631\u062F\u06CC \u0627\u0633\u062A.",
    shortFeatures: [
      "\u062F\u0648\u0631\u0628\u06CC\u0646 \u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u06F5\u06F0MP \u0628\u0627 \u0644\u0646\u0632 \u0644\u0627\u06CC\u06A9\u0627",
      "\u0634\u0627\u0631\u0698 \u0641\u0648\u0642\u200C\u0633\u0631\u06CC\u0639 \u06F9\u06F0 \u0648\u0627\u062A \u0633\u06CC\u0645\u06CC \u0648 \u06F5\u06F0 \u0648\u0627\u062A \u0628\u06CC\u200C\u0633\u06CC\u0645",
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F2K \u0628\u0627 \u0646\u0631\u062E \u06F1\u06F2\u06F0 \u0647\u0631\u062A\u0632"
    ],
    keySpecs: [
      { label: "\u062F\u0648\u0631\u0628\u06CC\u0646", value: "\u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u06F5\u06F0 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644 Leica Summilux" },
      { label: "\u0628\u0627\u062A\u0631\u06CC", value: "\u06F5\u06F4\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 + \u0634\u0627\u0631\u0698 \u06F9\u06F0 \u0648\u0627\u062A" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A", value: "\u0636\u062F\u0622\u0628 IP68" },
      { label: "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC", value: "\u06A9\u062F \u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627" }
    ],
    images: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.gadgetCharger],
    extraImages: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.earbudsAnc],
    showColors: true,
    colors: [
      { id: "c-xm-white", name: "\u0633\u0641\u06CC\u062F \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC", hex: "#f8fafc" },
      { id: "c-xm-green", name: "\u0633\u0628\u0632 \u06CC\u0634\u0645\u06CC", hex: "#475569" },
      { id: "c-xm-black", name: "\u0645\u0634\u06A9\u06CC \u0645\u0627\u062A", hex: "#0f172a" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u062D\u0627\u0641\u0638\u0647 \u062F\u0627\u062E\u0644\u06CC",
    specialVariants: [
      { id: "xm-256", label: "\u06F2\u06F5\u06F6 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A / \u0631\u0645 \u06F1\u06F2", priceDelta: 0 },
      { id: "xm-512", label: "\u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A / \u0631\u0645 \u06F1\u06F6", priceDelta: 65e5 }
    ],
    stock: 16,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-05T11:30:00.000Z"
  },
  {
    id: "prod-earbuds-lite-sport",
    title: "\u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0648\u0631\u0632\u0634\u06CC \u0622\u0648\u0627\u0628\u06CC\u062A\u0632 \u0627\u06A9\u062A\u06CC\u0648 \u0636\u062F\u0622\u0628",
    category: "audio",
    brand: "AvaAudio",
    originalPrice: 72e5,
    discountPercent: 16,
    shortDescription: "\u0637\u0631\u0627\u062D\u06CC \u0642\u0641\u0644\u200C\u0634\u0648\u0646\u062F\u0647 \u062F\u0627\u062E\u0644 \u06AF\u0648\u0634 \u0628\u0631\u0627\u06CC \u0648\u0631\u0632\u0634 \u0648 \u062F\u0648\u06CC\u062F\u0646\u060C \u0628\u06CC\u0633 \u0639\u0645\u06CC\u0642\u060C \u0645\u0642\u0627\u0648\u0645\u062A IP68 \u0648 \u06F3\u06F6 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC.",
    fullDescription: "\u0622\u0648\u0627\u0628\u06CC\u062A\u0632 \u0627\u06A9\u062A\u06CC\u0648 \u0645\u062E\u0635\u0648\u0635 \u0628\u0627\u0634\u06AF\u0627\u0647\u060C \u062F\u0648\u06CC\u062F\u0646 \u0648 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0628\u0627\u0644\u06A9\u200C\u0647\u0627\u06CC \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646\u06CC \u0646\u0631\u0645 \u062D\u062A\u06CC \u062F\u0631 \u0634\u062F\u06CC\u062F\u062A\u0631\u06CC\u0646 \u062A\u0645\u0631\u06CC\u0646\u200C\u0647\u0627 \u0627\u0632 \u06AF\u0648\u0634 \u062C\u062F\u0627 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F \u0648 \u0627\u062A\u0635\u0627\u0644 \u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F4 \u0628\u062F\u0648\u0646 \u0642\u0637\u0639\u06CC \u0639\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u0627\u0631\u0632\u0634 \u062E\u0631\u06CC\u062F \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u062F\u0631 \u0645\u0642\u0627\u06CC\u0633\u0647 \u0628\u0627 \u0631\u0642\u0628\u0627\u06CC \u0647\u0645\u200C\u0631\u062F\u0647\u061B \u0628\u06CC\u0633 \u06A9\u0648\u0628\u0646\u062F\u0647 \u0648 \u0645\u0642\u0627\u0648\u0645\u062A \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u062A\u0639\u0631\u06CC\u0642 \u0648 \u0634\u0633\u062A\u0634\u0648.",
    shortFeatures: [
      "\u0636\u062F\u0622\u0628 \u06A9\u0627\u0645\u0644 IP68 \u0645\u062E\u0635\u0648\u0635 \u0648\u0631\u0632\u0634",
      "\u06F3\u06F6 \u0633\u0627\u0639\u062A \u0628\u0627\u062A\u0631\u06CC + \u0634\u0627\u0631\u0698 \u06F1\u06F0 \u062F\u0642\u06CC\u0642\u0647\u200C\u0627\u06CC",
      "\u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0647 \u062F\u0648 \u062F\u0633\u062A\u06AF\u0627\u0647"
    ],
    keySpecs: [
      { label: "\u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0645\u0642\u0627\u0648\u0645\u062A", value: "IP68 \u0636\u062F\u0622\u0628 \u0648 \u062A\u0639\u0631\u06CC\u0642" },
      { label: "\u0639\u0645\u0631 \u0628\u0627\u062A\u0631\u06CC", value: "\u06F9 \u0633\u0627\u0639\u062A \u06AF\u0648\u0634\u06CC + \u06F2\u06F7 \u0633\u0627\u0639\u062A \u06A9\u06CC\u0633" },
      { label: "\u062D\u0627\u0644\u062A \u06AF\u06CC\u0645\u06CC\u0646\u06AF", value: "\u062A\u0627\u062E\u06CC\u0631 \u0641\u0648\u0642\u200C\u067E\u0627\u06CC\u06CC\u0646 \u06F5\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u062B\u0627\u0646\u06CC\u0647" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F2 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u0639\u0648\u06CC\u0636 \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.smartwatchUltra, ASSET_IMAGES.heroHeadphones],
    extraImages: [ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.smartwatchUltra],
    showColors: true,
    colors: [
      { id: "c-sp-white", name: "\u0633\u0641\u06CC\u062F \u0635\u062F\u0641\u06CC", hex: "#f1f5f9" },
      { id: "c-sp-navy", name: "\u0633\u0631\u0645\u0647\u200C\u0627\u06CC \u0648\u0631\u0632\u0634\u06CC", hex: "#334155" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 34,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-06T15:00:00.000Z"
  },
  {
    id: "prod-laptop-zenbook-oled",
    title: "\u0644\u067E\u200C\u062A\u0627\u067E \u0627\u06CC\u0633\u0648\u0633 \u0632\u0646\u200C\u0628\u0648\u06A9 \u06F1\u06F4 OLED \u0627\u0648\u0644\u062A\u0631\u0627 \u06F7",
    category: "laptop",
    brand: "ASUS",
    originalPrice: 795e5,
    discountPercent: 11,
    shortDescription: "\u0635\u0641\u062D\u0647\u200C\u0646\u0645\u0627\u06CC\u0634 \u06F1\u06F4 \u0627\u06CC\u0646\u0686 \u06F3K OLED \u0644\u0645\u0633\u06CC\u060C \u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647 Intel Core Ultra 7 \u0648 \u0648\u0632\u0646 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u0633\u0628\u06A9 \u06F1.\u06F2 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645.",
    fullDescription: "\u0632\u0646\u200C\u0628\u0648\u06A9 \u06F1\u06F4 OLED \u062A\u0631\u06A9\u06CC\u0628\u06CC \u0627\u0632 \u0638\u0631\u0627\u0641\u062A \u0628\u062F\u0646\u0647 \u0641\u0644\u0632\u06CC \u0628\u0627 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0646\u0638\u0627\u0645\u06CC MIL-STD \u0648 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062E\u06CC\u0631\u0647\u200C\u06A9\u0646\u0646\u062F\u0647 \u0627\u0648\u0644\u062F \u0628\u0627 \u062F\u0642\u062A \u0631\u0646\u06AF \u06F1\u06F0\u06F0\u066A DCI-P3 \u0627\u0633\u062A\u061B \u0627\u06CC\u062F\u0647\u200C\u0622\u0644 \u0628\u0631\u0627\u06CC \u062F\u0627\u0646\u0634\u062C\u0648\u06CC\u0627\u0646\u060C \u0645\u062F\u06CC\u0631\u0627\u0646 \u0648 \u062A\u0648\u0644\u06CC\u062F\u06A9\u0646\u0646\u062F\u06AF\u0627\u0646 \u0645\u062D\u062A\u0648\u0627.",
    shortReview: "\u06A9\u0646\u062A\u0631\u0627\u0633\u062A \u0628\u06CC\u200C\u0646\u0647\u0627\u06CC\u062A \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 OLED \u0648 \u0648\u0632\u0646 \u06A9\u0645 \u0622\u0646 \u0628\u0627\u0639\u062B \u0645\u06CC\u200C\u0634\u0648\u062F \u062F\u0631 \u0633\u0641\u0631 \u0648 \u062C\u0644\u0633\u0627\u062A \u06A9\u0627\u0631\u06CC \u0647\u06CC\u0686 \u062E\u0633\u062A\u06AF\u06CC \u0627\u062D\u0633\u0627\u0633 \u0646\u0634\u0648\u062F.",
    shortFeatures: [
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F1\u06F4 \u0627\u06CC\u0646\u0686 \u06F3K OLED \u06F1\u06F2\u06F0 \u0647\u0631\u062A\u0632",
      "\u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647 Intel Core Ultra 7 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC",
      "\u0648\u0632\u0646 \u06F1.\u06F2 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645 \u0648 \u0628\u0627\u062A\u0631\u06CC \u06F7\u06F5 \u0648\u0627\u062A\u200C\u0633\u0627\u0639\u062A"
    ],
    keySpecs: [
      { label: "\u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647", value: "Intel Core Ultra 7 155H" },
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F1\u06F4 \u0627\u06CC\u0646\u0686 \u06F3K OLED 120Hz" },
      { label: "\u062D\u0627\u0641\u0638\u0647", value: "\u0631\u0645 \u06F1\u06F6 \u06AF\u06CC\u06AF LPDDR5X + \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F2\u06F4 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0645\u0639\u062A\u0628\u0631 \u06CC\u06A9\u067E\u0627\u0631\u0686\u0647" }
    ],
    images: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.gadgetCharger, ASSET_IMAGES.smartphonePro],
    extraImages: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.smartphonePro],
    showColors: true,
    colors: [
      { id: "c-zen-blue", name: "\u0622\u0628\u06CC \u067E\u0648\u0646\u062F\u0631", hex: "#334155" },
      { id: "c-zen-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u0645\u0647\u200C\u0622\u0644\u0648\u062F", hex: "#cbd5e1" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0638\u0631\u0641\u06CC\u062A \u062D\u0627\u0641\u0638\u0647",
    specialVariants: [
      { id: "zen-16-1tb", label: "\u0631\u0645 \u06F1\u06F6 / \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 0 },
      { id: "zen-32-1tb", label: "\u0631\u0645 \u06F3\u06F2 / \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 125e5 }
    ],
    stock: 10,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-08T10:40:00.000Z"
  },
  {
    id: "prod-headphones-max-anc",
    title: "\u0647\u062F\u0641\u0648\u0646 \u0631\u0648\u06AF\u0648\u0634\u06CC \u0633\u0648\u0646\u06CC WH-1000XM5 \u067E\u0644\u0627\u062A\u06CC\u0646\u06CC\u0648\u0645",
    category: "audio",
    brand: "Sony",
    originalPrice: 239e5,
    discountPercent: 10,
    shortDescription: "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u067E\u06CC\u0634\u0631\u0648 \u0628\u0627 \u06F8 \u0645\u06CC\u06A9\u0631\u0648\u0641\u0648\u0646 \u0648 \u062F\u0648 \u067E\u0631\u062F\u0627\u0632\u0646\u062F\u0647 \u0645\u062C\u0632\u0627\u060C \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u0632 LDAC Hi-Res \u0648 \u06F3\u06F0 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC.",
    fullDescription: "\u0647\u062F\u0641\u0648\u0646 \u0645\u062D\u0628\u0648\u0628 \u0633\u0648\u0646\u06CC XM5 \u0628\u0627 \u0637\u0631\u0627\u062D\u06CC \u0645\u06CC\u0646\u06CC\u0645\u0627\u0644 \u0641\u0648\u0642\u200C\u0633\u0628\u06A9 \u0648 \u0641\u0646\u0627\u0648\u0631\u06CC Auto NC Optimizer \u0628\u0647 \u0634\u06A9\u0644 \u0647\u0648\u0634\u0645\u0646\u062F \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0631\u0627 \u0628\u0627 \u0645\u062D\u06CC\u0637 \u0627\u0637\u0631\u0627\u0641 \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0631\u062F\u0647 \u0648 \u0645\u06A9\u0627\u0644\u0645\u0627\u062A\u06CC \u06A9\u0631\u06CC\u0633\u062A\u0627\u0644\u06CC \u0631\u0627 \u062D\u062A\u06CC \u062F\u0631 \u062E\u06CC\u0627\u0628\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u0644\u0648\u063A \u062A\u0636\u0645\u06CC\u0646 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u0628\u0647\u062A\u0631\u06CC\u0646 \u062A\u0639\u0627\u062F\u0644 \u0645\u06CC\u0627\u0646 \u0648\u0632\u0646 \u0633\u0628\u06A9\u060C \u0631\u0627\u062D\u062A\u06CC \u0637\u0648\u0644\u0627\u0646\u06CC\u200C\u0645\u062F\u062A \u0631\u0648\u06CC \u0633\u0631 \u0648 \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0647\u0648\u0634\u0645\u0646\u062F \u062F\u0631 \u0645\u06CC\u0627\u0646 \u0647\u062F\u0641\u0648\u0646\u200C\u0647\u0627\u06CC \u0628\u06CC\u200C\u0633\u06CC\u0645.",
    shortFeatures: [
      "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0647\u0648\u0634\u0645\u0646\u062F \u0628\u0627 \u06F8 \u0645\u06CC\u06A9\u0631\u0648\u0641\u0648\u0646",
      "\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u0632 \u0635\u062F\u0627\u06CC Hi-Res LDAC",
      "\u06F3\u06F0 \u0633\u0627\u0639\u062A \u0628\u0627\u062A\u0631\u06CC + \u06F3 \u062F\u0642\u06CC\u0642\u0647 \u0634\u0627\u0631\u0698 \u0628\u0631\u0627\u06CC \u06F3 \u0633\u0627\u0639\u062A"
    ],
    keySpecs: [
      { label: "\u06A9\u062F\u06A9 \u0635\u0648\u062A\u06CC", value: "LDAC / AAC / SBC Hi-Res" },
      { label: "\u0628\u0627\u062A\u0631\u06CC", value: "\u06F3\u06F0 \u0633\u0627\u0639\u062A \u0628\u0627 ANC \u0631\u0648\u0634\u0646" },
      { label: "\u0648\u0632\u0646", value: "\u06F2\u06F5\u06F0 \u06AF\u0631\u0645 \u0641\u0648\u0642\u200C\u0633\u0628\u06A9" },
      { label: "\u06A9\u06CC\u0641 \u0647\u0645\u0631\u0627\u0647", value: "\u06A9\u06CC\u0641 \u0645\u062D\u0627\u0641\u0638 \u062A\u0627\u0634\u0648 \u0627\u0635\u0644\u06CC" }
    ],
    images: [ASSET_IMAGES.heroHeadphones, ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.laptopUltrabook],
    extraImages: [ASSET_IMAGES.heroHeadphones, ASSET_IMAGES.earbudsAnc],
    showColors: true,
    colors: [
      { id: "c-xm5-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u067E\u0644\u0627\u062A\u06CC\u0646\u06CC\u0648\u0645", hex: "#e2e8f0" },
      { id: "c-xm5-black", name: "\u0645\u0634\u06A9\u06CC \u0645\u0627\u062A", hex: "#1e293b" },
      { id: "c-xm5-blue", name: "\u0622\u0628\u06CC \u0646\u06CC\u0645\u0647\u200C\u0634\u0628", hex: "#334155" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 12,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-09T14:20:00.000Z"
  },
  {
    id: "prod-watch-series-10",
    title: "\u0633\u0627\u0639\u062A \u0647\u0648\u0634\u0645\u0646\u062F \u0622\u0648\u0627\u0648\u0627\u0686 \u0633\u0631\u06CC \u06F1\u06F0 \u062C\u062A\u200C\u0628\u0644\u06A9",
    category: "gadget",
    brand: "AvaWear",
    originalPrice: 245e5,
    discountPercent: 9,
    shortDescription: "\u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0642\u0627\u0628 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645\u06CC \u0628\u0627 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u0639\u0631\u06CC\u0636 \u0632\u0627\u0648\u06CC\u0647\u200C\u0628\u0627\u0632 OLED\u060C \u067E\u0627\u06CC\u0634 \u062E\u0648\u0627\u0628 \u0648 \u0634\u0627\u0631\u0698 \u06F0 \u062A\u0627 \u06F8\u06F0\u066A \u062F\u0631 \u06F3\u06F0 \u062F\u0642\u06CC\u0642\u0647.",
    fullDescription: "\u0622\u0648\u0627\u0648\u0627\u0686 \u0633\u0631\u06CC \u06F1\u06F0 \u0628\u0627 \u0636\u062E\u0627\u0645\u062A \u062A\u0646\u0647\u0627 \u06F9.\u06F7 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0648 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u0631\u0648\u0634\u0646 \u0648 \u06CC\u06A9\u067E\u0627\u0631\u0686\u0647\u060C \u0627\u0639\u0644\u0627\u0646\u200C\u0647\u0627\u060C \u062A\u0645\u0627\u0633\u200C\u0647\u0627\u060C \u062A\u0645\u0631\u06CC\u0646\u0627\u062A \u0648\u0631\u0632\u0634\u06CC \u0648 \u0634\u0627\u062E\u0635\u200C\u0647\u0627\u06CC \u0633\u0644\u0627\u0645\u062A \u0634\u0628\u0627\u0646\u0647\u200C\u0631\u0648\u0632\u06CC \u0634\u0645\u0627 \u0631\u0627 \u0628\u0627 \u0638\u0631\u0627\u0641\u062A \u062A\u0645\u0627\u0645 \u0646\u0645\u0627\u06CC\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F.",
    shortReview: "\u0637\u0631\u0627\u062D\u06CC \u0641\u0648\u0642\u200C\u0628\u0627\u0631\u06CC\u06A9 \u0622\u0646 \u0632\u06CC\u0631 \u0622\u0633\u062A\u06CC\u0646 \u0644\u0628\u0627\u0633 \u0631\u0633\u0645\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0634\u06CC\u06A9 \u0645\u06CC\u200C\u0646\u0634\u06CC\u0646\u062F \u0648 \u0633\u0631\u0639\u062A \u0634\u0627\u0631\u0698 \u0646\u06CC\u0645\u200C\u0633\u0627\u0639\u062A\u0647 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u06A9\u0627\u0631\u0628\u0631\u062F\u06CC \u0627\u0633\u062A.",
    shortFeatures: [
      "\u0628\u062F\u0646\u0647 \u0641\u0648\u0642\u200C\u0628\u0627\u0631\u06CC\u06A9 \u06F9.\u06F7 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631\u06CC",
      "\u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 \u06F8\u06F0\u066A \u062A\u0646\u0647\u0627 \u062F\u0631 \u06F3\u06F0 \u062F\u0642\u06CC\u0642\u0647",
      "\u0645\u06A9\u0627\u0644\u0645\u0647 \u0634\u0641\u0627\u0641 + \u067E\u0627\u06CC\u0634 \u06A9\u0627\u0645\u0644 \u062E\u0648\u0627\u0628 \u0648 \u0642\u0644\u0628"
    ],
    keySpecs: [
      { label: "\u0633\u0627\u06CC\u0632 \u0642\u0627\u0628", value: "\u06F4\u06F6 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 \u0635\u06CC\u0642\u0644\u06CC" },
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "Wide-Angle OLED \u0647\u0645\u06CC\u0634\u0647 \u0631\u0648\u0634\u0646" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A \u0622\u0628", value: "\u06F5\u06F0 \u0645\u062A\u0631 \u0645\u0646\u0627\u0633\u0628 \u0634\u0646\u0627" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u0639\u0648\u06CC\u0636" }
    ],
    images: [ASSET_IMAGES.smartwatchUltra, ASSET_IMAGES.gadgetCharger, ASSET_IMAGES.smartphonePro],
    extraImages: [ASSET_IMAGES.smartwatchUltra, ASSET_IMAGES.gadgetCharger],
    showColors: true,
    colors: [
      { id: "c-w10-black", name: "\u062C\u062A \u0628\u0644\u06A9", hex: "#0f172a" },
      { id: "c-w10-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC", hex: "#cbd5e1" },
      { id: "c-w10-rose", name: "\u0631\u0632\u06AF\u0644\u062F \u0645\u0644\u0627\u06CC\u0645", hex: "#f5d0fe" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0627\u0646\u062F\u0627\u0632\u0647 \u0642\u0627\u0628",
    specialVariants: [
      { id: "w10-42", label: "\u06F4\u06F2 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631", priceDelta: 0 },
      { id: "w10-46", label: "\u06F4\u06F6 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631", priceDelta: 22e5 }
    ],
    stock: 19,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-11T16:10:00.000Z"
  },
  {
    id: "prod-powerbank-140w",
    title: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0644\u067E\u200C\u062A\u0627\u067E\u06CC \u0627\u0646\u06A9\u0631 \u067E\u0631\u0627\u06CC\u0645 \u06F1\u06F4\u06F0 \u0648\u0627\u062A \u06F2\u06F4\u06F0\u06F0\u06F0",
    category: "powerbank",
    brand: "Anker",
    originalPrice: 114e5,
    discountPercent: 14,
    shortDescription: "\u062E\u0631\u0648\u062C\u06CC \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u06F1\u06F4\u06F0 \u0648\u0627\u062A PD 3.1 \u0645\u0646\u0627\u0633\u0628 \u0645\u06A9\u200C\u0628\u0648\u06A9 \u0648 \u0645\u0648\u0628\u0627\u06CC\u0644\u060C \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0647\u0648\u0634\u0645\u0646\u062F \u0648 \u0645\u062C\u0627\u0632 \u062F\u0631 \u067E\u0631\u0648\u0627\u0632.",
    fullDescription: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u06F2\u06F4\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631\u06CC \u0627\u0646\u06A9\u0631 \u067E\u0631\u0627\u06CC\u0645 \u0628\u0627 \u062F\u0648 \u062F\u0631\u06AF\u0627\u0647 USB-C \u067E\u0631\u0633\u0631\u0639\u062A \u0648 \u06CC\u06A9 USB-A \u0642\u0627\u062F\u0631 \u0627\u0633\u062A \u0647\u0645\u0632\u0645\u0627\u0646 \u0644\u067E\u200C\u062A\u0627\u067E\u060C \u06AF\u0648\u0634\u06CC \u0648 \u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0634\u0645\u0627 \u0631\u0627 \u0628\u0627 \u062D\u062F\u0627\u06A9\u062B\u0631 \u0633\u0631\u0639\u062A \u0648 \u0627\u06CC\u0645\u0646\u06CC ActiveShield \u0634\u0627\u0631\u0698 \u06A9\u0646\u062F.",
    shortReview: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062F\u0642\u06CC\u0642 \u0648\u0627\u062A \u062E\u0631\u0648\u062C\u06CC \u0648 \u0632\u0645\u0627\u0646 \u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647 \u0634\u0627\u0631\u0698 \u0628\u0633\u06CC\u0627\u0631 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0627\u0633\u062A \u0648 \u062F\u0631 \u0633\u0641\u0631\u0647\u0627\u06CC \u06A9\u0627\u0631\u06CC \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u06A9\u0627\u0645\u0644 \u067E\u0631\u06CC\u0632 \u0628\u0631\u0642 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    shortFeatures: [
      "\u062A\u0648\u0627\u0646 \u06F1\u06F4\u06F0 \u0648\u0627\u062A \u0645\u0646\u0627\u0633\u0628 \u0634\u0627\u0631\u0698 \u0644\u067E\u200C\u062A\u0627\u067E",
      "\u0638\u0631\u0641\u06CC\u062A \u06F2\u06F4,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0628\u0627 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 OLED",
      "\u0634\u0627\u0631\u0698 \u0647\u0645\u0632\u0645\u0627\u0646 \u06F3 \u062F\u0633\u062A\u06AF\u0627\u0647 \u0628\u0627 \u0641\u0646\u0627\u0648\u0631\u06CC GaN"
    ],
    keySpecs: [
      { label: "\u062A\u0648\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC", value: "\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F1\u06F4\u06F0 \u0648\u0627\u062A PD 3.1" },
      { label: "\u0638\u0631\u0641\u06CC\u062A", value: "\u06F2\u06F4,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A (\u0645\u062C\u0627\u0632 \u067E\u0631\u0648\u0627\u0632)" },
      { label: "\u062F\u0631\u06AF\u0627\u0647\u200C\u0647\u0627", value: "\u06F2 \u0639\u062F\u062F USB-C + \u06F1 \u0639\u062F\u062F USB-A" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0627\u0635\u0644\u06CC" }
    ],
    images: [ASSET_IMAGES.studioPowerbankSilver, ASSET_IMAGES.studioPowerbank65w, ASSET_IMAGES.gadgetCharger],
    extraImages: [ASSET_IMAGES.studioPowerbankSilver, ASSET_IMAGES.laptopUltrabook],
    showColors: true,
    colors: [
      { id: "c-ank-gray", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645", hex: "#475569" },
      { id: "c-ank-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u0645\u0627\u062A", hex: "#cbd5e1" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 25,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-12T10:00:00.000Z"
  },
  {
    id: "prod-phone-16-normal",
    title: "\u06AF\u0648\u0634\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u06F1\u06F6 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u06F1\u06F2\u06F8 \u06AF\u06CC\u06AF",
    category: "mobile",
    brand: "Apple / Flagship",
    originalPrice: 68e6,
    discountPercent: 7,
    shortDescription: "\u062A\u0631\u0627\u0634\u0647 \u0642\u062F\u0631\u062A\u0645\u0646\u062F A18\u060C \u062F\u06A9\u0645\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u06A9\u0646\u062A\u0631\u0644 \u062F\u0648\u0631\u0628\u06CC\u0646\u060C \u0628\u062F\u0646\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 \u0647\u0648\u0627\u0641\u0636\u0627 \u0648 \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627.",
    fullDescription: "\u0645\u062F\u0644 \u06F1\u06F6 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0628\u0627 \u0631\u0646\u06AF\u200C\u0628\u0646\u062F\u06CC \u062C\u0630\u0627\u0628\u060C \u062F\u0648\u0631\u0628\u06CC\u0646 \u06F4\u06F8 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644\u06CC \u0641\u06CC\u0648\u0698\u0646 \u0648 \u0628\u0627\u062A\u0631\u06CC \u0628\u0647\u06CC\u0646\u0647\u200C\u0634\u062F\u0647 \u0628\u0631\u0627\u06CC \u06CC\u06A9 \u0631\u0648\u0632 \u06A9\u0627\u0645\u0644 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0633\u0646\u06AF\u06CC\u0646\u060C \u0627\u0642\u062A\u0635\u0627\u062F\u06CC\u200C\u062A\u0631\u06CC\u0646 \u0631\u0627\u0647 \u0648\u0631\u0648\u062F \u0628\u0647 \u0646\u0633\u0644 \u062C\u062F\u06CC\u062F \u06AF\u0648\u0634\u06CC\u200C\u0647\u0627\u06CC \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0628\u0627 \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0627\u0633\u062A.",
    shortReview: "\u0633\u0628\u06A9\u06CC \u062E\u0648\u0634\u200C\u062F\u0633\u062A\u060C \u0633\u0631\u0639\u062A \u067E\u0631\u062F\u0627\u0632\u0634 \u0639\u0627\u0644\u06CC \u0648 \u06A9\u06CC\u0641\u06CC\u062A \u0641\u06CC\u0644\u0645\u200C\u0628\u0631\u062F\u0627\u0631\u06CC \u062F\u0631 \u0627\u06CC\u0646 \u0628\u0627\u0632\u0647 \u0642\u06CC\u0645\u062A\u06CC \u06A9\u0645\u200C\u0646\u0638\u06CC\u0631 \u0627\u0633\u062A.",
    shortFeatures: [
      "\u062A\u0631\u0627\u0634\u0647 A18 + \u062F\u06A9\u0645\u0647 \u06A9\u0646\u062A\u0631\u0644 \u062F\u0648\u0631\u0628\u06CC\u0646",
      "\u062F\u0648\u0631\u0628\u06CC\u0646 \u06F4\u06F8 \u0645\u06AF\u0627\u067E\u06CC\u06A9\u0633\u0644 \u0641\u06CC\u0648\u0698\u0646",
      "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0647\u0645\u062A\u0627 + \u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC"
    ],
    keySpecs: [
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F6.\u06F1 \u0627\u06CC\u0646\u0686 Super Retina XDR OLED" },
      { label: "\u062A\u0631\u0627\u0634\u0647", value: "\u0646\u0633\u0644 \u062C\u062F\u06CC\u062F \u06F3 \u0646\u0627\u0646\u0648\u0645\u062A\u0631\u06CC A18" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A", value: "IP68 \u0648 \u0634\u06CC\u0634\u0647 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC" },
      { label: "\u0631\u062C\u06CC\u0633\u062A\u0631\u06CC", value: "\u062A\u0636\u0645\u06CC\u0646 \u0627\u0646\u062A\u0642\u0627\u0644 \u0645\u0627\u0644\u06A9\u06CC\u062A \u0631\u0633\u0645\u06CC" }
    ],
    images: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.earbudsAnc, ASSET_IMAGES.gadgetCharger],
    extraImages: [ASSET_IMAGES.smartphonePro, ASSET_IMAGES.earbudsAnc],
    showColors: true,
    colors: [
      { id: "c-16-blue", name: "\u0622\u0628\u06CC \u0627\u0648\u0644\u062A\u0631\u0627\u0645\u0627\u0631\u06CC\u0646", hex: "#6366f1" },
      { id: "c-16-white", name: "\u0633\u0641\u06CC\u062F", hex: "#f8fafc" },
      { id: "c-16-black", name: "\u0645\u0634\u06A9\u06CC", hex: "#1e293b" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u062D\u0627\u0641\u0638\u0647 \u062F\u0627\u062E\u0644\u06CC",
    specialVariants: [
      { id: "n16-128", label: "\u06F1\u06F2\u06F8 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A", priceDelta: 0 },
      { id: "n16-256", label: "\u06F2\u06F5\u06F6 \u06AF\u06CC\u06AF\u0627\u0628\u0627\u06CC\u062A", priceDelta: 85e5 }
    ],
    stock: 15,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-14T13:15:00.000Z"
  },
  {
    id: "prod-laptop-gaming-rog",
    title: "\u0644\u067E\u200C\u062A\u0627\u067E \u06AF\u06CC\u0645\u06CC\u0646\u06AF \u0648 \u0631\u0646\u062F\u0631 \u0632\u0641\u06CC\u0631\u0648\u0633 G16 RTX 4070",
    category: "laptop",
    brand: "ASUS ROG",
    originalPrice: 132e6,
    discountPercent: 12,
    shortDescription: "\u06A9\u0627\u0631\u062A \u06AF\u0631\u0627\u0641\u06CC\u06A9 RTX 4070 8GB\u060C \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F1\u06F6 \u0627\u06CC\u0646\u0686 \u06F2\u06F4\u06F0 \u0647\u0631\u062A\u0632 OLED \u0648 \u0628\u062F\u0646\u0647 \u0641\u0648\u0642\u200C\u0628\u0627\u0631\u06CC\u06A9 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645\u06CC CNC.",
    fullDescription: "\u0632\u0641\u06CC\u0631\u0648\u0633 G16 \u0642\u062F\u0631\u062A \u06CC\u06A9 \u0633\u06CC\u0633\u062A\u0645 \u06AF\u06CC\u0645\u06CC\u0646\u06AF \u0648 \u0631\u0646\u062F\u0631\u06CC\u0646\u06AF \u062A\u0645\u0627\u0645\u200C\u0639\u06CC\u0627\u0631 \u0631\u0627 \u062F\u0631\u0648\u0646 \u0628\u062F\u0646\u0647\u200C\u0627\u06CC \u0628\u0627\u0631\u06CC\u06A9 \u0648 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0642\u0631\u0627\u0631 \u062F\u0627\u062F\u0647 \u0627\u0633\u062A. \u062E\u0646\u06A9\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0647\u200C\u0641\u0646\u0647 \u0628\u0627 \u0641\u0644\u0632 \u0645\u0627\u06CC\u0639 \u0648 \u0627\u0633\u067E\u06CC\u06A9\u0631\u0647\u0627\u06CC \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u062A\u062C\u0631\u0628\u0647\u200C\u0627\u06CC \u0628\u06CC\u200C\u0631\u0642\u06CC\u0628 \u062F\u0631 \u0628\u0627\u0632\u06CC \u0648 \u0637\u0631\u0627\u062D\u06CC \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0645\u06CC\u200C\u0633\u0627\u0632\u062F.",
    shortReview: "\u0627\u062C\u0631\u0627\u06CC \u0631\u0648\u0627\u0646 \u062A\u0645\u0627\u0645 \u0628\u0627\u0632\u06CC\u200C\u0647\u0627\u06CC AAA \u0631\u0648\u06CC \u062A\u0646\u0638\u06CC\u0645\u0627\u062A Ultra \u062F\u0631 \u06A9\u0646\u0627\u0631 \u0638\u0627\u0647\u0631 \u0645\u06CC\u0646\u06CC\u0645\u0627\u0644 \u0648 \u0648\u0632\u0646 \u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F2 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645.",
    shortFeatures: [
      "\u06AF\u0631\u0627\u0641\u06CC\u06A9 RTX 4070 + \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06F2\u06F4\u06F0Hz OLED",
      "\u0628\u062F\u0646\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645 CNC \u0632\u06CC\u0631 \u06F2 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645",
      "\u062E\u0646\u06A9\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0647\u200C\u0641\u0646\u0647 \u0641\u0644\u0632 \u0645\u0627\u06CC\u0639"
    ],
    keySpecs: [
      { label: "\u06A9\u0627\u0631\u062A \u06AF\u0631\u0627\u0641\u06CC\u06A9", value: "NVIDIA GeForce RTX 4070 8GB" },
      { label: "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631", value: "\u06F1\u06F6 \u0627\u06CC\u0646\u0686 \u06F2.\u06F5K OLED 240Hz" },
      { label: "\u062D\u0627\u0641\u0638\u0647", value: "\u0631\u0645 \u06F3\u06F2 \u06AF\u06CC\u06AF + \u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A NVMe Gen4" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F2\u06F4 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u062E\u0635\u0635\u06CC" }
    ],
    images: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.heroHeadphones, ASSET_IMAGES.smartwatchUltra],
    extraImages: [ASSET_IMAGES.laptopUltrabook, ASSET_IMAGES.heroHeadphones],
    showColors: true,
    colors: [
      { id: "c-rog-gray", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u0627\u06A9\u0644\u06CC\u067E\u0633", hex: "#334155" },
      { id: "c-rog-white", name: "\u0633\u0641\u06CC\u062F \u067E\u0644\u0627\u062A\u06CC\u0646\u06CC\u0648\u0645", hex: "#e2e8f0" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u0638\u0631\u0641\u06CC\u062A SSD",
    specialVariants: [
      { id: "rog-1tb", label: "\u06F1 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 0 },
      { id: "rog-2tb", label: "\u06F2 \u062A\u0631\u0627\u0628\u0627\u06CC\u062A SSD", priceDelta: 98e5 }
    ],
    stock: 6,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: "2026-11-16T17:00:00.000Z"
  },
  {
    id: "prod-speaker-boombox4",
    title: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u0628\u0644\u0648\u062A\u0648\u062B\u06CC \u062C\u06CC\u200C\u0628\u06CC\u200C\u0627\u0644 \u0645\u062F\u0644 JBL Boombox 4",
    category: "audio",
    brand: "JBL",
    originalPrice: 1149e5,
    discountPercent: 9,
    shortDescription: "\u0646\u0633\u0644 \u0686\u0647\u0627\u0631\u0645 \u0627\u0633\u067E\u06CC\u06A9\u0631 \u0627\u0641\u0633\u0627\u0646\u0647\u200C\u0627\u06CC \u062C\u06CC\u200C\u0628\u06CC\u200C\u0627\u0644 \u0628\u0627 \u0628\u06CC\u0633 \u06A9\u0648\u0628\u0646\u062F\u0647\u060C \u0645\u0642\u0627\u0648\u0645\u062A \u06A9\u0627\u0645\u0644 IP68 \u0636\u062F\u0622\u0628 \u0648 \u06F2\u06F8 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0645\u062F\u0627\u0648\u0645.",
    fullDescription: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u067E\u0631\u062A\u0627\u0628\u0644 JBL Boombox 4 \u0628\u0627 \u0645\u0639\u0645\u0627\u0631\u06CC \u0635\u0648\u062A\u06CC \u0633\u0647\u200C\u0637\u0631\u0641\u0647 \u062C\u062F\u06CC\u062F\u060C \u0648\u0648\u0641\u0631 \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u0648 \u062F\u0648 \u062A\u0648\u06CC\u06CC\u062A\u0631 \u0645\u062C\u0632\u0627 \u0635\u062F\u0627\u06CC\u06CC \u067E\u0631\u062D\u062C\u0645 \u0648 \u0634\u0641\u0627\u0641 \u062D\u062A\u06CC \u062F\u0631 \u0641\u0636\u0627\u06CC \u0628\u0627\u0632 \u0648 \u06A9\u0646\u0627\u0631 \u0627\u0633\u062A\u062E\u0631 \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u062F\u0647\u062F. \u062F\u0633\u062A\u0647 \u0627\u0631\u06AF\u0648\u0646\u0648\u0645\u06CC\u06A9 \u0641\u0644\u0632\u06CC\u060C \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0636\u062F\u0622\u0628 \u0648 \u06AF\u0631\u062F\u0648\u063A\u0628\u0627\u0631 IP68 \u0648 \u0642\u0627\u0628\u0644\u06CC\u062A \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u062F\u0627\u062E\u0644\u06CC \u0622\u0646 \u0631\u0627 \u0628\u0647 \u0647\u0645\u0631\u0627\u0647 \u0628\u06CC\u200C\u0631\u0642\u06CC\u0628 \u0633\u0641\u0631\u0647\u0627 \u0648 \u0645\u0647\u0645\u0627\u0646\u06CC\u200C\u0647\u0627 \u062A\u0628\u062F\u06CC\u0644 \u06A9\u0631\u062F\u0647 \u0627\u0633\u062A.",
    shortReview: "\u062F\u0631 \u062A\u0633\u062A \u0635\u062F\u0627\u06CC \u0641\u0636\u0627\u06CC \u0628\u0627\u0632 \u0622\u0648\u0627\u062A\u06A9\u060C \u062A\u0641\u06A9\u06CC\u06A9 \u0641\u0631\u06A9\u0627\u0646\u0633\u200C\u0647\u0627\u06CC \u0628\u0645 \u062F\u0631 \u0648\u0644\u0648\u0645 \u06F1\u06F0\u06F0\u066A \u0628\u062F\u0648\u0646 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0627\u0639\u0648\u062C\u0627\u062C \u062D\u0641\u0638 \u0634\u062F \u0648 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 Auracast \u0628\u0631\u0627\u06CC \u062C\u0641\u062A \u06A9\u0631\u062F\u0646 \u0686\u0646\u062F \u0627\u0633\u067E\u06CC\u06A9\u0631 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u0631\u0648\u0627\u0646 \u0639\u0645\u0644 \u06A9\u0631\u062F.",
    shortFeatures: [
      "\u0635\u062F\u0627\u06CC \u0642\u062F\u0631\u062A\u0645\u0646\u062F JBL Original Pro \u0628\u0627 \u0628\u06CC\u0633 \u0639\u0645\u06CC\u0642",
      "\u0636\u062F\u0622\u0628 \u0648 \u06AF\u0631\u062F\u0648\u063A\u0628\u0627\u0631 \u06A9\u0627\u0645\u0644 \u0628\u0627 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F IP68",
      "\u06F2\u06F8 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0645\u062F\u0627\u0648\u0645 \u0648 \u0642\u0627\u0628\u0644\u06CC\u062A \u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 USB-C"
    ],
    keySpecs: [
      { label: "\u0628\u0631\u0646\u062F", value: "JBL (\u0627\u0648\u0631\u062C\u06CC\u0646\u0627\u0644)" },
      { label: "\u0646\u0648\u0639 \u0627\u0633\u067E\u06CC\u06A9\u0631", value: "\u0642\u0627\u0628\u0644 \u062D\u0645\u0644 (\u067E\u0631\u062A\u0627\u0628\u0644 \u067E\u0631\u0642\u062F\u0631\u062A)" },
      { label: "\u0646\u0633\u062E\u0647 \u0628\u0644\u0648\u062A\u0648\u062B", value: "\u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F4 + \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC Auracast" },
      { label: "\u0645\u0642\u0627\u0648\u0645\u062A \u0645\u062D\u06CC\u0637\u06CC", value: "\u0636\u062F\u0622\u0628 \u0648 \u06AF\u0631\u062F\u0648\u063A\u0628\u0627\u0631 IP68" },
      { label: "\u0639\u0645\u0631 \u0628\u0627\u062A\u0631\u06CC", value: "\u062A\u0627 \u06F2\u06F8 \u0633\u0627\u0639\u062A \u067E\u062E\u0634 \u0645\u0648\u0633\u06CC\u0642\u06CC" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0627\u0635\u0627\u0644\u062A \u0648 \u0633\u0644\u0627\u0645\u062A \u0641\u06CC\u0632\u06CC\u06A9\u06CC" }
    ],
    images: [
      ASSET_IMAGES.studioBoombox,
      ASSET_IMAGES.heroHeadphones,
      ASSET_IMAGES.earbudsAnc
    ],
    extraImages: [ASSET_IMAGES.studioBoombox, ASSET_IMAGES.studioAuraSpeaker],
    showColors: true,
    colors: [
      { id: "c-bb-black", name: "\u0645\u0634\u06A9\u06CC \u06A9\u0644\u0627\u0633\u06CC\u06A9", hex: "#111827" },
      { id: "c-bb-navy", name: "\u0622\u0628\u06CC \u0627\u0642\u06CC\u0627\u0646\u0648\u0633\u06CC", hex: "#1e3a8a" },
      { id: "c-bb-camo", name: "\u0627\u0631\u062A\u0634\u06CC (Squad)", hex: "#3f6212" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u067E\u06A9\u06CC\u062C \u0648 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC",
    specialVariants: [
      { id: "v-bb-std", label: "\u067E\u0644\u0645\u067E \u0627\u0635\u0644\u06CC + \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0627\u0635\u0627\u0644\u062A", priceDelta: 0 },
      { id: "v-bb-cover", label: "\u0628\u0647 \u0647\u0645\u0631\u0627\u0647 \u06A9\u06CC\u0641 \u0636\u062F\u0636\u0631\u0628\u0647 \u062D\u0645\u0644", priceDelta: 29e5 }
    ],
    stock: 7,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-28T10:00:00.000Z"
  },
  {
    id: "prod-speaker-aura5",
    title: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u062E\u0627\u0646\u06AF\u06CC \u0647\u0627\u0631\u0645\u0646 \u06A9\u0627\u0631\u062F\u0646 \u0645\u062F\u0644 Aura Studio 5",
    category: "audio",
    brand: "Harman Kardon",
    originalPrice: 468e5,
    discountPercent: 11,
    shortDescription: "\u0637\u0631\u0627\u062D\u06CC \u06AF\u0646\u0628\u062F\u06CC \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u0644\u0648\u06A9\u0633\u060C \u0635\u062F\u0627\u06CC \u06F3\u06F6\u06F0 \u062F\u0631\u062C\u0647 \u0641\u0631\u0627\u06AF\u06CC\u0631 \u0648 \u0646\u0648\u0631\u067E\u0631\u062F\u0627\u0632\u06CC \u0645\u062D\u06CC\u0637\u06CC \u067E\u0648\u06CC\u0627 \u0628\u0631\u0627\u06CC \u062F\u06A9\u0648\u0631\u0627\u0633\u06CC\u0648\u0646 \u0645\u062F\u0631\u0646.",
    fullDescription: "\u0627\u0633\u067E\u06CC\u06A9\u0631 \u0631\u0648\u0645\u06CC\u0632\u06CC Harman Kardon Aura Studio 5 \u062A\u0631\u06A9\u06CC\u0628\u06CC \u0628\u06CC\u200C\u0646\u0638\u06CC\u0631 \u0627\u0632 \u0645\u0647\u0646\u062F\u0633\u06CC \u0635\u062F\u0627\u06CC \u0622\u06A9\u0648\u0633\u062A\u06CC\u06A9 \u0648 \u0637\u0631\u0627\u062D\u06CC \u0647\u0646\u0631\u06CC \u0627\u0633\u062A. \u0633\u0627\u0628\u200C\u0648\u0648\u0641\u0631 \u06F1\u06F3\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631\u06CC \u0631\u0648 \u0628\u0647 \u067E\u0627\u06CC\u06CC\u0646 \u0648 \u0634\u0634 \u062F\u0631\u0627\u06CC\u0648\u0631 \u0645\u06CC\u062F\u0631\u0646\u062C-\u062A\u0648\u06CC\u06CC\u062A\u0631 \u0645\u062D\u06CC\u0637\u06CC\u060C \u0627\u062A\u0627\u0642 \u0631\u0627 \u0628\u0627 \u0635\u062F\u0627\u06CC\u06CC \u06AF\u0631\u0645 \u0648 \u06F3\u06F6\u06F0 \u062F\u0631\u062C\u0647 \u067E\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u0648 \u0627\u0641\u06A9\u062A \u0646\u0648\u0631\u06CC \u0686\u0646\u062F\u0644\u0627\u06CC\u0647 \u0632\u06CC\u0631 \u06AF\u0646\u0628\u062F \u062F\u0648\u062F\u06CC \u062D\u0633 \u0622\u0631\u0627\u0645\u0634 \u0644\u0648\u06A9\u0633 \u0628\u0647 \u0641\u0636\u0627 \u0645\u06CC\u200C\u0628\u062E\u0634\u062F.",
    shortReview: "\u06CC\u06A9\u06CC \u0627\u0632 \u0686\u0634\u0645\u200C\u0646\u0648\u0627\u0632\u062A\u0631\u06CC\u0646 \u0627\u0633\u067E\u06CC\u06A9\u0631\u0647\u0627\u06CC \u062E\u0627\u0646\u06AF\u06CC \u0628\u0627\u0632\u0627\u0631 \u06A9\u0647 \u062F\u0631 \u06A9\u0646\u0627\u0631 \u0638\u0627\u0647\u0631 \u0645\u062C\u0633\u0645\u0647\u200C\u06AF\u0648\u0646\u0647\u060C \u0639\u0645\u0642 \u0628\u06CC\u0633 \u063A\u0627\u0641\u0644\u06AF\u06CC\u0631\u06A9\u0646\u0646\u062F\u0647 \u0648 \u0635\u062F\u0627\u06CC\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0634\u0641\u0627\u0641 \u0628\u0631\u0627\u06CC \u0633\u0628\u06A9\u200C\u0647\u0627\u06CC \u0622\u06A9\u0648\u0633\u062A\u06CC\u06A9 \u0648 \u062C\u0627\u0632 \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u062F\u0647\u062F.",
    shortFeatures: [
      "\u0635\u062F\u0627\u06CC \u0641\u0631\u0627\u06AF\u06CC\u0631 \u06F3\u06F6\u06F0 \u062F\u0631\u062C\u0647 \u0628\u0627 \u0633\u0627\u0628\u200C\u0648\u0648\u0641\u0631 \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u062F\u0627\u062E\u0644\u06CC",
      "\u06AF\u0646\u0628\u062F \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u062F\u0648\u062F\u06CC \u0628\u0627 \u0646\u0648\u0631\u067E\u0631\u062F\u0627\u0632\u06CC \u0645\u062D\u06CC\u0637\u06CC \u0642\u0627\u0628\u0644 \u062A\u0646\u0638\u06CC\u0645",
      "\u0627\u062A\u0635\u0627\u0644 \u067E\u0627\u06CC\u062F\u0627\u0631 \u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F3 \u0648 \u0648\u0631\u0648\u062F\u06CC AUX"
    ],
    keySpecs: [
      { label: "\u0628\u0631\u0646\u062F", value: "Harman Kardon" },
      { label: "\u0646\u0648\u0639 \u0627\u0633\u067E\u06CC\u06A9\u0631", value: "\u062E\u0627\u0646\u06AF\u06CC \u0631\u0648\u0645\u06CC\u0632\u06CC \u0644\u0648\u06A9\u0633 (\u06F3\u06F6\u06F0 \u062F\u0631\u062C\u0647)" },
      { label: "\u062A\u0648\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC", value: "\u06F1\u06F6\u06F0 \u0648\u0627\u062A RMS \u0648\u0627\u0642\u0639\u06CC" },
      { label: "\u0627\u062A\u0635\u0627\u0644", value: "\u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F3 + \u062C\u06A9 \u06F3.\u06F5 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631\u06CC" },
      { label: "\u0646\u0648\u0631\u067E\u0631\u062F\u0627\u0632\u06CC", value: "Ambient LED \u0686\u0646\u062F\u062D\u0627\u0644\u062A\u0647 \u067E\u0648\u06CC\u0627" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0645\u0639\u062A\u0628\u0631 \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [
      ASSET_IMAGES.studioAuraSpeaker,
      ASSET_IMAGES.studioBoombox,
      ASSET_IMAGES.heroHeadphones
    ],
    extraImages: [ASSET_IMAGES.studioAuraSpeaker, ASSET_IMAGES.heroHeadphones],
    showColors: true,
    colors: [
      { id: "c-aura-smoke", name: "\u062F\u0648\u062F\u06CC \u0628\u0631\u0646\u0632\u06CC", hex: "#292524" },
      { id: "c-aura-pearl", name: "\u0633\u0641\u06CC\u062F \u0645\u0631\u0648\u0627\u0631\u06CC\u062F\u06CC", hex: "#e2e8f0" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 6,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-28T09:30:00.000Z"
  },
  {
    id: "prod-jbl-giftpack",
    title: "\u067E\u06A9\u06CC\u062C \u0647\u062F\u06CC\u0647 \u0648\u06CC\u0698\u0647 \u062C\u06CC\u200C\u0628\u06CC\u200C\u0627\u0644 (\u0647\u062F\u0641\u0648\u0646 Tune + \u0627\u0633\u067E\u06CC\u06A9\u0631 Charge)",
    category: "audio",
    brand: "JBL",
    originalPrice: 385e5,
    discountPercent: 16,
    shortDescription: "\u0628\u0633\u062A\u0647 \u0647\u062F\u06CC\u0647 \u06A9\u0644\u06A9\u0633\u06CC\u0648\u0646\u06CC \u0634\u0627\u0645\u0644 \u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 JBL Tune \u0648 \u0627\u0633\u067E\u06CC\u06A9\u0631 \u0636\u062F\u0622\u0628 JBL Charge \u062F\u0631 \u0631\u0646\u06AF\u200C\u0628\u0646\u062F\u06CC \u062E\u0627\u0635.",
    fullDescription: "\u0627\u06AF\u0631 \u0628\u0647 \u062F\u0646\u0628\u0627\u0644 \u06CC\u06A9 \u0647\u062F\u06CC\u0647 \u062E\u0627\u0635 \u0648 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631 \u0628\u0631\u0627\u06CC \u0639\u0644\u0627\u0642\u0647\u200C\u0645\u0646\u062F\u0627\u0646 \u0645\u0648\u0633\u06CC\u0642\u06CC \u0647\u0633\u062A\u06CC\u062F\u060C \u0627\u06CC\u0646 \u067E\u06A9\u06CC\u062C \u062A\u0631\u06A9\u06CC\u0628\u06CC \u0634\u0627\u0645\u0644 \u0647\u062F\u0641\u0648\u0646 \u0631\u0648\u06AF\u0648\u0634\u06CC \u0628\u06CC\u200C\u0633\u06CC\u0645 JBL Tune \u0628\u0627 \u06F5\u06F7 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u0648 \u0627\u0633\u067E\u06CC\u06A9\u0631 \u0642\u0627\u0628\u0644 \u062D\u0645\u0644 \u0636\u062F\u0622\u0628 JBL Charge \u0628\u0627 \u0628\u06CC\u0633 \u067E\u0631\u0642\u062F\u0631\u062A \u0648 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06A9\u0627\u062F\u0648\u06CC\u06CC \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0622\u0648\u0627\u062A\u06A9 \u0622\u0645\u0627\u062F\u0647 \u0627\u0631\u0633\u0627\u0644 \u0641\u0648\u0631\u06CC \u0627\u0633\u062A.",
    shortReview: "\u062E\u0631\u06CC\u062F \u0647\u0645\u0632\u0645\u0627\u0646 \u0647\u062F\u0641\u0648\u0646 \u0648 \u0627\u0633\u067E\u06CC\u06A9\u0631 \u062F\u0631 \u0642\u0627\u0644\u0628 \u0627\u06CC\u0646 \u067E\u06A9\u06CC\u062C \u0628\u06CC\u0634 \u0627\u0632 \u06F5 \u0645\u06CC\u0644\u06CC\u0648\u0646 \u062A\u0648\u0645\u0627\u0646 \u0628\u0647\u200C\u0635\u0631\u0641\u0647\u200C\u062A\u0631 \u0627\u0632 \u062E\u0631\u06CC\u062F \u062A\u06A9\u06CC \u0627\u0633\u062A \u0648 \u0628\u0627 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0647\u062F\u06CC\u0647 \u0634\u06A9\u06CC\u0644 \u062A\u062D\u0648\u06CC\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    shortFeatures: [
      "\u0634\u0627\u0645\u0644 \u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 JBL Tune + \u0627\u0633\u067E\u06CC\u06A9\u0631 JBL Charge",
      "\u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0647\u062F\u06CC\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0628\u0627 \u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A \u06A9\u0627\u0644\u0627",
      "\u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 USB-C \u0648 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0647 \u062F\u0648 \u062F\u0633\u062A\u06AF\u0627\u0647"
    ],
    keySpecs: [
      { label: "\u0628\u0631\u0646\u062F", value: "JBL" },
      { label: "\u0627\u0642\u0644\u0627\u0645 \u067E\u06A9\u06CC\u062C", value: "\u0647\u062F\u0641\u0648\u0646 \u0631\u0648\u06AF\u0648\u0634\u06CC + \u0627\u0633\u067E\u06CC\u06A9\u0631 \u0628\u0644\u0648\u062A\u0648\u062B\u06CC" },
      { label: "\u0627\u062A\u0635\u0627\u0644", value: "\u0628\u0644\u0648\u062A\u0648\u062B \u06F5.\u06F3 Multi-Point" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0627\u0635\u0627\u0644\u062A \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [
      ASSET_IMAGES.studioGiftAudioSet,
      ASSET_IMAGES.studioBoombox,
      ASSET_IMAGES.heroHeadphones
    ],
    extraImages: [ASSET_IMAGES.studioGiftAudioSet, ASSET_IMAGES.studioBoombox],
    showColors: true,
    colors: [
      { id: "c-gift-violet", name: "\u06CC\u0627\u0633\u06CC \u0648 \u0642\u0631\u0645\u0632", hex: "#8b5cf6" },
      { id: "c-gift-black", name: "\u0645\u0634\u06A9\u06CC \u06A9\u0644\u0627\u0633\u06CC\u06A9", hex: "#1e293b" },
      { id: "c-gift-blue", name: "\u0622\u0628\u06CC \u0648 \u0633\u0641\u06CC\u062F", hex: "#2563eb" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 10,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-27T18:00:00.000Z"
  },
  {
    id: "prod-powerbank-baseus65",
    title: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0648 \u0634\u0627\u0631\u0698\u0631 \u0633\u0631\u06CC\u0639 \u06F6\u06F5 \u0648\u0627\u062A \u0628\u06CC\u0633\u0648\u0633 Baseus Adaman 20000mAh",
    category: "powerbank",
    brand: "Baseus",
    originalPrice: 685e4,
    discountPercent: 18,
    shortDescription: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u06F2\u06F0\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0628\u0627 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0648\u0644\u062A\u0627\u0698 \u0648 \u062E\u0631\u0648\u062C\u06CC \u06F6\u06F5 \u0648\u0627\u062A \u0645\u0646\u0627\u0633\u0628 \u0634\u0627\u0631\u0698 \u0644\u067E\u200C\u062A\u0627\u067E\u060C \u062A\u0628\u0644\u062A \u0648 \u0645\u0648\u0628\u0627\u06CC\u0644.",
    fullDescription: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0642\u062F\u0631\u062A\u0645\u0646\u062F \u0628\u06CC\u0633\u0648\u0633 \u0645\u062F\u0644 \u06F6\u06F5 \u0648\u0627\u062A \u0628\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u06A9\u0627\u0645\u0644 \u0627\u0632 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC PD 3.0 \u0648 QC 4.0 \u0642\u0627\u062F\u0631 \u0627\u0633\u062A \u0645\u06A9\u200C\u0628\u0648\u06A9 \u0627\u06CC\u0631\u060C \u0622\u06CC\u0641\u0648\u0646 \u0648 \u06AF\u0648\u0634\u06CC\u200C\u0647\u0627\u06CC \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0633\u0627\u0645\u0633\u0648\u0646\u06AF \u0631\u0627 \u0628\u0627 \u062D\u062F\u0627\u06A9\u062B\u0631 \u0633\u0631\u0639\u062A \u0634\u0627\u0631\u0698 \u06A9\u0646\u062F. \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 LED \u0647\u0648\u0634\u0645\u0646\u062F \u0631\u0648\u06CC \u0628\u062F\u0646\u0647 \u0645\u06CC\u0632\u0627\u0646 \u0634\u0627\u0631\u0698 \u062F\u0642\u06CC\u0642\u060C \u0648\u0644\u062A\u0627\u0698 \u0648 \u0632\u0645\u0627\u0646 \u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647 \u0631\u0627 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u0644\u062D\u0638\u0647\u200C\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F.",
    shortReview: "\u062F\u0631 \u062A\u0633\u062A \u0639\u0645\u0644\u06CC\u060C \u0634\u0627\u0631\u0698 \u0635\u0641\u0631 \u062A\u0627 \u06F5\u06F0 \u062F\u0631\u0635\u062F \u0622\u06CC\u0641\u0648\u0646 \u06F1\u06F6 \u067E\u0631\u0648 \u062F\u0631 \u06F2\u06F7 \u062F\u0642\u06CC\u0642\u0647 \u0627\u0646\u062C\u0627\u0645 \u0634\u062F \u0648 \u062E\u0631\u0648\u062C\u06CC \u067E\u0627\u06CC\u062F\u0627\u0631 \u06F6\u06F5 \u0648\u0627\u062A \u0628\u0631\u0627\u06CC \u0634\u0627\u0631\u0698 \u0644\u067E\u200C\u062A\u0627\u067E \u062F\u0631 \u0633\u0641\u0631 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0637\u0645\u0626\u0646 \u0627\u0633\u062A.",
    shortFeatures: [
      "\u0638\u0631\u0641\u06CC\u062A \u0648\u0627\u0642\u0639\u06CC \u06F2\u06F0,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0628\u0627 \u062A\u0648\u0627\u0646 \u06F6\u06F5 \u0648\u0627\u062A PD",
      "\u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0648\u0644\u062A\u0627\u0698\u060C \u0622\u0645\u067E\u0631 \u0648 \u062F\u0631\u0635\u062F \u0634\u0627\u0631\u0698",
      "\u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u0622\u062F\u0627\u067E\u062A\u0648\u0631 GaN \u0633\u0631\u06CC\u0639 \u06F6\u06F5 \u0648\u0627\u062A \u062F\u0631 \u0646\u0633\u062E\u0647 \u067E\u06A9\u06CC\u062C"
    ],
    keySpecs: [
      { label: "\u0628\u0631\u0646\u062F", value: "Baseus (\u0628\u06CC\u0633\u0648\u0633)" },
      { label: "\u0638\u0631\u0641\u06CC\u062A \u0627\u0633\u0645\u06CC", value: "\u06F2\u06F0,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A" },
      { label: "\u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0648\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC", value: "\u06F6\u06F5 \u0648\u0627\u062A \u0648\u0627\u0642\u0639\u06CC (\u0645\u0646\u0627\u0633\u0628 \u0644\u067E\u200C\u062A\u0627\u067E)" },
      { label: "\u062F\u0631\u06AF\u0627\u0647\u200C\u0647\u0627", value: "\u06F2 \u067E\u0648\u0631\u062A USB-C + \u06CC\u06A9 \u067E\u0648\u0631\u062A USB-A" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F2 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u0639\u0648\u06CC\u0636 \u0622\u0648\u0627\u062A\u06A9" }
    ],
    images: [
      ASSET_IMAGES.studioPowerbank65w,
      ASSET_IMAGES.studioPowerbankSilver,
      ASSET_IMAGES.gadgetCharger
    ],
    extraImages: [ASSET_IMAGES.studioPowerbank65w, ASSET_IMAGES.gadgetCharger],
    showColors: true,
    colors: [
      { id: "c-pb-black", name: "\u0645\u0634\u06A9\u06CC \u0645\u0627\u062A", hex: "#0f172a" },
      { id: "c-pb-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645", hex: "#94a3b8" }
    ],
    showSpecialVariant: true,
    specialVariantLabel: "\u067E\u06A9\u06CC\u062C \u0634\u0627\u0631\u0698",
    specialVariants: [
      { id: "v-pb-only", label: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u06F6\u06F5 \u0648\u0627\u062A \u0628\u0647\u200C\u062A\u0646\u0647\u0627\u06CC\u06CC", priceDelta: 0 },
      { id: "v-pb-combo", label: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 + \u0622\u062F\u0627\u067E\u062A\u0648\u0631 GaN \u06F6\u06F5 \u0648\u0627\u062A \u0628\u06CC\u0633\u0648\u0633", priceDelta: 235e4 }
    ],
    stock: 22,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: "2026-11-27T12:00:00.000Z"
  },
  {
    id: "prod-powerbank-xiaomi",
    title: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u0645\u062F\u0644 Mi Power Bank 3 Pro 20000mAh \u06F5\u06F0 \u0648\u0627\u062A",
    category: "powerbank",
    brand: "Xiaomi",
    originalPrice: 44e5,
    discountPercent: 14,
    shortDescription: "\u0628\u062F\u0646\u0647 \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645\u06CC \u0645\u0642\u0627\u0648\u0645\u060C \u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 \u062F\u0648\u0637\u0631\u0641\u0647 \u06F5\u06F0 \u0648\u0627\u062A \u0648 \u0642\u0627\u0628\u0644\u06CC\u062A \u0634\u0627\u0631\u0698 \u0647\u0645\u0632\u0645\u0627\u0646 \u0633\u0647 \u062F\u0633\u062A\u06AF\u0627\u0647 \u0628\u0627 \u062C\u0631\u06CC\u0627\u0646 \u0647\u0648\u0634\u0645\u0646\u062F.",
    fullDescription: "\u067E\u0627\u0648\u0631\u0628\u0627\u0646\u06A9 \u0627\u0635\u0644\u06CC \u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u0628\u0627 \u0638\u0631\u0641\u06CC\u062A \u06F2\u06F0\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A \u0648 \u062E\u0631\u0648\u062C\u06CC \u06F5\u06F0 \u0648\u0627\u062A\u060C \u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0633\u0628\u06A9 \u0648 \u0645\u0637\u0645\u0626\u0646 \u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0645\u0631\u0647 \u0648 \u0633\u0641\u0631 \u0627\u0633\u062A. \u062D\u0627\u0644\u062A \u062C\u0631\u06CC\u0627\u0646 \u06A9\u0645 (Low-Current Mode) \u0646\u06CC\u0632 \u0628\u0631\u0627\u06CC \u0634\u0627\u0631\u0698 \u0627\u06CC\u0645\u0646 \u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0648 \u0633\u0627\u0639\u062A \u0647\u0648\u0634\u0645\u0646\u062F \u0631\u0648\u06CC \u0627\u06CC\u0646 \u0645\u062F\u0644 \u062A\u0639\u0628\u06CC\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.",
    shortReview: "\u0646\u0633\u0628\u062A \u0642\u06CC\u0645\u062A \u0628\u0647 \u06A9\u06CC\u0641\u06CC\u062A \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647\u060C \u0628\u062F\u0646\u0647 \u062E\u0648\u0634\u200C\u0633\u0627\u062E\u062A \u0628\u062F\u0648\u0646 \u062F\u0627\u063A \u0634\u062F\u0646 \u0648 \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u06A9\u0627\u0645\u0644 \u0628\u0627 \u06AF\u0648\u0634\u06CC\u200C\u0647\u0627\u06CC \u0622\u06CC\u0641\u0648\u0646\u060C \u0633\u0627\u0645\u0633\u0648\u0646\u06AF \u0648 \u0634\u06CC\u0627\u0626\u0648\u0645\u06CC.",
    shortFeatures: [
      "\u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 \u06F5\u06F0 \u0648\u0627\u062A + \u062D\u0627\u0644\u062A \u062C\u0631\u06CC\u0627\u0646 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u0631\u0627\u06CC \u0647\u0646\u062F\u0632\u0641\u0631\u06CC",
      "\u0634\u0627\u0631\u0698 \u0647\u0645\u0632\u0645\u0627\u0646 \u06F3 \u062F\u0633\u062A\u06AF\u0627\u0647 \u0628\u0627 \u067E\u0648\u0631\u062A USB-C \u0648 \u062F\u0648 USB-A",
      "\u0686\u06CC\u067E \u0645\u062D\u0627\u0641\u0638 \u06F9 \u0644\u0627\u06CC\u0647 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0646\u0648\u0633\u0627\u0646 \u0648 \u0627\u062A\u0635\u0627\u0644 \u06A9\u0648\u062A\u0627\u0647"
    ],
    keySpecs: [
      { label: "\u0628\u0631\u0646\u062F", value: "Xiaomi (\u0634\u06CC\u0627\u0626\u0648\u0645\u06CC)" },
      { label: "\u0638\u0631\u0641\u06CC\u062A", value: "\u06F2\u06F0,\u06F0\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0622\u0645\u067E\u0631 \u0633\u0627\u0639\u062A" },
      { label: "\u062A\u0648\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC", value: "\u06F5\u06F0 \u0648\u0627\u062A Fast Charge" },
      { label: "\u06AF\u0627\u0631\u0627\u0646\u062A\u06CC", value: "\u06F1\u06F2 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0627\u0635\u0627\u0644\u062A \u06A9\u0627\u0644\u0627" }
    ],
    images: [
      ASSET_IMAGES.studioPowerbankSilver,
      ASSET_IMAGES.studioPowerbank65w,
      ASSET_IMAGES.gadgetCharger
    ],
    extraImages: [ASSET_IMAGES.studioPowerbankSilver, ASSET_IMAGES.studioPowerbank65w],
    showColors: true,
    colors: [
      { id: "c-xm-silver", name: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u0622\u0644\u0648\u0645\u06CC\u0646\u06CC\u0648\u0645", hex: "#cbd5e1" },
      { id: "c-xm-slate", name: "\u062E\u0627\u06A9\u0633\u062A\u0631\u06CC \u062A\u06CC\u0631\u0647", hex: "#334155" }
    ],
    showSpecialVariant: false,
    specialVariantLabel: "",
    specialVariants: [],
    stock: 28,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-26T15:00:00.000Z"
  },
  {
    id: "prod-glass-ceramic",
    title: "\u06AF\u0644\u0633 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0645\u0627\u062A \u0648 \u0636\u062F\u0628\u0627\u0632\u062A\u0627\u0628 \u0646\u0648\u0631 (\u0622\u06CC\u0641\u0648\u0646 \u0648 \u0633\u0627\u0645\u0633\u0648\u0646\u06AF)",
    category: "glass",
    brand: "Baseus",
    originalPrice: 68e4,
    discountPercent: 20,
    shortDescription: "\u0645\u062D\u0627\u0641\u0638 \u0635\u0641\u062D\u0647 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0646\u0634\u06A9\u0646 \u0628\u0627 \u0633\u0637\u062D \u0645\u0627\u062A \u0636\u062F \u0627\u062B\u0631\u0627\u0646\u06AF\u0634\u062A \u0648 \u062D\u0633\u0627\u0633\u06CC\u062A \u0644\u0645\u0633 \u06F1\u06F0\u06F0\u066A \u0645\u062E\u0635\u0648\u0635 \u06AF\u06CC\u0645\u06CC\u0646\u06AF \u0648 \u0646\u0648\u0631 \u0631\u0648\u0632.",
    fullDescription: "\u06AF\u0644\u0633 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0645\u0627\u062A \u0628\u0627 \u0644\u0627\u06CC\u0647 \u0627\u0648\u0644\u0626\u0648\u0641\u0648\u0628\u06CC\u06A9 \u0646\u0627\u0646\u0648 \u0627\u0632 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0646 \u0686\u0631\u0628\u06CC \u0648 \u0627\u062B\u0631 \u0627\u0646\u06AF\u0634\u062A \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u0632\u06CC\u0631 \u0646\u0648\u0631 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0622\u0641\u062A\u0627\u0628 \u0628\u0627\u0632\u062A\u0627\u0628 \u0645\u0632\u0627\u062D\u0645 \u0631\u0627 \u062D\u0630\u0641 \u0645\u06CC\u200C\u0646\u0645\u0627\u06CC\u062F. \u0628\u0631\u0634 \u062F\u0642\u06CC\u0642 \u0644\u06CC\u0632\u0631\u06CC \u062A\u0645\u0627\u0645\u200C\u0635\u0641\u062D\u0647 \u0628\u0627\u0639\u062B \u0645\u06CC\u200C\u0634\u0648\u062F \u0628\u0627 \u0627\u0646\u0648\u0627\u0639 \u0642\u0627\u0628\u200C\u0647\u0627\u06CC \u0645\u062D\u0627\u0641\u0638 \u06A9\u0627\u0645\u0644\u0627\u064B \u0633\u0627\u0632\u06AF\u0627\u0631 \u0628\u0627\u0634\u062F \u0648 \u0644\u0628\u0647\u200C\u0647\u0627\u06CC \u0622\u0646 \u0644\u0628\u200C\u067E\u0631 \u0646\u0634\u0648\u062F.",
    shortReview: "\u062D\u0633 \u0644\u063A\u0632\u0634 \u0628\u0633\u06CC\u0627\u0631 \u0631\u0648\u0627\u0646 \u0627\u0646\u06AF\u0634\u062A \u0631\u0648\u06CC \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u0648 \u0645\u0642\u0627\u0648\u0645\u062A \u0639\u0627\u0644\u06CC \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u062E\u0637 \u0648 \u062E\u0634 \u06A9\u0644\u06CC\u062F \u0648 \u0633\u06A9\u0647 \u0628\u062F\u0648\u0646 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0627\u0641\u062A \u06A9\u06CC\u0641\u06CC\u062A \u062A\u0627\u0686.",
    shortFeatures: [
      "\u0633\u0637\u062D \u0645\u0627\u062A \u0636\u062F \u0627\u062B\u0631\u0627\u0646\u06AF\u0634\u062A \u0648 \u0636\u062F \u0628\u0627\u0632\u062A\u0627\u0628 \u0646\u0648\u0631 (Anti-Glare)",
      "\u0633\u0627\u062E\u062A\u0627\u0631 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0627\u0646\u0639\u0637\u0627\u0641\u200C\u067E\u0630\u06CC\u0631 \u0648 \u0636\u062F \u0644\u0628\u200C\u067E\u0631\u0634\u062F\u06AF\u06CC",
      "\u0646\u0635\u0628 \u0622\u0633\u0627\u0646 \u0628\u062F\u0648\u0646 \u062D\u0628\u0627\u0628 \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u067E\u062F \u0627\u0644\u06A9\u0644\u06CC \u0648 \u062F\u0627\u0633\u062A\u200C\u06AF\u06CC\u0631"
    ],
    keySpecs: [
      { label: "\u0646\u0648\u0639 \u06AF\u0644\u0633", value: "\u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0645\u0627\u062A (Ceramic Matte)" },
      { label: "\u0636\u062E\u0627\u0645\u062A", value: "\u06F0.\u06F3 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0641\u0648\u0642\u200C\u0628\u0627\u0631\u06CC\u06A9" },
      { label: "\u067E\u0648\u0634\u0634", value: "\u062A\u0645\u0627\u0645\u200C\u0635\u0641\u062D\u0647 \u0648 \u062A\u0645\u0627\u0645\u200C\u0686\u0633\u0628 (Full Glue)" },
      { label: "\u0633\u0627\u0632\u06AF\u0627\u0631\u06CC", value: "\u0633\u0631\u06CC \u0622\u06CC\u0641\u0648\u0646 \u06F1\u06F3 \u062A\u0627 \u06F1\u06F6 \u0648 \u0633\u0627\u0645\u0633\u0648\u0646\u06AF S23 \u062A\u0627 S25" }
    ],
    images: [
      ASSET_IMAGES.studioScreenProtector,
      ASSET_IMAGES.smartphonePro
    ],
    extraImages: [ASSET_IMAGES.studioScreenProtector, ASSET_IMAGES.smartphonePro],
    showColors: false,
    colors: [],
    showSpecialVariant: true,
    specialVariantLabel: "\u0645\u062F\u0644 \u06AF\u0648\u0634\u06CC",
    specialVariants: [
      { id: "gl-ip16p", label: "\u0622\u06CC\u0641\u0648\u0646 \u06F1\u06F6 \u067E\u0631\u0648 / \u06F1\u06F6 \u067E\u0631\u0648\u0645\u06A9\u0633", priceDelta: 0 },
      { id: "gl-ip15p", label: "\u0622\u06CC\u0641\u0648\u0646 \u06F1\u06F5 / \u06F1\u06F4 \u067E\u0631\u0648", priceDelta: 0 },
      { id: "gl-s25u", label: "\u0633\u0627\u0645\u0633\u0648\u0646\u06AF S25 / S24 \u0627\u0648\u0644\u062A\u0631\u0627", priceDelta: 9e4 }
    ],
    stock: 65,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-26T10:00:00.000Z"
  },
  {
    id: "prod-glass-privacy",
    title: "\u06AF\u0644\u0633 \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u067E\u0631\u0627\u06CC\u0648\u0633\u06CC (\u062D\u0631\u06CC\u0645 \u0634\u062E\u0635\u06CC 9H) \u062A\u0645\u0627\u0645\u200C\u0686\u0633\u0628 UV",
    category: "glass",
    brand: "Spigen",
    originalPrice: 92e4,
    discountPercent: 17,
    shortDescription: "\u0645\u062D\u0627\u0641\u0638 \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u062D\u0631\u0627\u0631\u062A\u200C\u062F\u06CC\u062F\u0647 9H \u0628\u0627 \u0641\u06CC\u0644\u062A\u0631 \u0632\u0627\u0648\u06CC\u0647 \u062F\u06CC\u062F \u06F2\u06F8 \u062F\u0631\u062C\u0647 \u0628\u0631\u0627\u06CC \u062D\u0641\u0638 \u06A9\u0627\u0645\u0644 \u062D\u0631\u06CC\u0645 \u0634\u062E\u0635\u06CC \u062F\u0631 \u0645\u06A9\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0645\u0648\u0645\u06CC.",
    fullDescription: "\u0628\u0627 \u06AF\u0644\u0633 \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u067E\u0631\u0627\u06CC\u0648\u0633\u06CC 9H \u0635\u0641\u062D\u0647 \u06AF\u0648\u0634\u06CC \u0634\u0645\u0627 \u0627\u0632 \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u06A9\u0627\u0645\u0644\u0627\u064B \u0634\u0641\u0627\u0641 \u0648 \u062F\u0631\u062E\u0634\u0627\u0646 \u0627\u0633\u062A \u0627\u0645\u0627 \u0627\u0632 \u0632\u0648\u0627\u06CC\u0627\u06CC \u062C\u0627\u0646\u0628\u06CC \u062A\u06CC\u0631\u0647 \u062F\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u062A\u0627 \u062F\u0631 \u0645\u062A\u0631\u0648\u060C \u06A9\u0627\u0641\u0647 \u0648 \u062C\u0644\u0633\u0627\u062A \u0647\u06CC\u0686\u200C\u06A9\u0633 \u0646\u062A\u0648\u0627\u0646\u062F \u0645\u062D\u062A\u0648\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u0631\u0627 \u0628\u0628\u06CC\u0646\u062F. \u0644\u0628\u0647\u200C\u0647\u0627\u06CC \u062E\u0645\u06CC\u062F\u0647 2.5D \u0648 \u0645\u0642\u0627\u0648\u0645\u062A \u0628\u0627\u0644\u0627 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0636\u0631\u0628\u0647 \u0627\u0632 \u0646\u0645\u0627\u06CC\u0634\u06AF\u0631 \u06AF\u0631\u0627\u0646\u200C\u0642\u06CC\u0645\u062A \u06AF\u0648\u0634\u06CC \u0634\u0645\u0627 \u0645\u062D\u0627\u0641\u0638\u062A \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    shortReview: "\u06A9\u06CC\u0641\u06CC\u062A \u0634\u0641\u0627\u0641\u06CC\u062A \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0646\u0633\u0628\u062A \u0628\u0647 \u06AF\u0644\u0633\u200C\u0647\u0627\u06CC \u067E\u0631\u0627\u06CC\u0648\u0633\u06CC \u0645\u0639\u0645\u0648\u0644\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0633\u062A \u0648 \u062D\u0633\u06AF\u0631 Face ID \u0648 \u062A\u0634\u062E\u06CC\u0635 \u0627\u062B\u0631\u0627\u0646\u06AF\u0634\u062A \u0628\u062F\u0648\u0646 \u062A\u0627\u062E\u06CC\u0631 \u0639\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F.",
    shortFeatures: [
      "\u0641\u06CC\u0644\u062A\u0631 \u062D\u0631\u06CC\u0645 \u0634\u062E\u0635\u06CC \u06F2\u06F8 \u062F\u0631\u062C\u0647 \u0628\u0627 \u0634\u0641\u0627\u0641\u06CC\u062A HD \u0627\u0632 \u0631\u0648\u0628\u0647\u200C\u0631\u0648",
      "\u0634\u06CC\u0634\u0647 \u062D\u0631\u0627\u0631\u062A\u200C\u062F\u06CC\u062F\u0647 \u0633\u062E\u062A\u06CC 9H \u0636\u062F \u0636\u0631\u0628\u0647 \u0648 \u062E\u0637 \u0648 \u062E\u0634",
      "\u062F\u0627\u0631\u0627\u06CC \u0641\u0631\u06CC\u0645 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0646\u0635\u0628 \u062F\u0642\u06CC\u0642 \u062F\u0631 \u06CC\u06A9 \u062B\u0627\u0646\u06CC\u0647"
    ],
    keySpecs: [
      { label: "\u0646\u0648\u0639 \u06AF\u0644\u0633", value: "\u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u067E\u0631\u0627\u06CC\u0648\u0633\u06CC 9H (\u062D\u0631\u06CC\u0645 \u0634\u062E\u0635\u06CC)" },
      { label: "\u0632\u0627\u0648\u06CC\u0647 \u062F\u06CC\u062F", value: "\u06F2\u06F8 \u062F\u0631\u062C\u0647 Anti-Spy" },
      { label: "\u0644\u0628\u0647\u200C\u0647\u0627", value: "\u062A\u0631\u0627\u0634 \u0645\u0646\u062D\u0646\u06CC 2.5D \u0636\u062F \u0628\u0631\u06CC\u062F\u06AF\u06CC" },
      { label: "\u0644\u0648\u0627\u0632\u0645 \u062F\u0627\u062E\u0644 \u062C\u0639\u0628\u0647", value: "\u0641\u0631\u06CC\u0645 \u0646\u0635\u0628 \u0622\u0633\u0627\u0646 + \u06A9\u06CC\u062A \u062A\u0645\u06CC\u0632\u06A9\u0646\u0646\u062F\u0647" }
    ],
    images: [
      ASSET_IMAGES.studioScreenProtector,
      ASSET_IMAGES.smartphonePro
    ],
    extraImages: [ASSET_IMAGES.studioScreenProtector, ASSET_IMAGES.smartphonePro],
    showColors: false,
    colors: [],
    showSpecialVariant: true,
    specialVariantLabel: "\u0645\u062F\u0644 \u06AF\u0648\u0634\u06CC",
    specialVariants: [
      { id: "gp-ip16pm", label: "\u0622\u06CC\u0641\u0648\u0646 \u06F1\u06F6 \u067E\u0631\u0648\u0645\u06A9\u0633 / \u06F1\u06F6 \u067E\u0631\u0648", priceDelta: 0 },
      { id: "gp-s25u", label: "\u0633\u0627\u0645\u0633\u0648\u0646\u06AF S25 \u0627\u0648\u0644\u062A\u0631\u0627", priceDelta: 11e4 },
      { id: "gp-xiaomi", label: "\u0634\u06CC\u0627\u0626\u0648\u0645\u06CC \u0633\u0631\u06CC \u06F1\u06F4 \u0648 \u06F1\u06F5", priceDelta: 0 }
    ],
    stock: 48,
    featuredOnHome: false,
    isDiscountedShowcase: true,
    createdAt: "2026-11-25T14:00:00.000Z"
  }
];
var DEFAULT_REVIEWS = [
  {
    id: "rev-1",
    productId: "prod-headphones-studio",
    userId: "user-demo-1",
    userName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
    rating: 5,
    comment: "\u06A9\u06CC\u0641\u06CC\u062A \u0633\u0627\u062E\u062A \u0628\u062F\u0646\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0648 \u0634\u0641\u0627\u0641\u06CC\u062A \u0635\u062F\u0627 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u0627\u0633\u062A. \u0633\u0641\u0627\u0631\u0634 \u062A\u0647\u0631\u0627\u0646 \u0632\u06CC\u0631 \u06F3 \u0633\u0627\u0639\u062A \u0628\u0627 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0627\u0645\u0646 \u0628\u0647 \u062F\u0633\u062A\u0645 \u0631\u0633\u06CC\u062F.",
    createdAt: "2026-11-12T14:20:00.000Z"
  },
  {
    id: "rev-2",
    productId: "prod-headphones-studio",
    userId: "user-demo-2",
    userName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
    rating: 5,
    comment: "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632\u0634 \u062A\u0648\u06CC \u0645\u062D\u06CC\u0637 \u06A9\u0627\u0631 \u0634\u0644\u0648\u063A \u0639\u0627\u0644\u06CC\u0647. \u0628\u0647 \u0635\u0648\u0631\u062A \u0642\u0633\u0637\u06CC \u0628\u0627 \u0627\u0633\u0646\u067E\u200C\u067E\u06CC \u062E\u0631\u06CC\u062F\u0645 \u0648 \u062E\u06CC\u0644\u06CC \u0633\u0631\u06CC\u0639 \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F.",
    createdAt: "2026-11-18T09:15:00.000Z"
  },
  {
    id: "rev-3",
    productId: "prod-phone-16pro",
    userId: "user-demo-1",
    userName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
    rating: 5,
    comment: "\u067E\u0644\u0645\u067E \u0627\u0635\u0644\u06CC \u0628\u0648\u062F \u0648 \u06A9\u062F \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0647\u0645\u062A\u0627 \u0647\u0645\u0627\u0646 \u0644\u062D\u0638\u0647 \u062F\u0631 \u062D\u0636\u0648\u0631 \u067E\u06CC\u06A9 \u0641\u0639\u0627\u0644 \u0634\u062F. \u0642\u06CC\u0645\u062A \u0646\u0642\u062F\u06CC \u0628\u0627 \u062A\u062E\u0641\u06CC\u0641\u0634\u0648\u0646 \u0639\u0627\u0644\u06CC\u0647.",
    createdAt: "2026-11-20T16:40:00.000Z"
  },
  {
    id: "rev-4",
    productId: "prod-laptop-air",
    userId: "user-demo-2",
    userName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
    rating: 4,
    comment: "\u0628\u0631\u0627\u06CC \u0637\u0631\u0627\u062D\u06CC \u0648 \u06A9\u062F\u0646\u0648\u06CC\u0633\u06CC \u0639\u0627\u0644\u06CC \u0648 \u0628\u06CC\u200C\u0635\u062F\u0627\u0633\u062A. \u0645\u0634\u0627\u0648\u0631\u0647 \u062A\u0644\u0641\u0646\u06CC \u0642\u0628\u0644 \u0627\u0632 \u062E\u0631\u06CC\u062F \u062E\u06CC\u0644\u06CC \u062F\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u0638\u0631\u0641\u06CC\u062A \u0631\u0645 \u06A9\u0645\u06A9\u0645 \u06A9\u0631\u062F.",
    createdAt: "2026-11-22T11:30:00.000Z"
  }
];
var DEFAULT_USERS = [
  {
    id: "user-demo-1",
    fullName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
    phone: "09121112233",
    email: "arash.kamrani@example.com",
    city: "\u062A\u0647\u0631\u0627\u0646",
    address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0648\u0644\u06CC\u0639\u0635\u0631\u060C \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u067E\u0627\u0631\u06A9 \u0633\u0627\u0639\u06CC\u060C \u067E\u0644\u0627\u06A9 \u06F2\u06F4\u06F5\u06F0\u060C \u0648\u0627\u062D\u062F \u06F8",
    postalCode: "1511934512",
    role: "customer",
    active: true,
    createdAt: "2026-09-10T08:00:00.000Z"
  },
  {
    id: "user-demo-2",
    fullName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
    phone: "09124445566",
    email: "mahsa.sharifi@example.com",
    city: "\u0627\u0635\u0641\u0647\u0627\u0646",
    address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0686\u0647\u0627\u0631\u0628\u0627\u063A \u0628\u0627\u0644\u0627\u060C \u0645\u062C\u062A\u0645\u0639 \u0627\u062F\u0627\u0631\u06CC \u062A\u062C\u0627\u0631\u06CC \u06A9\u0648\u062B\u0631\u060C \u0637\u0628\u0642\u0647 \u06F4",
    postalCode: "8163645120",
    role: "customer",
    active: true,
    createdAt: "2026-10-02T12:45:00.000Z"
  }
];
var DEFAULT_ORDERS = [
  {
    id: "ord-1001",
    orderNumber: "AVA-140501",
    userId: "user-demo-1",
    customerName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
    customerPhone: "09121112233",
    shippingAddress: {
      fullName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
      phone: "09121112233",
      city: "\u062A\u0647\u0631\u0627\u0646",
      address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0648\u0644\u06CC\u0639\u0635\u0631\u060C \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u067E\u0627\u0631\u06A9 \u0633\u0627\u0639\u06CC\u060C \u067E\u0644\u0627\u06A9 \u06F2\u06F4\u06F5\u06F0\u060C \u0648\u0627\u062D\u062F \u06F8",
      postalCode: "1511934512"
    },
    items: [
      {
        productId: "prod-headphones-studio",
        productTitle: "\u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648 \u067E\u0631\u0648 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
        productImage: ASSET_IMAGES.heroHeadphones,
        quantity: 1,
        selectedColorName: "\u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0635\u062F\u0641\u06CC",
        selectedVariantLabel: "\u067E\u06A9\u06CC\u062C \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F",
        paymentMethod: "cash",
        originalUnitPrice: 285e5,
        appliedUnitPrice: 2451e4,
        lineTotal: 2451e4
      }
    ],
    paymentMethod: "cash",
    paymentGateway: "zarinpal",
    paymentStatus: "paid",
    shippingStatus: "delivered",
    trackingCode: "IRPOST-984512031",
    refId: "ZP-78451290",
    subtotalOriginal: 285e5,
    productDiscountTotal: 399e4,
    couponDiscount: 0,
    finalPayable: 2451e4,
    smsSent: true,
    smsMessage: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC \u0639\u0632\u06CC\u0632\u060C \u0633\u0641\u0627\u0631\u0634 AVA-140501 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0648 \u067E\u0631\u062F\u0627\u062E\u062A \u0634\u062F.",
    createdAt: "2026-11-10T09:30:00.000Z",
    updatedAt: "2026-11-12T15:00:00.000Z"
  },
  {
    id: "ord-1002",
    orderNumber: "AVA-140502",
    userId: "user-demo-2",
    customerName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
    customerPhone: "09124445566",
    shippingAddress: {
      fullName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
      phone: "09124445566",
      city: "\u0627\u0635\u0641\u0647\u0627\u0646",
      address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0686\u0647\u0627\u0631\u0628\u0627\u063A \u0628\u0627\u0644\u0627\u060C \u0645\u062C\u062A\u0645\u0639 \u0627\u062F\u0627\u0631\u06CC \u062A\u062C\u0627\u0631\u06CC \u06A9\u0648\u062B\u0631\u060C \u0637\u0628\u0642\u0647 \u06F4",
      postalCode: "8163645120"
    },
    items: [
      {
        productId: "prod-earbuds-anc",
        productTitle: "\u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627\u067E\u0627\u062F\u0632 \u067E\u0631\u0648 \u0646\u0633\u0644 \u06F2",
        productImage: ASSET_IMAGES.earbudsAnc,
        quantity: 1,
        selectedColorName: "\u0633\u0641\u06CC\u062F \u0645\u0631\u0648\u0627\u0631\u06CC\u062F\u06CC",
        selectedVariantLabel: "\u06A9\u06CC\u0633 USB-C \u0645\u06AF\u200C\u0633\u06CC\u0641",
        paymentMethod: "snapppay",
        originalUnitPrice: 148e5,
        appliedUnitPrice: 148e5,
        lineTotal: 148e5
      }
    ],
    paymentMethod: "snapppay",
    paymentGateway: "snapppay",
    paymentStatus: "paid",
    shippingStatus: "shipped",
    trackingCode: "TPX-66420198",
    refId: "SP-99104218",
    subtotalOriginal: 148e5,
    productDiscountTotal: 0,
    couponDiscount: 0,
    finalPayable: 148e5,
    installmentCount: 4,
    monthlyInstallment: 37e5,
    smsSent: true,
    smsMessage: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC \u0639\u0632\u06CC\u0632\u060C \u0633\u0641\u0627\u0631\u0634 \u0627\u0642\u0633\u0627\u0637\u06CC AVA-140502 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0648 \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F.",
    createdAt: "2026-11-16T11:45:00.000Z",
    updatedAt: "2026-11-18T10:15:00.000Z"
  },
  {
    id: "ord-1003",
    orderNumber: "AVA-140503",
    userId: "user-demo-1",
    customerName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
    customerPhone: "09121112233",
    shippingAddress: {
      fullName: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC",
      phone: "09121112233",
      city: "\u062A\u0647\u0631\u0627\u0646",
      address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0648\u0644\u06CC\u0639\u0635\u0631\u060C \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u067E\u0627\u0631\u06A9 \u0633\u0627\u0639\u06CC\u060C \u067E\u0644\u0627\u06A9 \u06F2\u06F4\u06F5\u06F0\u060C \u0648\u0627\u062D\u062F \u06F8",
      postalCode: "1511934512"
    },
    items: [
      {
        productId: "prod-watch-ultra",
        productTitle: "\u0633\u0627\u0639\u062A \u0647\u0648\u0634\u0645\u0646\u062F \u0622\u0648\u0627\u0648\u0627\u0686 \u0627\u0648\u0644\u062A\u0631\u0627 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
        productImage: ASSET_IMAGES.smartwatchUltra,
        quantity: 1,
        selectedColorName: "\u0622\u0628\u06CC \u0627\u0642\u06CC\u0627\u0646\u0648\u0633\u06CC",
        selectedVariantLabel: "\u0628\u0646\u062F \u0633\u0627\u06CC\u0632 M/L (\u0645\u0686 \u06F1\u06F5\u06F0 \u062A\u0627 \u06F2\u06F1\u06F0 \u0645\u200C\u0645)",
        paymentMethod: "cash",
        originalUnitPrice: 36e6,
        appliedUnitPrice: 3168e4,
        lineTotal: 3168e4
      }
    ],
    paymentMethod: "cash",
    paymentGateway: "zarinpal",
    paymentStatus: "paid",
    shippingStatus: "packaging",
    trackingCode: "AVA-EXP-4012",
    refId: "ZP-88341255",
    subtotalOriginal: 36e6,
    productDiscountTotal: 432e4,
    couponCode: "WELCOME500",
    couponDiscount: 5e5,
    finalPayable: 3118e4,
    smsSent: true,
    smsMessage: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC \u0639\u0632\u06CC\u0632\u060C \u0633\u0641\u0627\u0631\u0634 AVA-140503 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0648 \u067E\u0631\u062F\u0627\u062E\u062A \u0634\u062F.",
    createdAt: "2026-11-23T15:10:00.000Z",
    updatedAt: "2026-11-24T09:00:00.000Z"
  },
  {
    id: "ord-1004",
    orderNumber: "AVA-140504",
    userId: "user-demo-2",
    customerName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
    customerPhone: "09124445566",
    shippingAddress: {
      fullName: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC",
      phone: "09124445566",
      city: "\u0627\u0635\u0641\u0647\u0627\u0646",
      address: "\u062E\u06CC\u0627\u0628\u0627\u0646 \u0686\u0647\u0627\u0631\u0628\u0627\u063A \u0628\u0627\u0644\u0627\u060C \u0645\u062C\u062A\u0645\u0639 \u0627\u062F\u0627\u0631\u06CC \u062A\u062C\u0627\u0631\u06CC \u06A9\u0648\u062B\u0631\u060C \u0637\u0628\u0642\u0647 \u06F4",
      postalCode: "8163645120"
    },
    items: [
      {
        productId: "prod-laptop-air",
        productTitle: "\u0644\u067E\u200C\u062A\u0627\u067E \u0627\u0648\u0644\u062A\u0631\u0627\u0628\u0648\u06A9 \u0622\u0648\u0627\u0628\u0648\u06A9 \u0627\u06CC\u0631 \u06F1\u06F4 \u0627\u06CC\u0646\u0686 M4",
        productImage: ASSET_IMAGES.laptopUltrabook,
        quantity: 1,
        selectedColorName: "\u0646\u0642\u0631\u0647\u200C\u0627\u06CC \u06A9\u0644\u0627\u0633\u06CC\u06A9",
        selectedVariantLabel: "\u0631\u0645 \u06F1\u06F6 / \u06F5\u06F1\u06F2 \u06AF\u06CC\u06AF SSD",
        paymentMethod: "cash",
        originalUnitPrice: 118e6,
        appliedUnitPrice: 1062e5,
        lineTotal: 1062e5
      }
    ],
    paymentMethod: "cash",
    paymentGateway: "zarinpal",
    paymentStatus: "paid",
    shippingStatus: "processing",
    trackingCode: "\u062F\u0631 \u062D\u0627\u0644 \u0635\u062F\u0648\u0631",
    refId: "ZP-91203341",
    subtotalOriginal: 118e6,
    productDiscountTotal: 118e5,
    couponDiscount: 0,
    finalPayable: 1062e5,
    smsSent: true,
    smsMessage: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC \u0639\u0632\u06CC\u0632\u060C \u0633\u0641\u0627\u0631\u0634 AVA-140504 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0648 \u067E\u0631\u062F\u0627\u062E\u062A \u0634\u062F.",
    createdAt: "2026-11-26T13:20:00.000Z",
    updatedAt: "2026-11-26T14:00:00.000Z"
  }
];
var DEFAULT_COUPONS = [
  {
    id: "cp-1",
    code: "AVATECH10",
    type: "percent",
    value: 10,
    minOrderAmount: 5e6,
    active: true,
    usageCount: 14,
    description: "\u06F1\u06F0 \u062F\u0631\u0635\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u062E\u0631\u06CC\u062F\u0647\u0627\u06CC \u0646\u0642\u062F\u06CC \u0628\u0627\u0644\u0627\u06CC \u06F5 \u0645\u06CC\u0644\u06CC\u0648\u0646 \u062A\u0648\u0645\u0627\u0646"
  },
  {
    id: "cp-2",
    code: "WELCOME500",
    type: "fixed",
    value: 5e5,
    minOrderAmount: 3e6,
    active: true,
    usageCount: 29,
    description: "\u06F5\u06F0\u06F0 \u0647\u0632\u0627\u0631 \u062A\u0648\u0645\u0627\u0646 \u0647\u062F\u06CC\u0647 \u0627\u0648\u0644\u06CC\u0646 \u062E\u0631\u06CC\u062F \u0646\u0642\u062F\u06CC"
  }
];
var DEFAULT_SITE_CONFIG = {
  header: {
    brandName: "\u0622\u0648\u0627\u062A\u06A9",
    announcementText: "\u0627\u0631\u0633\u0627\u0644 \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0627\u06A9\u0633\u067E\u0631\u0633 \u0633\u0641\u0627\u0631\u0634\u200C\u0647\u0627\u06CC \u0628\u0627\u0644\u0627\u06CC \u06F5 \u0645\u06CC\u0644\u06CC\u0648\u0646 \u062A\u0648\u0645\u0627\u0646 \xB7 \u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A \u0648 \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC",
    showAnnouncement: false
  },
  heroBanner: {
    productId: "prod-headphones-studio",
    kicker: "\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0648\u06CC\u0698\u0647 \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0647\u0641\u062A\u0647",
    title: "\u0647\u062F\u0641\u0648\u0646 \u0628\u06CC\u200C\u0633\u06CC\u0645 \u0622\u0648\u0627 \u0627\u0633\u062A\u0648\u062F\u06CC\u0648 \u067E\u0631\u0648 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
    shortDescription: "\u0633\u06A9\u0648\u062A \u0645\u0637\u0644\u0642 \u062F\u0631 \u062F\u0646\u06CC\u0627\u06CC \u067E\u0631\u0647\u06CC\u0627\u0647\u0648. \u0637\u0631\u0627\u062D\u06CC \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645 \u0628\u0631\u0633\u200C\u062E\u0648\u0631\u062F\u0647 \u0628\u0627 \u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u062A\u0637\u0628\u06CC\u0642\u06CC \u0648 \u06F4\u06F8 \u0633\u0627\u0639\u062A \u0634\u0627\u0631\u0698\u062F\u0647\u06CC \u0628\u0631\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC\u200C\u0647\u0627.",
    imageUrl: ASSET_IMAGES.heroHeadphones,
    features: [
      "\u062D\u0630\u0641 \u0646\u0648\u06CC\u0632 \u0641\u0639\u0627\u0644 \u0647\u06CC\u0628\u0631\u06CC\u062F\u06CC \u06F4\u06F5 \u062F\u0633\u06CC\u200C\u0628\u0644",
      "\u06F4\u06F8 \u0633\u0627\u0639\u062A \u0628\u0627\u062A\u0631\u06CC + \u0634\u0627\u0631\u0698 \u0633\u0631\u06CC\u0639 USB-C",
      "\u06F1\u06F8 \u0645\u0627\u0647 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u062A\u0639\u0648\u06CC\u0636 \u0628\u06CC\u200C\u0642\u06CC\u062F\u0648\u0634\u0631\u0637"
    ],
    ctaText: "\u062E\u0631\u06CC\u062F \u0627\u06CC\u0646 \u0645\u062D\u0635\u0648\u0644"
  },
  supportSection: {
    title: "\u0645\u0634\u0627\u0648\u0631\u0647 \u062A\u062E\u0635\u0635\u06CC \u0648 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0645\u0633\u062A\u0642\u06CC\u0645",
    subtitle: "\u067E\u06CC\u0634 \u0627\u0632 \u062E\u0631\u06CC\u062F \u0645\u0648\u0628\u0627\u06CC\u0644\u060C \u0644\u067E\u200C\u062A\u0627\u067E \u06CC\u0627 \u06AF\u062C\u062A \u0645\u0648\u0631\u062F\u0646\u0638\u0631\u062A\u0627\u0646 \u06CC\u0627 \u0628\u0631\u0627\u06CC \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0633\u0641\u0627\u0631\u0634 \u0648 \u062E\u0631\u06CC\u062F \u0627\u0642\u0633\u0627\u0637\u06CC\u060C \u0645\u0633\u062A\u0642\u06CC\u0645 \u0628\u0627 \u06A9\u0627\u0631\u0634\u0646\u0627\u0633\u0627\u0646 \u0645\u0627 \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F.",
    advisors: [
      {
        id: "adv-1",
        name: "\u0645\u0647\u0646\u062F\u0633 \u0627\u0645\u06CC\u0631\u062D\u0633\u06CC\u0646 \u0631\u0636\u0627\u06CC\u06CC",
        role: "\u06A9\u0627\u0631\u0634\u0646\u0627\u0633 \u0627\u0631\u0634\u062F \u0645\u0634\u0627\u0648\u0631\u0647 \u062E\u0631\u06CC\u062F \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0644\u067E\u200C\u062A\u0627\u067E",
        phone: "02191014580",
        note: "\u067E\u0627\u0633\u062E\u06AF\u0648\u06CC\u06CC \u062A\u062E\u0635\u0635\u06CC \u062F\u0631\u0628\u0627\u0631\u0647 \u0645\u0634\u062E\u0635\u0627\u062A \u0641\u0646\u06CC\u060C \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0648 \u0645\u0642\u0627\u06CC\u0633\u0647 \u0645\u062F\u0644\u200C\u0647\u0627"
      },
      {
        id: "adv-2",
        name: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
        role: "\u0645\u0633\u0626\u0648\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0633\u0641\u0627\u0631\u0634\u200C\u0647\u0627 \u0648 \u062E\u0631\u06CC\u062F \u0627\u0642\u0633\u0627\u0637\u06CC \u0627\u0633\u0646\u067E\u200C\u067E\u06CC",
        phone: "09128405520",
        note: "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u0645\u0631\u0627\u062D\u0644 \u0627\u0631\u0633\u0627\u0644\u060C \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u0648 \u062A\u0633\u0648\u06CC\u0647 \u06F4 \u0642\u0633\u0637\u0647 \u0627\u0633\u0646\u067E\u200C\u067E\u06CC"
      }
    ],
    generalPhone: "02191014500",
    supportHours: "\u0647\u0645\u0647\u200C\u0631\u0648\u0632\u0647 \u0627\u0632 \u0633\u0627\u0639\u062A \u06F9 \u0635\u0628\u062D \u062A\u0627 \u06F9 \u0634\u0628 (\u062D\u062A\u06CC \u0631\u0648\u0632\u0647\u0627\u06CC \u062A\u0639\u0637\u06CC\u0644)"
  },
  aboutSection: {
    title: "\u062F\u0631\u0628\u0627\u0631\u0647 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u062A\u062E\u0635\u0635\u06CC \u0622\u0648\u0627\u062A\u06A9",
    description: "\u0622\u0648\u0627\u062A\u06A9 \u0628\u0627 \u0647\u062F\u0641 \u0627\u06CC\u062C\u0627\u062F \u062A\u062C\u0631\u0628\u0647\u200C\u0627\u06CC \u0634\u0641\u0627\u0641\u060C \u0633\u0631\u06CC\u0639 \u0648 \u0645\u0637\u0645\u0626\u0646 \u062F\u0631 \u062E\u0631\u06CC\u062F \u0644\u0648\u0627\u0632\u0645 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0634\u06A9\u0644 \u06AF\u0631\u0641\u062A\u0647 \u0627\u0633\u062A. \u0645\u0627 \u062A\u0645\u0627\u0645\u06CC \u06A9\u0627\u0644\u0627\u0647\u0627 \u0631\u0627 \u0645\u0633\u062A\u0642\u06CC\u0645\u0627\u064B \u0627\u0632 \u062A\u0627\u0645\u06CC\u0646\u200C\u06A9\u0646\u0646\u062F\u06AF\u0627\u0646 \u0645\u0639\u062A\u0628\u0631 \u0628\u0627 \u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A\u060C \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC \u0647\u0645\u062A\u0627 \u0648 \u06AF\u0627\u0631\u0627\u0646\u062A\u06CC \u067E\u0627\u0633\u062E\u06AF\u0648 \u0639\u0631\u0636\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645 \u062A\u0627 \u062E\u0631\u06CC\u062F \u0622\u0646\u0644\u0627\u06CC\u0646 \u062A\u06A9\u0646\u0648\u0644\u0648\u0698\u06CC \u0628\u0647 \u0633\u0627\u062F\u06AF\u06CC \u0648 \u0627\u0637\u0645\u06CC\u0646\u0627\u0646 \u062E\u0631\u06CC\u062F \u062D\u0636\u0648\u0631\u06CC \u0628\u0627\u0634\u062F.",
    whyBuyTitle: "\u0686\u0631\u0627 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0627\u0632 \u0622\u0648\u0627\u062A\u06A9 \u062E\u0631\u06CC\u062F \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F\u061F",
    reasons: [
      {
        id: "r-1",
        title: "\u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A \u0648 \u0631\u062C\u06CC\u0633\u062A\u0631\u06CC \u0631\u0633\u0645\u06CC",
        description: "\u062A\u0645\u0627\u0645 \u0645\u0648\u0628\u0627\u06CC\u0644\u200C\u0647\u0627 \u0648 \u06AF\u062C\u062A\u200C\u0647\u0627 \u0628\u0647 \u0635\u0648\u0631\u062A \u067E\u0644\u0645\u067E \u0634\u0631\u06A9\u062A\u06CC \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u06A9\u062F \u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u0647\u0645\u062A\u0627 \u0648 \u0641\u0627\u06A9\u062A\u0648\u0631 \u0631\u0633\u0645\u06CC \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."
      },
      {
        id: "r-2",
        title: "\u0627\u0631\u0633\u0627\u0644 \u0627\u06A9\u0633\u067E\u0631\u0633 \u0647\u0645\u0627\u0646\u200C\u0631\u0648\u0632 \u0648 \u0628\u06CC\u0645\u0647 \u06A9\u0627\u0644\u0627",
        description: "\u062A\u062D\u0648\u06CC\u0644 \u0632\u06CC\u0631 \u06F3 \u0633\u0627\u0639\u062A \u062F\u0631 \u062A\u0647\u0631\u0627\u0646 \u0648 \u0627\u0631\u0633\u0627\u0644 \u06F2\u06F4 \u062A\u0627 \u06F4\u06F8 \u0633\u0627\u0639\u062A\u0647 \u0628\u06CC\u0645\u0647\u200C\u0634\u062F\u0647 \u0628\u0647 \u0633\u0631\u0627\u0633\u0631 \u0627\u06CC\u0631\u0627\u0646 \u0628\u0627 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0627\u06CC\u0645\u0646."
      },
      {
        id: "r-3",
        title: "\u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0642\u062F\u06CC \u0628\u0627 \u062A\u062E\u0641\u06CC\u0641 \u06CC\u0627 \u06F4 \u0642\u0633\u0637 \u0627\u0633\u0646\u067E\u200C\u067E\u06CC",
        description: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0622\u0632\u0627\u062F\u0627\u0646\u0647 \u0645\u06CC\u0627\u0646 \u062E\u0631\u06CC\u062F \u0646\u0642\u062F\u06CC \u0628\u0627 \u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u06CC\u0627 \u062E\u0631\u06CC\u062F \u0627\u0642\u0633\u0627\u0637\u06CC \u0628\u062F\u0648\u0646 \u0636\u0627\u0645\u0646 \u0627\u0632 \u0637\u0631\u06CC\u0642 \u0627\u0633\u0646\u067E\u200C\u067E\u06CC."
      },
      {
        id: "r-4",
        title: "\u06F7 \u0631\u0648\u0632 \u0636\u0645\u0627\u0646\u062A \u0628\u0627\u0632\u06AF\u0634\u062A \u0648 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0648\u0627\u0642\u0639\u06CC",
        description: "\u062F\u0631 \u0635\u0648\u0631\u062A \u0647\u0631\u06AF\u0648\u0646\u0647 \u0645\u063A\u0627\u06CC\u0631\u062A \u0641\u0646\u06CC \u06CC\u0627 \u0638\u0627\u0647\u0631\u06CC\u060C \u062A\u0627 \u06F7 \u0631\u0648\u0632 \u0628\u062F\u0648\u0646 \u0642\u06CC\u062F\u0648\u0634\u0631\u0637 \u0627\u0645\u06A9\u0627\u0646 \u062A\u0639\u0648\u06CC\u0636 \u06CC\u0627 \u0628\u0627\u0632\u06AF\u0634\u062A \u06A9\u0627\u0645\u0644 \u0648\u062C\u0647 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F."
      }
    ]
  },
  footer: {
    aboutText: "\u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u062A\u062E\u0635\u0635\u06CC \u0622\u0648\u0627\u062A\u06A9\u060C \u0645\u0631\u062C\u0639 \u062E\u0631\u06CC\u062F \u0645\u0637\u0645\u0626\u0646 \u0645\u0648\u0628\u0627\u06CC\u0644\u060C \u0644\u067E\u200C\u062A\u0627\u067E\u060C \u0647\u0646\u062F\u0632\u0641\u0631\u06CC \u0648 \u06AF\u062C\u062A\u200C\u0647\u0627\u06CC \u0647\u0648\u0634\u0645\u0646\u062F \u067E\u0631\u0686\u0645\u062F\u0627\u0631 \u0628\u0627 \u0636\u0645\u0627\u0646\u062A \u0627\u0635\u0627\u0644\u062A \u0648 \u0627\u0631\u0633\u0627\u0644 \u0633\u0631\u06CC\u0639 \u0628\u0647 \u0633\u0631\u0627\u0633\u0631 \u0627\u06CC\u0631\u0627\u0646.",
    address: "\u062A\u0647\u0631\u0627\u0646\u060C \u062E\u06CC\u0627\u0628\u0627\u0646 \u0648\u0644\u06CC\u0639\u0635\u0631\u060C \u0628\u0631\u062C \u0641\u0646\u0627\u0648\u0631\u06CC \u0622\u0648\u0627\u060C \u0637\u0628\u0642\u0647 \u06F4\u060C \u0648\u0627\u062D\u062F \u06F4\u06F0\u06F2",
    supportPhone: "02191014500",
    copyrightText: "\u062A\u0645\u0627\u0645\u06CC \u062D\u0642\u0648\u0642 \u0645\u0627\u062F\u06CC \u0648 \u0645\u0639\u0646\u0648\u06CC \u0628\u0631\u0627\u06CC \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0622\u0648\u0627\u062A\u06A9 \u0645\u062D\u0641\u0648\u0638 \u0627\u0633\u062A.",
    enamadCode: "ENAMAD-4058192",
    zarinpalMerchantTitle: "\u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u0627\u0645\u0646 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644",
    snappPayTitle: "\u0637\u0631\u0641 \u0642\u0631\u0627\u0631\u062F\u0627\u062F \u0631\u0633\u0645\u06CC \u0627\u0633\u0646\u067E\u200C\u067E\u06CC",
    socials: {
      instagram: "https://instagram.com/avatech.store",
      telegram: "https://t.me/avatech_store",
      aparat: "https://aparat.com/avatech",
      twitter: "https://x.com/avatech_ir",
      linkedin: "https://linkedin.com/company/avatech-ir"
    }
  },
  appearance: structuredClone(DEFAULT_APPEARANCE)
};
var DEFAULT_INTEGRATIONS = {
  zarinpal: {
    enabled: true,
    mode: "sandbox",
    callbackUrl: "/api/payments/verify"
  },
  snapppay: {
    enabled: true,
    mode: "sandbox",
    installmentCount: 4,
    commissionNotice: SNAPP_PAY_COMMISSION_NOTICE
  },
  torob: {
    enabled: true,
    feedPath: "/api/torob/products",
    includeOutOfStock: false
  },
  sms: {
    enabled: true,
    provider: "kavenegar",
    senderNumber: "2000500666",
    otpTemplate: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0631\u0648\u062F \u0628\u0647 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u0622\u0648\u0627\u062A\u06A9: {code}",
    orderPaidTemplate: "{name} \u0639\u0632\u06CC\u0632\u060C \u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 {orderNumber} \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0633\u0641\u0627\u0631\u0634 \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F. \u0633\u067E\u0627\u0633 \u0627\u0632 \u062E\u0631\u06CC\u062F \u0634\u0645\u0627 \u062F\u0631 \u0622\u0648\u0627\u062A\u06A9.",
    sendOnlyOnVerifiedPayment: true
  }
};
var DEFAULT_SMS_LOGS = [
  {
    id: "sms-1",
    phone: "09121112233",
    type: "order_confirmed",
    message: "\u0622\u0631\u0634 \u06A9\u0627\u0645\u0631\u0627\u0646\u06CC \u0639\u0632\u06CC\u0632\u060C \u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 AVA-140503 \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0633\u0641\u0627\u0631\u0634 \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F.",
    mode: "sandbox",
    orderNumber: "AVA-140503",
    createdAt: "2026-11-23T15:10:05.000Z"
  },
  {
    id: "sms-2",
    phone: "09124445566",
    type: "order_confirmed",
    message: "\u0645\u0647\u0633\u0627 \u0634\u0631\u06CC\u0641\u06CC \u0639\u0632\u06CC\u0632\u060C \u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 AVA-140504 \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0633\u0641\u0627\u0631\u0634 \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F.",
    mode: "sandbox",
    orderNumber: "AVA-140504",
    createdAt: "2026-11-26T13:20:06.000Z"
  }
];

// server/store.ts
var { Pool } = pg;
var DATA_DIR = path.resolve(process.cwd(), ".data");
var DATA_FILE = path.join(DATA_DIR, "store.json");
var SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16 ? process.env.SESSION_SECRET.trim() : crypto.createHash("sha256").update(
  process.env.DATABASE_URL || process.env.DB_PASSWORD || process.env.PGPASSWORD || process.env.ADMIN_PASSCODE || "avatech-local-session-secret-key"
).digest("hex");
var otpStore = /* @__PURE__ */ new Map();
var pgPool = null;
var syncInFlight = null;
var syncQueued = false;
var lastConnectAttemptAt = 0;
var initialBootPromise = null;
var currentDbStatus = {
  configured: false,
  connected: false,
  engine: "local-json",
  host: "database-62849d78-edc",
  port: 5432,
  database: "paasta",
  username: "paasta",
  tablesCount: 8
};
function createInitialDb() {
  return {
    products: structuredClone(DEFAULT_PRODUCTS),
    categories: structuredClone(DEFAULT_CATEGORIES),
    reviews: structuredClone(DEFAULT_REVIEWS),
    users: structuredClone(DEFAULT_USERS),
    orders: structuredClone(DEFAULT_ORDERS),
    coupons: structuredClone(DEFAULT_COUPONS),
    siteConfig: structuredClone(DEFAULT_SITE_CONFIG),
    storeSettings: structuredClone(DEFAULT_STORE_SETTINGS),
    integrations: structuredClone(DEFAULT_INTEGRATIONS),
    smsLogs: structuredClone(DEFAULT_SMS_LOGS),
    adminPasswordHash: hashSecret("Admin1224")
  };
}
var cachedDb = null;
function writeLocalJsonBackup() {
  if (!cachedDb) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cachedDb, null, 2), "utf-8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error("Failed to write local store backup:", err);
  }
}
function getDb() {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      const initial = createInitialDb();
      cachedDb = {
        products: Array.isArray(parsed.products) ? parsed.products : initial.products,
        categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : initial.categories,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : initial.reviews,
        users: Array.isArray(parsed.users) ? parsed.users : initial.users,
        orders: Array.isArray(parsed.orders) ? parsed.orders : initial.orders,
        coupons: Array.isArray(parsed.coupons) ? parsed.coupons : initial.coupons,
        siteConfig: parsed.siteConfig ? {
          ...initial.siteConfig,
          ...parsed.siteConfig,
          appearance: normalizeAppearance(parsed.siteConfig.appearance)
        } : initial.siteConfig,
        storeSettings: parsed.storeSettings ? { ...initial.storeSettings, ...parsed.storeSettings } : initial.storeSettings,
        integrations: parsed.integrations ? { ...initial.integrations, ...parsed.integrations } : initial.integrations,
        smsLogs: Array.isArray(parsed.smsLogs) ? parsed.smsLogs : initial.smsLogs,
        adminPasswordHash: typeof parsed.adminPasswordHash === "string" ? parsed.adminPasswordHash : null
      };
      return cachedDb;
    }
  } catch {
  }
  cachedDb = createInitialDb();
  writeLocalJsonBackup();
  return cachedDb;
}
async function ensurePostgresSchema(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS avatech_products (
      id TEXT PRIMARY KEY,
      sku TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT,
      original_price BIGINT NOT NULL DEFAULT 0,
      discount_percent INT NOT NULL DEFAULT 0,
      stock INT NOT NULL DEFAULT 0,
      published BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      payment_status TEXT NOT NULL,
      shipping_status TEXT NOT NULL,
      tracking_code TEXT,
      final_payable BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    ALTER TABLE avatech_orders ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash';
    ALTER TABLE avatech_orders ADD COLUMN IF NOT EXISTS tracking_code TEXT;

    CREATE TABLE IF NOT EXISTS avatech_users (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT,
      city TEXT,
      address TEXT,
      postal_code TEXT,
      role TEXT NOT NULL DEFAULT 'customer',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS city TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS address TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS postal_code TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

    CREATE TABLE IF NOT EXISTS avatech_reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      rating INT NOT NULL DEFAULT 5,
      approved BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_sms_logs (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      type TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_kv_config (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
async function syncCacheToPostgres(pool, db) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const productIds = db.products.map((p) => p.id);
    if (productIds.length > 0) {
      await client.query("DELETE FROM avatech_products WHERE NOT (id = ANY($1::text[]))", [
        productIds
      ]);
    } else {
      await client.query("DELETE FROM avatech_products");
    }
    for (const p of db.products) {
      await client.query(
        `INSERT INTO avatech_products
          (id, sku, title, category, brand, original_price, discount_percent, stock, published, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           sku = EXCLUDED.sku,
           title = EXCLUDED.title,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           original_price = EXCLUDED.original_price,
           discount_percent = EXCLUDED.discount_percent,
           stock = EXCLUDED.stock,
           published = EXCLUDED.published,
           data = EXCLUDED.data`,
        [
          p.id,
          p.sku ?? null,
          p.title,
          p.category,
          p.brand,
          p.originalPrice,
          p.discountPercent,
          p.stock,
          p.published !== false,
          p.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
          JSON.stringify(p)
        ]
      );
    }
    const categoryIds = db.categories.map((c) => c.id);
    if (categoryIds.length > 0) {
      await client.query("DELETE FROM avatech_categories WHERE NOT (id = ANY($1::text[]))", [
        categoryIds
      ]);
    } else {
      await client.query("DELETE FROM avatech_categories");
    }
    for (const c of db.categories) {
      await client.query(
        `INSERT INTO avatech_categories (id, name, slug, sort_order, active, data)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           slug = EXCLUDED.slug,
           sort_order = EXCLUDED.sort_order,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [c.id, c.name, c.slug, c.order, c.active !== false, JSON.stringify(c)]
      );
    }
    const orderIds = db.orders.map((o) => o.id);
    if (orderIds.length > 0) {
      await client.query("DELETE FROM avatech_orders WHERE NOT (id = ANY($1::text[]))", [orderIds]);
    } else {
      await client.query("DELETE FROM avatech_orders");
    }
    for (const o of db.orders) {
      await client.query(
        `INSERT INTO avatech_orders
          (id, order_number, customer_name, customer_phone, payment_method, payment_status, shipping_status, tracking_code, final_payable, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           order_number = EXCLUDED.order_number,
           customer_name = EXCLUDED.customer_name,
           customer_phone = EXCLUDED.customer_phone,
           payment_method = EXCLUDED.payment_method,
           payment_status = EXCLUDED.payment_status,
           shipping_status = EXCLUDED.shipping_status,
           tracking_code = EXCLUDED.tracking_code,
           final_payable = EXCLUDED.final_payable,
           data = EXCLUDED.data`,
        [
          o.id,
          o.orderNumber,
          o.customerName,
          o.customerPhone,
          o.paymentMethod,
          o.paymentStatus,
          o.shippingStatus,
          o.trackingCode || "",
          o.finalPayable,
          o.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
          JSON.stringify(o)
        ]
      );
    }
    const userIds = db.users.map((u) => u.id);
    if (userIds.length > 0) {
      await client.query("DELETE FROM avatech_users WHERE NOT (id = ANY($1::text[]))", [userIds]);
    } else {
      await client.query("DELETE FROM avatech_users");
    }
    for (const u of db.users) {
      await client.query(
        `INSERT INTO avatech_users
          (id, phone, full_name, email, city, address, postal_code, role, active, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           phone = EXCLUDED.phone,
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           city = EXCLUDED.city,
           address = EXCLUDED.address,
           postal_code = EXCLUDED.postal_code,
           role = EXCLUDED.role,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [
          u.id,
          u.phone,
          u.fullName,
          u.email || "",
          u.city || "",
          u.address || "",
          u.postalCode || "",
          u.role,
          u.active !== false,
          u.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
          JSON.stringify(u)
        ]
      );
    }
    const reviewIds = db.reviews.map((r) => r.id);
    if (reviewIds.length > 0) {
      await client.query("DELETE FROM avatech_reviews WHERE NOT (id = ANY($1::text[]))", [
        reviewIds
      ]);
    } else {
      await client.query("DELETE FROM avatech_reviews");
    }
    for (const r of db.reviews) {
      await client.query(
        `INSERT INTO avatech_reviews (id, product_id, user_name, rating, approved, data)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           product_id = EXCLUDED.product_id,
           user_name = EXCLUDED.user_name,
           rating = EXCLUDED.rating,
           approved = EXCLUDED.approved,
           data = EXCLUDED.data`,
        [r.id, r.productId, r.userName, r.rating, r.approved !== false, JSON.stringify(r)]
      );
    }
    const couponIds = db.coupons.map((c) => c.id);
    if (couponIds.length > 0) {
      await client.query("DELETE FROM avatech_coupons WHERE NOT (id = ANY($1::text[]))", [
        couponIds
      ]);
    } else {
      await client.query("DELETE FROM avatech_coupons");
    }
    for (const c of db.coupons) {
      await client.query(
        `INSERT INTO avatech_coupons (id, code, active, data)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           code = EXCLUDED.code,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [c.id, c.code, c.active !== false, JSON.stringify(c)]
      );
    }
    const smsIds = db.smsLogs.map((s) => s.id);
    if (smsIds.length > 0) {
      await client.query("DELETE FROM avatech_sms_logs WHERE NOT (id = ANY($1::text[]))", [smsIds]);
    } else {
      await client.query("DELETE FROM avatech_sms_logs");
    }
    for (const s of db.smsLogs) {
      await client.query(
        `INSERT INTO avatech_sms_logs (id, phone, type, created_at, data)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           phone = EXCLUDED.phone,
           type = EXCLUDED.type,
           data = EXCLUDED.data`,
        [s.id, s.phone, s.type, s.createdAt || (/* @__PURE__ */ new Date()).toISOString(), JSON.stringify(s)]
      );
    }
    const kvEntries = [
      ["siteConfig", db.siteConfig],
      ["storeSettings", db.storeSettings],
      ["integrations", db.integrations],
      ["adminPasswordHash", { hash: db.adminPasswordHash }]
    ];
    for (const [k, v] of kvEntries) {
      await client.query(
        `INSERT INTO avatech_kv_config (key, value, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_at = NOW()`,
        [k, JSON.stringify(v)]
      );
    }
    await client.query("COMMIT");
    currentDbStatus = {
      ...currentDbStatus,
      connected: true,
      engine: "postgresql-17",
      lastSyncedAt: (/* @__PURE__ */ new Date()).toISOString(),
      error: void 0
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    currentDbStatus = {
      ...currentDbStatus,
      error: err instanceof Error ? err.message : "\u062E\u0637\u0627 \u062F\u0631 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC PostgreSQL"
    };
    throw err;
  } finally {
    client.release();
  }
}
async function loadFromPostgres(pool) {
  const countRes = await pool.query(
    "SELECT COUNT(*)::text AS cnt FROM avatech_products"
  );
  const prodCount = Number(countRes.rows[0]?.cnt ?? 0);
  const kvRes = await pool.query(
    "SELECT key, value FROM avatech_kv_config"
  );
  if (prodCount === 0 && kvRes.rows.length === 0) {
    return false;
  }
  const initial = getDb();
  const [prodRows, catRows, ordRows, usrRows, revRows, cpRows, smsRows] = await Promise.all([
    pool.query(
      "SELECT data FROM avatech_products ORDER BY created_at DESC"
    ),
    pool.query(
      "SELECT data FROM avatech_categories ORDER BY sort_order ASC"
    ),
    pool.query(
      "SELECT data FROM avatech_orders ORDER BY created_at DESC"
    ),
    pool.query(
      "SELECT data FROM avatech_users ORDER BY created_at DESC"
    ),
    pool.query("SELECT data FROM avatech_reviews"),
    pool.query("SELECT data FROM avatech_coupons"),
    pool.query(
      "SELECT data FROM avatech_sms_logs ORDER BY created_at DESC LIMIT 60"
    )
  ]);
  const kvMap = /* @__PURE__ */ new Map();
  for (const row of kvRes.rows) {
    kvMap.set(row.key, row.value);
  }
  const loadedSiteConfig = kvMap.get("siteConfig");
  const loadedStoreSettings = kvMap.get("storeSettings");
  const loadedIntegrations = kvMap.get("integrations");
  const loadedAdminHash = kvMap.get("adminPasswordHash");
  cachedDb = {
    products: prodRows.rows.length > 0 ? prodRows.rows.map((r) => r.data) : initial.products,
    categories: catRows.rows.length > 0 ? catRows.rows.map((r) => r.data) : initial.categories,
    orders: ordRows.rows.length > 0 ? ordRows.rows.map((r) => r.data) : initial.orders,
    users: usrRows.rows.length > 0 ? usrRows.rows.map((r) => r.data) : initial.users,
    reviews: revRows.rows.length > 0 ? revRows.rows.map((r) => r.data) : initial.reviews,
    coupons: cpRows.rows.length > 0 ? cpRows.rows.map((r) => r.data) : initial.coupons,
    smsLogs: smsRows.rows.length > 0 ? smsRows.rows.map((r) => r.data) : initial.smsLogs,
    siteConfig: loadedSiteConfig ? {
      ...initial.siteConfig,
      ...loadedSiteConfig,
      appearance: normalizeAppearance(loadedSiteConfig.appearance)
    } : initial.siteConfig,
    storeSettings: loadedStoreSettings ? { ...initial.storeSettings, ...loadedStoreSettings } : initial.storeSettings,
    integrations: loadedIntegrations ? { ...initial.integrations, ...loadedIntegrations } : initial.integrations,
    adminPasswordHash: typeof loadedAdminHash?.hash === "string" ? loadedAdminHash.hash : initial.adminPasswordHash
  };
  writeLocalJsonBackup();
  return true;
}
function schedulePostgresSync() {
  if (!pgPool || !cachedDb || !currentDbStatus.connected) {
    return Promise.resolve();
  }
  if (syncInFlight) {
    syncQueued = true;
    return syncInFlight;
  }
  const pool = pgPool;
  const snapshot = cachedDb;
  syncInFlight = syncCacheToPostgres(pool, snapshot).catch((err) => {
    console.error("PostgreSQL sync error:", err);
  }).finally(() => {
    syncInFlight = null;
    if (syncQueued) {
      syncQueued = false;
      void schedulePostgresSync();
    }
  });
  return syncInFlight;
}
async function createAndVerifyPool(parsed, useSsl) {
  const pool = new Pool({
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    user: parsed.username,
    password: parsed.password,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 3500,
    max: 10
  });
  try {
    const versionRes = await pool.query("SELECT version() AS version");
    return {
      pool,
      version: versionRes.rows[0]?.version ?? "PostgreSQL 17"
    };
  } catch (err) {
    await pool.end().catch(() => {
    });
    throw err;
  }
}
async function initDb() {
  const db = getDb();
  const parsed = parsePostgresConnectionSummary(process.env);
  lastConnectAttemptAt = Date.now();
  currentDbStatus = {
    configured: parsed.configured,
    connected: false,
    engine: "local-json",
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    username: parsed.username,
    tablesCount: 8
  };
  if (!parsed.configured) {
    return currentDbStatus;
  }
  try {
    if (pgPool) {
      await pgPool.end().catch(() => {
      });
      pgPool = null;
    }
    const preferSsl = parsed.sslMode === "require";
    let connected;
    try {
      connected = await createAndVerifyPool(parsed, preferSsl);
    } catch {
      connected = await createAndVerifyPool(parsed, !preferSsl);
    }
    pgPool = connected.pool;
    await ensurePostgresSchema(pgPool);
    const hadData = await loadFromPostgres(pgPool);
    if (!hadData) {
      await syncCacheToPostgres(pgPool, db);
    }
    currentDbStatus = {
      configured: true,
      connected: true,
      engine: "postgresql-17",
      host: parsed.host,
      port: parsed.port,
      database: parsed.database,
      username: parsed.username,
      serverVersion: connected.version.split(",")[0] || "PostgreSQL 17",
      lastSyncedAt: (/* @__PURE__ */ new Date()).toISOString(),
      tablesCount: 8
    };
    console.log(
      `[AvaTech DB] Connected to PostgreSQL (${parsed.host}:${parsed.port}/${parsed.database})`
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "\u0639\u062F\u0645 \u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u0647\u0627\u0633\u062A \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633";
    currentDbStatus = {
      ...currentDbStatus,
      connected: false,
      engine: "local-json",
      error: errMsg
    };
    console.warn(
      `[AvaTech DB] PostgreSQL host (${parsed.host}:${parsed.port}) unreachable in this network (${errMsg}). Running with local JSON store fallback.`
    );
  }
  return currentDbStatus;
}
function startBackgroundDbInit() {
  if (!initialBootPromise) {
    initialBootPromise = initDb();
  }
  return initialBootPromise;
}
async function ensureDbReady() {
  if (initialBootPromise) {
    await initialBootPromise.catch(() => {
    });
  }
  if (currentDbStatus.configured && !currentDbStatus.connected && Date.now() - lastConnectAttemptAt > 5e3) {
    await initDb().catch(() => {
    });
  }
}
function getDatabaseStatus() {
  return currentDbStatus;
}
async function testPostgresConnection() {
  const status = await initDb();
  const db = getDb();
  if (status.connected && pgPool) {
    await syncCacheToPostgres(pgPool, db);
    const refreshed = getDatabaseStatus();
    return {
      ok: true,
      status: refreshed,
      statusText: `\u0627\u062A\u0635\u0627\u0644 \u0632\u0646\u062F\u0647 \u0628\u0647 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 PostgreSQL 17 (${refreshed.host}:${refreshed.port}/${refreshed.database}) \u0628\u0631\u0642\u0631\u0627\u0631 \u0627\u0633\u062A \u0648 \u06F8 \u062C\u062F\u0648\u0644 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647\u06CC (${db.products.length} \u0645\u062D\u0635\u0648\u0644\u060C ${db.categories.length} \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC\u060C ${db.orders.length} \u0633\u0641\u0627\u0631\u0634\u060C ${db.users.length} \u06A9\u0627\u0631\u0628\u0631) \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062F\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u062B\u0628\u062A \u0648 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u0634\u062F\u0646\u062F.`
    };
  }
  if (!status.configured) {
    return {
      ok: true,
      status,
      statusText: "\u062F\u0631 \u0645\u062D\u06CC\u0637 \u067E\u0627\u0633\u062A\u0627 \u06A9\u0644\u0648\u062F \u0645\u062A\u063A\u06CC\u0631\u0647\u0627\u06CC DATABASE_URL \u0648 DB_HOST/PGHOST \u0628\u0647 \u0635\u0648\u0631\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u062A\u0632\u0631\u06CC\u0642 \u0634\u062F\u0647 \u0648 \u0628\u0647 database-62849d78-edc:5432/paasta \u0645\u062A\u0635\u0644 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."
    };
  }
  return {
    ok: false,
    status,
    statusText: `\u0645\u062A\u063A\u06CC\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u062A\u0646\u0638\u06CC\u0645 \u0634\u062F\u0647 (${status.host}:${status.port}/${status.database}) \u0627\u0645\u0627 \u0647\u0627\u0633\u062A \u062E\u0635\u0648\u0635\u06CC \u062F\u0627\u062E\u0644 \u0634\u0628\u06A9\u0647 \u067E\u0627\u0633\u062A\u0627 \u06A9\u0644\u0648\u062F \u0627\u0632 \u0628\u06CC\u0631\u0648\u0646 \u0642\u0627\u0628\u0644 \u062F\u0633\u062A\u0631\u0633\u06CC \u0646\u06CC\u0633\u062A (${status.error || "Timeout"}). \u062F\u0631 \u062F\u0627\u062E\u0644 \u067E\u0627\u0633\u062A\u0627 \u06A9\u0644\u0648\u062F \u0627\u062A\u0635\u0627\u0644 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0628\u0631\u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F.`
  };
}
function persistDb() {
  if (!cachedDb) return;
  writeLocalJsonBackup();
  void schedulePostgresSync();
}
async function persistDbNow() {
  if (!cachedDb) return;
  writeLocalJsonBackup();
  await ensureDbReady();
  await schedulePostgresSync();
}
function getServerAdminSecretFromEnv() {
  const explicit = process.env.ADMIN_PASSCODE?.trim();
  if (explicit) return explicit;
  const parsed = parsePostgresConnectionSummary(process.env);
  if (parsed.password && parsed.password.trim().length >= 6) {
    return parsed.password.trim();
  }
  return null;
}
function hashSecret(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifySecret(plain, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}
function signSessionToken(payload, ttlHours = 24) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 60 * 60 * 1e3
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8"));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
function createOtpForPhone(phone) {
  const code = String(crypto.randomInt(1e5, 999999));
  const codeHash = crypto.createHmac("sha256", SESSION_SECRET).update(`${phone}:${code}`).digest("hex");
  otpStore.set(phone, {
    phone,
    codeHash,
    expiresAt: Date.now() + 5 * 60 * 1e3,
    attempts: 0
  });
  return { code, expiresInSeconds: 300 };
}
function verifyOtpForPhone(phone, code) {
  const rec = otpStore.get(phone);
  if (!rec) {
    return { ok: false, error: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u06CC\u0627 \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
  }
  if (Date.now() > rec.expiresAt) {
    otpStore.delete(phone);
    return { ok: false, error: "\u0645\u0647\u0644\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A." };
  }
  if (rec.attempts >= 5) {
    otpStore.delete(phone);
    return { ok: false, error: "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0645\u062C\u062F\u062F\u0627\u064B \u06A9\u062F \u0628\u06AF\u06CC\u0631\u06CC\u062F." };
  }
  rec.attempts += 1;
  const candidateHash = crypto.createHmac("sha256", SESSION_SECRET).update(`${phone}:${code.trim()}`).digest("hex");
  const a = Buffer.from(rec.codeHash, "hex");
  const b = Buffer.from(candidateHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0627\u0631\u062F \u0634\u062F\u0647 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." };
  }
  otpStore.delete(phone);
  return { ok: true };
}
function sanitizeUser(user) {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}
function isSafeMediaUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/src/assets/") || trimmed.startsWith("/assets/")) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 35e5) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function getEnvIntegrationFlags() {
  const parsedPg = parsePostgresConnectionSummary(process.env);
  return {
    zarinpal: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim()),
    snapppay: Boolean(
      process.env.SNAPPPAY_CLIENT_ID?.trim() && process.env.SNAPPPAY_CLIENT_SECRET?.trim()
    ),
    torob: Boolean(process.env.TOROB_API_TOKEN?.trim()),
    sms: Boolean(process.env.SMS_API_KEY?.trim()),
    postgres: parsedPg.configured
  };
}
function recordSmsDispatch(entry) {
  const db = getDb();
  const smsLive = Boolean(process.env.SMS_API_KEY?.trim());
  const fullEntry = {
    ...entry,
    id: `sms-${Date.now()}-${crypto.randomInt(100, 999)}`,
    mode: smsLive ? "live" : "sandbox",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.smsLogs = [fullEntry, ...db.smsLogs].slice(0, 60);
  persistDb();
  return fullEntry;
}

// server.ts
dotenv.config();
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
function attachOptionalSession(req, _res, next) {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (verified) {
    req.session = verified;
  }
  next();
}
function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: "\u0628\u0631\u0627\u06CC \u0627\u0646\u062C\u0627\u0645 \u0627\u06CC\u0646 \u0639\u0645\u0644\u06CC\u0627\u062A \u0644\u0637\u0641\u0627\u064B \u0648\u0627\u0631\u062F \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062E\u0648\u062F \u0634\u0648\u06CC\u062F." });
    return;
  }
  req.session = verified;
  next();
}
function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified || verified.role !== "admin") {
    res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u0645\u062F\u06CC\u0631\u06CC\u062A \u0627\u062D\u0631\u0627\u0632 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
    return;
  }
  req.session = verified;
  next();
}
function isEnvAdminConfigured() {
  return Boolean(getServerAdminSecretFromEnv());
}
function safeCompareStrings(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto2.timingSafeEqual(bufA, bufB);
}
var adminLoginRateLimit = /* @__PURE__ */ new Map();
function getClientIpKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown-ip";
}
function checkAdminRateLimit(req) {
  const key = getClientIpKey(req);
  const rec = adminLoginRateLimit.get(key);
  if (!rec) return { allowed: true };
  if (rec.lockedUntil > Date.now()) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((rec.lockedUntil - Date.now()) / 1e3)
    };
  }
  if (rec.lockedUntil !== 0 && rec.lockedUntil <= Date.now()) {
    adminLoginRateLimit.delete(key);
  }
  return { allowed: true };
}
function recordAdminLoginFailure(req) {
  const key = getClientIpKey(req);
  const rec = adminLoginRateLimit.get(key) ?? { failures: 0, lockedUntil: 0 };
  rec.failures += 1;
  if (rec.failures >= 5) {
    rec.lockedUntil = Date.now() + 10 * 60 * 1e3;
  }
  adminLoginRateLimit.set(key, rec);
}
function clearAdminLoginFailures(req) {
  adminLoginRateLimit.delete(getClientIpKey(req));
}
async function startServer() {
  getDb();
  void startBackgroundDbInit();
  const app = express();
  app.use(express.json({ limit: "8mb" }));
  const router = express.Router();
  router.use(async (_req, _res, next) => {
    await ensureDbReady();
    next();
  });
  router.get("/health", (_req, res) => {
    const status = getDatabaseStatus();
    res.json({
      ok: true,
      engine: status.engine,
      postgresConnected: status.connected,
      postgresConfigured: status.configured,
      host: status.host,
      database: status.database
    });
  });
  router.get("/bootstrap", attachOptionalSession, (req, res) => {
    const db = getDb();
    const envFlags = getEnvIntegrationFlags();
    let currentUser = null;
    if (req.session && req.session.role === "customer") {
      const found = db.users.find((u) => u.id === req.session?.sub);
      if (found && found.active) {
        currentUser = sanitizeUser(found);
      }
    }
    res.json({
      products: db.products.filter((p) => p.published !== false),
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      reviews: db.reviews.filter((r) => r.approved !== false),
      siteConfig: db.siteConfig,
      storeSettings: db.storeSettings,
      publicIntegrations: {
        zarinpalEnabled: db.integrations.zarinpal.enabled,
        snappPayEnabled: db.integrations.snapppay.enabled,
        snappPayInstallmentCount: db.integrations.snapppay.installmentCount,
        snappPayCommissionNotice: db.integrations.snapppay.commissionNotice,
        smsEnabled: db.integrations.sms.enabled,
        smsSandboxMode: !envFlags.sms,
        torobEnabled: db.integrations.torob.enabled,
        torobFeedPath: db.integrations.torob.feedPath
      },
      user: currentUser
    });
  });
  router.get("/torob/products", (req, res) => {
    const db = getDb();
    if (!db.integrations.torob.enabled) {
      res.status(503).json({ error: "\u0633\u0631\u0648\u06CC\u0633 API \u062A\u0631\u0628 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A." });
      return;
    }
    const host = req.headers.host || "localhost:3000";
    const protocol = req.headers["x-forwarded-proto"] || "http";
    const baseUrl = `${protocol}://${host}`;
    const list = db.products.filter((p) => db.integrations.torob.includeOutOfStock || p.stock > 0).map((p) => {
      const pricing = calculateProductDiscount(p.originalPrice, p.discountPercent);
      return {
        product_id: p.id,
        title: p.title,
        page_url: `${baseUrl}/?view=product&id=${encodeURIComponent(p.id)}`,
        price: pricing.discountedPrice,
        old_price: p.originalPrice,
        availability: p.stock > 0 ? "instock" : "outofstock",
        image_link: p.images[0] ? `${baseUrl}${p.images[0]}` : "",
        category_name: p.category,
        short_desc: p.shortDescription
      };
    });
    res.json({
      count: list.length,
      max_pages: 1,
      products: list
    });
  });
  router.post("/auth/request-otp", (req, res) => {
    const rawPhone = String(req.body?.phone ?? "");
    const phone = normalizeDigitsToEnglish(rawPhone).replace(/[\s-]/g, "");
    if (!validateIranianPhone(phone)) {
      res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (\u0645\u062B\u0627\u0644: 09123456789)." });
      return;
    }
    const db = getDb();
    const { code, expiresInSeconds } = createOtpForPhone(phone);
    const message = db.integrations.sms.otpTemplate.replace("{code}", code);
    const envFlags = getEnvIntegrationFlags();
    recordSmsDispatch({
      phone,
      type: "otp",
      message: envFlags.sms ? "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0631\u0648\u062F \u0628\u0647 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0627\u0631\u0633\u0627\u0644 \u0634\u062F." : message
    });
    res.json({
      ok: true,
      phone,
      expiresInSeconds,
      mode: envFlags.sms ? "live" : "sandbox",
      // Only return sandbox preview code when no live SMS_API_KEY secret is configured
      ...envFlags.sms ? {} : { sandboxCode: code }
    });
  });
  router.post("/auth/verify-otp", async (req, res) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? "")).replace(/[\s-]/g, "");
    const code = normalizeDigitsToEnglish(String(req.body?.code ?? "")).trim();
    const fullNameInput = String(req.body?.fullName ?? "").trim();
    if (!validateIranianPhone(phone) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u06CC\u0627 \u06A9\u062F \u06F6 \u0631\u0642\u0645\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      return;
    }
    const check = verifyOtpForPhone(phone, code);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const db = getDb();
    let user = db.users.find((u) => u.phone === phone);
    if (!user) {
      user = {
        id: `user-${Date.now()}-${crypto2.randomInt(100, 999)}`,
        fullName: fullNameInput || `\u06A9\u0627\u0631\u0628\u0631 ${phone.slice(-4)}`,
        phone,
        email: "",
        city: "\u062A\u0647\u0631\u0627\u0646",
        address: "",
        postalCode: "",
        role: "customer",
        active: true,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.users.unshift(user);
      await persistDbNow();
    } else if (!user.active) {
      res.status(403).json({ error: "\u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0634\u0645\u0627 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631\u06CC\u062A \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A." });
      return;
    } else if (fullNameInput && user.fullName.startsWith("\u06A9\u0627\u0631\u0628\u0631 ")) {
      user.fullName = fullNameInput;
      await persistDbNow();
    }
    const token = signSessionToken({ sub: user.id, role: "customer", phone: user.phone }, 48);
    res.json({ token, user: sanitizeUser(user) });
  });
  router.post("/auth/register-password", async (req, res) => {
    const fullName = String(req.body?.fullName ?? "").trim();
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? "")).replace(/[\s-]/g, "");
    const password = String(req.body?.password ?? "");
    if (fullName.length < 2) {
      res.status(400).json({ error: "\u0644\u0637\u0641\u0627\u064B \u0646\u0627\u0645 \u0648 \u0646\u0627\u0645 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u062E\u0648\u062F \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F." });
      return;
    }
    if (!validateIranianPhone(phone)) {
      res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F6 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      return;
    }
    const db = getDb();
    if (db.users.some((u) => u.phone === phone)) {
      res.status(409).json({ error: "\u0627\u06CC\u0646 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A. \u0627\u0632 \u0628\u062E\u0634 \u0648\u0631\u0648\u062F \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F." });
      return;
    }
    const emailInput = String(req.body?.email ?? "").trim().toLowerCase();
    const isAdminEmail = emailInput === "vosez17@gmail.com";
    const newUser = {
      id: `user-${Date.now()}-${crypto2.randomInt(100, 999)}`,
      fullName,
      phone,
      email: emailInput,
      city: "\u062A\u0647\u0631\u0627\u0646",
      address: "",
      postalCode: "",
      role: isAdminEmail ? "admin" : "customer",
      active: true,
      passwordHash: hashSecret(password),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.users.unshift(newUser);
    await persistDbNow();
    const token = signSessionToken({ sub: newUser.id, role: newUser.role, phone: newUser.phone }, 48);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });
  router.post("/auth/login-password", async (req, res) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? "")).replace(/[\s-]/g, "");
    const password = String(req.body?.password ?? "");
    if (!validateIranianPhone(phone) || !password) {
      res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.phone === phone);
    if (!user || !user.passwordHash || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A." });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: "\u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A." });
      return;
    }
    const isAdmin = user.email.toLowerCase() === "vosez17@gmail.com" || user.role === "admin";
    if (isAdmin && user.role !== "admin") {
      user.role = "admin";
      await persistDbNow();
    }
    const token = signSessionToken({ sub: user.id, role: isAdmin ? "admin" : "customer", phone: user.phone }, 48);
    res.json({ token, user: sanitizeUser(user) });
  });
  router.get("/auth/me", requireAuth, (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });
  router.patch("/auth/profile", requireAuth, async (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    const fullName = String(req.body?.fullName ?? user.fullName).trim();
    const email = String(req.body?.email ?? user.email).trim();
    const city = String(req.body?.city ?? user.city).trim();
    const address = String(req.body?.address ?? user.address).trim();
    const postalCode = normalizeDigitsToEnglish(String(req.body?.postalCode ?? user.postalCode)).trim();
    if (fullName.length < 2) {
      res.status(400).json({ error: "\u0646\u0627\u0645 \u06A9\u0627\u0645\u0644 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F2 \u062D\u0631\u0641 \u0628\u0627\u0634\u062F." });
      return;
    }
    if (postalCode && !validatePostalCode(postalCode)) {
      res.status(400).json({ error: "\u06A9\u062F \u067E\u0633\u062A\u06CC \u0628\u0627\u06CC\u062F \u062F\u0642\u06CC\u0642\u0627\u064B \u06F1\u06F0 \u0631\u0642\u0645 \u0628\u0627\u0634\u062F." });
      return;
    }
    user.fullName = fullName;
    user.email = email;
    user.city = city;
    user.address = address;
    user.postalCode = postalCode;
    await persistDbNow();
    res.json({ user: sanitizeUser(user) });
  });
  router.post("/products/:id/reviews", requireAuth, async (req, res) => {
    const db = getDb();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: "\u0645\u062D\u0635\u0648\u0644 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(401).json({ error: "\u0628\u0631\u0627\u06CC \u062B\u0628\u062A \u0646\u0638\u0631 \u0627\u0628\u062A\u062F\u0627 \u0648\u0627\u0631\u062F \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062E\u0648\u062F \u0634\u0648\u06CC\u062F." });
      return;
    }
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment ?? "").trim();
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: "\u0627\u0645\u062A\u06CC\u0627\u0632 \u0628\u0627\u06CC\u062F \u0639\u062F\u062F\u06CC \u0628\u06CC\u0646 \u06F1 \u062A\u0627 \u06F5 \u0628\u0627\u0634\u062F." });
      return;
    }
    if (comment.length < 5 || comment.length > 800) {
      res.status(400).json({ error: "\u0645\u062A\u0646 \u0646\u0638\u0631 \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F5 \u062A\u0627 \u06F8\u06F0\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      return;
    }
    const review = {
      id: `rev-${Date.now()}-${crypto2.randomInt(100, 999)}`,
      productId: product.id,
      userId: user.id,
      userName: user.fullName,
      rating: Math.round(rating),
      comment,
      approved: db.storeSettings.autoApproveReviews !== false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.reviews.unshift(review);
    await persistDbNow();
    res.status(201).json({ review });
  });
  router.post("/coupons/validate", (req, res) => {
    const code = String(req.body?.code ?? "").trim().toUpperCase();
    const paymentMethod = req.body?.paymentMethod === "snapppay" ? "snapppay" : "cash";
    const eligibleSubtotal = Number(req.body?.subtotal ?? 0);
    if (paymentMethod === "snapppay") {
      res.status(400).json({
        valid: false,
        error: "\u062F\u0631 \u067E\u0631\u062F\u0627\u062E\u062A \u0642\u0633\u0637\u06CC \u0627\u0633\u0646\u067E\u200C\u067E\u06CC \u0627\u0645\u06A9\u0627\u0646 \u0627\u0639\u0645\u0627\u0644 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F."
      });
      return;
    }
    const db = getDb();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
    const check = validateCouponForAmount(coupon, eligibleSubtotal);
    if (!check.valid || !coupon) {
      res.status(400).json({ valid: false, error: check.reason || "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      return;
    }
    res.json({
      valid: true,
      coupon,
      discountAmount: check.discountAmount
    });
  });
  router.post(
    "/payments/initiate",
    attachOptionalSession,
    async (req, res) => {
      const db = getDb();
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const paymentMethod = req.body?.paymentMethod === "snapppay" ? "snapppay" : "cash";
      const couponCode = String(req.body?.couponCode ?? "").trim().toUpperCase();
      const addr = req.body?.shippingAddress ?? {};
      const fullName = String(addr.fullName ?? "").trim();
      const phone = normalizeDigitsToEnglish(String(addr.phone ?? "")).replace(/[\s-]/g, "");
      const city = String(addr.city ?? "").trim();
      const address = String(addr.address ?? "").trim();
      const postalCode = normalizeDigitsToEnglish(String(addr.postalCode ?? "")).replace(
        /[\s-]/g,
        ""
      );
      if (rawItems.length === 0) {
        res.status(400).json({ error: "\u0633\u0628\u062F \u062E\u0631\u06CC\u062F \u0634\u0645\u0627 \u062E\u0627\u0644\u06CC \u0627\u0633\u062A." });
        return;
      }
      if (fullName.length < 2 || !validateIranianPhone(phone) || city.length < 2 || address.length < 8) {
        res.status(400).json({ error: "\u0644\u0637\u0641\u0627\u064B \u062A\u0645\u0627\u0645 \u0645\u0634\u062E\u0635\u0627\u062A \u06AF\u06CC\u0631\u0646\u062F\u0647\u060C \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u0622\u062F\u0631\u0633 \u062F\u0642\u06CC\u0642 \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F." });
        return;
      }
      if (!validatePostalCode(postalCode)) {
        res.status(400).json({ error: "\u06A9\u062F \u067E\u0633\u062A\u06CC \u0628\u0627\u06CC\u062F \u062F\u0642\u06CC\u0642\u0627\u064B \u06F1\u06F0 \u0631\u0642\u0645 \u0628\u0627\u0634\u062F." });
        return;
      }
      const orderItems = [];
      const cartForCalc = [];
      for (const item of rawItems) {
        const product = db.products.find((p) => p.id === item.productId);
        const qty = Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1)));
        if (!product) {
          res.status(400).json({ error: "\u06CC\u06A9\u06CC \u0627\u0632 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0633\u0628\u062F \u062E\u0631\u06CC\u062F \u062F\u06CC\u06AF\u0631 \u0645\u0648\u062C\u0648\u062F \u0646\u06CC\u0633\u062A." });
          return;
        }
        if (product.stock < qty) {
          res.status(400).json({ error: `\u0645\u0648\u062C\u0648\u062F\u06CC \u0645\u062D\u0635\u0648\u0644 \xAB${product.title}\xBB \u06A9\u0627\u0641\u06CC \u0646\u06CC\u0633\u062A.` });
          return;
        }
        const selectedColor = item.selectedColorId ? product.colors.find((c) => c.id === item.selectedColorId) : void 0;
        const selectedVariant = item.selectedSpecialVariantId ? product.specialVariants.find((v) => v.id === item.selectedSpecialVariantId) : void 0;
        const delta = selectedVariant?.priceDelta ?? 0;
        const pricing = getEffectiveItemPrice(
          product,
          paymentMethod,
          delta,
          db.integrations.snapppay.installmentCount
        );
        orderItems.push({
          productId: product.id,
          productTitle: product.title,
          productImage: product.images[0] ?? "",
          quantity: qty,
          selectedColorName: selectedColor?.name,
          selectedVariantLabel: selectedVariant?.label,
          paymentMethod,
          originalUnitPrice: pricing.originalUnitPrice,
          appliedUnitPrice: pricing.appliedUnitPrice,
          lineTotal: pricing.appliedUnitPrice * qty
        });
        cartForCalc.push({
          key: `${product.id}`,
          productId: product.id,
          quantity: qty,
          selectedColor,
          selectedSpecialVariant: selectedVariant,
          paymentMethod
        });
      }
      const coupon = paymentMethod === "cash" && couponCode ? db.coupons.find((c) => c.code.toUpperCase() === couponCode) : void 0;
      const totals = calculateCartTotals(
        cartForCalc,
        db.products,
        paymentMethod,
        coupon,
        db.integrations.snapppay.installmentCount
      );
      const orderNumber = `AVA-${140505 + db.orders.length}`;
      const order = {
        id: `ord-${Date.now()}-${crypto2.randomInt(100, 999)}`,
        orderNumber,
        userId: req.session?.role === "customer" ? req.session.sub : null,
        customerName: fullName,
        customerPhone: phone,
        shippingAddress: { fullName, phone, city, address, postalCode },
        items: orderItems,
        paymentMethod,
        paymentGateway: paymentMethod === "snapppay" ? "snapppay" : "zarinpal",
        paymentStatus: "pending",
        shippingStatus: "registered",
        trackingCode: "\u062F\u0631 \u0627\u0646\u062A\u0638\u0627\u0631 \u067E\u0631\u062F\u0627\u062E\u062A",
        refId: "",
        subtotalOriginal: totals.subtotalOriginal,
        productDiscountTotal: totals.productDiscountTotal,
        couponCode: totals.couponDiscount > 0 ? coupon?.code : void 0,
        couponDiscount: totals.couponDiscount,
        finalPayable: totals.finalPayable,
        ...paymentMethod === "snapppay" ? {
          installmentCount: db.integrations.snapppay.installmentCount,
          monthlyInstallment: totals.monthlyInstallment
        } : {},
        smsSent: false,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.orders.unshift(order);
      await persistDbNow();
      const authority = `${paymentMethod === "snapppay" ? "SP" : "ZP"}-${crypto2.randomBytes(6).toString("hex").toUpperCase()}`;
      res.status(201).json({
        order,
        gateway: {
          provider: order.paymentGateway,
          authority,
          amount: order.finalPayable,
          mode: order.paymentGateway === "snapppay" ? db.integrations.snapppay.mode : db.integrations.zarinpal.mode
        }
      });
    }
  );
  router.post("/payments/verify", async (req, res) => {
    const db = getDb();
    const orderId = String(req.body?.orderId ?? "");
    const outcome = req.body?.outcome === "success" ? "success" : "failed";
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: "\u0633\u0641\u0627\u0631\u0634 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    if (order.paymentStatus === "paid") {
      res.json({ order, verified: true });
      return;
    }
    if (outcome !== "success") {
      order.paymentStatus = "failed";
      order.shippingStatus = "cancelled";
      order.trackingCode = "\u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0627\u0645\u0648\u0641\u0642";
      order.smsSent = false;
      order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      await persistDbNow();
      res.json({
        order,
        verified: false,
        message: "\u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F \u06CC\u0627 \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0628\u0631 \u0644\u063A\u0648 \u0634\u062F. \u067E\u06CC\u0627\u0645\u06A9 \u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634 \u0627\u0631\u0633\u0627\u0644 \u0646\u06AF\u0631\u062F\u06CC\u062F."
      });
      return;
    }
    order.paymentStatus = "paid";
    order.shippingStatus = "processing";
    order.refId = `${order.paymentGateway === "snapppay" ? "SP" : "ZP"}-${crypto2.randomInt(
      1e7,
      99999999
    )}`;
    order.trackingCode = `AVA-TRK-${crypto2.randomInt(1e5, 999999)}`;
    order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.quantity);
      }
    }
    if (order.couponCode) {
      const cp = db.coupons.find((c) => c.code === order.couponCode);
      if (cp) cp.usageCount += 1;
    }
    if (db.integrations.sms.enabled) {
      const smsMsg = db.integrations.sms.orderPaidTemplate.replace("{name}", order.customerName).replace("{orderNumber}", order.orderNumber);
      order.smsSent = true;
      order.smsMessage = smsMsg;
      recordSmsDispatch({
        phone: order.customerPhone,
        type: "order_confirmed",
        message: smsMsg,
        orderNumber: order.orderNumber
      });
    }
    await persistDbNow();
    res.json({
      order,
      verified: true,
      message: "\u067E\u0631\u062F\u0627\u062E\u062A \u0634\u0645\u0627 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F \u0648 \u067E\u06CC\u0627\u0645\u06A9 \u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634 \u0628\u0647 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0634\u0645\u0627 \u0627\u0631\u0633\u0627\u0644 \u06AF\u0631\u062F\u06CC\u062F."
    });
  });
  router.get("/user/orders", requireAuth, (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    const orders = db.orders.filter(
      (o) => o.userId === user.id || o.customerPhone === user.phone
    );
    res.json({ orders });
  });
  router.get("/admin/auth-status", attachOptionalSession, (req, res) => {
    const db = getDb();
    res.json({
      envConfigured: isEnvAdminConfigured(),
      claimed: Boolean(db.adminPasswordHash),
      authenticated: req.session?.role === "admin"
    });
  });
  router.post("/admin/claim", async (req, res) => {
    const rate = checkAdminRateLimit(req);
    if (!rate.allowed) {
      res.status(429).json({
        error: `\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B ${rate.retryAfterSeconds} \u062B\u0627\u0646\u06CC\u0647 \u062F\u06CC\u06AF\u0631 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.`
      });
      return;
    }
    const db = getDb();
    if (isEnvAdminConfigured() || db.adminPasswordHash) {
      recordAdminLoginFailure(req);
      res.status(409).json({ error: "\u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0642\u0628\u0644\u0627\u064B \u062A\u0646\u0638\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F." });
      return;
    }
    const password = String(req.body?.password ?? "");
    if (password.length < 6) {
      res.status(400).json({ error: "\u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F6 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      return;
    }
    db.adminPasswordHash = hashSecret(password);
    await persistDbNow();
    clearAdminLoginFailures(req);
    const token = signSessionToken({ sub: "admin-root", role: "admin" }, 24);
    res.status(201).json({ token, claimed: true });
  });
  router.post("/admin/login", (req, res) => {
    const rate = checkAdminRateLimit(req);
    if (!rate.allowed) {
      res.status(429).json({
        error: `\u0628\u0647 \u062F\u0644\u06CC\u0644 \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0645\u062A\u0648\u0627\u0644\u06CC\u060C \u0648\u0631\u0648\u062F \u0645\u0648\u0642\u062A\u0627\u064B \u0645\u0633\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A (${rate.retryAfterSeconds} \u062B\u0627\u0646\u06CC\u0647).`
      });
      return;
    }
    const db = getDb();
    const password = String(req.body?.password ?? "");
    if (!password) {
      res.status(400).json({ error: "\u0644\u0637\u0641\u0627\u064B \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F." });
      return;
    }
    const envSecret = getServerAdminSecretFromEnv();
    let valid = false;
    if (db.adminPasswordHash && verifySecret(password, db.adminPasswordHash)) {
      valid = true;
    } else if (envSecret && safeCompareStrings(password.trim(), envSecret)) {
      valid = true;
    } else if (!db.adminPasswordHash && !envSecret) {
      res.status(400).json({ error: "\u0647\u0646\u0648\u0632 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u0627\u0628\u062A\u062F\u0627 \u0631\u0645\u0632 \u0627\u0648\u0644 \u0631\u0627 \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F." });
      return;
    }
    if (!valid) {
      recordAdminLoginFailure(req);
      res.status(401).json({ error: "\u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      return;
    }
    clearAdminLoginFailures(req);
    const token = signSessionToken({ sub: "admin-root", role: "admin" }, 24);
    res.json({ token });
  });
  router.post(
    "/admin/change-password",
    requireAdmin,
    async (req, res) => {
      const newPassword = String(req.body?.newPassword ?? "").trim();
      if (newPassword.length < 8) {
        res.status(400).json({ error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0645\u062F\u06CC\u0631\u06CC\u062A \u0628\u0631\u0627\u06CC \u0627\u0645\u0646\u06CC\u062A \u06A9\u0627\u0645\u0644 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
        return;
      }
      const db = getDb();
      db.adminPasswordHash = hashSecret(newPassword);
      await persistDbNow();
      res.json({
        ok: true,
        message: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0645\u062F\u06CC\u0631\u06CC\u062A \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0631\u0645\u0632\u0646\u06AF\u0627\u0631\u06CC \u0648 \u062F\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 PostgreSQL \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F."
      });
    }
  );
  router.get("/admin/dashboard", requireAdmin, (_req, res) => {
    const db = getDb();
    const envFlags = getEnvIntegrationFlags();
    res.json({
      products: db.products,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      reviews: db.reviews,
      orders: db.orders,
      users: db.users.map(sanitizeUser),
      coupons: db.coupons,
      siteConfig: db.siteConfig,
      storeSettings: db.storeSettings,
      integrations: {
        zarinpal: { ...db.integrations.zarinpal, envConfigured: envFlags.zarinpal },
        snapppay: { ...db.integrations.snapppay, envConfigured: envFlags.snapppay },
        torob: { ...db.integrations.torob, envConfigured: envFlags.torob },
        sms: { ...db.integrations.sms, envConfigured: envFlags.sms }
      },
      dbStatus: getDatabaseStatus(),
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders)
    });
  });
  router.post("/admin/products", requireAdmin, async (req, res) => {
    const db = getDb();
    const body = req.body;
    const title = String(body.title ?? "").trim();
    if (title.length < 2) {
      res.status(400).json({ error: "\u0639\u0646\u0648\u0627\u0646 \u0645\u062D\u0635\u0648\u0644 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      return;
    }
    const rawImages = Array.isArray(body.images) ? body.images.filter(isSafeMediaUrl) : [];
    const rawExtra = Array.isArray(body.extraImages) ? body.extraImages.filter(isSafeMediaUrl) : [];
    const newProduct = {
      id: `prod-${Date.now()}-${crypto2.randomInt(100, 999)}`,
      sku: String(body.sku ?? "").trim() || void 0,
      title,
      category: String(body.category ?? "gadget").trim() || "gadget",
      brand: String(body.brand ?? "AvaTech").trim(),
      warranty: String(body.warranty ?? "").trim() || void 0,
      badgeText: String(body.badgeText ?? "").trim() || void 0,
      originalPrice: Math.max(0, Math.round(Number(body.originalPrice) || 0)),
      discountPercent: Math.min(90, Math.max(0, Math.round(Number(body.discountPercent) || 0))),
      shortDescription: String(body.shortDescription ?? "").trim(),
      fullDescription: String(body.fullDescription ?? "").trim(),
      shortReview: String(body.shortReview ?? "").trim(),
      shortFeatures: Array.isArray(body.shortFeatures) ? body.shortFeatures.map((s) => String(s).trim()).filter(Boolean) : [],
      keySpecs: Array.isArray(body.keySpecs) ? body.keySpecs.map((k) => ({ label: String(k.label ?? "").trim(), value: String(k.value ?? "").trim() })).filter((k) => k.label && k.value) : [],
      images: rawImages.length > 0 ? rawImages : [db.products[0]?.images[0] ?? ""],
      extraImages: rawExtra,
      showColors: body.showColors !== false,
      colors: Array.isArray(body.colors) ? body.colors : [],
      showSpecialVariant: body.showSpecialVariant !== false,
      specialVariantLabel: String(body.specialVariantLabel ?? "\u062D\u0627\u0641\u0638\u0647 / \u0646\u0633\u062E\u0647").trim(),
      specialVariants: Array.isArray(body.specialVariants) ? body.specialVariants : [],
      stock: Math.max(0, Math.round(Number(body.stock) || 0)),
      weightGrams: body.weightGrams !== void 0 && Number(body.weightGrams) > 0 ? Math.round(Number(body.weightGrams)) : void 0,
      published: body.published !== false,
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      seoTitle: String(body.seoTitle ?? "").trim() || void 0,
      seoDescription: String(body.seoDescription ?? "").trim() || void 0,
      featuredOnHome: Boolean(body.featuredOnHome),
      isDiscountedShowcase: body.isDiscountedShowcase !== false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.products.unshift(newProduct);
    await persistDbNow();
    res.status(201).json({ product: newProduct, products: db.products });
  });
  router.put("/admin/products/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "\u0645\u062D\u0635\u0648\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    const existing = db.products[idx];
    const body = req.body;
    const images = Array.isArray(body.images) ? body.images.filter(isSafeMediaUrl) : existing.images;
    const extraImages = Array.isArray(body.extraImages) ? body.extraImages.filter(isSafeMediaUrl) : existing.extraImages;
    db.products[idx] = {
      ...existing,
      ...body,
      id: existing.id,
      sku: body.sku !== void 0 ? String(body.sku).trim() || void 0 : existing.sku,
      warranty: body.warranty !== void 0 ? String(body.warranty).trim() || void 0 : existing.warranty,
      badgeText: body.badgeText !== void 0 ? String(body.badgeText).trim() || void 0 : existing.badgeText,
      originalPrice: body.originalPrice !== void 0 ? Math.max(0, Math.round(Number(body.originalPrice) || 0)) : existing.originalPrice,
      discountPercent: body.discountPercent !== void 0 ? Math.min(90, Math.max(0, Math.round(Number(body.discountPercent) || 0))) : existing.discountPercent,
      stock: body.stock !== void 0 ? Math.max(0, Math.round(Number(body.stock) || 0)) : existing.stock,
      weightGrams: body.weightGrams !== void 0 ? Number(body.weightGrams) > 0 ? Math.round(Number(body.weightGrams)) : void 0 : existing.weightGrams,
      published: body.published !== void 0 ? Boolean(body.published) : existing.published,
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : existing.tags,
      seoTitle: body.seoTitle !== void 0 ? String(body.seoTitle).trim() || void 0 : existing.seoTitle,
      seoDescription: body.seoDescription !== void 0 ? String(body.seoDescription).trim() || void 0 : existing.seoDescription,
      images: images.length > 0 ? images : existing.images,
      extraImages
    };
    await persistDbNow();
    res.json({ product: db.products[idx], products: db.products });
  });
  router.delete("/admin/products/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== req.params.id);
    if (db.products.length === before) {
      res.status(404).json({ error: "\u0645\u062D\u0635\u0648\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    await persistDbNow();
    res.json({ ok: true, products: db.products });
  });
  const VALID_CAT_ICONS = /* @__PURE__ */ new Set([
    "headphones",
    "smartphone",
    "laptop",
    "battery",
    "shield",
    "watch",
    "gamepad",
    "tablet",
    "camera",
    "speaker",
    "cpu",
    "tag",
    "sparkles"
  ]);
  router.post("/admin/categories", requireAdmin, async (req, res) => {
    const db = getDb();
    const name = String(req.body?.name ?? "").trim();
    if (name.length < 2) {
      res.status(400).json({ error: "\u0646\u0627\u0645 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      return;
    }
    const requestedSlug = String(req.body?.slug ?? req.body?.id ?? "").trim();
    let slug = slugifyCategoryId(requestedSlug || name);
    if (db.categories.some((c) => c.id === slug || c.slug === slug)) {
      slug = `${slug}-${crypto2.randomInt(10, 99)}`;
    }
    const rawIcon = String(req.body?.icon ?? "tag");
    const icon = VALID_CAT_ICONS.has(rawIcon) ? rawIcon : "tag";
    const imageUrl = typeof req.body?.imageUrl === "string" && isSafeMediaUrl(req.body.imageUrl) ? req.body.imageUrl.trim() : void 0;
    const category = {
      id: slug,
      name,
      slug,
      description: String(req.body?.description ?? "").trim(),
      icon,
      accentColor: sanitizeHexColor(req.body?.accentColor, "#2563eb"),
      imageUrl,
      showInHeader: req.body?.showInHeader !== false,
      showOnHome: req.body?.showOnHome !== false,
      active: req.body?.active !== false,
      order: db.categories.length
    };
    db.categories.push(category);
    await persistDbNow();
    res.status(201).json({
      category,
      categories: [...db.categories].sort((a, b) => a.order - b.order)
    });
  });
  router.put(
    "/admin/categories/reorder",
    requireAdmin,
    async (req, res) => {
      const db = getDb();
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map((x) => String(x)) : [];
      const orderMap = /* @__PURE__ */ new Map();
      orderedIds.forEach((id, idx) => orderMap.set(id, idx));
      db.categories.forEach((c) => {
        if (orderMap.has(c.id)) {
          c.order = orderMap.get(c.id);
        }
      });
      db.categories.sort((a, b) => a.order - b.order);
      db.categories.forEach((c, i) => {
        c.order = i;
      });
      await persistDbNow();
      res.json({ categories: db.categories });
    }
  );
  router.put("/admin/categories/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: "\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    if (typeof req.body?.name === "string" && req.body.name.trim().length >= 2) {
      cat.name = req.body.name.trim();
    }
    if (typeof req.body?.description === "string") {
      cat.description = req.body.description.trim();
    }
    if (typeof req.body?.icon === "string" && VALID_CAT_ICONS.has(req.body.icon)) {
      cat.icon = req.body.icon;
    }
    if (typeof req.body?.accentColor === "string") {
      cat.accentColor = sanitizeHexColor(req.body.accentColor, cat.accentColor);
    }
    if (req.body?.imageUrl !== void 0) {
      cat.imageUrl = typeof req.body.imageUrl === "string" && isSafeMediaUrl(req.body.imageUrl) ? req.body.imageUrl.trim() : void 0;
    }
    if (typeof req.body?.showInHeader === "boolean") cat.showInHeader = req.body.showInHeader;
    if (typeof req.body?.showOnHome === "boolean") cat.showOnHome = req.body.showOnHome;
    if (typeof req.body?.active === "boolean") cat.active = req.body.active;
    await persistDbNow();
    res.json({
      category: cat,
      categories: [...db.categories].sort((a, b) => a.order - b.order)
    });
  });
  router.delete(
    "/admin/categories/:id",
    requireAdmin,
    async (req, res) => {
      const db = getDb();
      const before = db.categories.length;
      if (before <= 1) {
        res.status(400).json({ error: "\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0641\u0639\u0627\u0644 \u0628\u0627\u06CC\u062F \u062F\u0631 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u0628\u0627\u0642\u06CC \u0628\u0645\u0627\u0646\u062F." });
        return;
      }
      db.categories = db.categories.filter((c) => c.id !== req.params.id);
      if (db.categories.length === before) {
        res.status(404).json({ error: "\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
        return;
      }
      db.categories.forEach((c, idx) => {
        c.order = idx;
      });
      await persistDbNow();
      res.json({ ok: true, categories: db.categories });
    }
  );
  router.patch("/admin/orders/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: "\u0633\u0641\u0627\u0631\u0634 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    const allowedPayment = ["pending", "paid", "failed"];
    const allowedShipping = [
      "registered",
      "processing",
      "packaging",
      "shipped",
      "delivered",
      "cancelled"
    ];
    if (req.body?.paymentStatus && allowedPayment.includes(req.body.paymentStatus)) {
      order.paymentStatus = req.body.paymentStatus;
    }
    if (req.body?.shippingStatus && allowedShipping.includes(req.body.shippingStatus)) {
      order.shippingStatus = req.body.shippingStatus;
    }
    if (typeof req.body?.trackingCode === "string") {
      order.trackingCode = req.body.trackingCode.trim();
    }
    if (typeof req.body?.adminNote === "string") {
      order.adminNote = req.body.adminNote.trim();
    }
    const SHIPPING_FA = {
      registered: "\u062B\u0628\u062A \u0634\u062F\u0647",
      processing: "\u062F\u0631 \u062D\u0627\u0644 \u067E\u0631\u062F\u0627\u0632\u0634",
      packaging: "\u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0634\u062F\u0647",
      shipped: "\u062A\u062D\u0648\u06CC\u0644 \u0628\u0647 \u067E\u0633\u062A / \u0627\u0631\u0633\u0627\u0644 \u0634\u062F",
      delivered: "\u062A\u062D\u0648\u06CC\u0644 \u062F\u0627\u062F\u0647 \u0634\u062F",
      cancelled: "\u0644\u063A\u0648 \u0634\u062F"
    };
    if (req.body?.sendShippingSms === true) {
      const msg = `${order.customerName} \u0639\u0632\u06CC\u0632\u060C \u0648\u0636\u0639\u06CC\u062A \u0633\u0641\u0627\u0631\u0634 ${order.orderNumber} \u0628\u0647 \xAB${SHIPPING_FA[order.shippingStatus]}\xBB \u062A\u063A\u06CC\u06CC\u0631 \u06CC\u0627\u0641\u062A.${order.trackingCode ? ` \u06A9\u062F \u067E\u06CC\u06AF\u06CC\u0631\u06CC: ${order.trackingCode}` : ""} - \u0622\u0648\u0627\u062A\u06A9`;
      order.smsSent = true;
      order.smsMessage = msg;
      recordSmsDispatch({
        phone: order.customerPhone,
        type: "shipping_update",
        message: msg,
        orderNumber: order.orderNumber
      });
    }
    order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    await persistDbNow();
    res.json({
      order,
      orders: db.orders,
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders)
    });
  });
  router.patch("/admin/reviews/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const review = db.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      res.status(404).json({ error: "\u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    if (typeof req.body?.approved === "boolean") {
      review.approved = req.body.approved;
    }
    if (typeof req.body?.adminReply === "string") {
      review.adminReply = req.body.adminReply.trim() || void 0;
    }
    await persistDbNow();
    res.json({ review, reviews: db.reviews });
  });
  router.delete("/admin/reviews/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
    await persistDbNow();
    res.json({ ok: true, reviews: db.reviews });
  });
  router.put("/admin/store-settings", requireAdmin, async (req, res) => {
    const db = getDb();
    const body = req.body ?? {};
    db.storeSettings = {
      ...db.storeSettings,
      shippingCost: body.shippingCost !== void 0 ? Math.max(0, Math.round(Number(body.shippingCost) || 0)) : db.storeSettings.shippingCost,
      freeShippingThreshold: body.freeShippingThreshold !== void 0 ? Math.max(0, Math.round(Number(body.freeShippingThreshold) || 0)) : db.storeSettings.freeShippingThreshold,
      tehranDeliveryText: typeof body.tehranDeliveryText === "string" ? body.tehranDeliveryText.trim() : db.storeSettings.tehranDeliveryText,
      countryDeliveryText: typeof body.countryDeliveryText === "string" ? body.countryDeliveryText.trim() : db.storeSettings.countryDeliveryText,
      lowStockThreshold: body.lowStockThreshold !== void 0 ? Math.max(1, Math.min(50, Math.round(Number(body.lowStockThreshold) || 3))) : db.storeSettings.lowStockThreshold,
      seoHomeTitle: typeof body.seoHomeTitle === "string" && body.seoHomeTitle.trim() ? body.seoHomeTitle.trim() : db.storeSettings.seoHomeTitle,
      seoHomeDescription: typeof body.seoHomeDescription === "string" ? body.seoHomeDescription.trim() : db.storeSettings.seoHomeDescription,
      maintenanceMode: typeof body.maintenanceMode === "boolean" ? body.maintenanceMode : db.storeSettings.maintenanceMode,
      maintenanceMessage: typeof body.maintenanceMessage === "string" ? body.maintenanceMessage.trim() : db.storeSettings.maintenanceMessage,
      allowGuestCheckout: typeof body.allowGuestCheckout === "boolean" ? body.allowGuestCheckout : db.storeSettings.allowGuestCheckout,
      autoApproveReviews: typeof body.autoApproveReviews === "boolean" ? body.autoApproveReviews : db.storeSettings.autoApproveReviews
    };
    await persistDbNow();
    res.json({ storeSettings: db.storeSettings });
  });
  router.patch("/admin/users/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    if (typeof req.body?.fullName === "string" && req.body.fullName.trim().length >= 2) {
      user.fullName = req.body.fullName.trim();
    }
    if (typeof req.body?.city === "string") user.city = req.body.city.trim();
    if (typeof req.body?.address === "string") user.address = req.body.address.trim();
    if (typeof req.body?.email === "string") user.email = req.body.email.trim();
    if (typeof req.body?.active === "boolean") user.active = req.body.active;
    await persistDbNow();
    res.json({ user: sanitizeUser(user), users: db.users.map(sanitizeUser) });
  });
  router.post("/admin/coupons", requireAdmin, async (req, res) => {
    const db = getDb();
    const code = String(req.body?.code ?? "").trim().toUpperCase();
    if (code.length < 3) {
      res.status(400).json({ error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F3 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC \u0628\u0627\u0634\u062F." });
      return;
    }
    if (db.coupons.some((c) => c.code.toUpperCase() === code)) {
      res.status(409).json({ error: "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A." });
      return;
    }
    const coupon = {
      id: `cp-${Date.now()}`,
      code,
      type: req.body?.type === "fixed" ? "fixed" : "percent",
      value: Math.max(1, Math.round(Number(req.body?.value) || 0)),
      minOrderAmount: Math.max(0, Math.round(Number(req.body?.minOrderAmount) || 0)),
      active: true,
      usageCount: 0,
      description: String(req.body?.description ?? "").trim()
    };
    db.coupons.unshift(coupon);
    await persistDbNow();
    res.status(201).json({ coupon, coupons: db.coupons });
  });
  router.patch("/admin/coupons/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    const cp = db.coupons.find((c) => c.id === req.params.id);
    if (!cp) {
      res.status(404).json({ error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      return;
    }
    if (typeof req.body?.active === "boolean") cp.active = req.body.active;
    if (typeof req.body?.value === "number") cp.value = Math.max(1, Math.round(req.body.value));
    if (typeof req.body?.description === "string") cp.description = req.body.description.trim();
    await persistDbNow();
    res.json({ coupon: cp, coupons: db.coupons });
  });
  router.delete("/admin/coupons/:id", requireAdmin, async (req, res) => {
    const db = getDb();
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
    await persistDbNow();
    res.json({ ok: true, coupons: db.coupons });
  });
  router.put("/admin/site-config", requireAdmin, async (req, res) => {
    const db = getDb();
    const incoming = req.body;
    if (!incoming || typeof incoming !== "object") {
      res.status(400).json({ error: "\u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      return;
    }
    if (incoming.heroBanner?.imageUrl && !isSafeMediaUrl(incoming.heroBanner.imageUrl)) {
      res.status(400).json({ error: "\u0622\u062F\u0631\u0633 \u062A\u0635\u0648\u06CC\u0631 \u0628\u0646\u0631 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      return;
    }
    let nextAppearance = db.siteConfig.appearance;
    if (incoming.appearance && typeof incoming.appearance === "object") {
      const normalized = normalizeAppearance(incoming.appearance);
      normalized.heroSlides = normalized.heroSlides.filter((s) => isSafeMediaUrl(s.imageUrl));
      normalized.promoBanners = normalized.promoBanners.filter((b) => isSafeMediaUrl(b.imageUrl));
      normalized.sections = normalized.sections.map((sec) => {
        if (!sec.customBlock) return sec;
        const cb = { ...sec.customBlock };
        if (cb.imageUrl && !isSafeMediaUrl(cb.imageUrl)) {
          cb.imageUrl = "";
        }
        if (Array.isArray(cb.banners)) {
          cb.banners = cb.banners.filter((b) => isSafeMediaUrl(b.imageUrl));
        }
        return { ...sec, customBlock: cb };
      });
      nextAppearance = normalizeAppearance(normalized);
    }
    db.siteConfig = {
      header: { ...db.siteConfig.header, ...incoming.header },
      heroBanner: { ...db.siteConfig.heroBanner, ...incoming.heroBanner },
      supportSection: { ...db.siteConfig.supportSection, ...incoming.supportSection },
      aboutSection: { ...db.siteConfig.aboutSection, ...incoming.aboutSection },
      footer: {
        ...db.siteConfig.footer,
        ...incoming.footer,
        socials: { ...db.siteConfig.footer.socials, ...incoming.footer?.socials ?? {} }
      },
      appearance: nextAppearance
    };
    await persistDbNow();
    res.json({ siteConfig: db.siteConfig });
  });
  router.put("/admin/integrations", requireAdmin, async (req, res) => {
    const db = getDb();
    const incoming = req.body;
    db.integrations = {
      zarinpal: { ...db.integrations.zarinpal, ...incoming.zarinpal ?? {} },
      snapppay: { ...db.integrations.snapppay, ...incoming.snapppay ?? {} },
      torob: { ...db.integrations.torob, ...incoming.torob ?? {} },
      sms: { ...db.integrations.sms, ...incoming.sms ?? {} }
    };
    await persistDbNow();
    const envFlags = getEnvIntegrationFlags();
    res.json({
      integrations: {
        zarinpal: { ...db.integrations.zarinpal, envConfigured: envFlags.zarinpal },
        snapppay: { ...db.integrations.snapppay, envConfigured: envFlags.snapppay },
        torob: { ...db.integrations.torob, envConfigured: envFlags.torob },
        sms: { ...db.integrations.sms, envConfigured: envFlags.sms }
      }
    });
  });
  router.post(
    "/admin/integrations/test",
    requireAdmin,
    async (req, res) => {
      const service = String(req.body?.service ?? "");
      const envFlags = getEnvIntegrationFlags();
      const db = getDb();
      if (service === "postgres") {
        const result = await testPostgresConnection();
        res.json({
          ok: result.ok,
          service,
          dbStatus: result.status,
          statusText: result.statusText
        });
        return;
      }
      if (service === "zarinpal") {
        res.json({
          ok: true,
          service,
          statusText: envFlags.zarinpal ? "\u0627\u062A\u0635\u0627\u0644 \u0632\u0646\u062F\u0647 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0628\u0627 \u06A9\u0644\u06CC\u062F \u0633\u0631\u0648\u0631 \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F." : "\u062D\u0627\u0644\u062A \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC (Sandbox) \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0641\u0639\u0627\u0644 \u0648 \u0622\u0645\u0627\u062F\u0647 \u062A\u0633\u062A \u067E\u0631\u062F\u0627\u062E\u062A \u0627\u0633\u062A. \u0628\u0631\u0627\u06CC \u0627\u062A\u0635\u0627\u0644 \u0639\u0645\u0644\u06CC\u0627\u062A\u06CC\u060C \u0645\u062A\u063A\u06CC\u0631 ZARINPAL_MERCHANT_ID \u0631\u0627 \u062F\u0631 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0646\u06CC\u062F."
        });
        return;
      }
      if (service === "snapppay") {
        res.json({
          ok: true,
          service,
          statusText: envFlags.snapppay ? "\u0627\u062A\u0635\u0627\u0644 \u0632\u0646\u062F\u0647 \u0627\u0642\u0633\u0627\u0637\u06CC \u0627\u0633\u0646\u067E\u200C\u067E\u06CC \u0628\u0631\u0642\u0631\u0627\u0631 \u0627\u0633\u062A." : `\u0633\u0631\u0648\u06CC\u0633 \u0627\u0642\u0633\u0627\u0637\u06CC ${db.integrations.snapppay.installmentCount} \u0642\u0633\u0637\u0647 \u0627\u0633\u0646\u067E\u200C\u067E\u06CC \u062F\u0631 \u062D\u0627\u0644\u062A Sandbox \u0641\u0639\u0627\u0644 \u0627\u0633\u062A. \u0628\u0631\u0627\u06CC \u0627\u062A\u0635\u0627\u0644 \u0632\u0646\u062F\u0647\u060C \u06A9\u0644\u06CC\u062F\u0647\u0627\u06CC SNAPPPAY_CLIENT_ID \u0648 SNAPPPAY_CLIENT_SECRET \u0631\u0627 \u062F\u0631 \u0633\u0631\u0648\u0631 \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F.`
        });
        return;
      }
      if (service === "torob") {
        res.json({
          ok: true,
          service,
          statusText: `\u0641\u06CC\u062F \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u062A\u0631\u0628 \u062F\u0631 \u0645\u0633\u06CC\u0631 ${db.integrations.torob.feedPath} \u0628\u0627 ${db.products.length} \u0645\u062D\u0635\u0648\u0644 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A.`
        });
        return;
      }
      if (service === "sms") {
        const log = recordSmsDispatch({
          phone: "09120000000",
          type: "test",
          message: `\u067E\u06CC\u0627\u0645\u06A9 \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u062A\u0635\u0627\u0644 \u067E\u0646\u0644 ${db.integrations.sms.provider} \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u0622\u0648\u0627\u062A\u06A9.`
        });
        res.json({
          ok: true,
          service,
          smsLog: log,
          statusText: envFlags.sms ? "\u0627\u062A\u0635\u0627\u0644 \u0632\u0646\u062F\u0647 \u067E\u0646\u0644 \u067E\u06CC\u0627\u0645\u06A9\u06CC \u062A\u0627\u06CC\u06CC\u062F \u0648 \u067E\u06CC\u0627\u0645\u06A9 \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u0631\u0633\u0627\u0644 \u0634\u062F." : "\u067E\u0646\u0644 \u067E\u06CC\u0627\u0645\u06A9\u06CC \u062F\u0631 \u062D\u0627\u0644\u062A \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0641\u0639\u0627\u0644 \u0627\u0633\u062A \u0648 \u06AF\u0632\u0627\u0631\u0634 \u0627\u0631\u0633\u0627\u0644 \u062B\u0628\u062A \u0634\u062F. \u0628\u0631\u0627\u06CC \u0627\u0631\u0633\u0627\u0644 \u0648\u0627\u0642\u0639\u06CC\u060C \u0645\u062A\u063A\u06CC\u0631 SMS_API_KEY \u0631\u0627 \u062F\u0631 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0646\u06CC\u062F."
        });
        return;
      }
      res.status(400).json({ error: "\u0633\u0631\u0648\u06CC\u0633 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
    }
  );
  app.use("/api", router);
  const paastaZipFile = path2.resolve(process.cwd(), "public/avatech-paasta-ready.zip");
  app.get("/avatech-paasta-ready.zip", (_req, res) => {
    if (fs2.existsSync(paastaZipFile)) {
      res.download(paastaZipFile, "avatech-paasta-ready.zip");
      return;
    }
    res.status(404).json({ error: "\u0641\u0627\u06CC\u0644 ZIP \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
  });
  const srcAssetsDir = path2.resolve(process.cwd(), "src/assets");
  const publicAssetsDir = path2.resolve(process.cwd(), "public/assets");
  if (fs2.existsSync(srcAssetsDir)) {
    app.use("/src/assets", express.static(srcAssetsDir));
  }
  if (fs2.existsSync(publicAssetsDir)) {
    app.use("/assets", express.static(publicAssetsDir));
  }
  const isProd = process.env.NODE_ENV === "production";
  const runningCompiledServer = Boolean(process.argv[1]?.endsWith("server.js"));
  const distDir = path2.resolve(process.cwd(), "dist");
  const distIndex = path2.join(distDir, "index.html");
  if ((isProd || runningCompiledServer) && fs2.existsSync(distIndex)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  const PORT = Number(process.env.PORT) || 3e3;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AvaTech Store Server running on http://localhost:${PORT}`);
  });
  if (isProd || runningCompiledServer) {
    const extraPort = PORT === 8080 ? 3e3 : 8080;
    const secondaryServer = app.listen(extraPort, "0.0.0.0", () => {
      console.log(`AvaTech Store Server also listening on port ${extraPort} for Paasta Cloud ingress`);
    });
    secondaryServer.on("error", () => {
    });
  }
}
startServer().catch((err) => {
  console.error("Server boot error:", err);
  process.exit(1);
});
