/**
 * Centralized Unit Floor Management Service
 * Handles inferring, retrieving, and saving floor assignments for house units.
 */

export const DEFAULT_BUILDING_FLOORS = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Fifth Floor',
];

const LOCAL_FLOOR_MAP_KEY = 'apatma_unit_floor_map_v1';

/**
 * Maps any floor name variation (e.g. "1st Floor", "Floor 1", "level 1") to the exact matching floor
 * configured in the building's floor list (e.g. "First Floor").
 * Ensures that variations like "1st Floor" and "First Floor" never create split duplicates.
 */
export function matchToConfiguredFloor(
  floorName: string | undefined | null,
  configuredFloors: string[] = DEFAULT_BUILDING_FLOORS
): string {
  const floors = configuredFloors && configuredFloors.length > 0 ? configuredFloors : DEFAULT_BUILDING_FLOORS;
  if (!floorName || !floorName.trim()) {
    return floors[0] || 'Ground Floor';
  }
  const cleanTarget = floorName.trim();

  // 1. Direct exact or case-insensitive match
  const exact = floors.find((f) => f.toLowerCase() === cleanTarget.toLowerCase());
  if (exact) return exact;

  // 2. Ground floor variations
  const isGround = (name: string) =>
    /^(ground|gf|gnd|level 0|floor 0)\b/i.test(name.trim()) || name.toLowerCase().includes('ground');
  if (isGround(cleanTarget)) {
    const gf = floors.find(isGround);
    if (gf) return gf;
  }

  // 3. Match by semantic floor level weight (e.g. "1st Floor" === "First Floor" === weight 1)
  const targetWeight = getFloorAscendingWeight(cleanTarget);
  if (targetWeight >= 0 && targetWeight < 900) {
    const semanticMatch = floors.find((cf) => getFloorAscendingWeight(cf) === targetWeight);
    if (semanticMatch) return semanticMatch;
  }

  // 4. Return cleanTarget if it's already a recognized custom floor, otherwise fallback to first floor
  return cleanTarget;
}

/**
 * Save manual floor override for a unit to localStorage
 */
export function saveUnitFloorLocally(unitNumber: string, unitId: string | undefined, floor: string): void {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOCAL_FLOOR_MAP_KEY) || '{}';
      const map = JSON.parse(raw);
      if (unitNumber) map[unitNumber.trim()] = floor;
      if (unitNumber) map[unitNumber.trim().toUpperCase()] = floor;
      if (unitId) map[unitId] = floor;
      localStorage.setItem(LOCAL_FLOOR_MAP_KEY, JSON.stringify(map));
    } catch (err) {
      console.warn('Could not save unit floor locally:', err);
    }
  }
}

/**
 * Get manual floor override for a unit from localStorage
 */
export function getUnitFloorLocally(unitNumber: string, unitId?: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_FLOOR_MAP_KEY) || '{}';
    const map = JSON.parse(raw);
    const keyNum = unitNumber ? unitNumber.trim() : '';
    return (unitId && map[unitId]) || map[keyNum] || map[keyNum.toUpperCase()] || null;
  } catch {
    return null;
  }
}

/**
 * Infer building floor level from unit number string, strictly matching configured floors.
 */
export function inferFloorFromUnitNumber(unitNum: string, availableFloors: string[] = DEFAULT_BUILDING_FLOORS): string {
  const floors = availableFloors && availableFloors.length > 0 ? availableFloors : DEFAULT_BUILDING_FLOORS;
  if (!unitNum || !unitNum.trim()) return floors[0] || 'Ground Floor';

  const clean = unitNum.trim().toUpperCase();

  // 1. Penthouse / Rooftop keywords
  if (clean.includes('PENT') || clean.includes('ROOF')) {
    const pent = floors.find((f) => f.toLowerCase().includes('pent') || f.toLowerCase().includes('roof'));
    if (pent) return pent;
  }

  // 2. Commercial / Shop keywords
  if (clean.includes('COMMERCIAL') || clean.includes('SHOP')) {
    const comm = floors.find((f) => f.toLowerCase().includes('commercial') || f.toLowerCase().includes('shop'));
    if (comm) return comm;
  }

  // 3. Ground Floor / Basement indicators
  if (
    /^(G|GF|GROUND|00|01|02|03|BASEMENT|LOWER_GROUND)/i.test(clean) ||
    clean.startsWith('G-') ||
    clean.startsWith('GF-') ||
    clean.startsWith('GR-') ||
    clean.includes('GROUND') ||
    clean.includes('BASEMENT') ||
    clean === 'G' ||
    clean === 'GF'
  ) {
    const gf = floors.find((f) => f.toLowerCase().includes('ground'));
    if (gf) return gf;
  }

  // 4. Extract digit (e.g., 101 -> 1, A10 -> 1, A20 -> 2, C30 -> 3, B45 -> 4, B190 -> 1, 3BD -> 3)
  const digitMatch = clean.match(/(?:^|[A-Z\-_])?([1-9])(?:\d*|\b|[A-Z\-_])/);
  if (digitMatch) {
    const num = parseInt(digitMatch[1], 10);
    // Find the floor in configured buildingFloors with this exact level weight
    const matchedFloor = floors.find((f) => getFloorAscendingWeight(f) === num);
    if (matchedFloor) return matchedFloor;

    // Fallback: check index in floors array
    if (floors[num]) return floors[num];
  }

  return floors[0] || 'Ground Floor';
}

