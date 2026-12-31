export interface ZoneTillInfo {
  zoneLabel: string;
  tillNumber: string;
  verifyInstruction: string;
}

const DEFAULT_TILL = String(import.meta.env.VITE_TILL_DEFAULT || '1815773').trim();
const LEFT_RIGHT_TILL = String(import.meta.env.VITE_TILL_LEFT_RIGHT || DEFAULT_TILL).trim();
const VIP_TILL = String(import.meta.env.VITE_TILL_VIP || DEFAULT_TILL).trim();
const KITCHEN_TILL = String(import.meta.env.VITE_TILL_KITCHEN || DEFAULT_TILL).trim();
const ROOMS_TILL = String(import.meta.env.VITE_TILL_ROOMS || DEFAULT_TILL).trim();

export function resolveTillForZone(zoneOrTable?: string): ZoneTillInfo {
  const key = String(zoneOrTable || '').toUpperCase();

  if (key.includes('VIP') || key.includes('BOOTH') || key.includes('LOUNGE')) {
    return {
      zoneLabel: 'VIP',
      tillNumber: VIP_TILL,
      verifyInstruction: `Verify SMS ONLY on VIP Till ${VIP_TILL} phone`,
    };
  }
  if (key.includes('ROOM') || key.includes('SUITE') || key.includes('OVERNIGHT')) {
    return {
      zoneLabel: 'Rooms',
      tillNumber: ROOMS_TILL,
      verifyInstruction: `Verify SMS ONLY on Rooms Till ${ROOMS_TILL} phone`,
    };
  }
  if (key.includes('KITCHEN') || key.includes('FOOD') || key.includes('CHOMA')) {
    return {
      zoneLabel: 'Kitchen',
      tillNumber: KITCHEN_TILL,
      verifyInstruction: `Verify SMS ONLY on Kitchen Till ${KITCHEN_TILL} phone`,
    };
  }
  if (key.includes('LEFT') || key.includes('RIGHT') || key.includes('MAIN') || key.includes('WING')) {
    return {
      zoneLabel: 'Left / Right Wing',
      tillNumber: LEFT_RIGHT_TILL,
      verifyInstruction: `Verify SMS ONLY on Wing Till ${LEFT_RIGHT_TILL} phone`,
    };
  }

  return {
    zoneLabel: 'Main Lounge',
    tillNumber: DEFAULT_TILL,
    verifyInstruction: `Verify SMS ONLY on Till ${DEFAULT_TILL} phone`,
  };
}