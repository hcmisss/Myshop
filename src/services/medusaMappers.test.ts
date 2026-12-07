import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMedusaRuntimeConfig, isMedusaBackendEnabled } from './medusaConfig';
import {
  mapMedusaCategoryToCategoryItem,
  mapMedusaCustomerToUserAccount,
  mapMedusaOrderToOrder,
  mapMedusaProductToProduct,
  resolveMedusaVariantForCartItem,
  type MedusaStoreCustomer,
  type MedusaStoreOrder,
  type MedusaStoreProduct,
  type MedusaStoreProductCategory,
} from './medusaMappers';

describe('Medusa v2 runtime config and entity mappers', () => {
  it('enables Medusa mode only when VITE_COMMERCE_BACKEND=medusa and URL + publishable key are set', () => {
    assert.equal(isMedusaBackendEnabled({}), false);
    assert.equal(
      isMedusaBackendEnabled({
        VITE_COMMERCE_BACKEND: 'medusa',
        VITE_MEDUSA_BACKEND_URL: 'https://api.store.example',
      }),
      false
    );

    const enabled = getMedusaRuntimeConfig({
      VITE_COMMERCE_BACKEND: 'medusa',
      VITE_MEDUSA_BACKEND_URL: 'https://api.store.example/',
      VITE_MEDUSA_PUBLISHABLE_KEY: 'pk_test_12345',
      VITE_MEDUSA_REGION_ID: 'reg_ir_01',
    });
    assert.equal(enabled.mode, 'medusa');
    assert.equal(enabled.backendUrl, 'https://api.store.example');
    assert.equal(enabled.publishableKey, 'pk_test_12345');
    assert.equal(enabled.regionId, 'reg_ir_01');
  });

  it('maps Medusa v2 StoreProduct with calculated_price, discount, colors, variants, and inventory', () => {
    const medusaProduct = {
      id: 'prod_01',
      title: 'هدفون پرچمدار آواتک',
      subtitle: 'حذف نویز فعال',
      description: 'توضیحات کامل محصول',
      thumbnail: 'https://cdn.example.com/main.webp',
      images: [{ id: 'img_1', url: 'https://cdn.example.com/side.webp' }],
      categories: [{ id: 'pcat_1', handle: 'audio', name: 'اسپیکر و هدفون' }],
      options: [
        {
          id: 'opt_color',
          title: 'رنگ',
          values: [{ id: 'ov_1', value: 'مشکی' }, { id: 'ov_2', value: 'نقره‌ای' }],
        },
        {
          id: 'opt_edition',
          title: 'نسخه',
          values: [{ id: 'ov_3', value: 'استاندارد' }, { id: 'ov_4', value: 'پرو' }],
        },
      ],
      variants: [
        {
          id: 'var_std',
          sku: 'AVA-HP-01',
          inventory_quantity: 5,
          manage_inventory: true,
          calculated_price: {
            original_amount: 10_000_000,
            calculated_amount: 8_500_000,
          },
          options: [
            { option_id: 'opt_color', value: 'مشکی' },
            { option_id: 'opt_edition', value: 'استاندارد' },
          ],
        },
        {
          id: 'var_pro',
          sku: 'AVA-HP-02',
          inventory_quantity: 3,
          manage_inventory: true,
          calculated_price: {
            original_amount: 12_000_000,
            calculated_amount: 10_200_000,
          },
          options: [
            { option_id: 'opt_color', value: 'نقره‌ای' },
            { option_id: 'opt_edition', value: 'پرو' },
          ],
        },
      ],
      tags: [{ id: 'ptag_1', value: 'ANC' }],
      metadata: { brand: 'Sony', warranty: '۱۸ ماه گارانتی', featuredOnHome: true },
      created_at: '2026-01-01T00:00:00.000Z',
    };

    const mapped = mapMedusaProductToProduct(medusaProduct as MedusaStoreProduct);
    assert.equal(mapped.id, 'prod_01');
    assert.equal(mapped.category, 'audio');
    assert.equal(mapped.brand, 'Sony');
    assert.equal(mapped.originalPrice, 10_000_000);
    assert.equal(mapped.discountPercent, 15);
    assert.equal(mapped.stock, 8);
    assert.equal(mapped.colors.length, 2);
    assert.equal(mapped.specialVariants.length, 2);
    assert.equal(mapped.specialVariants[1].priceDelta, 2_000_000);
    assert.equal(mapped.images.length, 2);
    assert.equal(mapped.featuredOnHome, true);

    assert.equal(resolveMedusaVariantForCartItem(medusaProduct, 'نقره‌ای', 'var_pro'), 'var_pro');
    assert.equal(resolveMedusaVariantForCartItem(medusaProduct, 'مشکی', 'استاندارد'), 'var_std');
  });

  it('maps Medusa v2 category, customer, and order cleanly', () => {
    const cat = mapMedusaCategoryToCategoryItem(
      {
        id: 'pcat_audio',
        name: 'صوتی',
        handle: 'audio',
        description: 'هدفون و اسپیکر',
        rank: 2,
        metadata: { icon: 'headphones', accentColor: '#4f46e5' },
      } as MedusaStoreProductCategory,
      0
    );
    assert.equal(cat.slug, 'audio');
    assert.equal(cat.icon, 'headphones');
    assert.equal(cat.order, 2);

    const user = mapMedusaCustomerToUserAccount({
      id: 'cus_01',
      first_name: 'سارا',
      last_name: 'احمدی',
      email: 'sara@example.com',
      phone: '09121234567',
      addresses: [
        {
          city: 'تهران',
          address_1: 'خیابان ولیعصر',
          postal_code: '1511934512',
          is_default_shipping: true,
        },
      ],
      created_at: '2026-01-01T00:00:00.000Z',
    } as MedusaStoreCustomer);
    assert.equal(user.fullName, 'سارا احمدی');
    assert.equal(user.city, 'تهران');
    assert.equal(user.postalCode, '1511934512');

    const order = mapMedusaOrderToOrder({
      id: 'order_01',
      display_id: 42,
      customer_id: 'cus_01',
      email: 'sara@example.com',
      payment_status: 'captured',
      fulfillment_status: 'shipped',
      item_subtotal: 8_500_000,
      discount_total: 500_000,
      total: 8_000_000,
      shipping_address: {
        first_name: 'سارا',
        last_name: 'احمدی',
        phone: '09121234567',
        city: 'تهران',
        address_1: 'خیابان ولیعصر',
        postal_code: '1511934512',
      },
      items: [
        {
          id: 'item_1',
          product_id: 'prod_01',
          product_title: 'هدفون آواتک',
          quantity: 1,
          unit_price: 8_500_000,
          total: 8_500_000,
        },
      ],
      created_at: '2026-01-02T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    } as MedusaStoreOrder);
    assert.equal(order.orderNumber, 'MED-42');
    assert.equal(order.paymentStatus, 'paid');
    assert.equal(order.shippingStatus, 'shipped');
    assert.equal(order.finalPayable, 8_000_000);
    assert.equal(order.items.length, 1);
  });
});