/**
 * Main helper: resolve floor for a unit, using stored floor, cloud map, local override, or smart inference.
 * Always normalizes against availableFloors so aliases like "1st Floor" and "First Floor" merge.
 */
export function resolveUnitFloor(
  unit: { unit_number: string; id?: string; floor_number?: string | null },
  availableFloors: string[] = DEFAULT_BUILDING_FLOORS,
  cloudFloorMap?: Record<string, string>
): string {
  if (!unit) return availableFloors[0] || 'Ground Floor';

  let rawFloor: string | null = null;

  // 1. Check if DB has explicit floor assigned
  if (unit.floor_number && unit.floor_number.trim() !== '') {
    rawFloor = unit.floor_number.trim();
  }

  // 2. Check cloudFloorMap (passed in or read from synced app_settings cache in localStorage)
  if (!rawFloor) {
    let map = cloudFloorMap;
    if (!map && typeof window !== 'undefined') {
      try {
        const activePropId = localStorage.getItem('apatma_active_property_id');
        const storageKey = activePropId ? `apatma_app_settings_${activePropId}` : 'apatma_app_settings_v1';
        const rawSettings = localStorage.getItem(storageKey);
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (parsed.unitFloorMap && typeof parsed.unitFloorMap === 'object') {
            map = parsed.unitFloorMap;
          }
        }
      } catch {
        // ignore
      }
    }

    if (map) {
      const key = unit.unit_number ? unit.unit_number.trim() : '';
      rawFloor =
        (unit.id && map[unit.id]) ||
        map[key] ||
        map[key.toUpperCase()] ||
        null;
    }
  }

  // 3. Check local override (cached from user floor selection in settings UI)
  if (!rawFloor) {
    rawFloor = getUnitFloorLocally(unit.unit_number, unit.id);
  }

  // 4. Fallback to smart unit number floor inference
  if (!rawFloor) {
    rawFloor = inferFloorFromUnitNumber(unit.unit_number, availableFloors);
  }

  // 5. Always normalize through matchToConfiguredFloor so "1st Floor" merges into "First Floor"
  return matchToConfiguredFloor(rawFloor, availableFloors);
}

/**
 * Ascending weight for sorting floors logically (Basement < Ground < Commercial < 1st < 2nd ... < Penthouse)
 */
export function getFloorAscendingWeight(floorName: string): number {
  if (!floorName) return 999;
  const fl = floorName.toLowerCase().trim();

  if (
    fl.includes('basement') ||
    fl.includes('b1') ||
    fl.includes('b2') ||
    fl.includes('sub') ||
    fl.includes('underground') ||
    fl.includes('lower ground')
  ) {
    if (fl.includes('2')) return -20;
    return -10;
  }

  if (fl.includes('ground') || fl === 'g' || fl === 'gf' || fl === 'gnd' || fl.includes('ground floor')) {
    return 0;
  }

  if (fl.includes('commercial') || fl.includes('shop')) {
    return 0.5;
  }

  if (fl.includes('penthouse') || fl.includes('rooftop') || fl.includes('attic') || fl.includes('roof')) {
    return 900;
  }

  if (fl.includes('other')) {
    return 9999;
  }

  const numberWordMap: Record<string, number> = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
    sixth: 6,
    seventh: 7,
    eighth: 8,
    ninth: 9,
    tenth: 10,
  };

  for (const [word, val] of Object.entries(numberWordMap)) {
    if (fl.includes(word)) return val;
  }

  const match = fl.match(/(\d+)/);
  if (match) {
    return parseInt(match[1], 10);
  }

  return 500;
}

/**
 * Sort floor names in logical ascending order
 */
export function sortFloorsAscending(floors: string[]): string[] {
  if (!floors || !Array.isArray(floors)) return [];
  const unique = Array.from(new Set(floors));
  return unique.sort((a, b) => getFloorAscendingWeight(a) - getFloorAscendingWeight(b));
}

/**
 * Compare two items by floor ascending (Ground -> 1st -> 2nd -> etc.) and then by unit number
 */
export function compareUnitsOrRowsByFloor(
  floorA?: string | null,
  unitNumA?: string | null,
  floorB?: string | null,
  unitNumB?: string | null
): number {
  const weightA = getFloorAscendingWeight(floorA || '');
  const weightB = getFloorAscendingWeight(floorB || '');
  if (weightA !== weightB) {
    return weightA - weightB;
  }
  return (unitNumA || '').localeCompare(unitNumB || '', undefined, { numeric: true, sensitivity: 'base' });
}
