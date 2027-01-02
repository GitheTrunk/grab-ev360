import { readSession, useSessionValue, writeSession } from '@/services/sessionStorage';

import type { WorkRole } from '@ev360/contracts';
export type { WorkRole } from '@ev360/contracts';

export const work = {
  token: (role: WorkRole) => readSession('ev360-' + role),
  set(role: WorkRole, token: string | null) {
    writeSession('ev360-' + role, token);
  },
};

export const useWorkToken = (role: WorkRole) => useSessionValue('ev360-' + role);
