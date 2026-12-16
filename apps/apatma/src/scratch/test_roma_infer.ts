import { resolveUnitFloor } from '../lib/floorService';

const units = [
  { unit_number: 'B190' },
  { unit_number: 'B45' },
  { unit_number: 'E2' },
];

for (const u of units) {
  console.log(`Unit ${u.unit_number} -> Floor: "${resolveUnitFloor(u)}"`);
}
