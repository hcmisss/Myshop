import { ModuleProvider, Modules } from '@medusajs/framework/utils';
import CustomGatewayProviderService from './service';

export default ModuleProvider(Modules.PAYMENT, {
  services: [CustomGatewayProviderService],
});
