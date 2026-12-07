import { loadEnv, defineConfig, Modules } from '@medusajs/framework/utils';

loadEnv(process.env.NODE_ENV || 'development', process.cwd());

export default defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    http: {
      storeCors: process.env.STORE_CORS || 'http://localhost:3000',
      adminCors: process.env.ADMIN_CORS || 'http://localhost:9000',
      authCors: process.env.AUTH_CORS || 'http://localhost:3000,http://localhost:9000',
      jwtSecret: process.env.JWT_SECRET || 'replace-with-strong-random-jwt-secret',
      cookieSecret: process.env.COOKIE_SECRET || 'replace-with-strong-random-cookie-secret',
    },
  },
  admin: {
    path: '/app',
    disable: process.env.DISABLE_MEDUSA_ADMIN === 'true',
  },
  modules: [
    {
      resolve: '@medusajs/medusa/payment',
      options: {
        providers: [
          {
            resolve: './src/modules/custom-gateway',
            id: 'custom-gateway',
            options: {
              merchantId: process.env.PAYMENT_GATEWAY_MERCHANT_ID,
              callbackUrl: process.env.PAYMENT_GATEWAY_CALLBACK_URL,
              sandbox: process.env.PAYMENT_GATEWAY_SANDBOX !== 'false',
            },
          },
        ],
      },
    },
  ],
});
