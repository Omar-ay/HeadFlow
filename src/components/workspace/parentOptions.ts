import type { NominalPipeSize, PipeMaterialId } from '../../types';

export interface ParentOption {
  id: string;
  kind: 'PIPE' | 'EQUIPMENT';
  ref: string;
  name: string;
  nps: NominalPipeSize;
  flowM3s: number;
  materialId: PipeMaterialId;
}
