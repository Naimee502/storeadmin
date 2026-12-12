/**
 * MidCrave Flavor Configuration
 * This file overrides buildconfig.ts for midcrave flavor builds
 */

export const BUILD_CONFIG = {
  ADMIN_CODE: '#ADM0006',
  FLAVOR: 'midcrave',
};

export const getAdminCode = () => BUILD_CONFIG.ADMIN_CODE;
