import { createContext, useContext } from 'react';

export const DemoMode = createContext(false);
export const useDemoMode = () => useContext(DemoMode);
